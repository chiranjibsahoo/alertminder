"use client";

import React, { useMemo, useState } from "react";
import { AlarmClock, AlertTriangle } from "lucide-react";
import { V2Modal } from "@/components/v2/V2Modal";
import { formatShortDate, getDefaultLocalDateTimeInput } from "@/lib/v2/dates";

export function SnoozeModalV2({
  itemTitle,
  dueDateYmd,
  onConfirm,
  onClose,
}: {
  itemTitle: string;
  dueDateYmd?: string | null;
  onConfirm: (snoozeUntilIso: string) => Promise<void> | void;
  onClose: () => void;
}) {
  const [customValue, setCustomValue] = useState(() =>
    getDefaultLocalDateTimeInput(3600 * 1000)
  );
  const [saving, setSaving] = useState(false);

  const oneHourIso = useMemo(
    () => new Date(Date.now() + 3600 * 1000).toISOString(),
    []
  );

  const tomorrow9amIso = useMemo(() => {
    const now = new Date();
    const tmrw = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + 1,
      9,
      0,
      0
    );
    return tmrw.toISOString();
  }, []);

  const isPastDue = (isoOrLocal: string): boolean => {
    if (!dueDateYmd) return false;
    const [y, m, d] = dueDateYmd.split("-").map(Number);
    if (!y || !m || !d) return false;
    const dueEnd = new Date(y, m - 1, d, 23, 59, 59).getTime();
    const chosen = new Date(isoOrLocal).getTime();
    return Number.isFinite(chosen) && chosen > dueEnd;
  };

  const customPastDue = isPastDue(customValue);
  const tomorrowPastDue = isPastDue(tomorrow9amIso);

  const submitIso = async (iso: string) => {
    setSaving(true);
    try {
      await onConfirm(iso);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <V2Modal
      open
      onClose={onClose}
      ariaLabel={`Snooze ${itemTitle}`}
      panelClassName="bg-white border border-slate-300 rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-4 my-auto"
    >
      <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-200">
        <div>
          <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-1.5">
            <AlarmClock className="w-5 h-5 text-[#2563EB]" />
            <span>Snooze alert</span>
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">{itemTitle}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 text-xl cursor-pointer"
        >
          &times;
        </button>
      </div>

      <div className="space-y-2.5">
        <button
          type="button"
          disabled={saving}
          onClick={() => submitIso(oneHourIso)}
          className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50 hover:bg-blue-50 hover:border-[#2563EB] text-left flex items-center justify-between text-sm font-bold text-slate-900 cursor-pointer"
        >
          <span>1 hour</span>
          <span className="text-xs font-semibold text-slate-500">Quick snooze</span>
        </button>

        <button
          type="button"
          disabled={saving}
          onClick={() => submitIso(tomorrow9amIso)}
          className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50 hover:bg-blue-50 hover:border-[#2563EB] text-left flex items-center justify-between text-sm font-bold text-slate-900 cursor-pointer"
        >
          <span>Tomorrow at 9:00 am</span>
          {tomorrowPastDue && (
            <span className="text-[11px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full">
              Past due date
            </span>
          )}
        </button>

        <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5">
          <label className="block text-xs font-bold text-slate-700">
            Or choose date &amp; time
          </label>
          <input
            type="datetime-local"
            value={customValue}
            onChange={(e) => setCustomValue(e.target.value)}
            className="w-full px-3 py-2 rounded-xl text-sm"
          />

          {customPastDue && dueDateYmd && (
            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs font-semibold flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span>
                This snooze goes past the due date ({formatShortDate(dueDateYmd)}
                ). Your due date will not be changed.
              </span>
            </div>
          )}

          <button
            type="button"
            disabled={saving || !customValue}
            onClick={() => submitIso(new Date(customValue).toISOString())}
            className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#4F46E5] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            Snooze until chosen time
          </button>
        </div>

        <p className="text-[11px] text-slate-500 leading-relaxed">
          Snooze hides this alert in V2 without changing its due date. Already
          scheduled reminders continue unless V2 repeat reminders are enabled.
        </p>
      </div>
    </V2Modal>
  );
}
