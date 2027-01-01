"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  IndianRupee,
  Info,
  PieChart,
  RefreshCw,
} from "lucide-react";
import { V2ErrorState, V2RecordsSkeleton } from "@/components/v2/V2LoadStates";
import { CategoryPillV2 } from "@/components/v2/CategoryPillV2";
import { OnTimeRecordCard } from "@/components/v2/OnTimeRecordCard";
import { SubscriptionsBudgetsCard } from "@/components/v2/SubscriptionsBudgetsCard";
import { useV2 } from "@/components/v2/UiProvider";
import { formatMoneyINR, formatShortDate } from "@/lib/v2/dates";
import type { Reminder, ReminderCategory } from "@/lib/types";
import type { V2Payment } from "@/lib/v2/store";

const SLICE_COLORS = [
  "#2563EB", // Blue
  "#7C3AED", // Violet
  "#059669", // Emerald
  "#D97706", // Amber
  "#0891B2", // Cyan
  "#E11D48", // Rose
  "#475569", // Slate
];

function displayCategory(cat: string): ReminderCategory {
  if (cat === "LIC/Insurance") return "Insurance Policy";
  return cat as ReminderCategory;
}

export function BorderedCategoryDonut({
  slices,
  total,
}: {
  slices: { label: string; amount: number; color: string }[];
  total: number;
}) {
  const radius = 15.9155;
  const segments = useMemo(() => {
    return slices.reduce<
      { label: string; amount: number; color: string; pct: number; offset: number; nextStart: number }[]
    >((acc, s) => {
      const pct = total > 0 ? (s.amount / total) * 100 : 0;
      const start = acc.length > 0 ? acc[acc.length - 1].nextStart : 0;
      acc.push({ ...s, pct, offset: 25 - start, nextStart: start + pct });
      return acc;
    }, []);
  }, [slices, total]);

  return (
    <div className="v2-chart-well p-4 flex flex-col sm:flex-row items-center gap-5">
      <div className="relative w-40 h-40 shrink-0">
        <svg viewBox="0 0 42 42" className="w-full h-full">
          {/* Outer & inner crisp chart border rings (theme-aware via CSS variables) */}
          <circle
            cx="21"
            cy="21"
            r="19.1"
            fill="var(--v2-chart-surface, #ffffff)"
            stroke="var(--v2-chart-border, #94a3b8)"
            strokeWidth="0.7"
          />
          <circle
            cx="21"
            cy="21"
            r={radius}
            fill="transparent"
            stroke="var(--v2-chart-track, #e2e8f0)"
            strokeWidth="5.4"
          />
          {total > 0 &&
            segments.map((seg) => (
              <g key={seg.label}>
                <circle
                  cx="21"
                  cy="21"
                  r={radius}
                  fill="transparent"
                  stroke={seg.color}
                  strokeWidth="5.4"
                  strokeDasharray={`${Math.max(0.5, seg.pct - 0.5)} ${
                    100 - Math.max(0.5, seg.pct - 0.5)
                  }`}
                  strokeDashoffset={seg.offset}
                />
              </g>
            ))}
          <circle
            cx="21"
            cy="21"
            r="12.7"
            fill="var(--v2-chart-surface, #ffffff)"
            stroke="var(--v2-chart-border, #94a3b8)"
            strokeWidth="0.6"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
          <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
            Month Total
          </span>
          <span className="text-sm font-extrabold text-slate-900 tabular-nums">
            {formatMoneyINR(total)}
          </span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2">
        {slices.length === 0 ? (
          <p className="text-sm text-slate-500">
            No bills scheduled or paid in this month.
          </p>
        ) : (
          slices.map((s) => {
            const pct = total > 0 ? Math.round((s.amount / total) * 100) : 0;
            return (
              <div
                key={s.label}
                className="p-2 rounded-xl bg-white border border-slate-200 space-y-1"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-2 font-bold text-slate-800 truncate">
                    <span
                      className="w-3 h-3 rounded-sm border border-slate-900/15 shrink-0"
                      style={{ backgroundColor: s.color }}
                    />
                    <span className="truncate">{s.label}</span>
                  </span>
                  <span className="font-extrabold text-slate-900 tabular-nums whitespace-nowrap">
                    {formatMoneyINR(s.amount)}{" "}
                    <span className="text-slate-500 font-semibold">({pct}%)</span>
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-100 border border-slate-200 overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.max(4, pct)}%`,
                      backgroundColor: s.color,
                    }}
                  />
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export function MoneyViewV2({
  initialReminders = null,
}: {
  initialReminders?: Reminder[] | null;
}) {
  const fOnTimeRecord = useV2("onTimeRecord");
  const fSubscriptions = useV2("subscriptions");
  const [reminders, setReminders] = useState<Reminder[]>(() =>
    initialReminders ? initialReminders : []
  );
  const [payments, setPayments] = useState<V2Payment[]>([]);
  const [historyStartDate, setHistoryStartDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [loading, setLoading] = useState(!initialReminders);
  const [hasLoaded, setHasLoaded] = useState(Boolean(initialReminders));
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedMonth, setSelectedMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });

  const fetchMoneyData = useCallback(async (month: string) => {
    setLoading(true);
    setLoadError(null);
    try {
      const [remRes, payRes] = await Promise.all([
        fetch("/api/reminders", { cache: "no-store" }),
        fetch(`/api/v2/payments?month=${encodeURIComponent(month)}`, {
          cache: "no-store",
        }),
      ]);
      if (!remRes.ok || !payRes.ok) {
        setLoadError("Could not load your money summary");
        return;
      }
      const [rd, pd] = await Promise.all([remRes.json(), payRes.json()]);
      setReminders(rd.reminders || []);
      setPayments(pd.payments || []);
      if (pd.historyStartDate) setHistoryStartDate(pd.historyStartDate);
      setHasLoaded(true);
    } catch {
      setLoadError("Could not load your money summary");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/reminders", { cache: "no-store" }),
      fetch(`/api/v2/payments?month=${encodeURIComponent(selectedMonth)}`, {
        cache: "no-store",
      }),
    ])
      .then(async ([remRes, payRes]) => {
        if (!active) return;
        if (!remRes.ok || !payRes.ok) {
          setLoadError("Could not load your money summary");
          return;
        }
        const [rd, pd] = await Promise.all([remRes.json(), payRes.json()]);
        if (!active) return;
        setReminders(rd.reminders || []);
        setPayments(pd.payments || []);
        if (pd.historyStartDate) setHistoryStartDate(pd.historyStartDate);
        setHasLoaded(true);
        setLoadError(null);
      })
      .catch(() => {
        if (active) setLoadError("Could not load your money summary");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedMonth]);

  const shiftMonth = (delta: number) => {
    const [y, m] = selectedMonth.split("-").map(Number);
    const dt = new Date(y, (m || 1) - 1 + delta, 1);
    setSelectedMonth(
      `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`
    );
  };

  const monthHeading = useMemo(() => {
    const [y, m] = selectedMonth.split("-").map(Number);
    return new Date(y, (m || 1) - 1, 1).toLocaleDateString("en-IN", {
      month: "long",
      year: "numeric",
    });
  }, [selectedMonth]);

  // Open bills whose due_date falls in selectedMonth
  const openBillsForMonth = useMemo(
    () =>
      reminders.filter(
        (r) => r.status === "active" && r.due_date.startsWith(selectedMonth)
      ),
    [reminders, selectedMonth]
  );

  // Totals guaranteed to equal exact sums of the listed rows
  const stillToPayTotal = useMemo(
    () => openBillsForMonth.reduce((s, r) => s + Number(r.amount || 0), 0),
    [openBillsForMonth]
  );

  const paidTotal = useMemo(
    () => payments.reduce((s, p) => s + Number(p.amount || 0), 0),
    [payments]
  );

  const dueTotal = stillToPayTotal + paidTotal;

  // Category split combining open + paid in this month
  const categoryBreakdown = useMemo(() => {
    const map = new Map<
      string,
      { label: string; open: number; paid: number; total: number; count: number }
    >();
    for (const r of openBillsForMonth) {
      const cat = displayCategory(r.category);
      const entry = map.get(cat) || {
        label: cat,
        open: 0,
        paid: 0,
        total: 0,
        count: 0,
      };
      const amt = Number(r.amount || 0);
      entry.open += amt;
      entry.total += amt;
      entry.count += 1;
      map.set(cat, entry);
    }
    for (const p of payments) {
      const cat = displayCategory(p.category);
      const entry = map.get(cat) || {
        label: cat,
        open: 0,
        paid: 0,
        total: 0,
        count: 0,
      };
      const amt = Number(p.amount || 0);
      entry.paid += amt;
      entry.total += amt;
      entry.count += 1;
      map.set(cat, entry);
    }
    return Array.from(map.values())
      .sort((a, b) => b.total - a.total)
      .map((row, idx) => ({
        ...row,
        color: SLICE_COLORS[idx % SLICE_COLORS.length],
      }));
  }, [openBillsForMonth, payments]);

  const monthlyCategorySpend = useMemo(() => {
    const out: Record<string, number> = {};
    for (const row of categoryBreakdown) {
      out[row.label] = row.total;
    }
    return out;
  }, [categoryBreakdown]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="v2-card p-5 border-t-[3px] border-t-emerald-600 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 flex items-center gap-2">
            <IndianRupee className="w-6 h-6 text-emerald-600" />
            <span>Money View</span>
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Track what is due, paid in V2, and still to pay for any month, broken down by category.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => fetchMoneyData(selectedMonth)}
            aria-label="Refresh money view"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-bold"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Dashboard</span>
          </Link>
        </div>
      </div>

      {/* Month Picker + Disclosure */}
      <div className="v2-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            aria-label="Previous month"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-slate-300 bg-white hover:bg-blue-50 cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            aria-label="Select month"
            className="min-h-[44px] px-3 py-2 rounded-xl text-sm font-bold"
          />
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            aria-label="Next month"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-slate-300 bg-white hover:bg-blue-50 cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
          <span className="hidden sm:inline text-base font-extrabold text-slate-900 ml-1">
            {monthHeading}
          </span>
        </div>

        <div className="flex items-center gap-1.5 text-xs text-slate-600 bg-blue-50/70 border border-blue-200 px-3 py-2 rounded-xl">
          <Info className="w-4 h-4 text-[#2563EB] shrink-0" />
          <span>
            Payment history starts on{" "}
            <strong>{formatShortDate(historyStartDate)}</strong>. Bills marked
            paid in Classic do not appear here.
          </span>
        </div>
      </div>

      {!hasLoaded && !loadError ? (
        <div className="v2-card">
          <V2RecordsSkeleton rows={3} />
        </div>
      ) : loadError ? (
        <V2ErrorState
          message={loadError}
          onRetry={() => fetchMoneyData(selectedMonth)}
        />
      ) : (
        <>
          {/* 3 Vibrant Bordered KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="v2-card p-5 border-t-[3px] border-t-[#2563EB] bg-gradient-to-br from-white to-blue-50/50">
              <div className="text-xs font-bold uppercase tracking-wide text-blue-900">
                Total due ({monthHeading})
              </div>
              <div className="text-2xl font-extrabold text-slate-900 tabular-nums mt-1">
                {formatMoneyINR(dueTotal)}
              </div>
              <div className="text-xs text-slate-600 mt-1">
                {openBillsForMonth.length + payments.length} bill
                {openBillsForMonth.length + payments.length === 1 ? "" : "s"}{" "}
                tracked
              </div>
            </div>

            <div className="v2-card p-5 border-t-[3px] border-t-emerald-600 bg-gradient-to-br from-white to-emerald-50/50">
              <div className="text-xs font-bold uppercase tracking-wide text-emerald-900">
                Paid (V2 History)
              </div>
              <div className="text-2xl font-extrabold text-emerald-700 tabular-nums mt-1">
                {formatMoneyINR(paidTotal)}
              </div>
              <div className="text-xs text-slate-600 mt-1">
                {payments.length} recorded payment
                {payments.length === 1 ? "" : "s"}
              </div>
            </div>

            <div className="v2-card p-5 border-t-[3px] border-t-amber-500 bg-gradient-to-br from-white to-amber-50/50">
              <div className="text-xs font-bold uppercase tracking-wide text-amber-900">
                Still to pay
              </div>
              <div className="text-2xl font-extrabold text-amber-800 tabular-nums mt-1">
                {formatMoneyINR(stillToPayTotal)}
              </div>
              <div className="text-xs text-slate-600 mt-1">
                {openBillsForMonth.length} unpaid bill
                {openBillsForMonth.length === 1 ? "" : "s"}
              </div>
            </div>
          </div>

          {/* Bordered Donut Chart + Accessible Table Version */}
          <div className="v2-card p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <PieChart className="w-5 h-5 text-[#2563EB]" />
                <span>Split by Category ({monthHeading})</span>
              </h2>
            </div>

            <BorderedCategoryDonut
              slices={categoryBreakdown.map((c) => ({
                label: c.label,
                amount: c.total,
                color: c.color,
              }))}
              total={dueTotal}
            />

            {/* Accessible Table Version of the Chart */}
            <div className="overflow-x-auto rounded-xl">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead>
                  <tr>
                    <th className="p-3">Category</th>
                    <th className="p-3">Bills</th>
                    <th className="p-3">Paid</th>
                    <th className="p-3">Still to pay</th>
                    <th className="p-3 text-right">Total due</th>
                  </tr>
                </thead>
                <tbody>
                  {categoryBreakdown.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-6 text-center text-slate-500">
                        No bills scheduled or paid in {monthHeading}.
                      </td>
                    </tr>
                  ) : (
                    <>
                      {categoryBreakdown.map((row) => (
                        <tr key={row.label}>
                          <td className="p-3 font-bold text-slate-900">
                            <span className="inline-flex items-center gap-2">
                              <span
                                className="w-3 h-3 rounded-sm border border-slate-900/15"
                                style={{ backgroundColor: row.color }}
                              />
                              <span>{row.label}</span>
                            </span>
                          </td>
                          <td className="p-3 tabular-nums">{row.count}</td>
                          <td className="p-3 tabular-nums text-emerald-700 font-semibold">
                            {formatMoneyINR(row.paid)}
                          </td>
                          <td className="p-3 tabular-nums text-amber-800 font-semibold">
                            {formatMoneyINR(row.open)}
                          </td>
                          <td className="p-3 text-right tabular-nums font-extrabold text-slate-900">
                            {formatMoneyINR(row.total)}
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-blue-50/70 font-extrabold">
                        <td className="p-3">Total</td>
                        <td className="p-3 tabular-nums">
                          {openBillsForMonth.length + payments.length}
                        </td>
                        <td className="p-3 tabular-nums text-emerald-800">
                          {formatMoneyINR(paidTotal)}
                        </td>
                        <td className="p-3 tabular-nums text-amber-900">
                          {formatMoneyINR(stillToPayTotal)}
                        </td>
                        <td className="p-3 text-right tabular-nums text-slate-950">
                          {formatMoneyINR(dueTotal)}
                        </td>
                      </tr>
                    </>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Listed Bills & Recorded Payments for this Month */}
          <div className="v2-card overflow-hidden">
            <div className="px-5 py-3.5 bg-gradient-to-r from-blue-50 to-indigo-50 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-slate-900">
                Bills in {monthHeading} ({openBillsForMonth.length + payments.length})
              </h2>
              <Link
                href="/records"
                className="text-xs font-bold text-[#2563EB] hover:underline"
              >
                Open Records &rarr;
              </Link>
            </div>
            <div className="divide-y divide-slate-200">
              {openBillsForMonth.length === 0 && payments.length === 0 ? (
                <div className="p-6 text-center text-sm text-slate-500">
                  No bills listed for {monthHeading}.
                </div>
              ) : (
                <>
                  {openBillsForMonth.map((b) => (
                    <div
                      key={`open-${b.id}`}
                      className="p-4 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <CategoryPillV2 category={b.category} />
                          <span className="font-bold text-sm text-slate-900">
                            {b.title}
                          </span>
                        </div>
                        <div className="text-xs text-slate-600">
                          Due {formatShortDate(b.due_date)}
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span className="v2-status-soon px-2.5 py-0.5 rounded-full text-xs font-bold">
                          Still to pay
                        </span>
                        <strong className="text-sm font-extrabold text-slate-900 tabular-nums">
                          {formatMoneyINR(b.amount || 0)}
                        </strong>
                      </div>
                    </div>
                  ))}
                  {payments.map((p) => (
                    <div
                      key={`paid-${p.id}`}
                      className="p-4 flex flex-wrap items-center justify-between gap-3 bg-emerald-50/30"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <CategoryPillV2 category={displayCategory(p.category)} />
                          <span className="font-bold text-sm text-slate-900">
                            {p.title}
                          </span>
                        </div>
                        <div className="text-xs text-slate-600">
                          Paid on {formatShortDate(p.paid_at)} (Due{" "}
                          {formatShortDate(p.due_date)})
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span className="v2-status-paid px-2.5 py-0.5 rounded-full text-xs font-bold">
                          Paid
                        </span>
                        <strong className="text-sm font-extrabold text-emerald-800 tabular-nums">
                          {formatMoneyINR(p.amount)}
                        </strong>
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>

          {/* Phase 4 Item 16: On-Time Record Year Grid */}
          {fOnTimeRecord && <OnTimeRecordCard />}

          {/* Phase 4 Item 17: Subscriptions & Category Budgets */}
          {fSubscriptions && (
            <SubscriptionsBudgetsCard
              reminders={reminders}
              monthlyCategorySpend={monthlyCategorySpend}
            />
          )}
        </>
      )}
    </div>
  );
}
