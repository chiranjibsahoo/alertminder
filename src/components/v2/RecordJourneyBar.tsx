"use client";

import React, { useMemo } from "react";
import { Flag, Milestone } from "lucide-react";
import { computeJourneyProgress } from "@/lib/v2/phase4-helpers";
import { formatMoneyINR, formatShortDate, toLocalYmd } from "@/lib/v2/dates";
import type { Reminder } from "@/lib/types";

export function RecordJourneyBar({ record }: { record: Reminder }) {
  const todayYmd = useMemo(() => toLocalYmd(new Date()), []);
  const journey = useMemo(
    () =>
      computeJourneyProgress({
        startDate: record.start_date,
        maturityDate: record.maturity_date,
        todayYmd,
        category: record.category,
        frequency: record.frequency,
        amount: record.amount ? Number(record.amount) : null,
      }),
    [record, todayYmd]
  );

  if (!journey) {
    return (
      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 flex items-center gap-2">
        <Milestone className="w-4 h-4 text-slate-400 shrink-0" />
        <span>
          Add both a <strong>Start date</strong> and{" "}
          <strong>Maturity / Expiry date</strong> to view the loan or policy journey timeline.
        </span>
      </div>
    );
  }

  return (
    <div className="p-4 rounded-xl bg-gradient-to-br from-blue-50/70 via-white to-indigo-50/60 border-[1.5px] border-blue-200 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="font-extrabold text-slate-900 flex items-center gap-1.5">
          <Milestone className="w-4 h-4 text-[#2563EB]" />
          <span>Loan &amp; Policy Journey</span>
        </div>
        <span className="px-2.5 py-0.5 rounded-full bg-blue-100 text-[#1d5be0] font-extrabold tabular-nums">
          {journey.percentElapsed}% complete
        </span>
      </div>

      {/* Visual timeline from start date to maturity date with Today marker */}
      <div className="space-y-1.5">
        <div className="relative h-3 rounded-full bg-slate-200 border border-slate-300 overflow-visible">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#2563EB] to-[#4F46E5]"
            style={{ width: `${journey.percentElapsed}%` }}
          />
          <div
            className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-white border-2 border-[#2563EB] shadow-sm"
            style={{ left: `${journey.percentElapsed}%` }}
            title={`Today (${formatShortDate(todayYmd)})`}
            aria-label={`Today is ${journey.percentElapsed}% along the journey`}
          />
        </div>

        <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
          <span>Start: {formatShortDate(journey.startDate)}</span>
          <span className="text-[#1d5be0]">
            Today ({journey.daysRemaining}d left)
          </span>
          <span className="inline-flex items-center gap-1">
            <Flag className="w-3 h-3 text-indigo-600" />
            {formatShortDate(journey.maturityDate)}
          </span>
        </div>
      </div>

      {/* EMI Remaining Installments & Strictly Labeled Estimate (never invents principal balance) */}
      {journey.remainingInstallments !== null && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-blue-200/80">
          <div className="p-2.5 rounded-xl bg-white border border-slate-200">
            <div className="text-[10px] font-bold uppercase text-slate-500">
              Remaining EMIs
            </div>
            <div className="text-sm font-extrabold text-slate-900 tabular-nums mt-0.5">
              {journey.remainingInstallments} installment
              {journey.remainingInstallments === 1 ? "" : "s"}
            </div>
          </div>

          {journey.estimatedRemainingPayable !== null && (
            <div className="p-2.5 rounded-xl bg-white border border-slate-200">
              <div className="text-[10px] font-bold uppercase text-slate-500 flex items-center justify-between gap-1">
                <span>Remaining scheduled payments</span>
                <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-900 text-[9px] font-extrabold">
                  Estimate
                </span>
              </div>
              <div className="text-sm font-extrabold text-slate-900 tabular-nums mt-0.5">
                {formatMoneyINR(journey.estimatedRemainingPayable)}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
