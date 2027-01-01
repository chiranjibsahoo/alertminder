"use client";

import React, { useEffect, useRef, useState } from "react";
import { Calendar, Check, Sparkles, X } from "lucide-react";
import { parseSmartLine } from "@/lib/v2/smart-add-parser";
import { formatMoneyINR, formatShortDate } from "@/lib/v2/dates";
import type {
  CustomAlertType,
  ReminderCategory,
  ReminderFrequency,
} from "@/lib/types";

const BILL_CATEGORIES: ReminderCategory[] = [
  "Insurance Policy",
  "Credit Card",
  "Electricity/Utility",
  "EMI",
  "Vehicle/PUC",
  "Renewal",
  "Other",
];

const ALERT_TYPES: CustomAlertType[] = [
  "Meeting",
  "Call",
  "Email",
  "Personal Task",
];

export function SmartAddBox({
  onSaved,
  onNotify,
  onQuotaExceeded,
  className = "",
}: {
  onSaved: () => Promise<void> | void;
  onNotify: (msg: string, type?: "success" | "error" | "info") => void;
  onQuotaExceeded: (reason?: string) => void;
  className?: string;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [line, setLine] = useState("");
  const [saving, setSaving] = useState(false);

  // Editable preview fields (populated on parse, freely editable before confirming)
  const [kind, setKind] = useState<"bill" | "alert">("alert");
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<ReminderCategory>("Other");
  const [alertType, setAlertType] = useState<CustomAlertType>("Personal Task");
  const [amount, setAmount] = useState("");
  const [dateYmd, setDateYmd] = useState("");
  const [timeHm, setTimeHm] = useState("09:00");
  const [frequency, setFrequency] = useState<ReminderFrequency>("monthly");
  const [syncGcal, setSyncGcal] = useState(true);
  const [previewOpen, setPreviewOpen] = useState(false);

  // Shortcut: pressing `N` when no field has focus opens and focuses Smart Add
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "n" && e.key !== "N") return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const active = document.activeElement as HTMLElement | null;
      const tag = active?.tagName?.toLowerCase();
      if (
        tag === "input" ||
        tag === "textarea" ||
        tag === "select" ||
        active?.isContentEditable
      ) {
        return;
      }
      e.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleLineChange = (value: string) => {
    setLine(value);
    if (!value.trim()) {
      setPreviewOpen(false);
      return;
    }
    const parsed = parseSmartLine(value);
    setKind(parsed.kind);
    setTitle(parsed.title);
    setCategory(parsed.category);
    setAlertType(parsed.alertType);
    setAmount(parsed.amount !== null ? String(parsed.amount) : "");
    setDateYmd(parsed.dateYmd || "");
    setTimeHm(parsed.timeHm || "09:00");
    setFrequency(parsed.frequency);
    setPreviewOpen(true);
  };

  const resetAll = () => {
    setLine("");
    setPreviewOpen(false);
    setTitle("");
    setAmount("");
    setDateYmd("");
  };

  const handleConfirmSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      onNotify("Please enter a title.", "error");
      return;
    }
    if (!dateYmd) {
      onNotify("Please choose a date before saving.", "error");
      return;
    }

    setSaving(true);
    try {
      if (kind === "bill") {
        const res = await fetch("/api/reminders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: title.trim(),
            category,
            amount: amount ? Number(amount) : null,
            due_date: dateYmd,
            frequency,
            reminder_enabled: true,
            reminder_days_before: 7,
            notify_email: true,
            notify_push: true,
            sync_google_calendar: syncGcal,
          }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          if (res.status === 402 || err.quota_exceeded) {
            onQuotaExceeded(err.error);
            return;
          }
          onNotify(err.error || "Could not save bill.", "error");
          return;
        }
        onNotify(`Saved bill "${title.trim()}" for ${formatShortDate(dateYmd)}.`);
      } else {
        const localIso = new Date(`${dateYmd}T${timeHm || "09:00"}`).toISOString();
        const res = await fetch("/api/custom-alerts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: title.trim(),
            alert_type: alertType,
            alert_at: localIso,
            notify_email: true,
            notify_push: true,
            sync_google_calendar: syncGcal,
          }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          if (res.status === 402 || err.quota_exceeded) {
            onQuotaExceeded(err.error);
            return;
          }
          onNotify(err.error || "Could not save alert.", "error");
          return;
        }
        onNotify(`Saved alert "${title.trim()}" for ${formatShortDate(dateYmd)}.`);
      }

      resetAll();
      await onSaved();
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      aria-label="Quick add in one line"
      className={`v2-card p-4 sm:p-5 border-t-[4px] border-t-violet-600 ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white flex items-center justify-center shadow-xs">
            <Sparkles className="w-4 h-4" />
          </span>
          <h2 className="text-sm font-extrabold text-slate-900">
            Type it in one line
          </h2>
        </div>
        <span className="text-xs text-slate-500">
          Press{" "}
          <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-300 font-mono text-[11px] font-bold text-slate-800">
            N
          </kbd>{" "}
          anywhere to type
        </span>
      </div>

      <div className="relative">
        <input
          ref={inputRef}
          type="text"
          value={line}
          onChange={(e) => handleLineChange(e.target.value)}
          placeholder='Try "Electricity 2340 on 5 Jan", "Call client Friday 3pm", or "LIC premium 24,800 28/1 yearly"'
          aria-label="Type a bill or alert in one line"
          className="w-full min-h-[46px] pl-4 pr-10 py-2.5 rounded-xl text-sm font-medium"
        />
        {line && (
          <button
            type="button"
            onClick={resetAll}
            aria-label="Clear line"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Editable Confirmation Preview (only saves after user confirms) */}
      {previewOpen && (
        <form
          onSubmit={handleConfirmSave}
          className="mt-3 p-4 rounded-2xl bg-gradient-to-br from-blue-50/60 via-white to-indigo-50/40 border border-blue-200 space-y-3 text-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-blue-100">
            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wide text-blue-800">
                Preview — edit before saving
              </span>
              {amount && kind === "bill" && (
                <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-900 text-xs font-bold tabular-nums">
                  {formatMoneyINR(amount)}
                </span>
              )}
              {dateYmd && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold">
                  {formatShortDate(dateYmd)}
                </span>
              )}
            </div>

            <div className="inline-flex rounded-xl border border-slate-300 bg-white p-0.5 text-xs font-bold">
              <button
                type="button"
                onClick={() => setKind("bill")}
                className={`px-3 py-1 rounded-lg cursor-pointer transition ${
                  kind === "bill"
                    ? "bg-[#2563EB] text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Bill / Record
              </button>
              <button
                type="button"
                onClick={() => setKind("alert")}
                className={`px-3 py-1 rounded-lg cursor-pointer transition ${
                  kind === "alert"
                    ? "bg-[#2563EB] text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Quick Alert
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 text-xs">
            <div className="sm:col-span-4">
              <label className="block font-bold text-slate-700 mb-1">Title *</label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-xl"
              />
            </div>

            {kind === "bill" ? (
              <>
                <div className="sm:col-span-3">
                  <label className="block font-bold text-slate-700 mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ReminderCategory)}
                    className="w-full px-2.5 py-2 rounded-xl"
                  >
                    {BILL_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Amount (₹)</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="Optional"
                    className="w-full px-2.5 py-2 rounded-xl"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block font-bold text-slate-700 mb-1">
                    Due Date *
                    {!dateYmd && (
                      <span className="ml-1.5 text-amber-700 font-extrabold">
                        (Choose a date)
                      </span>
                    )}
                  </label>
                  <input
                    type="date"
                    value={dateYmd}
                    onChange={(e) => setDateYmd(e.target.value)}
                    required
                    className={`w-full px-2.5 py-2 rounded-xl ${
                      !dateYmd ? "border-amber-400" : ""
                    }`}
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="block font-bold text-slate-700 mb-1">Repeat</label>
                  <select
                    value={frequency}
                    onChange={(e) => setFrequency(e.target.value as ReminderFrequency)}
                    className="w-full px-2.5 py-2 rounded-xl"
                  >
                    <option value="one_time">One-time</option>
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                    <option value="quarterly">Quarterly</option>
                    <option value="half_yearly">Half-yearly</option>
                    <option value="yearly">Yearly</option>
                  </select>
                </div>
              </>
            ) : (
              <>
                <div className="sm:col-span-3">
                  <label className="block font-bold text-slate-700 mb-1">Type</label>
                  <select
                    value={alertType}
                    onChange={(e) => setAlertType(e.target.value as CustomAlertType)}
                    className="w-full px-2.5 py-2 rounded-xl"
                  >
                    {ALERT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <label className="block font-bold text-slate-700 mb-1">
                    Date *
                    {!dateYmd && (
                      <span className="ml-1.5 text-amber-700 font-extrabold">
                        (Choose a date)
                      </span>
                    )}
                  </label>
                  <input
                    type="date"
                    value={dateYmd}
                    onChange={(e) => setDateYmd(e.target.value)}
                    required
                    className={`w-full px-2.5 py-2 rounded-xl ${
                      !dateYmd ? "border-amber-400" : ""
                    }`}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Time</label>
                  <input
                    type="time"
                    value={timeHm}
                    onChange={(e) => setTimeHm(e.target.value)}
                    required
                    className="w-full px-2.5 py-2 rounded-xl"
                  />
                </div>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-800 cursor-pointer">
              <input
                type="checkbox"
                checked={syncGcal}
                onChange={(e) => setSyncGcal(e.target.checked)}
                className="accent-emerald-600"
              />
              <Calendar className="w-3.5 h-3.5" />
              <span>Sync to Google Calendar</span>
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={resetAll}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || !dateYmd}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-1.5 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#4F46E5] hover:from-blue-700 hover:to-indigo-700 disabled:opacity-50 text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>{saving ? "Saving..." : "Confirm & Save"}</span>
              </button>
            </div>
          </div>
        </form>
      )}
    </section>
  );
}
