"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Check, Repeat, Wallet } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import {
  annualizeRecurringAmount,
  evaluateBudgetStatus,
} from "@/lib/v2/phase4-helpers";
import { formatMoneyINR, formatShortDate } from "@/lib/v2/dates";
import {
  fetchV2Bootstrap,
  getV2CacheSnapshot,
  patchV2Cache,
} from "@/lib/v2/client-cache";
import type { Reminder, ReminderCategory } from "@/lib/types";
import type { V2Budget } from "@/lib/v2/store";

const BUDGET_CATEGORIES: ReminderCategory[] = [
  "Renewal",
  "Electricity/Utility",
  "Credit Card",
  "Insurance Policy",
  "EMI",
  "Vehicle/PUC",
  "Other",
];

function normalizeCat(cat: string): ReminderCategory {
  if (cat === "LIC/Insurance") return "Insurance Policy";
  return cat as ReminderCategory;
}

export function SubscriptionsBudgetsCard({
  reminders,
  monthlyCategorySpend,
}: {
  reminders: Reminder[];
  monthlyCategorySpend: Record<string, number>;
}) {
  const { notify } = useAuth();
  const cached = getV2CacheSnapshot();
  const [budgets, setBudgets] = useState<V2Budget[]>(() => cached?.budgets ?? []);
  const [editingCat, setEditingCat] = useState<string | null>(null);
  const [limitDraft, setLimitDraft] = useState("");
  const [savingBudget, setSavingBudget] = useState(false);

  useEffect(() => {
    let alive = true;
    fetchV2Bootstrap(false).then((snap) => {
      if (alive && snap) setBudgets(snap.budgets);
    });
    return () => {
      alive = false;
    };
  }, []);

  const recurringItems = useMemo(() => {
    return reminders
      .filter(
        (r) =>
          r.status === "active" &&
          r.frequency !== "one_time" &&
          Number(r.amount || 0) > 0
      )
      .map((r) => {
        const ann = annualizeRecurringAmount(Number(r.amount || 0), r.frequency);
        const cat = normalizeCat(r.category);
        const isRenewalLike =
          cat === "Renewal" ||
          /ott|netflix|prime|spotify|hotstar|gym|phone|mobile|broadband|wifi|internet|subscription/i.test(
            r.title
          );
        return {
          ...r,
          normCategory: cat,
          monthlyCost: ann.monthly,
          yearlyCost: ann.yearly,
          isRenewalLike,
        };
      })
      .sort((a, b) => Number(b.isRenewalLike) - Number(a.isRenewalLike) || b.yearlyCost - a.yearlyCost);
  }, [reminders]);

  const totalMonthlyRecurring = useMemo(
    () => recurringItems.reduce((s, i) => s + i.monthlyCost, 0),
    [recurringItems]
  );
  const totalYearlyRecurring = useMemo(
    () => recurringItems.reduce((s, i) => s + i.yearlyCost, 0),
    [recurringItems]
  );

  const budgetMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const b of budgets) map.set(b.category, Number(b.monthly_limit || 0));
    return map;
  }, [budgets]);

  const handleSaveLimit = async (category: string) => {
    const val = Number(limitDraft);
    if (Number.isNaN(val) || val < 0) {
      notify("Enter a valid limit (0 clears the limit).", "error");
      return;
    }
    setSavingBudget(true);
    try {
      const res = await fetch("/api/v2/budgets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category, monthly_limit: val }),
      });
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      if (data.deleted) {
        setBudgets((prev) => prev.filter((b) => b.category !== category));
        patchV2Cache((c) => ({
          ...c,
          budgets: c.budgets.filter((b) => b.category !== category),
        }));
        notify(`Cleared monthly limit for ${category}.`);
      } else if (data.budget) {
        setBudgets((prev) => {
          const filtered = prev.filter((b) => b.category !== category);
          return [...filtered, data.budget];
        });
        patchV2Cache((c) => ({
          ...c,
          budgets: [
            ...c.budgets.filter((b) => b.category !== category),
            data.budget,
          ],
        }));
        notify(`Saved ${formatMoneyINR(val)} monthly limit for ${category}.`);
      }
      setEditingCat(null);
      setLimitDraft("");
    } catch {
      notify("Could not save category budget.", "error");
    } finally {
      setSavingBudget(false);
    }
  };

  return (
    <section
      aria-label="Subscriptions and category budgets"
      className="v2-card p-5 border-t-[3px] border-t-indigo-600 space-y-5"
    >
      {/* Subscriptions & Renewals Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <Repeat className="w-5 h-5 text-indigo-600" />
            <span>Subscriptions, Renewals &amp; Budgets</span>
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Annualized monthly and yearly cost of your recurring renewals (OTT, phone, gym, utilities, policies) plus optional monthly category limits with an 80% warning.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold">
          <span className="px-3 py-1.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-950 tabular-nums">
            {formatMoneyINR(totalMonthlyRecurring)} / mo
          </span>
          <span className="px-3 py-1.5 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-950 tabular-nums">
            {formatMoneyINR(totalYearlyRecurring)} / yr
          </span>
        </div>
      </div>

      {/* Recurring Subscriptions & Renewals List */}
      <div className="overflow-x-auto rounded-xl">
        <table className="w-full text-left text-xs sm:text-sm">
          <thead>
            <tr>
              <th className="p-3">Recurring item</th>
              <th className="p-3">Category</th>
              <th className="p-3">Cycle</th>
              <th className="p-3 text-right">Monthly cost</th>
              <th className="p-3 text-right">Yearly cost</th>
            </tr>
          </thead>
          <tbody>
            {recurringItems.length === 0 ? (
              <tr>
                <td colSpan={5} className="p-5 text-center text-slate-500">
                  No recurring bills or subscriptions found yet. Add renewals on the Records page.
                </td>
              </tr>
            ) : (
              recurringItems.map((item) => (
                <tr key={item.id}>
                  <td className="p-3 font-bold text-slate-900">
                    <div>{item.title}</div>
                    <div className="text-[11px] font-medium text-slate-500">
                      Next due {formatShortDate(item.due_date)}
                    </div>
                  </td>
                  <td className="p-3">
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-700">
                      {item.normCategory}
                    </span>
                  </td>
                  <td className="p-3 capitalize text-slate-700 font-semibold">
                    {item.frequency.replace("_", " ")}
                  </td>
                  <td className="p-3 text-right tabular-nums font-bold text-slate-800">
                    {formatMoneyINR(item.monthlyCost)}
                  </td>
                  <td className="p-3 text-right tabular-nums font-extrabold text-slate-900">
                    {formatMoneyINR(item.yearlyCost)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Optional Monthly Budget Limits per Category (80% Warning) */}
      <div className="space-y-3 pt-2 border-t border-slate-200">
        <div className="flex items-center gap-2">
          <Wallet className="w-4 h-4 text-[#2563EB]" />
          <h3 className="text-sm font-extrabold text-slate-900">
            Monthly category budgets (80% alert)
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {BUDGET_CATEGORIES.map((cat) => {
            const spent = Number(monthlyCategorySpend[cat] || 0);
            const limit = budgetMap.get(cat) || 0;
            const status = evaluateBudgetStatus(spent, limit);
            const isEditing = editingCat === cat;

            return (
              <div
                key={cat}
                className={`p-3.5 rounded-2xl border-[1.5px] space-y-2 ${
                  status.isExceeded
                    ? "bg-rose-50/70 border-rose-300"
                    : status.isWarning
                    ? "bg-amber-50/70 border-amber-300"
                    : "bg-slate-50/70 border-slate-200"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="font-extrabold text-xs sm:text-sm text-slate-900">
                    {cat}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {status.isExceeded && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full v2-status-late text-[10px] font-extrabold">
                        <AlertTriangle className="w-3 h-3" />
                        Over limit ({status.percent}%)
                      </span>
                    )}
                    {status.isWarning && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full v2-status-soon text-[10px] font-extrabold">
                        <AlertTriangle className="w-3 h-3" />
                        {status.percent}% used
                      </span>
                    )}
                    {!isEditing && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCat(cat);
                          setLimitDraft(limit > 0 ? String(limit) : "");
                        }}
                        className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:border-[#2563EB] text-[#1d5be0] text-[11px] font-bold cursor-pointer"
                      >
                        {limit > 0 ? "Edit limit" : "Set limit"}
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs text-slate-700 font-semibold tabular-nums">
                  <span>This month: {formatMoneyINR(spent)}</span>
                  <span>
                    {limit > 0 ? `Limit: ${formatMoneyINR(limit)}` : "No limit set"}
                  </span>
                </div>

                {limit > 0 && (
                  <div className="w-full h-2.5 rounded-full bg-white border border-slate-300 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.min(100, Math.max(4, status.percent))}%`,
                        backgroundColor: status.isExceeded
                          ? "#DC2626"
                          : status.isWarning
                          ? "#D97706"
                          : "#2563EB",
                      }}
                    />
                  </div>
                )}

                {isEditing && (
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="number"
                      min="0"
                      step="100"
                      value={limitDraft}
                      onChange={(e) => setLimitDraft(e.target.value)}
                      placeholder="Monthly limit (₹, 0 clears)"
                      className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                    />
                    <button
                      type="button"
                      disabled={savingBudget}
                      onClick={() => handleSaveLimit(cat)}
                      className="inline-flex items-center gap-1 min-h-[34px] px-3 rounded-lg bg-[#2563EB] text-white text-xs font-bold cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Save</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingCat(null)}
                      className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
