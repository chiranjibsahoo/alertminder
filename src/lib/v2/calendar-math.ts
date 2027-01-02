import type { ReminderFrequency } from "@/lib/types";

export interface CalendarCell {
  ymd: string;
  year: number;
  month: number; // 1-based
  day: number;
  inCurrentMonth: boolean;
  isToday: boolean;
}

export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month1Based: number): number {
  const days = [
    31,
    isLeapYear(year) ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ];
  return days[(month1Based - 1 + 12) % 12];
}

export function formatYmd(year: number, month1Based: number, day: number): string {
  return `${year}-${pad2(month1Based)}-${pad2(day)}`;
}

export function parseYmd(
  ymd: string
): { year: number; month: number; day: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > daysInMonth(year, month)) return null;
  return { year, month, day };
}

/**
 * Safely advances a YYYY-MM-DD date by frequency, clamping month-ends & leap years
 * (e.g. Jan 31 + monthly -> Feb 28 in 2027, Feb 29 in 2028; Feb 29 2028 + yearly -> Feb 28 2029).
 */
export function advanceDueDateSafe(
  ymd: string,
  frequency: ReminderFrequency
): string {
  const parsed = parseYmd(ymd);
  if (!parsed) return ymd;
  const { year, month, day } = parsed;

  if (frequency === "one_time") return ymd;
  if (frequency === "weekly") {
    const dt = new Date(year, month - 1, day + 7);
    return formatYmd(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
  }

  const addMonthsMap: Record<Exclude<ReminderFrequency, "one_time" | "weekly">, number> = {
    monthly: 1,
    quarterly: 3,
    half_yearly: 6,
    yearly: 12,
  };
  const totalMonths = year * 12 + (month - 1) + addMonthsMap[frequency];
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonth = (totalMonths % 12) + 1;
  const clampedDay = Math.min(day, daysInMonth(nextYear, nextMonth));
  return formatYmd(nextYear, nextMonth, clampedDay);
}

/**
 * Builds a Sunday-first Month grid (35 or 42 cells) for year/month1Based.
 */
export function buildMonthGrid(
  year: number,
  month1Based: number,
  todayYmd: string
): CalendarCell[] {
  const firstDow = new Date(year, month1Based - 1, 1).getDay(); // 0=Sun..6=Sat
  const totalDays = daysInMonth(year, month1Based);
  const totalCells = firstDow + totalDays > 35 ? 42 : 35;

  const cells: CalendarCell[] = [];
  for (let i = 0; i < totalCells; i++) {
    const dt = new Date(year, month1Based - 1, 1 - firstDow + i);
    const y = dt.getFullYear();
    const m = dt.getMonth() + 1;
    const d = dt.getDate();
    const ymd = formatYmd(y, m, d);
    cells.push({
      ymd,
      year: y,
      month: m,
      day: d,
      inCurrentMonth: y === year && m === month1Based,
      isToday: ymd === todayYmd,
    });
  }
  return cells;
}

/**
 * Builds a 7-day Sunday-first Week grid containing anchorYmd.
 */
export function buildWeekGrid(
  anchorYmd: string,
  todayYmd: string
): CalendarCell[] {
  const p = parseYmd(anchorYmd);
  const base = p ? new Date(p.year, p.month - 1, p.day) : new Date();
  const startOffset = base.getDay();
  const cells: CalendarCell[] = [];
  for (let i = 0; i < 7; i++) {
    const dt = new Date(
      base.getFullYear(),
      base.getMonth(),
      base.getDate() - startOffset + i
    );
    const y = dt.getFullYear();
    const m = dt.getMonth() + 1;
    const d = dt.getDate();
    const ymd = formatYmd(y, m, d);
    cells.push({
      ymd,
      year: y,
      month: m,
      day: d,
      inCurrentMonth: true,
      isToday: ymd === todayYmd,
    });
  }
  return cells;
}

/**
 * Preserves local HH:mm:ss of an alert ISO timestamp while moving its local calendar date to targetYmd.
 */
export function moveAlertIsoToYmd(oldIso: string, targetYmd: string): string {
  const parsed = parseYmd(targetYmd);
  const prev = new Date(oldIso);
  if (!parsed || Number.isNaN(prev.getTime())) return oldIso;
  const moved = new Date(
    parsed.year,
    parsed.month - 1,
    parsed.day,
    prev.getHours(),
    prev.getMinutes(),
    prev.getSeconds()
  );
  return moved.toISOString();
}
