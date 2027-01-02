"use client";

import React, { useEffect, useMemo, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  CheckCircle2,
  ExternalLink,
  QrCode,
  ShieldCheck,
  Smartphone,
  Trash2,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { buildUpiPayUri, isValidUpiId } from "@/lib/v2/phase4-helpers";
import { formatMoneyINR } from "@/lib/v2/dates";
import type { Reminder } from "@/lib/types";
import type { V2UpiLink } from "@/lib/v2/store";

export function RecordUpiPayPanel({
  record,
  onConfirmPaid,
}: {
  record: Reminder;
  onConfirmPaid: () => void;
}) {
  const { notify } = useAuth();
  const [savedLink, setSavedLink] = useState<V2UpiLink | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [upiId, setUpiId] = useState("");
  const [payeeName, setPayeeName] = useState("");
  const [saving, setSaving] = useState(false);

  // Payment preview + explicit post-payment confirmation ("Did the payment go through?")
  const [showPayPreview, setShowPayPreview] = useState(false);
  const [awaitingConfirmation, setAwaitingConfirmation] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch("/api/v2/upi", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!alive) return;
        const found = (data?.upiLinks || []).find(
          (u: V2UpiLink) => u.reminder_id === record.id
        );
        if (found) {
          setSavedLink(found);
          setUpiId(found.upi_id);
          setPayeeName(found.payee_name);
        } else {
          setPayeeName(record.title);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [record.id, record.title]);

  const upiUri = useMemo(() => {
    if (!savedLink) return "";
    return buildUpiPayUri({
      upiId: savedLink.upi_id,
      payeeName: savedLink.payee_name,
      amount: record.amount ? Number(record.amount) : null,
      note: record.title,
    });
  }, [savedLink, record.amount, record.title]);

  const handleSaveUpi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidUpiId(upiId)) {
      notify("Enter a valid UPI ID (e.g. biller@okaxis).", "error");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/v2/upi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reminder_id: record.id,
          upi_id: upiId.trim(),
          payee_name: payeeName.trim() || record.title,
        }),
      });
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      if (data.upiLink) setSavedLink(data.upiLink);
      setEditing(false);
      notify("UPI details saved for this bill.");
    } catch {
      notify("Could not save UPI ID.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteUpi = async () => {
    const res = await fetch(
      `/api/v2/upi?reminder_id=${encodeURIComponent(record.id)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setSavedLink(null);
      setUpiId("");
      setShowPayPreview(false);
      setAwaitingConfirmation(false);
      notify("Removed UPI ID.");
    }
  };

  return (
    <div className="p-4 rounded-xl bg-slate-50 border-[1.5px] border-slate-200 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="font-extrabold text-slate-900 flex items-center gap-1.5">
          <QrCode className="w-4 h-4 text-[#2563EB]" />
          <span>Pay by UPI</span>
        </div>
        {!loading && !editing && (
          <div className="flex items-center gap-1.5">
            {savedLink ? (
              <>
                <button
                  type="button"
                  onClick={() => setShowPayPreview((v) => !v)}
                  className="min-h-[34px] px-3 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white font-bold cursor-pointer"
                >
                  {showPayPreview ? "Hide payment" : "Pay now"}
                </button>
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="min-h-[34px] px-2.5 rounded-lg bg-white border border-slate-300 text-slate-700 font-bold cursor-pointer"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={handleDeleteUpi}
                  aria-label="Remove UPI ID"
                  className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="min-h-[34px] px-3 rounded-lg bg-white border border-blue-300 text-[#1d5be0] font-bold hover:bg-blue-50 cursor-pointer"
              >
                + Add UPI ID
              </button>
            )}
          </div>
        )}
      </div>

      {editing && (
        <form
          onSubmit={handleSaveUpi}
          className="p-3 rounded-xl bg-white border border-slate-300 space-y-2.5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                UPI ID (VPA)
              </label>
              <input
                type="text"
                required
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                placeholder="e.g. biller@okhdfcbank"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Payee Name
              </label>
              <input
                type="text"
                required
                value={payeeName}
                onChange={(e) => setPayeeName(e.target.value)}
                placeholder="e.g. Electricity Board"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600">
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              AlertMinder never asks for your UPI PIN, card number, or bank password.
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="min-h-[34px] px-3 rounded-lg border border-slate-300 bg-white text-slate-700 font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[34px] px-3 rounded-lg bg-[#2563EB] text-white font-bold cursor-pointer disabled:opacity-50"
              >
                {saving ? "Saving…" : "Save UPI"}
              </button>
            </div>
          </div>
        </form>
      )}

      {!editing && savedLink && !showPayPreview && (
        <div className="text-slate-600 flex flex-wrap items-center justify-between gap-2">
          <span>
            Saved UPI: <strong className="font-mono text-slate-900">{savedLink.upi_id}</strong> ({savedLink.payee_name})
          </span>
        </div>
      )}

      {/* Payee + Amount Preview BEFORE opening UPI app or scanning QR */}
      {!editing && savedLink && showPayPreview && (
        <div className="p-3.5 rounded-xl bg-white border-[1.5px] border-blue-200 space-y-3">
          <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[10px] font-bold uppercase text-blue-800">
                Verify payee &amp; amount before paying
              </div>
              <div className="text-sm font-extrabold text-slate-900 mt-0.5">
                {savedLink.payee_name}
              </div>
              <div className="font-mono text-[11px] text-slate-700">
                {savedLink.upi_id}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[10px] font-bold uppercase text-blue-800">
                Amount
              </div>
              <div className="text-base font-extrabold text-[#1d5be0] tabular-nums">
                {record.amount ? formatMoneyINR(Number(record.amount)) : "Enter in UPI app"}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            {/* Desktop scannable QR using existing qrcode.react */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-col items-center gap-2 text-center">
              <div className="p-2 bg-white rounded-xl border border-slate-300">
                <QRCodeSVG value={upiUri} size={132} />
              </div>
              <span className="text-[11px] font-semibold text-slate-600">
                On desktop: scan with GPay, PhonePe, Paytm, or BHIM
              </span>
              <button
                type="button"
                onClick={() => setAwaitingConfirmation(true)}
                className="text-[11px] font-extrabold text-[#1d5be0] hover:underline cursor-pointer"
              >
                I scanned &amp; paid &rarr;
              </button>
            </div>

            {/* Mobile direct upi://pay deep link */}
            <div className="space-y-2.5">
              <div className="text-slate-700 font-semibold flex items-center gap-1.5">
                <Smartphone className="w-4 h-4 text-[#2563EB]" />
                <span>On mobile phone</span>
              </div>
              <a
                href={upiUri}
                onClick={() => setAwaitingConfirmation(true)}
                className="w-full inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#4F46E5] text-white font-extrabold shadow-xs"
              >
                <span>Open UPI App</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <p className="text-[11px] text-slate-500">
                AlertMinder never marks this bill paid automatically and never asks for your UPI PIN, card number, or bank password.
              </p>
            </div>
          </div>

          {/* Explicit post-payment confirmation prompt */}
          {awaitingConfirmation && (
            <div className="p-3 rounded-xl bg-emerald-50 border-[1.5px] border-emerald-300 flex flex-wrap items-center justify-between gap-2">
              <div className="font-extrabold text-emerald-950 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>Did the payment go through?</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAwaitingConfirmation(false);
                    setShowPayPreview(false);
                    onConfirmPaid();
                  }}
                  className="min-h-[38px] px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer"
                >
                  Yes, mark paid
                </button>
                <button
                  type="button"
                  onClick={() => setAwaitingConfirmation(false)}
                  className="min-h-[38px] px-3 rounded-lg bg-white border border-slate-300 text-slate-700 font-bold cursor-pointer"
                >
                  Not yet
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
