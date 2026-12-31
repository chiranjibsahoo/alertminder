"use client";

import React, { useEffect, useState } from "react";
import { QRCodeCanvas } from "qrcode.react";
import {
  BellRing,
  CreditCard,
  Eye,
  FileText,
  KeyRound,
  Lock,
  MailCheck,
  QrCode,
  Save,
  Send,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import type { EmailTemplateKey, EmailTemplatesConfig } from "@/lib/types";

interface TemplateMeta {
  key: EmailTemplateKey;
  shortLabel: string;
  sentWhen: string;
  recipient: string;
  badgeColor: string;
  activeGrad: string;
  icon: React.ComponentType<{ className?: string }>;
}

const TEMPLATE_TABS: TemplateMeta[] = [
  {
    key: "email_verification",
    shortLabel: "1. Email Verify",
    sentWhen: "Immediately when Admin registers a new user",
    recipient: "New Registered User",
    badgeColor: "bg-sky-50 text-sky-800 border-sky-200",
    activeGrad: "from-sky-600 to-blue-600",
    icon: UserCheck,
  },
  {
    key: "welcome_credentials",
    shortLabel: "2. Login ID + QR",
    sentWhen: "Automatically right after user verifies their email",
    recipient: "Verified User (Login ID, Password & Personal 1-Time QR)",
    badgeColor: "bg-emerald-50 text-emerald-800 border-emerald-200",
    activeGrad: "from-emerald-600 to-teal-600",
    icon: KeyRound,
  },
  {
    key: "qr_apk_delivery",
    shortLabel: "3. APK QR Mail",
    sentWhen: "When Admin re-issues a fresh One-Time APK QR Code",
    recipient: "Selected User (Single-Device APK QR)",
    badgeColor: "bg-violet-50 text-violet-800 border-violet-200",
    activeGrad: "from-violet-600 to-indigo-600",
    icon: QrCode,
  },
  {
    key: "alert_notification",
    shortLabel: "4. Alert / Bill",
    sentWhen: "Daily 8 AM IST Cron (Bills) or Exact-Time Quick Alerts",
    recipient: "User with Active Bills / Meetings / Calls",
    badgeColor: "bg-blue-50 text-blue-800 border-blue-200",
    activeGrad: "from-blue-600 to-indigo-600",
    icon: BellRing,
  },
  {
    key: "payment_renewal",
    shortLabel: "5. Payment Due",
    sentWhen: "Before plan expiry or manually from Admin ERP",
    recipient: "Users whose Free Trial / Plan is expiring soon",
    badgeColor: "bg-amber-50 text-amber-900 border-amber-200",
    activeGrad: "from-amber-500 to-orange-500",
    icon: CreditCard,
  },
  {
    key: "subscription_expired",
    shortLabel: "6. Expired Lock",
    sentWhen: "Automatically when plan expires & display locks",
    recipient: "Expired / Locked Users (Desktop + Mobile APK)",
    badgeColor: "bg-rose-50 text-rose-800 border-rose-200",
    activeGrad: "from-rose-600 to-pink-600",
    icon: Lock,
  },
];

function fillSamplePlaceholders(text: string): string {
  return text
    .replaceAll("{{PACKAGE}}", "Gold Yearly Pro")
    .replaceAll("{{AMOUNT}}", "1,499")
    .replaceAll("{{EXPIRY_DATE}}", "2027-01-31")
    .replaceAll("{{URGENCY}}", "Due Today")
    .replaceAll("{{TITLE}}", "Endowment Life Policy #127284658 (₹3,946)");
}

export default function AdminEmailTemplatesSubPage() {
  const { user, security, notify } = useAuth();
  const [templates, setTemplates] = useState<EmailTemplatesConfig | null>(null);
  const [activeKey, setActiveKey] =
    useState<EmailTemplateKey>("welcome_credentials");
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    fetch("/api/admin/settings", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d.templates) setTemplates(d.templates);
      });
  }, []);

  if (!templates) {
    return (
      <div className="p-10 text-center text-xs text-slate-500">
        Loading All Email Templates &amp; Live Previews...
      </div>
    );
  }

  const current = templates[activeKey] || templates.welcome_credentials;
  const activeMeta =
    TEMPLATE_TABS.find((t) => t.key === activeKey) || TEMPLATE_TABS[0];

  const updateCurrent = (patch: Partial<typeof current>) => {
    setTemplates({
      ...templates,
      [activeKey]: { ...current, ...patch },
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      current.subject.trim().length < 4 ||
      current.body_intro.trim().length < 10
    ) {
      notify(
        "Subject (min 4 chars) and Message Body (min 10 chars) are required.",
        "error"
      );
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ section: "templates", settings: templates }),
      });
      if (res.ok) {
        notify(`Saved "${current.name}" template!`);
      } else {
        notify("Could not save template", "error");
      }
    } finally {
      setSaving(false);
    }
  };

  const handlePreviewTest = async () => {
    if (!user?.email) return;
    setTesting(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to_email: user.email,
          subject: `[PREVIEW] ${fillSamplePlaceholders(current.subject)}`,
          html_preview: `<p><strong>${fillSamplePlaceholders(
            current.heading
          )}</strong></p><p>${fillSamplePlaceholders(
            current.body_intro
          )}</p><p><em>${current.footer_note}</em></p>`,
        }),
      });
      const d = await res.json();
      if (res.ok && d.ok) {
        notify(`Live test email sent to ${user.email}!`);
      } else {
        notify(d.error || "Configure SMTP first to send live test.", "error");
      }
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Vibrant Header Banner */}
      <div className="rounded-2xl p-5 bg-gradient-to-r from-[#1D4ED8] via-[#4F46E5] to-[#7C3AED] text-white shadow-xl flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-extrabold uppercase tracking-wider mb-1.5">
            <MailCheck className="w-3 h-3" />
            All 6 System Email Templates + Live Preview
          </span>
          <h1 className="text-xl sm:text-2xl font-extrabold text-white flex items-center gap-2">
            <FileText className="w-6 h-6 text-amber-300" />
            <span>Email Templates &amp; Inbox Preview Studio</span>
          </h1>
          <p className="text-xs sm:text-sm text-indigo-100 mt-0.5">
            See exactly which email goes to whom, edit every template live, and preview how it appears in the user&apos;s inbox.
          </p>
        </div>
      </div>

      {/* Colorful 6-Template Sub-Menu Pills */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        {TEMPLATE_TABS.map((t) => {
          const Icon = t.icon;
          const active = activeKey === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveKey(t.key)}
              className={`px-3 py-2.5 rounded-xl text-xs font-extrabold border transition flex items-center justify-center gap-1.5 cursor-pointer ${
                active
                  ? `bg-gradient-to-r ${t.activeGrad} text-white border-transparent shadow-md`
                  : `${t.badgeColor} hover:opacity-90`
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{t.shortLabel}</span>
            </button>
          );
        })}
      </div>

      {/* Who Receives This & When Info Bar */}
      <div className="p-3.5 rounded-2xl bg-white border border-indigo-200/80 shadow-xs flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-900 font-extrabold border border-indigo-200">
            Sent To: {activeMeta.recipient}
          </span>
          <span className="text-slate-600 font-semibold">
            Trigger: <strong className="text-slate-900">{activeMeta.sentWhen}</strong>
          </span>
        </div>
        <button
          type="button"
          disabled={testing}
          onClick={handlePreviewTest}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer"
        >
          <Send className="w-3.5 h-3.5 text-amber-400" />
          <span>{testing ? "Sending..." : "Send Test Email"}</span>
        </button>
      </div>

      {/* SPLIT STUDIO: LEFT = EDITOR, RIGHT = LIVE VISUAL INBOX PREVIEW */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT: Template Editor */}
        <form
          onSubmit={handleSave}
          className="xl:col-span-6 premium-card rounded-2xl p-5 space-y-4 text-xs"
        >
          <div className="pb-3 border-b border-slate-100">
            <h2 className="text-base font-extrabold text-slate-900">
              Edit: {current.name}
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Dynamic tags supported: <code>{"{{PACKAGE}}"}</code>,{" "}
              <code>{"{{AMOUNT}}"}</code>, <code>{"{{EXPIRY_DATE}}"}</code>,{" "}
              <code>{"{{URGENCY}}"}</code>, <code>{"{{TITLE}}"}</code>
            </p>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Email Subject Line *
            </label>
            <input
              required
              value={current.subject}
              onChange={(e) => updateCurrent({ subject: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-[#2563EB] font-semibold"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Email Main Heading *
            </label>
            <input
              required
              value={current.heading}
              onChange={(e) => updateCurrent({ heading: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-[#2563EB]"
            />
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Message Content *
            </label>
            <textarea
              rows={4}
              required
              value={current.body_intro}
              onChange={(e) => updateCurrent({ body_intro: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-[#2563EB]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Action Button Label
              </label>
              <input
                value={current.cta_label}
                onChange={(e) => updateCurrent({ cta_label: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
              />
            </div>

            {(activeKey === "payment_renewal" ||
              activeKey === "subscription_expired") && (
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  UPI Payment Link / Checkout URL
                </label>
                <input
                  value={current.payment_link_or_upi || ""}
                  onChange={(e) =>
                    updateCurrent({ payment_link_or_upi: e.target.value })
                  }
                  placeholder="upi://pay?pa=yourupi@bank&pn=AlertMinder&cu=INR"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
                />
              </div>
            )}
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Footer Note / Security Notice
            </label>
            <input
              value={current.footer_note}
              onChange={(e) => updateCurrent({ footer_note: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
            />
          </div>

          <div className="flex justify-end pt-3 border-t border-slate-100">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#2563EB] to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-extrabold cursor-pointer shadow-md"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? "Saving..." : "Save Email Template"}</span>
            </button>
          </div>
        </form>

        {/* RIGHT: LIVE REALISTIC USER INBOX PREVIEW */}
        <div className="xl:col-span-6 premium-card rounded-2xl overflow-hidden border-2 border-indigo-200">
          <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between text-xs">
            <span className="font-extrabold flex items-center gap-1.5">
              <Eye className="w-4 h-4 text-amber-400" />
              <span>Live User Inbox Preview (Exact Look)</span>
            </span>
            <span className="text-[10px] text-emerald-400 font-bold uppercase">
              Real-Time Sync
            </span>
          </div>

          {/* Email Metadata Bar */}
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-[11px] space-y-1 text-slate-600">
            <div>
              <strong>From:</strong> AlertMinder Cloud &lt;alerts@alertminder.in&gt;
            </div>
            <div>
              <strong>To:</strong> rajesh.kumar@example.com
            </div>
            <div>
              <strong>Subject:</strong>{" "}
              <span className="font-bold text-slate-900">
                {fillSamplePlaceholders(current.subject)}
              </span>
            </div>
          </div>

          {/* Rendered Email Canvas */}
          <div className="p-4 sm:p-5 bg-slate-100">
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
              {/* Brand Header */}
              <div className="p-4 bg-[#2563EB] text-white flex items-center justify-between">
                <div>
                  <div className="font-extrabold text-sm">AlertMinder</div>
                  <div className="text-[10px] text-blue-100">
                    Smart Alerts. Daily Tools.
                  </div>
                </div>
                <ShieldCheck className="w-5 h-5 text-amber-300" />
              </div>

              {/* Email Body */}
              <div className="p-5 text-xs text-slate-700 space-y-3 leading-relaxed">
                <h3 className="text-base font-extrabold text-slate-900">
                  {fillSamplePlaceholders(current.heading)}
                </h3>
                <p>
                  Hello <strong>Rajesh Kumar</strong>,
                </p>
                <p>{fillSamplePlaceholders(current.body_intro)}</p>

                {/* Conditional Dynamic Preview Blocks per Template */}
                {activeKey === "welcome_credentials" && (
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                    <div>
                      <strong>Login Email ID:</strong>{" "}
                      <code className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-900">
                        rajesh.kumar@example.com
                      </code>
                    </div>
                    <div>
                      <strong>Password:</strong>{" "}
                      <code className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-bold">
                        AM@8492kP
                      </code>
                    </div>
                    <div>
                      <strong>Permitted Devices:</strong> Desktop Web + Android
                      Mobile App (Synced)
                    </div>
                  </div>
                )}

                {(activeKey === "welcome_credentials" ||
                  activeKey === "qr_apk_delivery") && (
                  <div className="p-4 rounded-2xl border-2 border-dashed border-blue-400 bg-blue-50/70 text-center space-y-2">
                    <div className="font-extrabold text-blue-950 text-xs">
                      📱 Personal One-Time Mobile App QR Code
                    </div>
                    <div className="inline-block p-2 bg-white rounded-xl shadow-xs">
                      <QRCodeCanvas
                        value="https://alertminder.app/apk-qr/sample-one-time-token"
                        size={128}
                        level="M"
                      />
                    </div>
                    <div className="text-[10px] font-bold text-amber-800">
                      🔒 Single-Device Only — Becomes INVALID after 1st scan (No
                      direct APK link attached)
                    </div>
                  </div>
                )}

                {activeKey === "alert_notification" && (
                  <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 space-y-1">
                    <div className="font-extrabold text-amber-950">
                      🔔 Endowment Life Policy #127284658
                    </div>
                    <div className="text-[11px] text-amber-900">
                      Amount: <strong>₹3,946</strong> • Due Date:{" "}
                      <strong>2027-06-08</strong> (Half-Yearly)
                    </div>
                  </div>
                )}

                {(activeKey === "payment_renewal" ||
                  activeKey === "subscription_expired") && (
                  <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-[11px] text-rose-900 font-semibold">
                    Package: <strong>Gold Yearly Pro</strong> • Amount:{" "}
                    <strong>₹1,499</strong> • Expiry:{" "}
                    <strong>2027-01-31</strong>
                  </div>
                )}

                {current.cta_label && activeKey !== "qr_apk_delivery" && (
                  <div className="pt-1">
                    <span className="inline-block px-4 py-2.5 rounded-xl bg-[#2563EB] text-white font-bold text-xs shadow-xs">
                      {current.cta_label}
                    </span>
                  </div>
                )}

                <p className="text-[11px] text-slate-500 pt-2 border-t border-slate-100">
                  {current.footer_note}
                </p>
              </div>

              {/* Email Footer */}
              <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 text-center text-[10px] text-slate-500">
                © 2026 AlertMinder. All Rights Reserved. | Developed by{" "}
                <strong className="text-[#2563EB]">
                  {security?.developer_credit_name || "E-Creation IT Solution"}
                </strong>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
