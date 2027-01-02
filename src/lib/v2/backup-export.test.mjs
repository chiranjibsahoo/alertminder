import assert from "node:assert/strict";
import {
  buildXlsxBytes,
  maskAccountNumber,
  sanitizeSpreadsheetCell,
} from "./xlsx-export.ts";

// Formula injection neutralization (=, +, -, @)
assert.equal(sanitizeSpreadsheetCell("=SUM(A1:A5)"), "'=SUM(A1:A5)");
assert.equal(sanitizeSpreadsheetCell("+123456"), "'+123456");
assert.equal(sanitizeSpreadsheetCell("-CMD|' /C calc'!A0"), "'-CMD|' /C calc'!A0");
assert.equal(sanitizeSpreadsheetCell("@HYPERLINK"), "'@HYPERLINK");
assert.equal(sanitizeSpreadsheetCell("Electricity Bill"), "Electricity Bill");

// Account/policy masking for printable summary
assert.equal(maskAccountNumber("POL-88492011"), "•••• 2011");
assert.equal(maskAccountNumber("XXXX-4821"), "•••• 4821");
assert.equal(maskAccountNumber("123"), "••••");
assert.equal(maskAccountNumber(null), "—");

// Valid ZIP/XLSX magic header PK\x03\x04 and sanitized cell payload
const bytes = buildXlsxBytes([
  {
    name: "Records",
    rows: [
      ["Title", "Amount"],
      ["=EVIL()", 1500],
    ],
  },
]);
assert.equal(bytes[0], 0x50); // P
assert.equal(bytes[1], 0x4b); // K
assert.equal(bytes[2], 0x03);
assert.equal(bytes[3], 0x04);
const text = new TextDecoder().decode(bytes);
assert.ok(text.includes("&#39;=EVIL()") || text.includes("&apos;=EVIL()"));

console.log("PASS: All Backup/XLSX formula-sanitization & masking unit tests passed!");
