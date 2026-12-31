"use client";

import React, { useState } from "react";
import { Calendar, CheckCircle2, Mail, ShieldCheck, X } from "lucide-react";

interface GoogleCalendarConnectModalProps {
  registeredEmail?: string;
  returnTo: string;
  onClose: () => void;
  onConnected: (email: string) => Promise<void>;
  onNotify: (msg: string, type?: "success" | "error" | "info") => void;
}

function isRealEmail(val?: string): boolean {
  return Boolean(val && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim()));
}

export function GoogleCalendarConnectModal({
  registeredEmail,
  returnTo,
  onClose,
  onConnected,
  onNotify,
}: GoogleCalendarConnectModalProps) {
  const hasRegisteredEmail = isRealEmail(registeredEmail);
  const [gmail, setGmail] = useState(
    hasRegisteredEmail ? String(registeredEmail) : ""
  );
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = gmail.trim().toLowerCase();
    if (!isRealEmail(clean)) {
      onNotify(
        "Please enter your valid Gmail ID (e.g., yourname@gmail.com).",
        "error"
      );
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/google-calendar/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gmail_email: clean,
          returnTo,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        onNotify(data.error || "Could not connect Google Calendar", "error");
        return;
      }

      // If Real Google OAuth is configured, redirect straight to Google's 1-tap consent screen
      if (data.mode === "oauth" && data.oauthUrl) {
        window.location.assign(data.oauthUrl);
        return;
      }

      // Local Sync Mode connected to the user's chosen Gmail ID!
      await onConnected(data.email || clean);
      onClose();
    } catch {
      onNotify("Network error while connecting Google Calendar.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white border-2 border-blue-200 rounded-3xl max-w-md w-full shadow-2xl overflow-hidden animate-fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 bg-gradient-to-r from-[#2563EB] via-indigo-600 to-emerald-600 text-white flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
              <Calendar className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h3 className="text-base font-extrabold">
                Connect Your Google Calendar
              </h3>
              <p className="text-[11px] text-blue-100 mt-0.5">
                Link your personal Gmail to auto-sync meetings &amp; reminders.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          {hasRegisteredEmail && (
            <button
              type="button"
              onClick={() => setGmail(String(registeredEmail))}
              className="w-full p-3 rounded-xl bg-blue-50 border border-blue-200 hover:bg-blue-100 text-left flex items-center justify-between cursor-pointer transition"
            >
              <div>
                <div className="text-[10px] font-bold uppercase text-blue-700">
                  Registered Account Email
                </div>
                <div className="font-extrabold text-slate-900 text-sm">
                  {registeredEmail}
                </div>
              </div>
              <CheckCircle2 className="w-4 h-4 text-[#2563EB]" />
            </button>
          )}

          <div>
            <label className="block font-bold text-slate-800 mb-1.5">
              Enter Your Gmail / Google Account Email *
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="email"
                required
                value={gmail}
                onChange={(e) => setGmail(e.target.value)}
                placeholder="yourname@gmail.com"
                className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold"
              />
            </div>
            <p className="text-[11px] text-slate-500 mt-1.5">
              Your browser&apos;s signed-in Google account will be used on live
              OAuth (no Gmail password is ever stored on our server).
            </p>
          </div>

          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] text-emerald-900 flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>
              Once linked, every new Reminder &amp; Alert has a default{" "}
              <strong>Sync to Google Calendar</strong> checkbox that you can
              uncheck anytime for individual items.
            </span>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#2563EB] to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-extrabold shadow-md cursor-pointer disabled:opacity-60"
            >
              {submitting ? "Connecting..." : "Continue & Connect"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
