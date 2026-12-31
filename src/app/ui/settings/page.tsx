"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarCheck2,
  Clock,
  HelpCircle,
  RotateCcw,
  Settings,
  Smartphone,
  Upload,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";

export default function V2SettingsAndHelpPage() {
  const { user, quota, platform, openUpgradeModal } = useAuth();
  const isProActive = Boolean(user && (!quota?.is_free || user.plan_status === "pro"));

  return (
    <div className="space-y-5 animate-fade-up max-w-3xl mx-auto">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 flex items-center gap-2">
            <Settings className="w-6 h-6 text-[#2563EB]" />
            <span>Settings &amp; Help</span>
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Manage your plan, view how AlertMinder syncs, or switch interface versions.
          </p>
        </div>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Dashboard</span>
        </Link>
      </div>

      {/* Plan Management */}
      {user && user.role !== "admin" && (
        <section className="premium-card rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Manage plan
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Current package:{" "}
                <strong className="text-slate-900">
                  {quota?.plan_name || `${user.package_type} Plan`}
                </strong>
              </p>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-xs font-extrabold ${
                isProActive
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-amber-100 text-amber-900"
              }`}
            >
              {isProActive ? "Active Pro" : "Free"}
            </span>
          </div>

          {user.subscription_end_date && (
            <div className="text-xs text-slate-700 flex items-center gap-1.5">
              <CalendarCheck2 className="w-4 h-4 text-[#2563EB]" />
              <span>Valid till {user.subscription_end_date}</span>
            </div>
          )}

          {quota && (
            <div className="grid grid-cols-3 gap-2 text-xs pt-1">
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-slate-500">Reminders</div>
                <strong className="text-slate-900 text-sm">
                  {quota.reminders_used} /{" "}
                  {quota.reminders_limit < 0 ? "∞" : quota.reminders_limit}
                </strong>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-slate-500">Alerts</div>
                <strong className="text-slate-900 text-sm">
                  {quota.alerts_used} /{" "}
                  {quota.alerts_limit < 0 ? "∞" : quota.alerts_limit}
                </strong>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-slate-500">Doc scans</div>
                <strong className="text-slate-900 text-sm">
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
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
            >
              {isProActive ? "Manage plan" : "Upgrade plan"}
            </button>
          </div>
        </section>
      )}

      {/* Help: How Sync & Auto-Fill Works (moved from Dashboard card per F7) */}
      <section className="premium-card rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-[#2563EB]" />
            <span>Help: How Sync &amp; Auto-Fill Work</span>
          </h2>
          <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-xs font-bold capitalize">
            Device: {platform}
          </span>
        </div>

        <p className="text-sm text-slate-600">
          Your policies, bills, and alerts stay synced across Desktop Web, PWA,
          and the Android Mobile App automatically.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <Upload className="w-4 h-4 text-[#2563EB]" />
            <div className="font-bold text-slate-900">1. Scan or upload</div>
            <p className="text-slate-600">
              Upload a PDF or photo receipt on the Records page to extract key
              policy numbers, amounts, and due dates automatically.
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <Clock className="w-4 h-4 text-[#2563EB]" />
            <div className="font-bold text-slate-900">2. Timely alerts</div>
            <p className="text-slate-600">
              Receive email and push alerts before bills are due and at the
              exact minute for scheduled meetings, calls, or tasks.
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
            <Smartphone className="w-4 h-4 text-[#2563EB]" />
            <div className="font-bold text-slate-900">3. Mark paid or done</div>
            <p className="text-slate-600">
              Marking a recurring bill paid automatically advances its next due
              date across both web and mobile.
            </p>
          </div>
        </div>
      </section>

      {/* Switch to Classic (Plain <a> tag, NEVER <Link>, per Section 3) */}
      <section className="premium-card rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-extrabold text-slate-900">
            Interface version
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            You are viewing the V2 interface. Switch back to Classic anytime
            without losing any records or alerts.
          </p>
        </div>
        {/* Plain <a> required by upgrade spec Section 3 so Next.js Link prefetch never toggles the UI cookie */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a
          href="/ui/classic"
          className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold"
        >
          <RotateCcw className="w-4 h-4" />
          <span>Switch to Classic</span>
        </a>
      </section>
    </div>
  );
}
