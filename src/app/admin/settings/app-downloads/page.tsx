"use client";

import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  Copy,
  Download,
  Globe,
  RefreshCw,
  Save,
  Smartphone,
} from "lucide-react";
import { QRCodeCanvas } from "qrcode.react";
import { useAuth } from "@/components/AuthProvider";
import type { AppDownloadSettings } from "@/lib/types";

export default function AdminAppDownloadsSettingsPage() {
  const { notify } = useAuth();
  const [cfg, setCfg] = useState<AppDownloadSettings | null>(null);
  const [saving, setSaving] = useState(false);
  const [origin] = useState(() =>
    typeof window !== "undefined" ? window.location.origin : "http://localhost:3000"
  );

  useEffect(() => {
    fetch("/api/admin/settings", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d.downloads) setCfg(d.downloads);
      });
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cfg) return;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ section: "downloads", settings: cfg }),
      });
      if (res.ok) {
        notify("APK & PWA distribution settings saved!");
      }
    } finally {
      setSaving(false);
    }
  };

  if (!cfg) {
    return (
      <div className="p-10 text-center text-xs text-slate-500">
        Loading APK &amp; PWA Package Settings...
      </div>
    );
  }

  const fullApkUrl = cfg.apk_download_url.startsWith("http")
    ? cfg.apk_download_url
    : `${origin}${cfg.apk_download_url}`;
  const fullPwaBundleUrl = cfg.pwa_bundle_url.startsWith("http")
    ? cfg.pwa_bundle_url
    : `${origin}${cfg.pwa_bundle_url}`;
  const fullPwaInstallUrl = cfg.pwa_install_url.startsWith("http")
    ? cfg.pwa_install_url
    : `${origin}${cfg.pwa_install_url}`;

  return (
    <div className="space-y-6 animate-fade-up">
      <div>
        <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-bold">
          Settings &rarr; Mobile APK + PWA Distribution
        </span>
        <h1 className="text-2xl font-extrabold text-slate-900 mt-2">
          Android Mobile APK &amp; PWA Files Management
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Separate download packages, shareable links, and QR codes for synced Mobile APK and Web PWA users.
        </p>
      </div>

      {/* Two Dedicated Distribution Cards: 1) Android APK  2) PWA Package */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* CARD 1: ANDROID APK FILE */}
        <div
          data-allow-copy="true"
          className="premium-card rounded-2xl p-6 border-2 border-amber-200 flex flex-col justify-between space-y-5"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-bold">
                <Smartphone className="w-3.5 h-3.5" />
                1. Android Mobile App (.APK)
              </span>
              <span className="text-xs font-bold text-emerald-700 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> v{cfg.apk_version} Ready
              </span>
            </div>

            <h2 className="text-lg font-extrabold text-slate-900">
              AlertMinder Signed Android APK
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Package: <code className="font-bold">{cfg.apk_package_name}</code> &bull;{" "}
              {cfg.apk_min_android}. Uses the exact same User Login ID &amp; Password as the Desktop Web Panel with real-time sync and Admin mobile access enforcement.
            </p>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs">
              <code className="truncate text-slate-700">{fullApkUrl}</code>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(fullApkUrl);
                  notify("APK Download Link copied!");
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-bold shrink-0 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Link</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-100">
            <div className="p-2.5 bg-white border border-slate-200 rounded-xl">
              <QRCodeCanvas value={fullApkUrl} size={96} />
            </div>
            <div className="flex-1 space-y-2 min-w-[180px]">
              <a
                href={cfg.apk_download_url}
                download="AlertMinder.apk"
                className="flex items-center justify-center gap-2 w-full py-3 px-4 rounded-xl bg-gradient-to-r from-[#F59E0B] to-amber-500 hover:from-amber-500 hover:to-orange-500 text-slate-950 font-extrabold text-xs sm:text-sm shadow-md"
              >
                <Download className="w-4 h-4" />
                <span>Download APK File</span>
              </a>
              <p className="text-[11px] text-slate-500 text-center">
                Scan QR on Android phone or download `.apk` directly
              </p>
            </div>
          </div>
        </div>

        {/* CARD 2: PWA FILE & INSTALLER */}
        <div
          data-allow-copy="true"
          className="premium-card rounded-2xl p-6 border-2 border-blue-200 flex flex-col justify-between space-y-5"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-100 text-[#2563EB] text-xs font-bold">
                <Globe className="w-3.5 h-3.5" />
                2. Progressive Web App (PWA Package)
              </span>
              <span className="text-xs font-bold text-emerald-700 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> SW + Manifest Active
              </span>
            </div>

            <h2 className="text-lg font-extrabold text-slate-900">
              AlertMinder Installable PWA Bundle
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Works across Android Chrome, iOS Safari (&quot;Add to Home Screen&quot;), Windows &amp; macOS Desktop with offline Service Worker (`sw.js`), Web App Manifest (`192x192` &amp; `512x512` icons), and Web Push notifications.
            </p>

            <div className="space-y-2 text-xs">
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                <span className="text-slate-500 shrink-0">PWA File ZIP:</span>
                <code className="truncate text-slate-700">{fullPwaBundleUrl}</code>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(fullPwaBundleUrl);
                    notify("PWA Package ZIP link copied!");
                  }}
                  className="px-2 py-1 rounded bg-white border border-slate-200 font-bold shrink-0 cursor-pointer"
                >
                  Copy
                </button>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                <span className="text-slate-500 shrink-0">Direct Install URL:</span>
                <code className="truncate text-slate-700">{fullPwaInstallUrl}</code>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(fullPwaInstallUrl);
                    notify("PWA Install link copied!");
                  }}
                  className="px-2 py-1 rounded bg-white border border-slate-200 font-bold shrink-0 cursor-pointer"
                >
                  Copy
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-100">
            <div className="p-2.5 bg-white border border-slate-200 rounded-xl">
              <QRCodeCanvas value={fullPwaInstallUrl} size={96} />
            </div>
            <div className="flex-1 space-y-2 min-w-[180px]">
              <a
                href={cfg.pwa_bundle_url}
                download="AlertMinder-PWA-Package.zip"
                className="flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-extrabold text-xs sm:text-sm shadow-md"
              >
                <Download className="w-4 h-4" />
                <span>Download PWA Package (.ZIP)</span>
              </a>
              <a
                href="/manifest.webmanifest"
                target="_blank"
                rel="noopener noreferrer"
                className="block text-center text-[11px] text-[#2563EB] font-bold hover:underline"
              >
                Inspect Live manifest.webmanifest &rarr;
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Configure Custom Links / Release Metadata */}
      <form
        onSubmit={handleSave}
        className="premium-card rounded-2xl p-6 space-y-4 text-xs sm:text-sm"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2 font-bold text-slate-900">
            <RefreshCw className="w-4 h-4 text-[#2563EB]" />
            <span>Configure Download Links &amp; Release Metadata</span>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? "Saving..." : "Save Distribution Settings"}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              APK Download Path or External URL
            </label>
            <input
              value={cfg.apk_download_url}
              onChange={(e) =>
                setCfg({ ...cfg, apk_download_url: e.target.value })
              }
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              APK Version
            </label>
            <input
              value={cfg.apk_version}
              onChange={(e) => setCfg({ ...cfg, apk_version: e.target.value })}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              PWA Bundle ZIP Path / URL
            </label>
            <input
              value={cfg.pwa_bundle_url}
              onChange={(e) =>
                setCfg({ ...cfg, pwa_bundle_url: e.target.value })
              }
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200"
            />
          </div>
        </div>

        <div className="text-xs">
          <label className="block font-bold text-slate-700 mb-1">
            Release Notes (Included in User Welcome Emails)
          </label>
          <input
            value={cfg.apk_release_notes}
            onChange={(e) =>
              setCfg({ ...cfg, apk_release_notes: e.target.value })
            }
            className="w-full px-3 py-2.5 rounded-xl border border-slate-200"
          />
        </div>
      </form>
    </div>
  );
}
