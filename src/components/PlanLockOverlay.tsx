"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  Crown,
  Lock,
  LogOut,
  Phone,
  RefreshCw,
  Send,
  ShieldCheck,
  User,
  X,
} from "lucide-react";
import type { SubscriptionPlan, UserProfile, UserQuotaStatus } from "@/lib/types";

interface PlanLockOverlayProps {
  user?: UserProfile | null;
  quota: UserQuotaStatus;
  hardLocked: boolean;
  reason?: string | null;
  onClose?: () => void;
  onLogout: () => void;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, type?: "success" | "error" | "info") => void;
}

function formatLimit(n: number): string {
  return n < 0 ? "Unlimited" : String(n);
}

function planHeaderGradient(color: SubscriptionPlan["badge_color"]): string {
  switch (color) {
    case "amber":
      return "from-amber-500 to-orange-500";
    case "violet":
      return "from-violet-600 to-fuchsia-600";
    case "emerald":
      return "from-emerald-600 to-teal-600";
    case "rose":
      return "from-rose-600 to-pink-600";
    default:
      return "from-[#2563EB] to-indigo-600";
  }
}

export function PlanLockOverlay({
  user,
  quota,
  hardLocked,
  reason,
  onClose,
  onLogout,
  onRefresh,
  onNotify,
}: PlanLockOverlayProps) {
  const [inquiryName, setInquiryName] = useState(user?.full_name || "");
  const [inquiryPhone, setInquiryPhone] = useState(
    (user?.phone || "").replace(/\D/g, "").slice(0, 10)
  );
  const [selectedPlanId, setSelectedPlanId] = useState(
    quota.available_plans[0]?.id || ""
  );
  const [contactNote, setContactNote] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedSuccess, setSubmittedSuccess] = useState<string | null>(null);

  const submitRenewalInquiry = async (overridePlanId?: string) => {
    setFormError(null);
    const cleanName = inquiryName.trim();
    const cleanPhone = inquiryPhone.replace(/\D/g, "");

    if (cleanName.length < 2) {
      setFormError("Please enter your Full Name (at least 2 characters).");
      return;
    }
    if (!/^\d{10}$/.test(cleanPhone)) {
      setFormError("Please enter a valid 10-digit Mobile Number.");
      return;
    }

    const planIdToUse =
      overridePlanId || selectedPlanId || quota.available_plans[0]?.id || "";
    setSubmitting(true);
    try {
      const res = await fetch("/api/upgrade-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: cleanName,
          phone: cleanPhone,
          plan_id: planIdToUse,
          note: contactNote,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setSubmittedSuccess(
          data.message ||
            "Your renewal inquiry has been sent to the Administrator!"
        );
        onNotify("Renewal Inquiry submitted to Administrator!");
      } else {
        setFormError(data.error || "Could not submit renewal inquiry.");
      }
    } catch {
      setFormError("Network error while sending inquiry.");
    } finally {
      setSubmitting(false);
    }
  };

  const meters = [
    {
      label: "Reminders",
      used: quota.reminders_used,
      limit: quota.reminders_limit,
      bar: "from-blue-500 to-indigo-500",
    },
    {
      label: "Meetings / Alerts",
      used: quota.alerts_used,
      limit: quota.alerts_limit,
      bar: "from-amber-500 to-orange-500",
    },
    {
      label: "Doc Scans",
      used: quota.uploads_used,
      limit: quota.uploads_limit,
      bar: "from-emerald-500 to-teal-500",
    },
    {
      label: "7 Daily Tools",
      used: quota.tools_used,
      limit: quota.tools_limit,
      bar: "from-violet-500 to-fuchsia-500",
    },
  ];

  return (
    <div className="fixed inset-0 z-[100] bg-gradient-to-br from-slate-950/92 via-indigo-950/90 to-rose-950/88 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white border-2 border-amber-300/90 rounded-3xl max-w-4xl w-full shadow-[0_25px_70px_-15px_rgba(244,63,94,0.45)] overflow-hidden my-auto max-h-[94vh] flex flex-col animate-fade-up">
        {/* Attractive Premium Lock Header with Pulsing Shield */}
        <div className="p-5 sm:p-6 text-white bg-gradient-to-r from-[#DC2626] via-[#EA580C] to-[#D97706] flex items-start justify-between gap-4 relative overflow-hidden">
          <div className="flex items-start gap-3.5 relative z-10">
            <div className="w-13 h-13 rounded-2xl bg-white/20 ring-4 ring-white/25 backdrop-blur-xs flex items-center justify-center shrink-0 animate-pulse-soft shadow-lg">
              <Lock className="w-7 h-7 text-amber-200" />
            </div>
            <div>
              <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-slate-950/35 border border-white/25 text-amber-200 text-[10px] font-extrabold uppercase tracking-wider mb-1.5">
                🔒 Full App Locked • Free Limit Reached
              </span>
              <h2 className="text-base sm:text-xl font-black leading-snug tracking-tight drop-shadow-xs">
                Your system is now locked. Please contact your administration
                for renewal the package.
              </h2>
              {reason && (
                <p className="text-xs text-amber-50/95 mt-1 font-semibold">
                  {reason}
                </p>
              )}
            </div>
          </div>

          {!hardLocked && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer shrink-0"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Scrollable Body */}
        <div className="p-5 sm:p-6 space-y-5 overflow-y-auto">
          {/* Live Usage Quota Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {meters.map((m) => {
              const isUnlimited = m.limit < 0;
              const pct = isUnlimited
                ? 25
                : m.limit === 0
                ? 100
                : Math.min(100, Math.round((m.used / m.limit) * 100));
              const maxed = !isUnlimited && m.used >= m.limit;
              return (
                <div
                  key={m.label}
                  className={`p-3 rounded-2xl border-2 text-xs ${
                    maxed
                      ? "bg-rose-50 border-rose-300"
                      : "bg-slate-50 border-slate-200"
                  }`}
                >
                  <div className="flex items-center justify-between font-bold">
                    <span className="text-slate-700">{m.label}</span>
                    <span
                      className={maxed ? "text-rose-700" : "text-slate-900"}
                    >
                      {m.used} / {formatLimit(m.limit)}
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-200 rounded-full mt-2 overflow-hidden">
                    <div
                      className={`h-full rounded-full bg-gradient-to-r ${
                        maxed ? "from-rose-500 to-red-600" : m.bar
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* SHORT RENEWAL INQUIRY FORM (NAME + 10-DIGIT MOBILE WITH VALIDATION) */}
          <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-blue-50 via-indigo-50/70 to-amber-50/50 border-2 border-blue-300 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-extrabold text-blue-950 text-sm flex items-center gap-1.5">
                <Send className="w-4 h-4 text-[#2563EB]" />
                <span>Quick Package Renewal Inquiry (Instant Admin Alert)</span>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-extrabold">
                Enter Name &amp; Mobile
              </span>
            </div>

            {submittedSuccess ? (
              <div className="p-4 rounded-2xl bg-emerald-50 border-2 border-emerald-300 text-emerald-950 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-extrabold text-sm">
                    Renewal Inquiry Sent Successfully!
                  </div>
                  <p className="text-xs text-emerald-800 mt-0.5">
                    {submittedSuccess}
                  </p>
                </div>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  submitRenewalInquiry();
                }}
                className="space-y-3"
              >
                {formError && (
                  <div className="p-2.5 rounded-xl bg-rose-100 border border-rose-300 text-rose-900 font-bold">
                    ⚠ {formError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-bold text-slate-800 mb-1">
                      Your Full Name *
                    </label>
                    <div className="relative">
                      <User className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3" />
                      <input
                        type="text"
                        required
                        minLength={2}
                        value={inquiryName}
                        onChange={(e) => setInquiryName(e.target.value)}
                        placeholder="Enter your full name"
                        className="w-full pl-8 pr-3 py-2.5 rounded-xl border border-slate-300 bg-white font-semibold"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-800 mb-1">
                      10-Digit Mobile Number *
                    </label>
                    <div className="relative">
                      <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3" />
                      <input
                        type="tel"
                        required
                        maxLength={10}
                        pattern="\d{10}"
                        value={inquiryPhone}
                        onChange={(e) =>
                          setInquiryPhone(
                            e.target.value.replace(/\D/g, "").slice(0, 10)
                          )
                        }
                        placeholder="98XXXXXXXX"
                        className="w-full pl-8 pr-3 py-2.5 rounded-xl border border-slate-300 bg-white font-mono font-bold"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-800 mb-1">
                      Select Package *
                    </label>
                    <select
                      value={selectedPlanId}
                      onChange={(e) => setSelectedPlanId(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white font-bold"
                    >
                      {quota.available_plans.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} — ₹{p.price.toLocaleString("en-IN")} (
                          {p.duration_days > 0 ? `${p.duration_days}d` : "∞"})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <input
                    type="text"
                    value={contactNote}
                    onChange={(e) => setContactNote(e.target.value)}
                    placeholder="Optional note or UPI Ref No. (e.g., Please call me for renewal)"
                    className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white"
                  />
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#2563EB] to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-extrabold shadow-md cursor-pointer disabled:opacity-60 whitespace-nowrap"
                  >
                    {submitting
                      ? "Sending Inquiry..."
                      : "📩 Submit Renewal Inquiry"}
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Available Paid Plans Preview */}
          {quota.available_plans.length > 0 && (
            <div>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-2.5 flex items-center gap-1.5">
                <Crown className="w-4 h-4 text-amber-500" />
                <span>Available Renewal Packages</span>
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {quota.available_plans.map((plan) => (
                  <div
                    key={plan.id}
                    onClick={() => setSelectedPlanId(plan.id)}
                    className={`rounded-2xl border-2 overflow-hidden cursor-pointer transition ${
                      selectedPlanId === plan.id
                        ? "border-[#2563EB] ring-2 ring-blue-200 shadow-md"
                        : "border-slate-200 hover:border-blue-300"
                    }`}
                  >
                    <div
                      className={`p-3 text-white bg-gradient-to-r ${planHeaderGradient(
                        plan.badge_color
                      )}`}
                    >
                      <div className="flex items-center justify-between text-[10px] font-bold uppercase opacity-90">
                        <span>
                          {plan.duration_days > 0
                            ? `${plan.duration_days} Days`
                            : "Unlimited"}
                        </span>
                        {selectedPlanId === plan.id && (
                          <span className="px-1.5 py-0.5 rounded bg-white text-slate-900 font-extrabold">
                            Selected
                          </span>
                        )}
                      </div>
                      <div className="text-sm font-extrabold mt-0.5">
                        {plan.name}
                      </div>
                      <div className="text-xl font-black">
                        ₹{plan.price.toLocaleString("en-IN")}
                      </div>
                    </div>
                    <div className="p-3 bg-white text-[11px] text-slate-700 space-y-1">
                      <div>
                        Reminders: <strong>{formatLimit(plan.max_reminders)}</strong>
                      </div>
                      <div>
                        Alerts: <strong>{formatLimit(plan.max_custom_alerts)}</strong> •
                        Tools: <strong>{formatLimit(plan.max_tool_uses)}</strong>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 text-slate-600">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Your saved data is safe &amp; unlocks instantly on renewal.</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#2563EB] font-bold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Check Activation</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
