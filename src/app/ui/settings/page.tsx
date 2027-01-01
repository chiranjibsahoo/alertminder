"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Calendar,
  CalendarCheck2,
  Clock,
  Download,
  HelpCircle,
  RotateCcw,
  Settings,
  Smartphone,
  Upload,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { GoogleCalendarConnectModal } from "@/components/GoogleCalendarConnectModal";
import { BackupExportCard } from "@/components/v2/BackupExportCard";
import { useV2 } from "@/components/v2/UiProvider";
import { formatShortDate } from "@/lib/v2/dates";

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
            <span>Settings &amp; Help</span>
          </h1>
          <p className="text-sm text-[#4a5d7a] mt-0.5">
            Manage your plan, Google Calendar sync, mobile app downloads, or switch interface versions.
          </p>
        </div>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-2xl bg-white border border-[#d5deea] hover:bg-slate-50 text-[#10233f] text-sm font-semibold"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Dashboard</span>
        </Link>
      </div>

      {/* Plan Management */}
      {user && user.role !== "admin" && (
        <section className="v2-card rounded-[20px] p-5 space-y-3 bg-white border border-[#d5deea]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-[#10233f]">
                Manage plan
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
              {isProActive ? "Manage plan" : "Upgrade plan"}
            </button>
          </div>
        </section>
      )}

      {/* Google Calendar Sync (moved from sidebar under Phase 2 iconSidebar) */}
      {user && (
        <section className="v2-card rounded-[20px] p-5 bg-white border border-[#d5deea] flex flex-wrap items-center justify-between gap-3">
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

      {/* Mobile App Downloads (moved from sidebar under Phase 2 iconSidebar) */}
      {platform !== "apk" && (
        <section className="v2-card rounded-[20px] p-5 bg-white border border-[#d5deea] flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-base font-extrabold text-[#10233f] flex items-center gap-2">
              <Smartphone className="w-5 h-5 text-[#1d5be0]" />
              <span>Pocket Mobile App</span>
            </h2>
            <p className="text-sm text-[#4a5d7a]">
              Install the Android APK or Web App using the same synced login.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={apkHref}
              download
              className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-2xl bg-[#1d5be0] hover:bg-[#1748b8] text-white text-sm font-bold"
            >
              <Download className="w-4 h-4" />
              <span>Get APK</span>
            </a>
            <button
              type="button"
              onClick={triggerPwaInstall}
              className="min-h-[44px] px-4 py-2 rounded-2xl bg-white hover:bg-slate-50 border border-[#d5deea] text-[#10233f] text-sm font-bold cursor-pointer"
            >
              {canInstallPwa ? "Install PWA" : "Web App"}
            </button>
          </div>
        </section>
      )}

      {/* Backup & Export (Phase 3 Item 28) */}
      {user && fBackupExport && <BackupExportCard />}

      {/* Help: How Sync & Auto-Fill Works (moved from Dashboard card per F7) */}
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
            Interface version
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
          <span>Switch to Classic</span>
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
