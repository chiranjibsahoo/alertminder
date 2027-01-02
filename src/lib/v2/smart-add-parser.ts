import type {
  CustomAlertType,
  ReminderCategory,
  ReminderFrequency,
} from "@/lib/types";

export interface SmartAddParsed {
  kind: "bill" | "alert";
  title: string;
  category: ReminderCategory;
  alertType: CustomAlertType;
  amount: number | null;
  dateYmd: string | null;
  timeHm: string | null;
  frequency: ReminderFrequency;
  needsDate: boolean;
}

const MONTHS: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

const WEEKDAYS: Record<string, number> = {
  sun: 0,
  sunday: 0,
  mon: 1,
  monday: 1,
  tue: 2,
  tues: 2,
  tuesday: 2,
  wed: 3,
  wednesday: 3,
  thu: 4,
  thur: 4,
  thurs: 4,
  thursday: 4,
  fri: 5,
  friday: 5,
  sat: 6,
  saturday: 6,
};

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function toYmd(y: number, m: number, d: number): string {
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

function isValidYmd(y: number, m: number, d: number): boolean {
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(y, m - 1, d);
  return (
    dt.getFullYear() === y &&
    dt.getMonth() === m - 1 &&
    dt.getDate() === d
  );
}

function resolveNextOccurrence(
  day: number,
  month: number,
  explicitYear: number | null,
  ref: Date
): string | null {
  if (explicitYear !== null) {
    const fullYear = explicitYear < 100 ? 2000 + explicitYear : explicitYear;
    return isValidYmd(fullYear, month, day) ? toYmd(fullYear, month, day) : null;
  }

  const refStart = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());
  for (let yOffset = 0; yOffset <= 4; yOffset++) {
    const y = ref.getFullYear() + yOffset;
    if (!isValidYmd(y, month, day)) continue;
    const candidate = new Date(y, month - 1, day);
    if (candidate.getTime() >= refStart.getTime()) {
      return toYmd(y, month, day);
    }
  }
  return null;
}

/**
 * Pure on-device one-line parser for AlertMinder V2 (Item 11).
 * Dates are read day-then-month; missing years resolve to the next occurrence.
 * If no date is present, `dateYmd` is null and `needsDate` is true (never guesses).
 */
