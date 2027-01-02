import assert from "node:assert/strict";
import {
  annualizeRecurringAmount,
  buildUpiPayUri,
  computeJourneyProgress,
  computeOnTimeRecord,
  computeRemainingSeconds,
  detectAllowedFileMime,
  evaluateBudgetStatus,
  isValidUpiId,
} from "./phase4-helpers.ts";

// 1. Magic-byte file validation (Item 25)
assert.equal(
  detectAllowedFileMime(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])),
  "application/pdf"
);
assert.equal(
  detectAllowedFileMime(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])),
  "image/jpeg"
);
assert.equal(
  detectAllowedFileMime(
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  ),
  "image/png"
);
// Reject spoofed SVG / HTML / EXE
assert.equal(
  detectAllowedFileMime(new TextEncoder().encode("<svg><script>alert(1)</script></svg>")),
  null
);
assert.equal(detectAllowedFileMime(new Uint8Array([0x4d, 0x5a, 0x90, 0x00])), null);

// 2. Loan & Policy Journey (Item 15)
const emiJourney = computeJourneyProgress({
  startDate: "2026-01-01",
  maturityDate: "2027-01-01",
  todayYmd: "2026-07-02",
  category: "EMI",
  frequency: "monthly",
  amount: 32500,
});
assert.ok(emiJourney);
assert.equal(emiJourney.percentElapsed, 50);
assert.equal(emiJourney.remainingInstallments, 6);
assert.equal(emiJourney.estimatedRemainingPayable, 195000);
assert.equal(emiJourney.isEstimate, true);

// Non-EMI never invents remaining EMI balance
const policyJourney = computeJourneyProgress({
  startDate: "2025-01-01",
  maturityDate: "2035-01-01",
  todayYmd: "2027-01-01",
  category: "Insurance Policy",
  frequency: "yearly",
  amount: 24800,
});
assert.ok(policyJourney);
assert.equal(policyJourney.remainingInstallments, null);
assert.equal(policyJourney.estimatedRemainingPayable, null);

// Missing maturity date -> returns null (never invents)
assert.equal(
  computeJourneyProgress({
    startDate: "2026-01-01",
    maturityDate: null,
    todayYmd: "2026-07-02",
  }),
  null
);

// 3. On-Time Record (Item 16 — one late bill does NOT reset the count)
const onTime = computeOnTimeRecord(
  [
    { due_date: "2026-01-10", paid_at: "2026-01-09T10:00:00Z" }, // on time
    { due_date: "2026-02-10", paid_at: "2026-02-12T10:00:00Z" }, // late
    { due_date: "2026-03-10", paid_at: "2026-03-10T08:00:00Z" }, // on time
  ],
  2026
);
assert.equal(onTime.onTimeCount, 2);
assert.equal(onTime.lateCount, 1);
assert.equal(onTime.totalCount, 3);
assert.equal(onTime.months[0].onTime, 1);
assert.equal(onTime.months[1].late, 1);
assert.equal(onTime.months[2].onTime, 1);

// 4. Subscriptions & Budgets (Item 17 — 80% warning)
assert.deepEqual(annualizeRecurringAmount(1200, "yearly"), {
  monthly: 100,
  yearly: 1200,
});
assert.deepEqual(annualizeRecurringAmount(500, "monthly"), {
  monthly: 500,
  yearly: 6000,
});
assert.deepEqual(evaluateBudgetStatus(800, 1000), {
  percent: 80,
  isWarning: true,
  isExceeded: false,
});
assert.deepEqual(evaluateBudgetStatus(1100, 1000), {
  percent: 110,
  isWarning: false,
  isExceeded: true,
});

// 5. Focus Timer anchored to endTimeMs (Item 20)
const start = 1_700_000_000_000;
const end = start + 25 * 60 * 1000;
// Simulate tab sleeping for 10 minutes
assert.equal(computeRemainingSeconds(end, start + 10 * 60 * 1000), 15 * 60);
assert.equal(computeRemainingSeconds(end, end + 5000), 0);

// 6. UPI Pay URI & Validator (Item 22)
assert.equal(isValidUpiId("biller@okhdfcbank"), true);
assert.equal(isValidUpiId("not-a-upi"), false);
const uri = buildUpiPayUri({
  upiId: "biller@okhdfcbank",
  payeeName: "Power Board",
  amount: 2340,
  note: "Electricity Bill",
});
assert.ok(uri.startsWith("upi://pay?"));
assert.ok(uri.includes("pa=biller%40okhdfcbank"));
assert.ok(uri.includes("am=2340.00"));
assert.ok(uri.includes("cu=INR"));

console.log("ALL PHASE 4 UNIT TESTS PASSED (6 suites)");
