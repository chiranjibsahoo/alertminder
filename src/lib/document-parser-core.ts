import type { ReminderCategory, ReminderFrequency } from "@/lib/types";

export const CATEGORY_SUBTYPES: Record<ReminderCategory, string[]> = {
  "Insurance Policy": [
    "Endowment Life Plan",
    "Term Life Insurance",
    "Money-Back Plan",
    "Limited Premium Plan",
    "ULIP / Investment Plan",
    "Health / Mediclaim",
    "Child Savings Plan",
    "Pension / Annuity Plan",
    "Whole Life Plan",
    "Motor / Vehicle Insurance",
    "Other Insurance Plan",
  ],
  "LIC/Insurance": [
    "Endowment Life Plan",
    "Term Life Insurance",
    "Money-Back Plan",
    "Health / Mediclaim",
    "Other Insurance Plan",
  ],
  "Credit Card": [
    "Rewards Credit Card",
    "Cashback Credit Card",
    "Fuel / Travel Card",
    "Corporate / Business Card",
    "RuPay / UPI Credit Card",
    "Other Credit Card",
  ],
  "Electricity/Utility": [
    "Electricity Bill",
    "Broadband / Fiber Internet",
    "Piped Gas / LPG",
    "Water Utility Bill",
    "Mobile Postpaid / DTH",
    "Other Utility Bill",
  ],
  EMI: [
    "Home Loan EMI",
    "Auto / Car Loan EMI",
    "Personal Loan EMI",
    "Education Loan EMI",
    "Consumer Durable EMI",
    "Other Loan EMI",
  ],
  "Vehicle/PUC": [
    "PUC Certificate",
    "Motor Insurance Renewal",
    "RC / Fitness Renewal",
    "FASTag / Permit",
    "Other Vehicle Record",
  ],
  Renewal: [
    "Domain & Hosting",
    "Software / Cloud License",
    "Annual Maintenance (AMC)",
    "Club / Gym Membership",
    "Other Renewal",
  ],
  Other: [
    "General Bill / Receipt",
    "Tax / Compliance",
    "Rent / Maintenance",
    "Personal Document",
  ],
};

export type ExtractableFieldKey =
  | "title"
  | "category"
  | "policy_type"
  | "policy_number"
  | "amount"
  | "sum_assured"
  | "start_date"
  | "maturity_date"
  | "due_date"
  | "frequency";

export interface ParsedDocumentFields {
  title: string;
  category: ReminderCategory | "";
  policy_type: string;
  policy_number: string;
  amount: string;
  sum_assured: string;
  start_date: string;
  maturity_date: string;
  due_date: string;
  frequency: ReminderFrequency | "";
  notes: string;
  autoFilledKeys: ExtractableFieldKey[];
  missingKeys: ExtractableFieldKey[];
  matchedFields: string[];
  extractedTextSnippet: string;
  isScannedImagePdf: boolean;
}

const MONTH_MAP: Record<string, string> = {
  jan: "01",
  feb: "02",
  mar: "03",
  apr: "04",
  may: "05",
  jun: "06",
  jul: "07",
  aug: "08",
  sep: "09",
  oct: "10",
  nov: "11",
  dec: "12",
};

const NON_REF_WORDS = new Set([
  "name",
  "number",
  "no",
  "date",
  "mode",
  "plan",
  "term",
  "revival",
  "branch",
  "total",
  "amount",
  "status",
  "type",
  "premium",
  "receipt",
  "policy",
  "card",
  "due",
  "next",
  "from",
  "to",
  "yes",
  "no",
  "nil",
  "na",
]);