export function parseSmartLine(
  rawInput: string,
  refDate: Date = new Date()
): SmartAddParsed {
  let working = rawInput.trim();
  const lowerFull = working.toLowerCase();

  // 1. Extract frequency
  let frequency: ReminderFrequency = "one_time";
  const freqPatterns: [RegExp, ReminderFrequency][] = [
    [/\b(half[\s-]?yearly|semi[\s-]?annual|6\s*months?)\b/i, "half_yearly"],
    [/\b(quarterly|every\s*3\s*months?)\b/i, "quarterly"],
    [/\b(yearly|annual|annually|every\s*year)\b/i, "yearly"],
    [/\b(monthly|every\s*month)\b/i, "monthly"],
    [/\b(weekly|every\s*week)\b/i, "weekly"],
  ];
  for (const [rx, freq] of freqPatterns) {
    if (rx.test(working)) {
      frequency = freq;
      working = working.replace(rx, " ");
      break;
    }
  }

  // 2. Extract time (e.g. 3pm, 3:30 pm, 10:30, 14:15) BEFORE amount so times aren't mistaken for numbers
  let timeHm: string | null = null;
  const timeAmPmRx = /\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i;
  const time24Rx = /\b(?:at\s+)?(\d{1,2}):(\d{2})\b/i;

  const amPmMatch = timeAmPmRx.exec(working);
  if (amPmMatch) {
    let hour = Number(amPmMatch[1]);
    const min = Number(amPmMatch[2] || "0");
    const mer = amPmMatch[3].toLowerCase();
    if (hour >= 1 && hour <= 12 && min >= 0 && min <= 59) {
      if (mer === "pm" && hour < 12) hour += 12;
      if (mer === "am" && hour === 12) hour = 0;
      timeHm = `${pad2(hour)}:${pad2(min)}`;
      working = working.replace(amPmMatch[0], " ");
    }
  } else {
    const t24Match = time24Rx.exec(working);
    if (t24Match) {
      const hour = Number(t24Match[1]);
      const min = Number(t24Match[2]);
      if (hour >= 0 && hour <= 23 && min >= 0 && min <= 59) {
        timeHm = `${pad2(hour)}:${pad2(min)}`;
        working = working.replace(t24Match[0], " ");
      }
    }
  }

  // 3. Extract date (day-first numeric, day + month name, relative word, or weekday)
  let dateYmd: string | null = null;

  // 3a. ISO YYYY-MM-DD
  const isoRx = /\b(?:on\s+)?(\d{4})-(\d{2})-(\d{2})\b/i;
  // 3b. Numeric day/month(/year) e.g. 28/1 or 28-01-2027
  const dmyRx = /\b(?:on\s+)?(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/i;
  // 3c. Day + Month name (e.g. "on 5 Jan", "5 January 2027")
  const dMonRx =
    /\b(?:on\s+)?(\d{1,2})(?:st|nd|rd|th)?\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:\s+(\d{2,4}))?\b/i;
  // 3d. Month name + Day (e.g. "Jan 5")
  const monDRx =
    /\b(?:on\s+)?(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?(?:\s+(\d{2,4}))?\b/i;
  // 3e. Relative words: today, tomorrow
  const relRx = /\b(today|tomorrow|tmrw)\b/i;
  // 3f. Weekday names: Friday, next Monday, etc.
  const wkRx =
    /\b(?:on\s+|next\s+)?(sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?)\b/i;

  const isoMatch = isoRx.exec(working);
  const dmyMatch = !isoMatch ? dmyRx.exec(working) : null;
  const dMonMatch = !isoMatch && !dmyMatch ? dMonRx.exec(working) : null;
  const monDMatch =
    !isoMatch && !dmyMatch && !dMonMatch ? monDRx.exec(working) : null;
  const relMatch =
    !isoMatch && !dmyMatch && !dMonMatch && !monDMatch
      ? relRx.exec(working)
      : null;
  const wkMatch =
    !isoMatch && !dmyMatch && !dMonMatch && !monDMatch && !relMatch
      ? wkRx.exec(working)
      : null;

  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (isValidYmd(y, m, d)) {
      dateYmd = toYmd(y, m, d);
      working = working.replace(isoMatch[0], " ");
    }
  } else if (dmyMatch) {
    const d = Number(dmyMatch[1]);
    const m = Number(dmyMatch[2]);
    const y = dmyMatch[3] ? Number(dmyMatch[3]) : null;
    const resolved = resolveNextOccurrence(d, m, y, refDate);
    if (resolved) {
      dateYmd = resolved;
      working = working.replace(dmyMatch[0], " ");
    }
  } else if (dMonMatch) {
    const d = Number(dMonMatch[1]);
    const m = MONTHS[dMonMatch[2].toLowerCase()];
    const y = dMonMatch[3] ? Number(dMonMatch[3]) : null;
    const resolved = resolveNextOccurrence(d, m, y, refDate);
    if (resolved) {
      dateYmd = resolved;
      working = working.replace(dMonMatch[0], " ");
    }
  } else if (monDMatch) {
    const m = MONTHS[monDMatch[1].toLowerCase()];
    const d = Number(monDMatch[2]);
    const y = monDMatch[3] ? Number(monDMatch[3]) : null;
    const resolved = resolveNextOccurrence(d, m, y, refDate);
    if (resolved) {
      dateYmd = resolved;
      working = working.replace(monDMatch[0], " ");
    }
  } else if (relMatch) {
    const word = relMatch[1].toLowerCase();
    const offset = word === "today" ? 0 : 1;
    const dt = new Date(
      refDate.getFullYear(),
      refDate.getMonth(),
      refDate.getDate() + offset
    );
    dateYmd = toYmd(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
    working = working.replace(relMatch[0], " ");
  } else if (wkMatch) {
    const targetDay = WEEKDAYS[wkMatch[1].toLowerCase()];
    const currentDay = refDate.getDay();
    let delta = (targetDay - currentDay + 7) % 7;
    if (delta === 0) delta = 7; // next occurrence
    const dt = new Date(
      refDate.getFullYear(),
      refDate.getMonth(),
      refDate.getDate() + delta
    );
    dateYmd = toYmd(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
    working = working.replace(wkMatch[0], " ");
  }

  // 4. Extract rupee amount (e.g. ₹2,340, Rs 24800, 24,800, 2340)
  let amount: number | null = null;
  const currencyAmountRx = /(?:₹|rs\.?|inr)\s*(\d[\d,]*(?:\.\d{1,2})?)/i;
  const bareAmountRx = /\b(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d{2,7}(?:\.\d{1,2})?)\b/;

  const currMatch = currencyAmountRx.exec(working);
  if (currMatch) {
    const parsed = Number(currMatch[1].replace(/,/g, ""));
    if (Number.isFinite(parsed) && parsed > 0) {
      amount = parsed;
      working = working.replace(currMatch[0], " ");
    }
  } else {
    const bareMatch = bareAmountRx.exec(working);
    if (bareMatch) {
      const parsed = Number(bareMatch[1].replace(/,/g, ""));
      if (Number.isFinite(parsed) && parsed > 0) {
        amount = parsed;
        working = working.replace(bareMatch[0], " ");
      }
    }
  }

  // 5. Infer category & alert type
  let category: ReminderCategory = "Other";
  let matchedBillKeyword = false;

  if (/\b(lic|insurance|policy|premium|health\s*cover|term\s*plan)\b/i.test(lowerFull)) {
    category = "Insurance Policy";
    matchedBillKeyword = true;
  } else if (/\b(credit\s*card|card\s*bill|statement|visa|mastercard|rupay)\b/i.test(lowerFull)) {
    category = "Credit Card";
    matchedBillKeyword = true;
  } else if (/\b(electricity|electric|power|water|gas|broadband|wifi|internet|utility|mobile\s*bill|recharge)\b/i.test(lowerFull)) {
    category = "Electricity/Utility";
    matchedBillKeyword = true;
  } else if (/\b(emi|loan|mortgage|installment)\b/i.test(lowerFull)) {
    category = "EMI";
    matchedBillKeyword = true;
  } else if (/\b(puc|vehicle|car\s*insurance|bike|fastag|fitness)\b/i.test(lowerFull)) {
    category = "Vehicle/PUC";
    matchedBillKeyword = true;
  } else if (/\b(renew|renewal|subscription|ott|netflix|gym|domain)\b/i.test(lowerFull)) {
    category = "Renewal";
    matchedBillKeyword = true;
  }

  let alertType: CustomAlertType = "Personal Task";
  let matchedAlertKeyword = false;
  if (/\b(meeting|standup|sync|zoom|interview|presentation)\b/i.test(lowerFull)) {
    alertType = "Meeting";
    matchedAlertKeyword = true;
  } else if (/\b(call|phone|ring|follow[\s-]?up\s*call|callback)\b/i.test(lowerFull)) {
    alertType = "Call";
    matchedAlertKeyword = true;
  } else if (/\b(email|mail|send\s*invoice|reply\s*to)\b/i.test(lowerFull)) {
    alertType = "Email";
    matchedAlertKeyword = true;
  }

  // Decide bill vs alert:
  // Any amount, bill category keyword, or recurring frequency (without explicit alert keyword + time) -> bill.
  const isBill =
    (amount !== null || matchedBillKeyword || frequency !== "one_time") &&
    !(matchedAlertKeyword && timeHm !== null && amount === null);

  // 6. Clean remaining text for the title
  const cleanedTitle = working
    .replace(/\b(on|at|for|due|rs\.?|inr|₹)\s*$/i, "")
    .replace(/^\s*(on|at)\s+/i, "")
    .replace(/\s{2,}/g, " ")
    .trim();

  const title = cleanedTitle || rawInput.trim();

  return {
    kind: isBill ? "bill" : "alert",
    title,
    category,
    alertType,
    amount,
    dateYmd,
    timeHm,
    frequency: isBill && frequency === "one_time" ? "monthly" : frequency,
    needsDate: dateYmd === null,
  };
}
