"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Award, CheckCircle2, ChevronLeft, ChevronRight, Clock } from "lucide-react";
import { computeOnTimeRecord } from "@/lib/v2/phase4-helpers";
import { fetchV2Bootstrap, getV2CacheSnapshot } from "@/lib/v2/client-cache";
import type { V2Payment } from "@/lib/v2/store";

export function OnTimeRecordCard() {
  const cached = getV2CacheSnapshot();
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [allPayments, setAllPayments] = useState<V2Payment[]>(
    () => cached?.payments ?? []
  );
  const [loading, setLoading] = useState(!cached);

  useEffect(() => {
    let alive = true;
    fetchV2Bootstrap(false)
      .then((snap) => {
        if (alive && snap) {
          setAllPayments(snap.payments);
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const summary = useMemo(
    () => computeOnTimeRecord(allPayments, year),
    [allPayments, year]
  );

  return (
    <section
      aria-label="On-time record"
      className="v2-card p-5 border-t-[3px] border-t-emerald-600 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <Award className="w-5 h-5 text-emerald-600" />
            <span>On-time record ({year})</span>
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Every bill paid on or before its due date counts toward your yearly total. One late bill never resets your count.
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setYear((y) => y - 1)}
            aria-label="Previous year"
            className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl border border-slate-300 bg-white hover:bg-blue-50 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-300 text-sm font-extrabold tabular-nums">
            {year}
          </span>
          <button
            type="button"
            onClick={() => setYear((y) => y + 1)}
            aria-label="Next year"
            className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-xl border border-slate-300 bg-white hover:bg-blue-50 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Yearly Count Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
        <div className="p-3.5 rounded-2xl bg-emerald-50 border-[1.5px] border-emerald-200 flex items-center justify-between">
          <div>
            <div className="text-xs font-bold text-emerald-900">
              Paid on time in {year}
            </div>
            <div className="text-xl font-extrabold text-emerald-700 tabular-nums mt-0.5">
              {summary.onTimeCount}
            </div>
          </div>
          <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
        </div>

        <div className="p-3.5 rounded-2xl bg-rose-50 border-[1.5px] border-rose-200 flex items-center justify-between">
          <div>
            <div className="text-xs font-bold text-rose-900">
              Paid late in {year}
            </div>
            <div className="text-xl font-extrabold text-rose-700 tabular-nums mt-0.5">
              {summary.lateCount}
            </div>
          </div>
          <Clock className="w-6 h-6 text-rose-600 shrink-0" />
        </div>

        <div className="p-3.5 rounded-2xl bg-blue-50 border-[1.5px] border-blue-200 flex items-center justify-between">
          <div>
            <div className="text-xs font-bold text-blue-900">
              On-time rate
            </div>
            <div className="text-xl font-extrabold text-slate-900 tabular-nums mt-0.5">
              {summary.totalCount > 0
                ? `${Math.round((summary.onTimeCount / summary.totalCount) * 100)}%`
                : "—"}
            </div>
          </div>
          <span className="text-xs font-bold text-blue-800">
            {summary.totalCount} total
          </span>
        </div>
      </div>

      {/* 12-Month Year Grid */}
      {loading ? (
        <div className="v2-skeleton h-28 rounded-2xl" />
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
          {summary.months.map((m) => {
            const total = m.onTime + m.late;
            const tone =
              total === 0
                ? "bg-slate-50 border-slate-200"
                : m.late === 0
                ? "bg-emerald-50/90 border-emerald-300"
                : m.onTime === 0
                ? "bg-rose-50/90 border-rose-300"
                : "bg-amber-50/90 border-amber-300";

            return (
              <div
                key={m.month}
                className={`p-2.5 rounded-xl border-[1.5px] space-y-1.5 ${tone}`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-slate-900">
                    {m.label}
                  </span>
                  <span className="text-[11px] font-bold text-slate-600 tabular-nums">
                    {total || "—"}
                  </span>
                </div>
                {total === 0 ? (
                  <div className="text-[10px] text-slate-400 font-medium">
                    No records
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-1">
                    {m.onTime > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-extrabold tabular-nums">
                        {m.onTime} on time
                      </span>
                    )}
                    {m.late > 0 && (
                      <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-extrabold tabular-nums">
                        {m.late} late
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
