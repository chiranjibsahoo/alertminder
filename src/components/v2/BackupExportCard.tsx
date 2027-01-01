"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  Download,
  FileJson,
  FileSpreadsheet,
  Printer,
  Upload,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { maskAccountNumber } from "@/lib/v2/xlsx-export";
import { formatMoneyINR, formatShortDate } from "@/lib/v2/dates";
import type { Reminder } from "@/lib/types";

interface RestorePreview {
  rawJson: unknown;
  fileName: string;
  toAddRecords: {
    title: string;
    category: string;
    due_date: string;
    amount: number | null;
  }[];
  toAddAlerts: {
    title: string;
    alert_type: string;
    alert_at: string;
  }[];
  skippedRecords: number;
  skippedAlerts: number;
}

export function BackupExportCard() {
  const { notify } = useAuth();
  const [printMonth, setPrintMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });
  const [restorePreview, setRestorePreview] = useState<RestorePreview | null>(
    null
  );
  const [restoring, setRestoring] = useState(false);

  const handlePrintMonthlySummary = async () => {
    const res = await fetch("/api/reminders", { cache: "no-store" });
    if (!res.ok) {
      notify("Could not load records for printable summary.", "error");
      return;
    }
    const data = await res.json();
    const all: Reminder[] = data.reminders || [];
    const monthBills = all.filter(
      (r) => r.status === "active" && r.due_date.startsWith(printMonth)
    );
    const total = monthBills.reduce((s, r) => s + Number(r.amount || 0), 0);
    const [y, m] = printMonth.split("-").map(Number);
    const heading = new Date(y, (m || 1) - 1, 1).toLocaleDateString("en-IN", {
      month: "long",
      year: "numeric",
    });

    const printWin = window.open("", "_blank", "width=880,height=700");
    if (!printWin) {
      notify("Please allow pop-ups to open the printable summary.", "error");
      return;
    }
    const rowsHtml =
      monthBills.length === 0
        ? `<tr><td colspan="5" style="padding:16px;text-align:center;color:#64748b;">No active bills due in ${heading}.</td></tr>`
        : monthBills
            .map(
              (r) => `<tr>
                <td style="padding:10px;border:1px solid #cbd5e1;">${r.title.replace(/</g, "&lt;")}</td>
                <td style="padding:10px;border:1px solid #cbd5e1;">${r.category.replace(/</g, "&lt;")}</td>
                <td style="padding:10px;border:1px solid #cbd5e1;font-family:monospace;">${maskAccountNumber(r.policy_number)}</td>
                <td style="padding:10px;border:1px solid #cbd5e1;">${formatShortDate(r.due_date)}</td>
                <td style="padding:10px;border:1px solid #cbd5e1;text-align:right;font-weight:700;">${r.amount ? formatMoneyINR(r.amount) : "—"}</td>
              </tr>`
            )
            .join("");

    printWin.document.write(`<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>AlertMinder Monthly Summary — ${heading}</title>
    <style>
      body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; padding: 28px; }
      h1 { margin: 0 0 4px; font-size: 22px; }
      p { margin: 0 0 18px; color: #475569; font-size: 13px; }
      table { width: 100%; border-collapse: collapse; font-size: 13px; }
      th { background: #eff6ff; text-align: left; padding: 10px; border: 1px solid #94a3b8; }
      .total { margin-top: 16px; font-size: 15px; font-weight: 800; text-align: right; }
      .note { margin-top: 18px; font-size: 11px; color: #64748b; }
    </style>
  </head>
  <body>
    <h1>AlertMinder — Monthly Bill Summary (${heading})</h1>
    <p>Account and policy numbers are masked for privacy.</p>
    <table>
      <thead>
        <tr>
          <th>Bill / Policy</th>
          <th>Category</th>
          <th>Masked Account / Policy No.</th>
          <th>Due Date</th>
          <th style="text-align:right;">Amount Due</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
    <div class="total">Total Due (${heading}): ${formatMoneyINR(total)}</div>
    <div class="note">Printed from AlertMinder V2 on ${new Date().toLocaleDateString("en-IN")}.</div>
    <script>window.onload = function(){ window.print(); };</script>
  </body>
</html>`);
    printWin.document.close();
  };

  const handleSelectRestoreFile = async (file: File | null) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await fetch("/api/v2/backup?mode=preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || "Invalid backup file.", "error");
        return;
      }
      setRestorePreview({
        rawJson: parsed,
        fileName: file.name,
        toAddRecords: data.toAddRecords || [],
        toAddAlerts: data.toAddAlerts || [],
        skippedRecords: data.skippedRecords || 0,
        skippedAlerts: data.skippedAlerts || 0,
      });
    } catch {
      notify("Could not read JSON backup file.", "error");
    }
  };

  const handleConfirmRestore = async () => {
    if (!restorePreview) return;
    setRestoring(true);
    try {
      const res = await fetch("/api/v2/backup?mode=restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(restorePreview.rawJson),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || "Restore failed.", "error");
        return;
      }
      notify(
        `Restored ${data.addedRecords} record(s) and ${data.addedAlerts} alert(s). Existing items were kept untouched.`
      );
      setRestorePreview(null);
    } finally {
      setRestoring(false);
    }
  };

  return (
    <section className="v2-card rounded-[20px] p-5 space-y-4 border-t-[3px] border-t-indigo-600">
      <div>
        <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
          <Download className="w-5 h-5 text-[#2563EB]" />
          <span>Backup &amp; Export</span>
        </h2>
        <p className="text-sm text-slate-600 mt-0.5">
          Download your own records and alerts as a spreadsheet or JSON backup, print a privacy-masked monthly sheet, or restore missing items safely.
        </p>
      </div>

      {/* Download Buttons */}
      <div className="flex flex-wrap items-center gap-2.5">
        <a
          href="/api/v2/backup?format=xlsx"
          download
          className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-sm font-bold shadow-xs"
        >
          <FileSpreadsheet className="w-4 h-4" />
          <span>Download .xlsx</span>
        </a>

        <a
          href="/api/v2/backup?format=json"
          download
          className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#4F46E5] hover:from-blue-700 hover:to-indigo-700 text-white text-sm font-bold shadow-xs"
        >
          <FileJson className="w-4 h-4" />
          <span>Download .json Backup</span>
        </a>

        <label className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-blue-50 text-slate-800 text-sm font-bold cursor-pointer">
          <Upload className="w-4 h-4 text-[#2563EB]" />
          <span>Restore from .json</span>
          <input
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0] || null;
              e.target.value = "";
              void handleSelectRestoreFile(f);
            }}
          />
        </label>
      </div>

      {/* Printable Monthly Summary */}
      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="text-xs font-extrabold text-slate-900">
            Printable Monthly Summary (Masked Numbers)
          </div>
          <div className="text-xs text-slate-600">
            Card and policy numbers are automatically masked (•••• 4821).
          </div>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="month"
            value={printMonth}
            onChange={(e) => setPrintMonth(e.target.value)}
            aria-label="Choose month for printable summary"
            className="min-h-[40px] px-2.5 py-1.5 rounded-xl text-xs font-bold"
          />
          <button
            type="button"
            onClick={handlePrintMonthlySummary}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Print Summary</span>
          </button>
        </div>
      </div>

      {/* Additive Restore Preview */}
      {restorePreview && (
        <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200 space-y-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <div className="font-extrabold text-blue-950 text-sm">
              Restore Preview: {restorePreview.fileName}
            </div>
            <button
              type="button"
              onClick={() => setRestorePreview(null)}
              className="text-slate-600 hover:text-slate-900 font-bold cursor-pointer"
            >
              Cancel
            </button>
          </div>
          <p className="text-blue-900">
            Restoring adds missing items only and{" "}
            <strong>never overwrites or deletes</strong> your existing records.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <div className="p-2.5 rounded-xl bg-white border border-blue-200">
              <div className="text-slate-500 font-semibold">Records to add</div>
              <strong className="text-base text-emerald-700">
                +{restorePreview.toAddRecords.length}
              </strong>
              <span className="ml-1.5 text-slate-500">
                ({restorePreview.skippedRecords} already present)
              </span>
            </div>
            <div className="p-2.5 rounded-xl bg-white border border-blue-200">
              <div className="text-slate-500 font-semibold">Alerts to add</div>
              <strong className="text-base text-emerald-700">
                +{restorePreview.toAddAlerts.length}
              </strong>
              <span className="ml-1.5 text-slate-500">
                ({restorePreview.skippedAlerts} already present)
              </span>
            </div>
          </div>

          {restorePreview.toAddRecords.length > 0 && (
            <ul className="space-y-1 max-h-32 overflow-y-auto bg-white p-2.5 rounded-xl border border-blue-100">
              {restorePreview.toAddRecords.map((r, i) => (
                <li key={i} className="flex justify-between gap-2">
                  <span className="font-bold text-slate-800 truncate">
                    {r.title}
                  </span>
                  <span className="text-slate-500 whitespace-nowrap">
                    {formatShortDate(r.due_date)}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              disabled={
                restoring ||
                (restorePreview.toAddRecords.length === 0 &&
                  restorePreview.toAddAlerts.length === 0)
              }
              onClick={handleConfirmRestore}
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {restoring ? "Restoring..." : "Confirm & Add Missing Items"}
              </span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
