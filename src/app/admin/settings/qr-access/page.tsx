"use client";

import React, { useCallback, useEffect, useState } from "react";
import { QRCodeCanvas } from "qrcode.react";
import {
  Ban,
  CheckCircle2,
  Copy,
  Eye,
  Lock,
  Mail,
  QrCode,
  RefreshCw,
  Save,
  ShieldCheck,
  Smartphone,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import type { QrApkToken, QrSystemSettings, UserProfile } from "@/lib/types";

export default function AdminQrAccessSettingsPage() {
  const { notify } = useAuth();
  const [settings, setSettings] = useState<QrSystemSettings>({
    enabled: true,
    strict_single_device: true,
    embed_qr_in_welcome_email: true,
    hide_direct_apk_link_in_email: true,
    token_expiry_hours: 168,
  });
  const [tokens, setTokens] = useState<QrApkToken[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);

  const [selectedUserId, setSelectedUserId] = useState("");
  const [sendEmailFlag, setSendEmailFlag] = useState(true);
  const [issuing, setIssuing] = useState(false);

  // Preview Modal
  const [previewToken, setPreviewToken] = useState<QrApkToken | null>(null);
  const [originUrl, setOriginUrl] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/qr-codes", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (data.settings) setSettings(data.settings);
        setTokens(data.tokens || []);
        setUsers(data.users || []);
        if (!selectedUserId && data.users?.length > 0) {
          setSelectedUserId(data.users[0].id);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [selectedUserId]);

  useEffect(() => {
    let active = true;
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    fetch("/api/admin/qr-codes", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        setOriginUrl(origin);
        if (data.settings) setSettings(data.settings);
        setTokens(data.tokens || []);
        setUsers(data.users || []);
        if (data.users?.length > 0) {
          setSelectedUserId(data.users[0].id);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await fetch("/api/admin/qr-codes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      if (res.ok) {
        notify("QR Code Security Settings saved!");
      } else {
        notify("Failed to save QR settings", "error");
      }
    } finally {
      setSavingSettings(false);
    }
  };

  const handleIssueQr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserId) {
      notify("Select a user first.", "error");
      return;
    }
    setIssuing(true);
    try {
      const res = await fetch("/api/admin/qr-codes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: selectedUserId,
          send_email: sendEmailFlag,
        }),
      });
      const data = await res.json();
      if (res.ok && data.tokenRecord) {
        setPreviewToken(data.tokenRecord);
        notify(
          sendEmailFlag
            ? data.emailDispatched
              ? "✅ One-Time QR issued & emailed to user!"
              : "✅ One-Time QR issued (configure SMTP to auto-email)."
            : "✅ One-Time QR Code generated!"
        );
        loadAll();
      } else {
        notify(data.error || "Could not issue QR", "error");
      }
    } finally {
      setIssuing(false);
    }
  };

  const handleRevoke = async (tokenId: string) => {
    const res = await fetch("/api/admin/qr-codes", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "revoke", token_id: tokenId }),
    });
    if (res.ok) {
      notify("QR Code revoked — scans will now be blocked.");
      loadAll();
    }
  };

  const getScanUrl = (token: string) => `${originUrl}/apk-qr/${token}`;

  const statusBadge = (s: QrApkToken["status"]) => {
    switch (s) {
      case "active":
        return "bg-emerald-100 text-emerald-800 border-emerald-200";
      case "used":
        return "bg-amber-100 text-amber-900 border-amber-300";
      case "revoked":
        return "bg-rose-100 text-rose-800 border-rose-200";
      default:
        return "bg-slate-100 text-slate-600 border-slate-200";
    }
  };

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Vibrant Header Banner */}
      <div className="rounded-2xl p-5 bg-gradient-to-r from-[#1D4ED8] via-[#4F46E5] to-[#0D9488] text-white shadow-xl flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-extrabold uppercase tracking-wider mb-1.5">
            <Lock className="w-3 h-3" />
            Single-Device One-Time APK QR
          </span>
          <h1 className="text-2xl font-extrabold text-white flex items-center gap-2">
            <QrCode className="w-6 h-6 text-amber-300" />
            <span>QR Code APK Distribution Settings</span>
          </h1>
          <p className="text-xs sm:text-sm text-blue-100 mt-0.5">
            Every verified user receives a personal One-Time QR Code in their email (no raw APK link). Valid on 1 device only — auto-invalidates after scan!
          </p>
        </div>

        <button
          onClick={loadAll}
          className="p-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white cursor-pointer"
          title="Refresh"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {/* Top Grid: Settings + Issue New QR */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* QR System Security Settings */}
        <form
          onSubmit={handleSaveSettings}
          className="lg:col-span-6 premium-card rounded-2xl p-5 space-y-4 text-xs"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#2563EB]" />
              <span>QR Security &amp; Welcome Email Policy</span>
            </h2>
            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">
              1-Device Lock
            </span>
          </div>

          <div className="space-y-2.5">
            <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.enabled}
                onChange={(e) =>
                  setSettings({ ...settings, enabled: e.target.checked })
                }
                className="mt-0.5 accent-[#2563EB]"
              />
              <div>
                <div className="font-bold text-slate-900">
                  Enable Personal QR Code APK System
                </div>
                <div className="text-[11px] text-slate-500">
                  Generate unique QR codes for Android APK downloads.
                </div>
              </div>
            </label>

            <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-amber-50/70 border border-amber-200 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.strict_single_device}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    strict_single_device: e.target.checked,
                  })
                }
                className="mt-0.5 accent-amber-600"
              />
              <div>
                <div className="font-bold text-amber-950">
                  Strict Single-Device One-Time Lock (Recommended)
                </div>
                <div className="text-[11px] text-amber-800">
                  After the 1st phone scans &amp; downloads the APK, the QR Code becomes INVALID and shows &ldquo;Already Used&rdquo; on any other device.
                </div>
              </div>
            </label>

            <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-blue-50/70 border border-blue-200 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.embed_qr_in_welcome_email}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    embed_qr_in_welcome_email: e.target.checked,
                  })
                }
                className="mt-0.5 accent-[#2563EB]"
              />
              <div>
                <div className="font-bold text-blue-950">
                  Auto-Embed Personal QR Code in Welcome Email
                </div>
                <div className="text-[11px] text-blue-800">
                  Automatically inserts the user&apos;s personal QR Code right after Email Verification along with their Login ID &amp; Password.
                </div>
              </div>
            </label>

            <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.hide_direct_apk_link_in_email}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    hide_direct_apk_link_in_email: e.target.checked,
                  })
                }
                className="mt-0.5 accent-emerald-600"
              />
              <div>
                <div className="font-bold text-emerald-950">
                  Hide Direct APK Link / File in User Emails
                </div>
                <div className="text-[11px] text-emerald-800">
                  Ensures users ONLY receive the One-Time QR Code (no shareable APK link or raw APK attachment).
                </div>
              </div>
            </label>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                QR Code Expiry Window (Hours, 0 = Never Expires Until Scanned)
              </label>
              <input
                type="number"
                min={0}
                value={settings.token_expiry_hours}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    token_expiry_hours: Number(e.target.value),
                  })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingSettings}
            className="w-full py-2.5 px-4 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{savingSettings ? "Saving..." : "Save QR System Settings"}</span>
          </button>
        </form>

        {/* Generate & Email Fresh One-Time QR */}
        <form
          onSubmit={handleIssueQr}
          className="lg:col-span-6 premium-card rounded-2xl p-5 flex flex-col justify-between space-y-4 text-xs"
        >
          <div className="space-y-4">
            <div className="border-b border-slate-100 pb-3">
              <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-emerald-600" />
                <span>Generate &amp; Send Personal One-Time QR to User</span>
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Issuing a new QR automatically revokes any previous unused QR for that user.
              </p>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1.5">
                Select Registered User *
              </label>
              <select
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white font-bold"
              >
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name} ({u.email})
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-center gap-2 p-3 rounded-xl bg-indigo-50 border border-indigo-200 font-bold text-indigo-950 cursor-pointer">
              <input
                type="checkbox"
                checked={sendEmailFlag}
                onChange={(e) => setSendEmailFlag(e.target.checked)}
                className="accent-indigo-600"
              />
              <Mail className="w-4 h-4 text-indigo-600" />
              <span>Automatically email this QR Code to the user&apos;s inbox</span>
            </label>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 space-y-1">
              <div className="font-extrabold text-slate-800">
                How Single-Device QR Works:
              </div>
              <div>1. User scans QR from their email on their Android phone.</div>
              <div>2. AlertMinder verifies token, locks it to that device, and downloads the APK.</div>
              <div>3. Any second scan from another phone is blocked with &ldquo;QR Code Already Used&rdquo;.</div>
            </div>
          </div>

          <button
            type="submit"
            disabled={issuing || !selectedUserId}
            className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-extrabold inline-flex items-center justify-center gap-2 shadow-md cursor-pointer disabled:opacity-60"
          >
            <QrCode className="w-4 h-4" />
            <span>
              {issuing
                ? "Generating One-Time QR..."
                : "Generate & Issue Personal QR Code"}
            </span>
          </button>
        </form>
      </div>

      {/* Issued QR Codes Audit Table */}
      <div className="premium-card rounded-2xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
              Issued User QR Codes &amp; Device Claim Log ({tokens.length})
            </h2>
            <p className="text-xs text-slate-500">
              Track which user scanned their QR, on which device, and revoke or preview anytime.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="p-3.5">User</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5">Claimed Device / Time</th>
                <th className="p-3.5">Issued On</th>
                <th className="p-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {tokens.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-slate-500">
                    No personal QR Codes issued yet. Select a user above and click{" "}
                    <strong>Generate &amp; Issue Personal QR Code</strong>!
                  </td>
                </tr>
              ) : (
                tokens.map((t) => (
                  <tr key={t.id} className="hover:bg-blue-50/30">
                    <td className="p-3.5">
                      <div className="font-bold text-slate-900">
                        {t.user_name}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {t.user_email}
                      </div>
                    </td>
                    <td className="p-3.5">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold border uppercase ${statusBadge(
                          t.status
                        )}`}
                      >
                        {t.status === "active" && (
                          <CheckCircle2 className="w-3 h-3" />
                        )}
                        {t.status === "used" && <Lock className="w-3 h-3" />}
                        <span>
                          {t.status === "active"
                            ? "Active (Unused)"
                            : t.status === "used"
                            ? "Used (Locked)"
                            : t.status}
                        </span>
                      </span>
                    </td>
                    <td className="p-3.5 text-[11px] text-slate-700">
                      {t.used_device ? (
                        <>
                          <div className="font-bold">{t.used_device}</div>
                          <div className="text-slate-500">
                            {t.used_at
                              ? new Date(t.used_at).toLocaleString("en-IN")
                              : ""}
                          </div>
                        </>
                      ) : (
                        <span className="text-slate-400">Not scanned yet</span>
                      )}
                    </td>
                    <td className="p-3.5 text-[11px] text-slate-600">
                      {new Date(t.created_at).toLocaleString("en-IN")}
                    </td>
                    <td className="p-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => setPreviewToken(t)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-[#2563EB] font-bold cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View QR</span>
                        </button>
                        {t.status === "active" && (
                          <button
                            onClick={() => handleRevoke(t.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold cursor-pointer"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>Revoke</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* QR PREVIEW MODAL */}
      {previewToken && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewToken(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border-2 border-indigo-200 text-center space-y-4 animate-fade-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <div className="text-left">
                <div className="font-extrabold text-slate-900 text-sm">
                  {previewToken.user_name}
                </div>
                <div className="text-[11px] text-slate-500">
                  {previewToken.user_email}
                </div>
              </div>
              <button
                onClick={() => setPreviewToken(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-blue-50/70 border-2 border-dashed border-blue-300 inline-block">
              <QRCodeCanvas
                value={getScanUrl(previewToken.token)}
                size={200}
                level="H"
                includeMargin
              />
            </div>

            <div className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-xl p-2.5 font-semibold">
              🔒 Single-Device One-Time QR — Scanning downloads AlertMinder.apk
              once, then locks out all other devices.
            </div>

            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(getScanUrl(previewToken.token));
                  notify("One-Time QR Scan URL copied!");
                }}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#2563EB] font-bold cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Scan URL</span>
              </button>
              <a
                href={getScanUrl(previewToken.token)}
                target="_blank"
                rel="noreferrer"
                className="flex-1 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-bold"
              >
                Test Scan Page
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
