"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Calendar,
  CalendarCheck2,
  Check,
  Clock,
  Download,
  Globe,
  HelpCircle,
  Moon,
  Palette,
  RotateCcw,
  Settings,
  Smartphone,
  Sun,
  Upload,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { GoogleCalendarConnectModal } from "@/components/GoogleCalendarConnectModal";
import { BackupExportCard } from "@/components/v2/BackupExportCard";
import { useV2, useV2Prefs } from "@/components/v2/UiProvider";
import { formatShortDate } from "@/lib/v2/dates";
import type { V2ThemeMode } from "@/lib/v2/store";

export default function V2SettingsAndHelpPage() {
  const {
    user,
    quota,
    platform,
    downloads,
    canInstallPwa,
    triggerPwaInstall,
    openUpgradeModal,
    refreshSession,
    notify,
  } = useAuth();
  const [gcalModalOpen, setGcalModalOpen] = useState(false);
  const fBackupExport = useV2("backupExport");
  const fThemes = useV2("themes");
  const fLanguages = useV2("languages");
  const { themeMode, resolvedTheme, setThemeMode, language, setLanguage, t } =
    useV2Prefs();

  const isProActive = Boolean(
    user && (!quota?.is_free || user.plan_status === "pro")
  );
  const apkHref = downloads?.apk_download_url || "/downloads/AlertMinder.apk";

  const handleDisconnectGcal = async () => {
    const res = await fetch("/api/google-calendar/disconnect", {
      method: "POST",
    });
    if (res.ok) {
      await refreshSession();
      notify("Google Calendar disconnected.");
    }
  };

  return (
    <div className="space-y-5 max-w-3xl mx-auto">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#10233f] flex items-center gap-2">
            <Settings className="w-6 h-6 text-[#1d5be0]" />
            <span>{t("settings.title")}</span>
          </h1>
          <p className="text-sm text-[#4a5d7a] mt-0.5">
            {t("settings.subtitle")}
          </p>
        </div>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-2xl bg-white border border-[#d5deea] hover:bg-slate-50 text-[#10233f] text-sm font-semibold"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t("settings.dashboard")}</span>
        </Link>
      </div>

      {/* Phase 4 Item 4: Themes & Dark Mode with Visual Mini-Previews */}
      {fThemes && (
        <section className="v2-card rounded-[20px] p-5 space-y-4 bg-white border border-[#d5deea] border-t-[4px] border-t-indigo-600">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-[#10233f] flex items-center gap-2">
                <Palette className="w-5 h-5 text-[#1d5be0]" />
                <span>{t("settings.appearance")}</span>
              </h2>
              <p className="text-sm text-[#4a5d7a] mt-0.5">
                Applied before first paint so switching never flashes. Currently{" "}
                <strong className="text-[#10233f] capitalize">
                  {resolvedTheme}
                </strong>
                .
              </p>
            </div>
          </div>

          <div
            role="radiogroup"
            aria-label="Theme mode"
            className="grid grid-cols-1 sm:grid-cols-3 gap-3"
          >
            {(
              [
                {
                  id: "light" as V2ThemeMode,
                  title: t("settings.themeLight"),
                  desc: "Crisp daylight surface",
                  icon: Sun,
                  previewBg: "linear-gradient(135deg, #eef3fc 0%, #ffffff 100%)",
                  previewBar: "#2563EB",
                  previewCard: "#ffffff",
                  previewBorder: "#cbd5e1",
                },
                {
                  id: "dark" as V2ThemeMode,
                  title: t("settings.themeDark"),
                  desc: "Low-glare night mode",
                  icon: Moon,
                  previewBg: "linear-gradient(135deg, #0b1322 0%, #142034 100%)",
                  previewBar: "#8db4ff",
                  previewCard: "#1b2a42",
                  previewBorder: "#2e415e",
                },
                {
                  id: "clock" as V2ThemeMode,
                  title: t("settings.themeClock"),
                  desc: t("settings.themeClockDesc"),
                  icon: Clock,
                  previewBg:
                    "linear-gradient(135deg, #eef3fc 0%, #eef3fc 50%, #0f1724 50%, #18243a 100%)",
                  previewBar: "#4f46e5",
                  previewCard: "#ffffff",
                  previewBorder: "#93c5fd",
                },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const selected = themeMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => {
                    setThemeMode(opt.id);
                    notify(`Theme set to ${opt.title}.`);
                  }}
                  className={`text-left p-3 rounded-2xl border-2 transition cursor-pointer space-y-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d5be0] ${
                    selected
                      ? "border-[#2563EB] bg-blue-50/50 shadow-sm"
                      : "border-[#d5deea] bg-white hover:border-blue-300"
                  }`}
                >
                  {/* Visual Mini-Preview */}
                  <div
                    className="h-16 rounded-xl border p-2 flex flex-col justify-between overflow-hidden"
                    style={{
                      background: opt.previewBg,
                      borderColor: opt.previewBorder,
                    }}
                    aria-hidden="true"
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: opt.previewBar }}
                      />
                      <span
                        className="h-1.5 w-12 rounded-full opacity-80"
                        style={{ backgroundColor: opt.previewBar }}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <div
                        className="h-5 rounded-md border"
                        style={{
                          backgroundColor: opt.previewCard,
                          borderColor: opt.previewBorder,
                        }}
                      />
                      <div
                        className="h-5 rounded-md border opacity-85"
                        style={{
                          backgroundColor: opt.previewCard,
                          borderColor: opt.previewBorder,
                        }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold text-[#10233f] flex items-center gap-1.5">
                        <Icon className="w-4 h-4 text-[#1d5be0]" />
                        <span>{opt.title}</span>
                      </div>
                      <div className="text-xs text-[#4a5d7a] mt-0.5">
                        {opt.desc}
                      </div>
                    </div>
                    {selected && (
                      <span className="w-6 h-6 rounded-full bg-[#2563EB] text-white flex items-center justify-center shrink-0">
                        <Check className="w-3.5 h-3.5" />
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Phase 4 Item 27: Languages (English & Hindi) */}
      {fLanguages && (
        <section className="v2-card rounded-[20px] p-5 space-y-3 bg-white border border-[#d5deea] border-t-[4px] border-t-cyan-600">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-[#10233f] flex items-center gap-2">
                <Globe className="w-5 h-5 text-[#1d5be0]" />
                <span>{t("settings.language")}</span>
              </h2>
              <p className="text-sm text-[#4a5d7a] mt-0.5">
                {t("settings.languageDesc")}
              </p>
            </div>
            <div
              role="radiogroup"
              aria-label="Interface language"
              className="inline-flex rounded-xl border-[1.5px] border-[#d5deea] bg-slate-50 p-1 gap-1"
            >
              <button
                type="button"
                role="radio"
                aria-checked={language === "en"}
                onClick={() => {
                  setLanguage("en");
                  notify("Language switched to English.");
                }}
                className={`min-h-[40px] px-4 rounded-lg text-sm font-extrabold cursor-pointer transition ${
                  language === "en"
                    ? "bg-[#2563EB] text-white shadow-xs"
                    : "text-slate-700 hover:bg-white"
                }`}
              >
                English
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={language === "hi"}
                onClick={() => {
                  setLanguage("hi");
                  notify("भाषा हिंदी में बदल दी गई।");
                }}
                className={`min-h-[40px] px-4 rounded-lg text-sm font-extrabold cursor-pointer transition ${
                  language === "hi"
                    ? "bg-[#2563EB] text-white shadow-xs"
                    : "text-slate-700 hover:bg-white"
                }`}
              >
                हिन्दी (Hindi)
              </button>
            </div>
          </div>
          {language === "hi" && (
            <p className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
              {t("settings.hindiReviewNote")}
            </p>
          )}
        </section>
      )}

      {/* Plan Management */}
      {user && user.role !== "admin" && (
        <section className="v2-card rounded-[20px] p-5 space-y-3 bg-white border border-[#d5deea] border-t-[4px] border-t-emerald-600">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-[#10233f]">
                {t("settings.managePlan")}
              </h2>
              <p className="text-sm text-[#4a5d7a] mt-0.5">
                Current package:{" "}
                <strong className="text-[#10233f]">
                  {quota?.plan_name || `${user.package_type} Plan`}
                </strong>
              </p>
            </div>
            <span
              className={`px-3 py-1 rounded-full text-xs font-bold ${
                isProActive
                  ? "bg-emerald-50 text-[#1b6e47] border border-emerald-200"
                  : "bg-amber-50 text-[#8a5300] border border-amber-200"
              }`}
            >
              {isProActive ? "Active Pro" : "Free"}
            </span>
          </div>

          {user.subscription_end_date && (
            <div className="text-sm text-[#4a5d7a] flex items-center gap-1.5">
              <CalendarCheck2 className="w-4 h-4 text-[#1d5be0]" />
              <span>
                Valid till {formatShortDate(user.subscription_end_date)}
              </span>
            </div>
          )}

          {quota && (
            <div className="grid grid-cols-3 gap-2.5 text-sm pt-1">
              <div className="p-3 rounded-2xl bg-[#f4f8fd] border border-[#d5deea]">
                <div className="text-xs text-[#4a5d7a]">Reminders</div>
                <strong className="text-[#10233f] tabular-nums">
                  {quota.reminders_used} /{" "}
                  {quota.reminders_limit < 0 ? "∞" : quota.reminders_limit}
                </strong>
              </div>
              <div className="p-3 rounded-2xl bg-[#f4f8fd] border border-[#d5deea]">
                <div className="text-xs text-[#4a5d7a]">Alerts</div>
                <strong className="text-[#10233f] tabular-nums">
                  {quota.alerts_used} /{" "}
                  {quota.alerts_limit < 0 ? "∞" : quota.alerts_limit}
                </strong>
              </div>
              <div className="p-3 rounded-2xl bg-[#f4f8fd] border border-[#d5deea]">
                <div className="text-xs text-[#4a5d7a]">Doc scans</div>
                <strong className="text-[#10233f] tabular-nums">
                  {quota.uploads_used} /{" "}
                  {quota.uploads_limit < 0 ? "∞" : quota.uploads_limit}
                </strong>
              </div>
            </div>
          )}

          <div className="pt-1">
            <button
              type="button"
              onClick={() => openUpgradeModal()}
              className="min-h-[44px] px-4 py-2 rounded-2xl bg-[#1d5be0] hover:bg-[#1748b8] text-white text-sm font-bold cursor-pointer"
            >
              {isProActive ? t("settings.managePlan") : "Upgrade plan"}
            </button>
          </div>
        </section>
      )}

      {/* Google Calendar Sync */}
      {user && (
        <section className="v2-card rounded-[20px] p-5 bg-white border border-[#d5deea] border-t-[4px] border-t-[#2563EB] flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Calendar className="w-5 h-5 text-[#1d5be0]" />
              <h2 className="text-base font-extrabold text-[#10233f]">
                Google Calendar
              </h2>
              {user.google_calendar_connected && (
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-[#1b6e47] border border-emerald-200 text-xs font-bold">
                  Synced
                </span>
              )}
            </div>
            <p className="text-sm text-[#4a5d7a]">
              {user.google_calendar_connected
                ? `Linked to ${user.google_calendar_email || user.email}. New reminders and alerts sync automatically.`
                : "Connect your Google account so reminders and exact-time alerts appear on your calendar."}
            </p>
          </div>

          {user.google_calendar_connected ? (
            <button
              type="button"
              onClick={handleDisconnectGcal}
              className="min-h-[44px] px-4 py-2 rounded-2xl bg-slate-100 hover:bg-rose-50 hover:text-[#b3261e] text-[#10233f] text-sm font-bold cursor-pointer transition"
            >
              Disconnect Calendar
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setGcalModalOpen(true)}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-2xl bg-[#1d5be0] hover:bg-[#1748b8] text-white text-sm font-bold cursor-pointer transition"
            >
              <Calendar className="w-4 h-4" />
              <span>Connect Google Calendar</span>
            </button>
          )}
        </section>
      )}

      {/* Mobile App Downloads (Android APK + iPhone iOS PWA) */}
      {platform !== "apk" && (
        <section className="v2-card rounded-[20px] p-5 bg-white border border-[#d5deea] border-t-[4px] border-t-violet-600 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <h2 className="text-base font-extrabold text-[#10233f] flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-[#1d5be0]" />
                <span>Pocket Mobile App (Android APK &amp; iPhone PWA)</span>
              </h2>
              <p className="text-sm text-[#4a5d7a]">
                Install the signed Android APK v2.0 or add AlertMinder as a standalone iPhone App using the same synced login.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={apkHref}
                download
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-2xl bg-[#1d5be0] hover:bg-[#1748b8] text-white text-sm font-bold"
              >
                <Download className="w-4 h-4" />
                <span>Get Android APK (v2.0)</span>
              </a>
              <button
                type="button"
                onClick={triggerPwaInstall}
                className="min-h-[44px] px-4 py-2 rounded-2xl bg-white hover:bg-slate-50 border border-[#d5deea] text-[#10233f] text-sm font-bold cursor-pointer"
              >
                {canInstallPwa ? "Install Web App (PWA)" : "Install PWA"}
              </button>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#f4f8fd] border border-[#d5deea] text-xs space-y-1.5">
            <div className="font-extrabold text-[#10233f]">
              Install on iPhone / iPad (iOS Safari PWA)
            </div>
            <ol className="list-decimal list-inside space-y-1 text-[#4a5d7a]">
              <li>
                Open <strong className="text-[#10233f]">https://alertminder.vercel.app</strong> in{" "}
                <strong className="text-[#10233f]">Safari</strong> on your iPhone.
              </li>
              <li>
                Tap the <strong className="text-[#10233f]">Share</strong> button (square with upward arrow) at the bottom bar.
              </li>
              <li>
                Scroll down and tap <strong className="text-[#10233f]">Add to Home Screen</strong> &rarr; <strong className="text-[#10233f]">Add</strong>. Launch AlertMinder full-screen from your Home Screen with the exact same synced account.
              </li>
            </ol>
          </div>
        </section>
      )}

      {/* Backup & Export (Phase 3 Item 28) */}
      {user && fBackupExport && <BackupExportCard />}

      {/* Help: How Sync & Auto-Fill Works */}
      <section className="v2-card rounded-[20px] p-5 space-y-4 bg-white border border-[#d5deea]">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-extrabold text-[#10233f] flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-[#1d5be0]" />
            <span>Help: How Sync &amp; Auto-Fill Work</span>
          </h2>
          <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-[#4a5d7a] text-xs font-semibold capitalize">
            Device: {platform}
          </span>
        </div>

        <p className="text-sm text-[#4a5d7a]">
          Your policies, bills, and alerts stay synced across Desktop Web, PWA,
          and the Android Mobile App automatically.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
          <div className="p-3.5 rounded-2xl bg-[#f4f8fd] border border-[#d5deea] space-y-1">
            <Upload className="w-4 h-4 text-[#1d5be0]" />
            <div className="font-bold text-[#10233f]">1. Scan or upload</div>
            <p className="text-xs text-[#4a5d7a]">
              Upload a PDF or photo receipt on the Records page to extract key
              policy numbers, amounts, and due dates automatically.
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#f4f8fd] border border-[#d5deea] space-y-1">
            <Clock className="w-4 h-4 text-[#1d5be0]" />
            <div className="font-bold text-[#10233f]">2. Timely alerts</div>
            <p className="text-xs text-[#4a5d7a]">
              Receive email and push alerts before bills are due and at the
              exact minute for scheduled meetings, calls, or tasks.
            </p>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#f4f8fd] border border-[#d5deea] space-y-1">
            <Smartphone className="w-4 h-4 text-[#1d5be0]" />
            <div className="font-bold text-[#10233f]">3. Mark paid or done</div>
            <p className="text-xs text-[#4a5d7a]">
              Marking a recurring bill paid automatically advances its next due
              date across both web and mobile.
            </p>
          </div>
        </div>
      </section>

      {/* Switch to Classic (Plain <a> tag, NEVER <Link>, per Section 3) */}
      <section className="v2-card rounded-[20px] p-5 bg-white border border-[#d5deea] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-extrabold text-[#10233f]">
            {t("settings.interfaceVersion")}
          </h2>
          <p className="text-sm text-[#4a5d7a] mt-0.5">
            You are viewing the V2 interface. Switch back to Classic anytime
            without losing any records or alerts.
          </p>
        </div>
        {/* Plain <a> required by upgrade spec Section 3 so Next.js Link prefetch never toggles the UI cookie */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a
          href="/ui/classic"
          className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-2xl border border-[#d5deea] bg-white hover:bg-slate-50 text-[#10233f] text-sm font-bold"
        >
          <RotateCcw className="w-4 h-4" />
          <span>{t("settings.switchClassic")}</span>
        </a>
      </section>

      {gcalModalOpen && (
        <GoogleCalendarConnectModal
          registeredEmail={user?.email}
          returnTo="/ui/settings"
          onClose={() => setGcalModalOpen(false)}
          onConnected={async (linkedEmail) => {
            await refreshSession();
            notify(
              `Google Calendar connected with ${linkedEmail}! All new reminders & alerts will auto-sync.`
            );
          }}
          onNotify={notify}
        />
      )}
    </div>
  );
}
