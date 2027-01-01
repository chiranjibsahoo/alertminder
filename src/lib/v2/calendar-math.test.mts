import assert from "node:assert/strict";
import {
  advanceDueDateSafe,
  buildMonthGrid,
  buildWeekGrid,
  daysInMonth,
  isLeapYear,
  moveAlertIsoToYmd,
} from "./calendar-math.ts";

// Leap years & month lengths
assert.equal(isLeapYear(2028), true);
assert.equal(isLeapYear(2027), false);
assert.equal(isLeapYear(2100), false);
assert.equal(isLeapYear(2000), true);
assert.equal(daysInMonth(2028, 2), 29);
assert.equal(daysInMonth(2027, 2), 28);
assert.equal(daysInMonth(2027, 1), 31);
assert.equal(daysInMonth(2027, 4), 30);

// 31st bill advancing cleanly across short months & leap years
assert.equal(advanceDueDateSafe("2027-01-31", "monthly"), "2027-02-28");
assert.equal(advanceDueDateSafe("2028-01-31", "monthly"), "2028-02-29");
assert.equal(advanceDueDateSafe("2027-03-31", "monthly"), "2027-04-30");
assert.equal(advanceDueDateSafe("2028-02-29", "yearly"), "2029-02-28");
assert.equal(advanceDueDateSafe("2026-12-31", "weekly"), "2027-01-07");

// Month grid for Feb 2028 (leap year) contains 2028-02-29
const feb2028 = buildMonthGrid(2028, 2, "2028-02-29");
assert.ok(feb2028.some((c) => c.ymd === "2028-02-29" && c.inCurrentMonth && c.isToday));

// Week grid crossing year boundary (Dec 31 2026 -> Jan 1 2027)
const week = buildWeekGrid("2026-12-31", "2026-12-31");
assert.equal(week.length, 7);
assert.ok(week.some((c) => c.ymd === "2026-12-31"));
assert.ok(week.some((c) => c.ymd === "2027-01-01"));

// Preserving alert local time when moving to a new date
const orig = new Date(2026, 11, 31, 15, 30, 0).toISOString();
const moved = new Date(moveAlertIsoToYmd(orig, "2027-01-05"));
assert.equal(moved.getFullYear(), 2027);
assert.equal(moved.getMonth(), 0);
assert.equal(moved.getDate(), 5);
assert.equal(moved.getHours(), 15);
assert.equal(moved.getMinutes(), 30);

console.log("PASS: All Bill Calendar month-end, leap-year & 31st math tests passed!");
