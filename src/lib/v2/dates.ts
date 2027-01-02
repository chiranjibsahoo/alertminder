const SHORT_MONTHS = [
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
] as const;

/**
 * Parse a YYYY-MM-DD date string or Date/ISO string into local Y/M/D components
 * without UTC off-by-one shifts.
 */
function parseLocalDateParts(
  value: string | Date | null | undefined
): { year: number; month: number; day: number } | null {
  if (!value) return null;
  if (typeof value === "string") {
    const trimmed = value.trim();
    const ymdMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (ymdMatch) {
      const year = Number(ymdMatch[1]);
      const month = Number(ymdMatch[2]);
      const day = Number(ymdMatch[3]);
      if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
        return { year, month, day };
      }
      return null;
    }
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) return null;
    return {
      year: parsed.getFullYear(),
      month: parsed.getMonth() + 1,
      day: parsed.getDate(),
    };
  }
  if (Number.isNaN(value.getTime())) return null;
  return {
    year: value.getFullYear(),
    month: value.getMonth() + 1,
    day: value.getDate(),
  };
}

/**
 * Section 4 date rule:
 * "31 Dec", adding the year only when it is not the current year ("2 Jan 2027").
 */
export function formatShortDate(
  value: string | Date | null | undefined,
  now: Date = new Date()
): string {
  const parts = parseLocalDateParts(value);
  if (!parts) return "—";
  const monthName = SHORT_MONTHS[parts.month - 1];
  if (!monthName) return "—";
  if (parts.year === now.getFullYear()) {
    return `${parts.day} ${monthName}`;
  }
  return `${parts.day} ${monthName} ${parts.year}`;
}

/**
 * Section 4 money rule:
 * "₹1,00,790", never "₹100.8k".
 */
export function formatMoneyINR(
  amount: number | string | null | undefined
): string {
  if (amount === null || amount === undefined || amount === "") return "—";
  const num = Number(amount);
  if (!Number.isFinite(num)) return "—";
  return `₹${num.toLocaleString("en-IN")}`;
}

/**
 * Local YYYY-MM-DD key in the viewer's device timezone.
 */
export function toLocalYmd(value: string | Date): string {
  const parts = parseLocalDateParts(value);
  if (!parts) return "";
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(
    parts.day
  ).padStart(2, "0")}`;
}

export function isSameLocalDay(
  a: string | Date,
  b: string | Date = new Date()
): boolean {
  const ymdA = toLocalYmd(a);
  const ymdB = toLocalYmd(b);
  return Boolean(ymdA) && ymdA === ymdB;
}

/**
 * Single consistent stored time formatter for both Dashboard and Alerts pages.
 */
export function formatStoredTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export function formatStoredDateTime(
  iso: string,
  now: Date = new Date()
): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return `${formatShortDate(d, now)}, ${formatStoredTime(iso)}`;
}

export function getDefaultLocalDateTimeInput(offsetMs = 3600 * 1000): string {
  const d = new Date(Date.now() + offsetMs);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(
    d.getDate()
  )}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Phase 3 Item 14: Clear relative labels ("4 days late", "Due today", "In 5 days").
 */
export function formatRelativeDueLabel(diffDays: number): string {
  if (diffDays < 0) {
    const abs = Math.abs(diffDays);
    return `${abs} ${abs === 1 ? "day" : "days"} late`;
  }
  if (diffDays === 0) return "Due today";
  return `In ${diffDays} ${diffDays === 1 ? "day" : "days"}`;
}
