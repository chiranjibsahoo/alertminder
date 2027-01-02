"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CalendarCheck2, CheckCircle2, Clock, X } from "lucide-react";
import { formatMoneyINR } from "@/lib/v2/dates";
import { fetchV2Bootstrap, getV2CacheSnapshot } from "@/lib/v2/client-cache";
import type { Reminder } from "@/lib/types";
import type { V2Payment } from "@/lib/v2/store";

const DISMISS_STORAGE_KEY = "am_v2_dismissed_review_month";

export function MonthlyReviewCard({
  reminders,
  dismissedMonthFromServer,
  onDismissMonth,
  className = "",
}: {
  reminders: Reminder[];
  dismissedMonthFromServer: string | null;
  onDismissMonth: (monthKey: string) => void;
  className?: string;
}) {
  const { currentMonthKey, prevMonthKey, prevMonthLabel, currentMonthLabel } =
    useMemo(() => {
      const now = new Date();
      const curKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
      const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const pKey = `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, "0")}`;
      return {
        currentMonthKey: curKey,
        prevMonthKey: pKey,
        prevMonthLabel: prev.toLocaleDateString("en-IN", {
          month: "long",
          year: "numeric",
        }),
        currentMonthLabel: now.toLocaleDateString("en-IN", {
          month: "long",
          year: "numeric",
        }),
      };
    }, []);

  const cached = getV2CacheSnapshot();
  const [dismissedLocal, setDismissedLocal] = useState<string | null>(null);
  const [prevPayments, setPrevPayments] = useState<V2Payment[]>(() =>
    cached ? cached.payments.filter((p) => p.billing_month === prevMonthKey) : []
  );
  const [loaded, setLoaded] = useState(Boolean(cached));

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(DISMISS_STORAGE_KEY);
      if (saved) Promise.resolve().then(() => setDismissedLocal(saved));
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    let alive = true;
    fetchV2Bootstrap(false)
      .then((snap) => {
        if (alive && snap) {
          setPrevPayments(
            snap.payments.filter((p) => p.billing_month === prevMonthKey)
          );
        }
      })
      .finally(() => {
        if (alive) setLoaded(true);
      });
    return () => {
      alive = false;
    };
  }, [prevMonthKey]);

  const isDismissed =
    dismissedMonthFromServer === currentMonthKey ||
    dismissedLocal === currentMonthKey;

  const stats = useMemo(() => {
    let onTime = 0;
    let late = 0;
    let paidTotal = 0;
    for (const p of prevPayments) {
      paidTotal += Number(p.amount || 0);
      if (p.paid_at.slice(0, 10) <= p.due_date) onTime += 1;
      else late += 1;
    }
    const upcomingThisMonth = reminders.filter(
      (r) => r.status === "active" && r.due_date.startsWith(currentMonthKey)
    );
    const upcomingAmount = upcomingThisMonth.reduce(
      (s, r) => s + Number(r.amount || 0),
      0
    );
    return {
      onTime,
      late,
      paidTotal,
      upcomingCount: upcomingThisMonth.length,
      upcomingAmount,
    };
  }, [prevPayments, reminders, currentMonthKey]);

  if (isDismissed || !loaded) return null;

  const handleDismiss = () => {
    setDismissedLocal(currentMonthKey);
    try {
      window.localStorage.setItem(DISMISS_STORAGE_KEY, currentMonthKey);
    } catch {
      // ignore
    }
    onDismissMonth(currentMonthKey);
  };

  return (
    <section
      aria-label="Monthly review"
      className={`v2-card p-4 sm:p-5 border-t-[3px] border-t-indigo-600 space-y-3 ${className}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 flex items-center justify-center shrink-0">
            <CalendarCheck2 className="w-4 h-4" />
          </span>
          <div>
            <h2 className="text-sm font-extrabold text-[#10233f]">
              Monthly review
            </h2>
            <p className="text-xs text-[#4a5d7a]">
              {prevMonthLabel} recap &amp; what is coming in {currentMonthLabel}.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss monthly review for this month"
          className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-sm">
        <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200">
          <div className="text-xs font-bold text-emerald-800 flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Paid on time ({prevMonthLabel.split(" ")[0]})</span>
          </div>
          <div className="text-base font-extrabold text-slate-900 tabular-nums mt-0.5">
            {stats.onTime} bill{stats.onTime === 1 ? "" : "s"}
            {stats.paidTotal > 0 ? ` • ${formatMoneyINR(stats.paidTotal)}` : ""}
          </div>
        </div>

        <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200">
          <div className="text-xs font-bold text-rose-800 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" />
            <span>Paid late ({prevMonthLabel.split(" ")[0]})</span>
          </div>
          <div className="text-base font-extrabold text-slate-900 tabular-nums mt-0.5">
            {stats.late} bill{stats.late === 1 ? "" : "s"}
          </div>
        </div>

        <div className="p-3 rounded-2xl bg-blue-50 border border-blue-200">
          <div className="text-xs font-bold text-blue-900">
            Coming in {currentMonthLabel.split(" ")[0]}
          </div>
          <div className="text-base font-extrabold text-slate-900 tabular-nums mt-0.5">
            {stats.upcomingCount} bill{stats.upcomingCount === 1 ? "" : "s"} &middot;{" "}
            {formatMoneyINR(stats.upcomingAmount)}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-[#4a5d7a]">
          Payment history reflects bills marked paid in V2.
        </span>
        <Link
          href="/money"
          className="font-extrabold text-[#1d5be0] hover:underline shrink-0"
        >
          Open Money View &rarr;
        </Link>
      </div>
    </section>
  );
}
