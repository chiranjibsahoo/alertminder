export const MAX_RECORD_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export type V2WidgetId =
  | "today_queue"
  | "week_strip"
  | "summary_cards"
  | "monthly_review"
  | "pinned_notes"
  | "focus_timer"
  | "quick_alert";

export const DEFAULT_WIDGET_ORDER: V2WidgetId[] = [
  "today_queue",
  "week_strip",
  "summary_cards",
  "monthly_review",
  "pinned_notes",
  "focus_timer",
  "quick_alert",
];

export type AllowedRecordMime = "application/pdf" | "image/jpeg" | "image/png";

/**
 * Validates file type strictly by magic bytes on the server (never trusts client MIME alone).
 */
export function detectAllowedFileMime(
  bytes: Uint8Array
): AllowedRecordMime | null {
  if (!bytes || bytes.length < 4) return null;
  // PDF: %PDF (0x25 0x50 0x44 0x46)
  if (
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46
  ) {
    return "application/pdf";
  }
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  return null;
}

export function mimeToExt(mime: AllowedRecordMime): string {
  if (mime === "application/pdf") return "pdf";
  if (mime === "image/png") return "png";
  return "jpg";
}

export function sanitizeFileName(raw: string): string {
  const cleaned = String(raw || "document")
    .replace(/[^a-zA-Z0-9._ -]/g, "_")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned.slice(0, 120) || "document";
}

// ============================================================================
// Item 15: Loan & Policy Journey Math
// ============================================================================
export interface JourneyProgress {
  hasJourney: boolean;
  startDate: string;
  maturityDate: string;
  percentElapsed: number;
  daysElapsed: number;
  totalDays: number;
  daysRemaining: number;
  remainingInstallments: number | null;
  estimatedRemainingPayable: number | null; // only populated when EMI + amount + remainingInstallments exist
  isEstimate: boolean;
}

function parseYmdUtcMs(ymd: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!m) return null;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

export function computeJourneyProgress(input: {
  startDate?: string | null;
  maturityDate?: string | null;
  todayYmd: string;
  category?: string;
  frequency?: string;
  amount?: number | null;
}): JourneyProgress | null {
  if (!input.startDate || !input.maturityDate) return null;
  const startMs = parseYmdUtcMs(input.startDate);
  const endMs = parseYmdUtcMs(input.maturityDate);
  const todayMs = parseYmdUtcMs(input.todayYmd);
  if (startMs === null || endMs === null || todayMs === null || endMs <= startMs) {
    return null;
  }

  const dayMs = 86_400_000;
  const totalDays = Math.max(1, Math.round((endMs - startMs) / dayMs));
  const rawElapsed = Math.round((todayMs - startMs) / dayMs);
  const daysElapsed = Math.max(0, Math.min(totalDays, rawElapsed));
  const daysRemaining = Math.max(0, Math.round((endMs - todayMs) / dayMs));
  const percentElapsed = Math.max(
    0,
    Math.min(100, Math.round((daysElapsed / totalDays) * 100))
  );

  let remainingInstallments: number | null = null;
  let estimatedRemainingPayable: number | null = null;

  const isEmi = input.category === "EMI";
  if (isEmi && daysRemaining > 0) {
    const freqDays: Record<string, number> = {
      weekly: 7,
      monthly: 30.4375,
      quarterly: 91.3125,
      half_yearly: 182.625,
      yearly: 365.25,
    };
    const step = freqDays[input.frequency || "monthly"];
    if (step) {
      remainingInstallments = Math.max(1, Math.round(daysRemaining / step));
      // Rule (Item 15): Never invent an outstanding principal balance.
      // Only compute a simple remaining-payments sum when EMI amount & remaining count are both present, and ALWAYS label it "Estimate".
      if (typeof input.amount === "number" && input.amount > 0) {
        estimatedRemainingPayable = Math.round(
          remainingInstallments * input.amount
        );
      }
    }
  } else if (isEmi && daysRemaining === 0) {
    remainingInstallments = 0;
  }

  return {
    hasJourney: true,
    startDate: input.startDate,
    maturityDate: input.maturityDate,
    percentElapsed,
    daysElapsed,
    totalDays,
    daysRemaining,
    remainingInstallments,
    estimatedRemainingPayable,
    isEstimate: estimatedRemainingPayable !== null,
  };
}

