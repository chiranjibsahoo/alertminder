"use client";

import React from "react";
import { RotateCcw, X } from "lucide-react";

export function V2UndoToast({
  title,
  kind,
  onUndo,
  onDismiss,
  onPauseChange,
}: {
  title: string;
  kind: "bill" | "custom";
  onUndo: () => void;
  onDismiss: () => void;
  onPauseChange: (paused: boolean) => void;
}) {
  const actionLabel = kind === "bill" ? "Marked paid" : "Marked done";

  return (
    <div
      role="status"
      aria-live="polite"
      onMouseEnter={() => onPauseChange(true)}
      onMouseLeave={() => onPauseChange(false)}
      onFocus={() => onPauseChange(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          onPauseChange(false);
        }
      }}
      className="fixed bottom-20 md:bottom-6 left-4 right-4 sm:left-auto sm:right-6 sm:w-[390px] z-[90] bg-[#10233f] text-white border border-white/15 rounded-2xl px-4 py-3 shadow-xl flex items-center justify-between gap-3"
    >
      <div className="min-w-0">
        <div className="text-xs font-semibold text-blue-200">{actionLabel}</div>
        <div className="text-sm font-bold truncate">{title}</div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onUndo}
          className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl bg-[#1d5be0] hover:bg-[#2a6af0] text-white text-sm font-bold cursor-pointer transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <RotateCcw className="w-4 h-4" />
          <span>Undo</span>
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