export function normalizeDateToken(
  raw: string,
  preferredDay = "01"
): string | null {
  const clean = raw.trim().replace(/\s+/g, " ");

  const iso = clean.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (iso) {
    const mon = Number(iso[2]);
    const day = Number(iso[3]);
    if (mon >= 1 && mon <= 12 && day >= 1 && day <= 31) {
      return `${iso[1]}-${String(mon).padStart(2, "0")}-${String(day).padStart(
        2,
        "0"
      )}`;
    }
  }

  const dmy = clean.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const mon = Number(dmy[2]);
    let yr = Number(dmy[3]);
    if (yr < 100) yr += yr >= 70 ? 1900 : 2000;
    if (mon >= 1 && mon <= 12 && day >= 1 && day <= 31 && yr >= 1950 && yr <= 2100) {
      return `${yr}-${String(mon).padStart(2, "0")}-${String(day).padStart(
        2,
        "0"
      )}`;
    }
  }

  const named = clean.match(/^(\d{1,2})[\s-]+([A-Za-z]{3,9})[\s,-]+(\d{2,4})$/);
  if (named) {
    const mon = MONTH_MAP[named[2].slice(0, 3).toLowerCase()];
    let yr = Number(named[3]);
    if (yr < 100) yr += yr >= 70 ? 1900 : 2000;
    const day = Number(named[1]);
    if (mon && day >= 1 && day <= 31) {
      return `${yr}-${mon}-${String(day).padStart(2, "0")}`;
    }
  }

  const my4 = clean.match(/^(\d{1,2})[-/](\d{4})$/);
  if (my4) {
    const mon = Number(my4[1]);
    const yr = Number(my4[2]);
    if (mon >= 1 && mon <= 12 && yr >= 1990 && yr <= 2100) {
      return `${yr}-${String(mon).padStart(2, "0")}-${preferredDay.padStart(
        2,
        "0"
      )}`;
    }
  }

  // MM/YY format common on Indian insurance receipts (e.g., 06/27 -> June 2027)
  const my2 = clean.match(/^(\d{1,2})\/(\d{2})$/);
  if (my2) {
    const mon = Number(my2[1]);
    const yr = 2000 + Number(my2[2]);
    if (mon >= 1 && mon <= 12 && yr >= 2020 && yr <= 2060) {
      return `${yr}-${String(mon).padStart(2, "0")}-${preferredDay.padStart(
        2,
        "0"
      )}`;
    }
  }

  return null;
}

function addYearsToIsoDate(isoDate: string, years: number): string {
  const m = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return "";
  return `${Number(m[1]) + years}-${m[2]}-${m[3]}`;
}

function parseIndianNumber(raw: string): number | null {
  const num = Number(raw.replace(/,/g, "").trim());
  if (Number.isNaN(num) || num <= 0) return null;
  return num;
}

function formatAmountString(num: number): string {
  // Keep clean integer if .00, otherwise 2 decimals
  if (Math.abs(num - Math.round(num)) < 0.005) {
    return String(Math.round(num));
  }
  return num.toFixed(2);
}

function detectCategory(lower: string): ReminderCategory | "" {
  if (
    /policy\s*no|renewal\s*premium|inst\.?\s*premium|sum\s*assured|d\.?o\.?c\.?|endowment|term\s*plan|jeevan|fup|commencement|mediclaim|insurance|plan\s*\/\s*term/.test(
      lower
    )
  ) {
    return "Insurance Policy";
  }
  if (
    /credit\s*card|card\s*statement|minimum\s*amount\s*due|credit\s*limit|card\s*ending|total\s*amount\s*due/.test(
      lower
    )
  ) {
    return "Credit Card";
  }
  if (
    /electricity|power\s*bill|consumer\s*no|k\s*no|water\s*bill|piped\s*gas|broadband|fiber\s*bill|postpaid/.test(
      lower
    )
  ) {
    return "Electricity/Utility";
  }
  if (/loan\s*account|emi\s*amount|installment\s*schedule|repayment|mortgage|home\s*loan|auto\s*loan/.test(lower)) {
    return "EMI";
  }
  if (/puc|pollution\s*under\s*control|registration\s*certificate|vehicle\s*fitness|fastag/.test(lower)) {
    return "Vehicle/PUC";
  }
  if (/domain\s*renewal|hosting\s*renewal|annual\s*maintenance|amc\s*renewal|subscription\s*renewal|membership\s*renewal/.test(lower)) {
    return "Renewal";
  }
  return "";
}