// ============================================================================
// Item 16: On-Time Record (Year Grid — one late bill never resets count)
// ============================================================================
export interface OnTimeMonthSummary {
  month: number; // 1..12
  label: string;
  onTime: number;
  late: number;
}

export interface OnTimeYearSummary {
  year: number;
  onTimeCount: number;
  lateCount: number;
  totalCount: number;
  months: OnTimeMonthSummary[];
}

const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export function computeOnTimeRecord(
  payments: { due_date: string; paid_at: string }[],
  year: number
): OnTimeYearSummary {
  const months: OnTimeMonthSummary[] = MONTH_SHORT.map((label, idx) => ({
    month: idx + 1,
    label,
    onTime: 0,
    late: 0,
  }));

  let onTimeCount = 0;
  let lateCount = 0;

  for (const p of payments) {
    const paidYmd = String(p.paid_at || "").slice(0, 10);
    const dueYmd = String(p.due_date || "").slice(0, 10);
    if (!paidYmd || !dueYmd) continue;
    const paidYear = Number(paidYmd.slice(0, 4));
    const paidMonth = Number(paidYmd.slice(5, 7));
    if (paidYear !== year || paidMonth < 1 || paidMonth > 12) continue;

    if (paidYmd <= dueYmd) {
      onTimeCount += 1;
      months[paidMonth - 1].onTime += 1;
    } else {
      lateCount += 1;
      months[paidMonth - 1].late += 1;
    }
  }

  return {
    year,
    onTimeCount,
    lateCount,
    totalCount: onTimeCount + lateCount,
    months,
  };
}

// ============================================================================
// Item 17: Subscriptions & Category Budget Math
// ============================================================================
export function annualizeRecurringAmount(
  amount: number,
  frequency: string
): { monthly: number; yearly: number } {
  const safe = Number(amount) || 0;
  if (safe <= 0) return { monthly: 0, yearly: 0 };
  switch (frequency) {
    case "weekly":
      return {
        monthly: Math.round((safe * 52) / 12),
        yearly: Math.round(safe * 52),
      };
    case "monthly":
      return { monthly: Math.round(safe), yearly: Math.round(safe * 12) };
    case "quarterly":
      return { monthly: Math.round(safe / 3), yearly: Math.round(safe * 4) };
    case "half_yearly":
      return { monthly: Math.round(safe / 6), yearly: Math.round(safe * 2) };
    case "yearly":
      return { monthly: Math.round(safe / 12), yearly: Math.round(safe) };
    default:
      return { monthly: 0, yearly: 0 };
  }
}

export function evaluateBudgetStatus(
  spent: number,
  monthlyLimit: number
): { percent: number; isWarning: boolean; isExceeded: boolean } {
  if (monthlyLimit <= 0) {
    return { percent: 0, isWarning: false, isExceeded: false };
  }
  const percent = Math.round((spent / monthlyLimit) * 100);
  return {
    percent,
    isWarning: percent >= 80 && percent < 100,
    isExceeded: percent >= 100,
  };
}

// ============================================================================
// Item 20: Focus Timer (anchored strictly to endTimeMs so sleeping tabs stay exact)
// ============================================================================
export function computeRemainingSeconds(
  endTimeMs: number,
  nowMs: number
): number {
  return Math.max(0, Math.ceil((endTimeMs - nowMs) / 1000));
}

// ============================================================================
// Item 22: Pay by UPI Builder & Validator
// ============================================================================
export function isValidUpiId(raw: string): boolean {
  const clean = raw.trim();
  return /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/.test(clean);
}

export function buildUpiPayUri(input: {
  upiId: string;
  payeeName: string;
  amount?: number | null;
  note?: string;
}): string {
  const params = new URLSearchParams();
  params.set("pa", input.upiId.trim());
  params.set("pn", input.payeeName.trim() || "Bill Payee");
  if (typeof input.amount === "number" && input.amount > 0) {
    params.set("am", input.amount.toFixed(2));
  }
  if (input.note && input.note.trim()) {
    params.set("tn", input.note.trim().slice(0, 80));
  }
  params.set("cu", "INR");
  return `upi://pay?${params.toString()}`;
}
