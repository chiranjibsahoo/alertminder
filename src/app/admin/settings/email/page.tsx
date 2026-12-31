"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { MailCheck, Save, Send, Server } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { validateEmailAddress, validateSmtpConfigForm } from "@/lib/validation";
import type { EmailSettings } from "@/lib/types";

export default function AdminEmailSettingsSubPage() {
  const { user, notify } = useAuth();
  const [cfg, setCfg] = useState<EmailSettings | null>(null);
  const [smtpPassPlain, setSmtpPassPlain] = useState("");
  const [brevoKeyPlain, setBrevoKeyPlain] = useState("");
  const [saving, setSaving] = useState(false);

  const [testRecipient, setTestRecipient] = useState(() => user?.email || "");
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    fetch("/api/admin/settings", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d.email) setCfg(d.email);
      });
  }, []);

  const effectiveRecipient = testRecipient || user?.email || "";

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cfg) return;
    const err = validateSmtpConfigForm(cfg);
    if (err) {
      notify(err, "error");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          section: "email",
          settings: {
            ...cfg,
            smtp_pass_plain: smtpPassPlain,
            brevo_api_key_plain: brevoKeyPlain,
          },
        }),
      });
      const data = await res.json();
      if (res.ok && data.email) {
        setCfg(data.email);
        setSmtpPassPlain("");
        setBrevoKeyPlain("");
        notify("SMTP & Email Settings encrypted and saved!");
      } else {
        notify(data.error || "Failed to save email settings", "error");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSendTest = async () => {
    const emailErr = validateEmailAddress(effectiveRecipient);
    if (emailErr) {
      notify(emailErr, "error");
      return;
    }
    setTesting(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to_email: effectiveRecipient.trim() }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        notify(data.message || "Test email sent successfully!");
      } else {
        notify(data.error || "SMTP Test failed — check Logs", "error");
      }
    } finally {
      setTesting(false);
    }
  };

  if (!cfg) {
    return (
      <div className="p-10 text-center text-xs text-slate-500">
        Loading Email &amp; SMTP Configuration...
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-up">
      <div>
        <span className="px-2.5 py-1 rounded-full bg-blue-100 text-[#2563EB] text-xs font-bold">
          Settings &rarr; Email &amp; SMTP Sub-Page
        </span>
        <h1 className="text-2xl font-extrabold text-slate-900 mt-2">
          Email Delivery &amp; Custom SMTP Configuration
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Configure SMTP credentials (Gmail App Password, cPanel/Hostinger SMTP, Brevo SMTP, Zoho, SES) or Brevo API for verification emails, credentials delivery, and alerts.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-5">
        {/* Provider Selector + Sender Identity */}
        <div className="premium-card rounded-2xl p-6 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Server className="w-4 h-4 text-[#2563EB]" />
              <span>Email Transport Provider</span>
            </div>

            <div className="flex gap-1.5 bg-slate-100 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setCfg({ ...cfg, provider: "smtp" })}
                className={`px-3.5 py-1.5 rounded-lg font-bold cursor-pointer ${
                  cfg.provider === "smtp"
                    ? "bg-[#2563EB] text-white"
                    : "text-slate-700"
                }`}
              >
                Custom SMTP Server
              </button>
              <button
                type="button"
                onClick={() => setCfg({ ...cfg, provider: "api_relay" })}
                className={`px-3.5 py-1.5 rounded-lg font-bold cursor-pointer ${
                  cfg.provider === "api_relay"
                    ? "bg-[#2563EB] text-white"
                    : "text-slate-700"
                }`}
              >
                Transactional API Relay
              </button>
            </div>
          </div>

          {cfg.provider === "smtp" ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  SMTP Host *
                </label>
                <input
                  value={cfg.smtp_host}
                  onChange={(e) => setCfg({ ...cfg, smtp_host: e.target.value })}
                  placeholder="smtp.gmail.com / smtp-relay.brevo.com"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  SMTP Port *
                </label>
                <input
                  type="number"
                  value={cfg.smtp_port}
                  onChange={(e) =>
                    setCfg({
                      ...cfg,
                      smtp_port: Number(e.target.value),
                      smtp_secure: Number(e.target.value) === 465,
                    })
                  }
                  placeholder="587 or 465"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
                />
              </div>
              <div className="flex items-end pb-2">
                <label className="inline-flex items-center gap-2 cursor-pointer font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={cfg.smtp_secure}
                    onChange={(e) =>
                      setCfg({ ...cfg, smtp_secure: e.target.checked })
                    }
                    className="accent-[#2563EB]"
                  />
                  <span>Use Implicit SSL/TLS (Port 465)</span>
                </label>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  SMTP Username / Login Email *
                </label>
                <input
                  value={cfg.smtp_user}
                  onChange={(e) => setCfg({ ...cfg, smtp_user: e.target.value })}
                  placeholder="your-email@gmail.com"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">
                  SMTP Password / App Password{" "}
                  {cfg.smtp_pass_masked && (
                    <span className="text-emerald-700 font-semibold">
                      (Saved: {cfg.smtp_pass_masked})
                    </span>
                  )}
                </label>
                <input
                  type="password"
                  value={smtpPassPlain}
                  onChange={(e) => setSmtpPassPlain(e.target.value)}
                  placeholder="Enter new SMTP password (stored encrypted with AES-256-GCM)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
                />
              </div>
            </div>
          ) : (
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Brevo v3 API Key{" "}
                {cfg.brevo_api_key_masked && (
                  <span className="text-emerald-700 font-semibold">
                    (Saved: {cfg.brevo_api_key_masked})
                  </span>
                )}
              </label>
              <input
                type="password"
                value={brevoKeyPlain}
                onChange={(e) => setBrevoKeyPlain(e.target.value)}
                placeholder="xkeysib-..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
              />
            </div>
          )}

          {/* Sender Headers */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-slate-100">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Sender Display Name
              </label>
              <input
                value={cfg.sender_name}
                onChange={(e) => setCfg({ ...cfg, sender_name: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                From Email Address
              </label>
              <input
                type="email"
                value={cfg.sender_email}
                onChange={(e) =>
                  setCfg({ ...cfg, sender_email: e.target.value })
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                Reply-To Email
              </label>
              <input
                type="email"
                value={cfg.reply_to_email}
                onChange={(e) =>
                  setCfg({ ...cfg, reply_to_email: e.target.value })
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
              />
            </div>
          </div>
        </div>

        {/* Automated Email Workflow Toggles */}
        <div className="premium-card rounded-2xl p-6 space-y-3 text-xs">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-2">
            <MailCheck className="w-4 h-4 text-[#2563EB]" />
            <span>Automated Verification &amp; Alert Email Rules</span>
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-2.5 cursor-pointer font-semibold text-slate-800">
              <input
                type="checkbox"
                checked={cfg.send_verification_on_register}
                onChange={(e) =>
                  setCfg({
                    ...cfg,
                    send_verification_on_register: e.target.checked,
                  })
                }
                className="accent-[#2563EB]"
              />
              <span>1. Send Verification Email on Admin User Registration</span>
            </label>

            <label className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-2.5 cursor-pointer font-semibold text-slate-800">
              <input
                type="checkbox"
                checked={cfg.send_credentials_after_verify}
                onChange={(e) =>
                  setCfg({
                    ...cfg,
                    send_credentials_after_verify: e.target.checked,
                  })
                }
                className="accent-[#2563EB]"
              />
              <span>2. Auto-Email Login ID, Password &amp; APK Link After Verify</span>
            </label>

            <label className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-2.5 cursor-pointer font-semibold text-slate-800">
              <input
                type="checkbox"
                checked={cfg.daily_reminder_enabled}
                onChange={(e) =>
                  setCfg({ ...cfg, daily_reminder_enabled: e.target.checked })
                }
                className="accent-[#2563EB]"
              />
              <span>3. Daily 8:00 AM Bill &amp; Renewal Reminders (7d, 2d, Today)</span>
            </label>

            <label className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-2.5 cursor-pointer font-semibold text-slate-800">
              <input
                type="checkbox"
                checked={cfg.custom_alert_enabled}
                onChange={(e) =>
                  setCfg({ ...cfg, custom_alert_enabled: e.target.checked })
                }
                className="accent-[#2563EB]"
              />
              <span>4. Exact-Time Custom Alert Emails (/api/cron/custom-alerts)</span>
            </label>
          </div>

          <div className="pt-3 flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/admin/settings/email-templates"
              className="px-4 py-2.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 font-bold"
            >
              Open Email Templates Sub-Menu &rarr;
            </Link>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-bold cursor-pointer shadow-sm"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? "Encrypting & Saving..." : "Save Email Settings"}</span>
            </button>
          </div>
        </div>
      </form>

      {/* Live SMTP Test Card */}
      <div className="premium-card rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            Verify Connection — Send Live Test Email
          </h3>
          <p className="text-slate-500 mt-0.5">
            Save your SMTP/Brevo settings above first, then send a test email to confirm delivery.
          </p>
        </div>
        <div className="flex gap-2 w-full sm:w-auto">
          <input
            type="email"
            value={effectiveRecipient}
            onChange={(e) => setTestRecipient(e.target.value)}
            placeholder="recipient@example.com"
            className="flex-1 sm:w-64 px-3.5 py-2.5 rounded-xl border border-slate-200"
          />
          <button
            type="button"
            disabled={testing}
            onClick={handleSendTest}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{testing ? "Sending..." : "Send Test Email"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