function detectSubType(
  lower: string,
  category: ReminderCategory | "",
  planCode: string
): string {
  if (category === "Insurance Policy") {
    // Common numeric plan codes (e.g. 815/915 = Endowment, 814/914 = Endowment, 836/936 = Limited Premium, 820/821 = Money Back, 854/855 = Term)
    if (
      /endowment|jeevan\s*anand/.test(lower) ||
      /^(?:814|815|914|915|714|715)$/.test(planCode)
    ) {
      return "Endowment Life Plan";
    }
    if (
      /limited\s*premium|jeevan\s*labh/.test(lower) ||
      /^(?:836|936|736)$/.test(planCode)
    ) {
      return "Limited Premium Plan";
    }
    if (/money\s*back|bima\s*shree/.test(lower) || /^(?:820|821|920|921)$/.test(planCode)) {
      return "Money-Back Plan";
    }
    if (/term\s*(?:plan|insurance|assurance)|tech\s*term/.test(lower) || /^(?:854|855|875)$/.test(planCode)) {
      return "Term Life Insurance";
    }
    if (/health|mediclaim|arogya|medical/.test(lower)) return "Health / Mediclaim";
    if (/child|tarun|education/.test(lower)) return "Child Savings Plan";
    if (/ulip|market\s*plus|sii?p/.test(lower)) return "ULIP / Investment Plan";
    if (/pension|annuity|akshay|shanti/.test(lower)) return "Pension / Annuity Plan";
    if (/whole\s*life|umang/.test(lower) || /^(?:845|945)$/.test(planCode)) {
      return "Whole Life Plan";
    }
    if (/motor|car\s*insurance|two\s*wheeler|bike/.test(lower)) {
      return "Motor / Vehicle Insurance";
    }
    return "";
  }

  if (category === "Credit Card") {
    if (/cashback|millennia|simply/.test(lower)) return "Cashback Credit Card";
    if (/fuel|petrol|travel|miles/.test(lower)) return "Fuel / Travel Card";
    if (/rupay|upi/.test(lower)) return "RuPay / UPI Credit Card";
    if (/corporate|business/.test(lower)) return "Corporate / Business Card";
    if (/platinum|signature|regalia|rewards/.test(lower)) return "Rewards Credit Card";
    return "";
  }

  if (category === "Electricity/Utility") {
    if (/broadband|fiber|internet/.test(lower)) return "Broadband / Fiber Internet";
    if (/gas|lpg/.test(lower)) return "Piped Gas / LPG";
    if (/water/.test(lower)) return "Water Utility Bill";
    if (/postpaid|dth|mobile/.test(lower)) return "Mobile Postpaid / DTH";
    if (/electricity|power/.test(lower)) return "Electricity Bill";
    return "";
  }

  if (category === "EMI") {
    if (/home\s*loan|housing/.test(lower)) return "Home Loan EMI";
    if (/car\s*loan|auto\s*loan|vehicle/.test(lower)) return "Auto / Car Loan EMI";
    if (/personal\s*loan/.test(lower)) return "Personal Loan EMI";
    if (/education\s*loan/.test(lower)) return "Education Loan EMI";
    return "";
  }

  if (category === "Vehicle/PUC") {
    if (/puc|pollution/.test(lower)) return "PUC Certificate";
    if (/fitness|rc\b/.test(lower)) return "RC / Fitness Renewal";
    if (/fastag/.test(lower)) return "FASTag / Permit";
    return "";
  }

  if (category === "Renewal") {
    if (/domain|hosting/.test(lower)) return "Domain & Hosting";
    if (/amc|maintenance/.test(lower)) return "Annual Maintenance (AMC)";
    if (/membership/.test(lower)) return "Club / Gym Membership";
    return "";
  }

  return "";
}

function isValidRefToken(token: string): boolean {
  const clean = token.trim();
  if (clean.length < 4 || clean.length > 22) return false;
  if (NON_REF_WORDS.has(clean.toLowerCase())) return false;
  // Must contain at least 3 digits (so header words like "Name" or "Revival" never match)
  const digitCount = (clean.match(/\d/g) || []).length;
  if (digitCount < 3) return false;
  // Exclude Indian GSTIN (15-char alphanumeric like 07AAACL0582H1ZO)
  if (/^\d{2}[A-Z]{5}\d{4}[A-Z]\d[A-Z\d]{2}$/i.test(clean)) return false;
  return true;
}

