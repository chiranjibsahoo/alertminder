import assert from "node:assert/strict";
import { parseSmartLine } from "./smart-add-parser.ts";

// Fixed reference: Thursday 31 December 2026
const REF = new Date(2026, 11, 31, 9, 0, 0);

// Row 1: "Electricity 2340 on 5 Jan" -> Utility bill, ₹2,340, 5 Jan 2027
{
  const r = parseSmartLine("Electricity 2340 on 5 Jan", REF);
  assert.equal(r.kind, "bill");
  assert.equal(r.category, "Electricity/Utility");
  assert.equal(r.amount, 2340);
  assert.equal(r.dateYmd, "2027-01-05");
  assert.equal(r.needsDate, false);
}

// Row 2: "Call client Friday 3pm" -> Call, 1 Jan 2027, 3:00 pm
{
  const r = parseSmartLine("Call client Friday 3pm", REF);
  assert.equal(r.kind, "alert");
  assert.equal(r.alertType, "Call");
  assert.equal(r.dateYmd, "2027-01-01");
  assert.equal(r.timeHm, "15:00");
  assert.equal(r.needsDate, false);
}

// Row 3: "Meeting tomorrow 10:30" -> Meeting, 1 Jan 2027, 10:30 am
{
  const r = parseSmartLine("Meeting tomorrow 10:30", REF);
  assert.equal(r.kind, "alert");
  assert.equal(r.alertType, "Meeting");
  assert.equal(r.dateYmd, "2027-01-01");
  assert.equal(r.timeHm, "10:30");
  assert.equal(r.needsDate, false);
}

// Row 4: "LIC premium 24,800 28/1 yearly" -> Insurance, ₹24,800, 28 Jan 2027, yearly
{
  const r = parseSmartLine("LIC premium 24,800 28/1 yearly", REF);
  assert.equal(r.kind, "bill");
  assert.equal(r.category, "Insurance Policy");
  assert.equal(r.amount, 24800);
  assert.equal(r.dateYmd, "2027-01-28");
  assert.equal(r.frequency, "yearly");
  assert.equal(r.needsDate, false);
}

// Row 5: "Buy stamps" -> Task with no date: ask for one, do not guess
{
  const r = parseSmartLine("Buy stamps", REF);
  assert.equal(r.kind, "alert");
  assert.equal(r.alertType, "Personal Task");
  assert.equal(r.dateYmd, null);
  assert.equal(r.needsDate, true);
}

console.log("PASS: All 5 Smart Add parser unit tests passed!");
