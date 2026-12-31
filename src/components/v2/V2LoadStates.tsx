"use client";

import React from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";

export function V2SkeletonBlock({
  className = "",
  label = "Loading",
}: {
  className?: string;
  label?: string;
}) {
  return (
    <div
      className={`v2-skeleton rounded-xl ${className}`}
      role="status"
      aria-label={label}
    />
  );
}

export function V2QueueSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-2.5" role="status" aria-label="Loading alerts">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="p-3.5 rounded-xl border border-slate-200 bg-white flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <div className="v2-skeleton w-7 h-7 rounded-full shrink-0" />
            <div className="space-y-2 flex-1 min-w-0">
              <div className="v2-skeleton h-4 w-48 max-w-full rounded-md" />
              <div className="v2-skeleton h-3 w-32 max-w-full rounded-md" />
            </div>
          </div>
          <div className="v2-skeleton h-7 w-20 rounded-lg shrink-0" />
        </div>
      ))}
    </div>
  );
}

export function V2SummaryCardSkeleton() {
  return (
    <div
      className="flex items-center gap-4 my-2"
      role="status"
      aria-label="Loading summary"
    >
      <div className="v2-skeleton w-28 h-28 rounded-full shrink-0" />
      <div className="space-y-2 flex-1 min-w-0">
        <div className="v2-skeleton h-6 w-full rounded-lg" />
        <div className="v2-skeleton h-6 w-full rounded-lg" />
        <div className="v2-skeleton h-6 w-full rounded-lg" />
        <div className="v2-skeleton h-6 w-full rounded-lg" />
      </div>
    </div>
  );
}

export function V2ChartSkeleton() {
  return (
    <div
      className="grid grid-cols-6 gap-2 items-end h-28 pt-2"
      role="status"
      aria-label="Loading chart"
    >
      {[55, 80, 40, 65, 35, 50].map((h, i) => (
        <div key={i} className="flex flex-col items-center justify-end h-full gap-1">
          <div className="w-full max-w-[28px] bg-slate-100 rounded-t-lg h-20 flex items-end overflow-hidden">
            <div className="v2-skeleton w-full rounded-t-lg" style={{ height: `${h}%` }} />
          </div>
          <div className="v2-skeleton h-3 w-7 rounded" />
        </div>
      ))}
    </div>
  );
}

export function V2RecordsSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="p-4 sm:p-5 space-y-3" role="status" aria-label="Loading records">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="p-4 rounded-xl border border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3"
        >
          <div className="space-y-2 flex-1 min-w-[200px]">
            <div className="v2-skeleton h-5 w-24 rounded-md" />
            <div className="v2-skeleton h-4 w-56 max-w-full rounded-md" />
            <div className="v2-skeleton h-3 w-36 max-w-full rounded-md" />
          </div>
          <div className="flex items-center gap-2">
            <div className="v2-skeleton h-7 w-20 rounded-lg" />
            <div className="v2-skeleton h-7 w-24 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function V2ErrorState({
  message = "Could not load your alerts",
  onRetry,
}: {
  message?: string;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="p-5 rounded-xl bg-rose-50 border border-rose-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-rose-950"
    >
      <div className="flex items-center gap-2.5">
        <AlertTriangle className="w-5 h-5 text-rose-700 shrink-0" />
        <div>
          <div className="text-sm font-bold text-rose-950">{message}</div>
          <p className="text-xs text-rose-800 mt-0.5">
            Check your connection and try again. Your saved data is safe.
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700"
      >
        <RefreshCw className="w-4 h-4" />
        <span>Retry</span>
      </button>
    </div>
  );
}