export function extractFieldsFromText(
  rawText: string,
  fileName = ""
): ParsedDocumentFields {
  // Keep newlines when present for line-aware extraction, plus a flat copy
  const textWithLines = rawText.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const flatText = textWithLines.replace(/\s+/g, " ").trim();
  const combinedForDetect = `${fileName.replace(/[_-]+/g, " ")}\n${flatText}`;
  const lower = combinedForDetect.toLowerCase();

  // Strip noise IDs (Receipt No, Transaction No, explicit Reg. No : ..., GSTIN, Mobile)
  const cleanedForIds = flatText
    .replace(/receipt\s*(?:no\.?|number|#)?\s*[:\-]\s*[A-Z0-9\-\/]+/gi, " ")
    .replace(/transaction\s*(?:no\.?|id|#)?\s*[:\-]\s*[A-Z0-9\-\/]+/gi, " ")
    .replace(/reg\.?\s*no\.?\s*[:\-]\s*[A-Z0-9\-\/]+/gi, " ")
    .replace(/agency\s*code\s*[:\-]\s*[A-Z0-9\-\/]+/gi, " ")
    .replace(/mobile\s*[:\-]\s*[0-9*+\-\s]{6,15}/gi, " ")
    .replace(/\b\d{2}[A-Z]{5}\d{4}[A-Z]\d[A-Z\d]{2}\b/gi, " ");

  // 1. Category
  const category = detectCategory(lower);

  // 2. Plan / Term (e.g., "815 / 16" or "Plan : 815 Term : 16")
  let planCode = "";
  let termYears = 0;
  const planTermMatch =
    flatText.match(
      /(?:plan\s*(?:no\.?|code)?\s*[:\-]?\s*)(\d{2,4})\s*(?:\/|\s+term\s*[:\-]?\s*)(\d{1,2})\b/i
    ) ||
    (category === "Insurance Policy"
      ? flatText.match(/\b(\d{3})\s*\/\s*(\d{1,2})\b/)
      : null);
  if (planTermMatch) {
    planCode = planTermMatch[1];
    const t = Number(planTermMatch[2]);
    if (t >= 5 && t <= 50) termYears = t;
  }

  // 3. Policy / Card / Account Reference Number (NEVER Receipt No or Transaction No!)
  let policy_number = "";
  const inlineRefPatterns = [
    /(?:policy\s*(?:no\.?|number|#))\s*[:\-]\s*([A-Z0-9\-\/]{4,22})/i,
    /(?:card\s*(?:no\.?|number|ending(?:\s*(?:in|with))?|#))\s*[:\-]?\s*([X*\d\-]{4,20})/i,
    /(?:loan\s*(?:account\s*)?(?:no\.?|number|#))\s*[:\-]\s*([A-Z0-9\-\/]{4,22})/i,
    /(?:consumer\s*(?:no\.?|number|id)|k\s*no\.?|ca\s*no\.?)\s*[:\-]\s*([A-Z0-9\-\/]{4,22})/i,
    /(?:account\s*(?:no\.?|number|#))\s*[:\-]\s*([A-Z0-9\-\/]{4,22})/i,
    /(?:vehicle\s*(?:no\.?|reg(?:istration)?\.?\s*no\.?))\s*[:\-]\s*([A-Z]{2}\s*\d{1,2}\s*[A-Z]{1,3}\s*\d{4})/i,
  ];
  for (const pat of inlineRefPatterns) {
    const m = cleanedForIds.match(pat);
    if (m?.[1] && isValidRefToken(m[1])) {
      policy_number = m[1].trim();
      break;
    }
  }
  // Table-layout fallback (like LIC PDF where "Policy No" is a column header and 9-digit "127284658" is in the data row below)
  if (!policy_number && category === "Insurance Policy") {
    const afterHeaderIdx = cleanedForIds.search(/policy\s*no/i);
    const searchSlice =
      afterHeaderIdx >= 0 ? cleanedForIds.slice(afterHeaderIdx) : cleanedForIds;
    const nineDigit = searchSlice.match(/\b(\d{8,12})\b/);
    if (nineDigit?.[1] && isValidRefToken(nineDigit[1])) {
      policy_number = nineDigit[1];
    }
  }
  if (!policy_number && category === "Credit Card") {
    const maskedCard = cleanedForIds.match(/\b((?:[X*]{4}[-\s]?){1,3}\d{4})\b/i);
    if (maskedCard?.[1]) {
      policy_number = maskedCard[1].replace(/\s+/g, "-");
    }
  }

  // 4. Frequency / Payment Mode
  let frequency: ReminderFrequency | "" = "";
  if (/\b(?:half[\s-]*yearly|semi[\s-]*annual|hly|6\s*months?)\b/i.test(flatText)) {
    frequency = "half_yearly";
  } else if (/\b(?:quarterly|qly|3\s*months?)\b/i.test(flatText)) {
    frequency = "quarterly";
  } else if (/\b(?:yearly|annual|annually|yly|12\s*months?)\b/i.test(flatText)) {
    frequency = "yearly";
  } else if (/\b(?:monthly|mly|sss|nach\s*monthly)\b/i.test(flatText)) {
    frequency = "monthly";
  } else if (/\b(?:weekly)\b/i.test(flatText)) {
    frequency = "weekly";
  } else if (/\b(?:single\s*premium|one[\s-]*time)\b/i.test(flatText)) {
    frequency = "one_time";
  }

  // 5. Premium / Payable Amount (strictly prioritize actual payable/total amount, ignore 0.00 & Sum Assured)
  let amount = "";
  const amountPatterns = [
    /received\s+with\s+thanks\s*(?:rs\.?|inr|₹)?\s*([0-9][0-9,]*(?:\.\d{1,2})?)/i,
    /total\s+amount\s*(?:payable|due|paid)?\s*[:\-]?\s*(?:rs\.?|inr|₹)?\s*([0-9][0-9,]*(?:\.\d{1,2})?)/i,
    /(?:net\s*payable|amount\s*payable|total\s*due|bill\s*amount|emi\s*amount|paid\s*amount)\s*[:\-]?\s*(?:rs\.?|inr|₹)?\s*([0-9][0-9,]*(?:\.\d{1,2})?)/i,
    /(?:inst(?:al|all)?ment\s*prem(?:ium)?|total\s*prem(?:ium)?|premium\s*amount)\s*[:\-]\s*(?:rs\.?|inr|₹)?\s*([0-9][0-9,]*(?:\.\d{1,2})?)/i,
    /(?:₹|rs\.?|inr)\s*([0-9][0-9,]*(?:\.\d{1,2})?)/i,
  ];
  for (const pat of amountPatterns) {
    const m = flatText.match(pat);
    if (m?.[1]) {
      const n = parseIndianNumber(m[1]);
      if (n && n > 0) {
        amount = formatAmountString(n);
        break;
      }
    }
  }

  // 6. Sum Assured / Cover / Credit Limit
  let sum_assured = "";
  const inlineCover = flatText.match(
    /(?:sum\s*assured|basic\s*s\.?a\.?|credit\s*limit|cover\s*amount|sanctioned\s*amount)\s*[:\-]\s*(?:rs\.?|inr|₹)?\s*([0-9][0-9,]*(?:\.\d{1,2})?)/i
  );
  if (inlineCover?.[1]) {
    const n = parseIndianNumber(inlineCover[1]);
    if (n && n >= 1000) sum_assured = formatAmountString(n);
  }
  // Table-layout fallback for Indian insurance receipts: e.g. "3,946.00 HLY 1,00,000"
  if (!sum_assured && category === "Insurance Policy" && /sum\s*assured/i.test(flatText)) {
    const afterMode = flatText.match(
      /\b(?:HLY|YLY|QLY|MLY|SSS|Half[\s-]*Yearly|Yearly|Quarterly|Monthly)\b\s+(?:rs\.?|inr|₹)?\s*([0-9]{1,2},[0-9]{2},[0-9]{3}(?:\.\d{1,2})?|[0-9]{5,9})/i
    );
    if (afterMode?.[1]) {
      const n = parseIndianNumber(afterMode[1]);
      if (n && n >= 10000 && formatAmountString(n) !== amount) {
        sum_assured = formatAmountString(n);
      }
    }
  }

  // 7. Dates — strip receipt generation timestamp so it is NEVER confused with Due Date or Start Date
  const textWithoutReceiptDate = flatText
    .replace(
      /date\s*\(\s*time\s*\)\s*[:\-]?\s*\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}(?:\s*\([^)]*\))?/gi,
      " "
    )
    .replace(
      /(?:generated|printed|acknowledged)[^.]{0,60}?\bon\s+\d{1,2}[-\s][A-Za-z]{3,9}[-\s]\d{2,4}/gi,
      " "
    );

  // 7a. Start Date / D.O.C.
  let start_date = "";
  const inlineStart = textWithoutReceiptDate.match(
    /(?:date\s*of\s*comm(?:encement)?|d\.?o\.?c\.?|start\s*date|policy\s*date|issue\s*date)\s*[:\-]\s*(\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}|\d{1,2}[\s-]+[A-Za-z]{3,9}[\s,-]+\d{2,4})/i
  );
  if (inlineStart?.[1]) {
    start_date = normalizeDateToken(inlineStart[1]) || "";
  }
  // Table-layout fallback: date right after Plan/Term (e.g. "815 / 16 08/12/2014")
  if (!start_date && planTermMatch) {
    const afterPlan = textWithoutReceiptDate.match(
      new RegExp(
        `${planCode}\\s*\\/\\s*${termYears}\\s+(\\d{1,2}[-/.]\\d{1,2}[-/.]\\d{2,4}|\\d{1,2}[\\s-]+[A-Za-z]{3,9}[\\s,-]+\\d{2,4})`,
        "i"
      )
    );
    if (afterPlan?.[1]) {
      start_date = normalizeDateToken(afterPlan[1]) || "";
    }
  }

  const preferredDay = start_date ? start_date.slice(8, 10) : "01";

  // 7b. Maturity / Expiry Date
  let maturity_date = "";
  const inlineMaturity = textWithoutReceiptDate.match(
    /(?:date\s*of\s*maturity|maturity\s*date|\bdom\b|valid\s*upto|expiry\s*date|matures\s*on)\s*[:\-]?\s*(\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}|\d{1,2}[\s-]+[A-Za-z]{3,9}[\s,-]+\d{2,4}|\d{1,2}\/\d{2,4})/i
  );
  if (inlineMaturity?.[1]) {
    maturity_date = normalizeDateToken(inlineMaturity[1], preferredDay) || "";
  }
  // Auto-calculate Maturity Date from D.O.C. + Term if not explicitly printed!
  if (!maturity_date && start_date && termYears >= 5) {
    maturity_date = addYearsToIsoDate(start_date, termYears);
  }

  // 7c. Next Due Date
  let due_date = "";
  const inlineDue = textWithoutReceiptDate.match(
    /(?:next\s*(?:premium\s*)?due(?:\s*date)?|payment\s*due\s*date|due\s*date|\bfup\b|pay\s*by|last\s*date)\s*[:\-]\s*(\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}|\d{1,2}[\s-]+[A-Za-z]{3,9}[\s,-]+\d{2,4}|\d{1,2}\/\d{2,4})/i
  );
  if (inlineDue?.[1]) {
    due_date = normalizeDateToken(inlineDue[1], preferredDay) || "";
  }
  // Table-layout fallback for "Next Due" in MM/YY format (e.g., Due From 12/26, Due To 12/26, Next Due 06/27 -> pick latest 06/27!)
  if (!due_date && /next\s*due|\bfup\b|due\s*to/i.test(textWithoutReceiptDate)) {
    const mmYyMatches = Array.from(
      textWithoutReceiptDate.matchAll(/\b(0[1-9]|1[0-2])\/(\d{2})\b/g)
    )
      .map((m) => normalizeDateToken(`${m[1]}/${m[2]}`, preferredDay))
      .filter((d): d is string => Boolean(d))
      .sort();
    if (mmYyMatches.length > 0) {
      due_date = mmYyMatches[mmYyMatches.length - 1];
    }
  }

  // 8. Policy / Card / Bill Sub-Type
  const policy_type = detectSubType(lower, category, planCode);

  // 9. Holder Name & Clean Title (NEVER include Receipt ID!)
  let holderName = "";
  const holderMatch =
    flatText.match(
      /(?:smt\.?\/ms\.?\/shri|mr\.?\/mrs\.?\/ms\.?|policy\s*holder|insured\s*name|customer\s*name|cardholder\s*name)\s*[:\-]\s*([A-Za-z][A-Za-z.\s]{2,35}?)(?=\s+(?:towards|policy|address|mobile|email|plan|no\b|yes\b|\d)|$)/i
    ) ||
    (category === "Insurance Policy" && policy_number
      ? flatText.match(
          new RegExp(
            `${policy_number.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s+([A-Z][a-z]+(?:\\s+[A-Z][a-z]+){0,2})`
          )
        )
      : null);
  if (
    holderMatch?.[1] &&
    !/^(?:statement|date|bill|total|due|payment|credit|card|policy|receipt|amount|branch)/i.test(
      holderMatch[1].trim()
    )
  ) {
    holderName = holderMatch[1].trim();
  }

  let title = "";
  if (category === "Insurance Policy" && (planCode || holderName || policy_type)) {
    const base = policy_type
      ? policy_type.replace(/\s*Plan$/i, "")
      : "Insurance Policy";
    const planPart = planCode ? ` (Plan ${planCode})` : "";
    const holderPart = holderName ? ` — ${holderName}` : "";
    title = `${base}${planPart}${holderPart}`.trim();
  } else if (policy_type && holderName) {
    title = `${policy_type} — ${holderName}`;
  } else if (policy_type && policy_number) {
    title = `${policy_type} (${policy_number})`;
  } else if (category && policy_number) {
    title = `${category} (${policy_number})`;
  } else if (fileName) {
    const cleanFile = fileName
      .replace(/\.[^.]+$/, "")
      .replace(/[_-]+/g, " ")
      .replace(/\bPR\d{8,}\b/gi, "")
      .replace(/\s+/g, " ")
      .trim();
    if (
      cleanFile.length >= 3 &&
      !/^(?:scan|img|photo|doc|document|receipt|statement|bill|invoice|download|whatsapp|image)\s*\d*$/i.test(
        cleanFile
      )
    ) {
      title = cleanFile;
    }
  }

  // 10. Clean Notes (useful metadata without cluttering form with Receipt ID)
  const noteParts: string[] = [];
  if (planCode && termYears) noteParts.push(`Plan ${planCode} / Term ${termYears} yrs`);
  if (holderName) noteParts.push(`Holder: ${holderName}`);
  const notes = noteParts.join(" • ");

  // 11. Compute exact Auto-Filled vs Missing field lists!
  const fieldValues: Record<ExtractableFieldKey, string> = {
    title,
    category,
    policy_type,
    policy_number,
    amount,
    sum_assured,
    start_date,
    maturity_date,
    due_date,
    frequency,
  };

  const labelMap: Record<ExtractableFieldKey, string> = {
    title: "Record Name",
    category: "Category",
    policy_type: "Plan / Sub-Type",
    policy_number: "Policy / Card No.",
    amount: "Premium / Amount",
    sum_assured: "Cover / Sum Assured",
    start_date: "Start / D.O.C. Date",
    maturity_date: "Maturity / Expiry Date",
    due_date: "Next Due Date",
    frequency: "Repeat Cycle",
  };

  const autoFilledKeys: ExtractableFieldKey[] = [];
  const missingKeys: ExtractableFieldKey[] = [];
  const matchedFields: string[] = [];

  (Object.keys(fieldValues) as ExtractableFieldKey[]).forEach((k) => {
    if (fieldValues[k]) {
      autoFilledKeys.push(k);
      matchedFields.push(labelMap[k]);
    } else {
      missingKeys.push(k);
    }
  });

  return {
    title,
    category,
    policy_type,
    policy_number,
    amount,
    sum_assured,
    start_date,
    maturity_date,
    due_date,
    frequency,
    notes,
    autoFilledKeys,
    missingKeys,
    matchedFields,
    extractedTextSnippet: flatText.slice(0, 500),
    isScannedImagePdf: flatText.length < 15,
  };
}
