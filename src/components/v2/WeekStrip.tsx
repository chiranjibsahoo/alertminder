"use client";

import React, { useMemo } from "react";
import { CalendarDays, X } from "lucide-react";
import { formatMoneyINR, formatShortDate, toLocalYmd } from "@/lib/v2/dates";
import type { CustomAlert, Reminder } from "@/lib/types";

export interface WeekStripDay {
  ymd: string;
  weekday: string;
  shortLabel: string;
  fullLabel: string;
  isToday: boolean;
  count: number;
  amount: number;
}

function formatStripAmount(amount: number): string {
  if (amount <= 0) return "—";
  if (amount >= 100000) {
    return `₹${(amount / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  }
  return formatMoneyINR(amount);
}

export function buildSevenDayBuckets(
  reminders: Reminder[],
  alerts: CustomAlert[],
  now: Date = new Date()
): { days: WeekStripDay[]; totalAmount: number } {
  const days: WeekStripDay[] = [];
  let totalAmount = 0;

  for (let offset = 0; offset < 7; offset++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    const ymd = toLocalYmd(d);
    const weekday = d.toLocaleDateString("en-IN", { weekday: "short" });
    const shortLabel = formatShortDate(d, now);
    const fullLabel = formatShortDate(d, now);

    const dayBills = reminders.filter(
      (r) => r.status === "active" && r.due_date === ymd
    );
    const dayAlerts = alerts.filter(
      (a) => a.status === "pending" && toLocalYmd(a.alert_at) === ymd
    );

    const amount = dayBills.reduce((sum, r) => sum + Number(r.amount || 0), 0);
    totalAmount += amount;

    days.push({
      ymd,
      weekday,
      shortLabel,
      fullLabel,
      isToday: offset === 0,
      count: dayBills.length + dayAlerts.length,
      amount,
    });
  }

  return { days, totalAmount };
}

export function WeekStrip({
  reminders,
  alerts,
  selectedDayYmd,
  onSelectDay,
  className = "",
}: {
  reminders: Reminder[];
  alerts: CustomAlert[];
  selectedDayYmd: string | null;
  onSelectDay: (ymd: string | null) => void;
  className?: string;
}) {
  const { days, totalAmount } = useMemo(
    () => buildSevenDayBuckets(reminders, alerts),
    [reminders, alerts]
  );

  return (
    <section
      aria-label="Next 7 days schedule"
      className={`v2-card p-4 sm:p-5 border-t-[4px] border-t-cyan-600 ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-cyan-600 to-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <CalendarDays className="w-4 h-4" aria-hidden="true" />
          </span>
          <h2 className="text-sm font-extrabold text-[#10233f]">
            Next 7 days
          </h2>
          <span className="px-2.5 py-0.5 rounded-full bg-cyan-50 border border-cyan-600/50 text-xs font-extrabold text-cyan-950 tabular-nums">
            {formatMoneyINR(totalAmount)}
          </span>
        </div>

        {selectedDayYmd && (
          <button
            type="button"
            onClick={() => onSelectDay(null)}
            className="inline-flex items-center gap-1 min-h-[36px] px-3 py-1 rounded-xl bg-[#f4f8fd] hover:bg-slate-200/70 border border-[#d5deea] text-xs font-bold text-[#10233f] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d5be0]"
          >
            <X className="w-3.5 h-3.5" />
            <span>Clear filter</span>
          </button>
        )}
      </div>

      <div className="overflow-x-auto pb-1 -mx-1 px-1">
        <div className="grid grid-cols-7 gap-2 min-w-[610px] sm:min-w-0">
          {days.map((day) => {
            const isSelected = selectedDayYmd === day.ymd;
            const hasActivity = day.count > 0 || day.amount > 0;
            const fullAmountText =
              day.amount > 0 ? formatMoneyINR(day.amount) : "nothing due";
            const srLabel = `${day.isToday ? "Today, " : ""}${day.weekday} ${
              day.fullLabel
            }: ${day.count} ${
              day.count === 1 ? "alert" : "alerts"
            }, ${fullAmountText}`;

            return (
              <button
                key={day.ymd}
                type="button"
                aria-pressed={isSelected}
                aria-label={srLabel}
                title={srLabel}
                onClick={() => onSelectDay(isSelected ? null : day.ymd)}
                className={`flex flex-col items-start justify-between text-left min-h-[88px] p-2.5 rounded-2xl border transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d5be0] ${
                  isSelected
                    ? "bg-[#1d5be0] border-[#1d5be0] text-white shadow-xs"
                    : hasActivity
                    ? "bg-white border-[#d5deea] hover:border-[#1d5be0] text-[#10233f]"
                    : "bg-[#f4f8fd] border-[#e6edf6] hover:border-[#d5deea] text-[#4a5d7a]"
                }`}
              >
                <div className="w-full flex items-center justify-between gap-1">
                  <span
                    className={`text-xs font-bold ${
                      isSelected ? "text-blue-100" : "text-[#4a5d7a]"
                    }`}
                  >
                    {day.isToday ? "Today" : day.weekday}
                  </span>
                  {day.count > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
                        isSelected
                          ? "bg-white/20 text-white"
                          : "bg-[#f4f8fd] text-[#1d5be0] border border-[#d5deea]"
                      }`}
                    >
                      {day.count}
                    </span>
                  )}
                </div>

                <div
                  className={`text-xs font-extrabold whitespace-nowrap mt-1 ${
                    isSelected ? "text-white" : "text-[#10233f]"
                  }`}
                >
                  {day.shortLabel}
                </div>

                <div
                  className={`text-xs font-extrabold tabular-nums whitespace-nowrap mt-1.5 ${
                    isSelected
                      ? "text-white"
                      : day.amount > 0
                      ? "text-[#1d5be0]"
                      : "text-[#4a5d7a]"
                  }`}
                >
                  {formatStripAmount(day.amount)}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
