"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertOctagon,
  BellRing,
  CalendarClock,
  DownloadCloud,
  FileBarChart2,
  MailCheck,
  MonitorSmartphone,
  RefreshCw,
  UserCheck,
  Users,
} from "lucide-react";
import type { SystemLog } from "@/lib/types";

interface AdminOverviewResponse {
  stats: {
    total_users: number;
    active_users: number;
    verified_users: number;
    desktop_enabled_users: number;
    mobile_enabled_users: number;
    pro_users: number;
    active_reminders: number;
    pending_custom_alerts: number;
    total_tool_runs: number;
    unresolved_errors: number;
  };
  mostUsedTools: { name: string; count: number }[];
  categoryBreakdown: { category: string; count: number; amount: number }[];
  recentSystemLogs: SystemLog[];
}

export default function AdminExecutiveDashboardPage() {
  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/overview", { cache: "no-store" });
      if (res.ok) {
        setData(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/overview", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (active && json) setData(json);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const stats = data?.stats;
  const maxToolCount = data?.mostUsedTools?.[0]?.count || 1;
  const maxCatCount =
    Math.max(...(data?.categoryBreakdown?.map((c) => c.count) || [1])) || 1;

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Vibrant Admin ERP Command Header Banner */}
      <div className="rounded-2xl p-5 bg-gradient-to-r from-[#0F172A] via-[#1E1B4B] to-[#1D4ED8] text-white shadow-xl flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="inline-block px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-extrabold uppercase tracking-wider mb-1.5">
            Live Admin ERP
          </span>
          <h1 className="text-2xl font-extrabold text-white">
            Admin Executive Command Center
          </h1>
          <p className="text-xs sm:text-sm text-indigo-200 mt-0.5">
            Real-time oversight of users, desktop/mobile access, reminders, SMTP health &amp; APK/PWA distribution.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/settings/app-downloads"
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 text-xs font-extrabold shadow-md"
          >
            <DownloadCloud className="w-4 h-4" />
            <span>APK + PWA Files</span>
          </Link>
          <Link
            href="/admin/settings/email"
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white text-xs font-extrabold shadow-md"
          >
            <MailCheck className="w-4 h-4" />
            <span>SMTP / Email Settings</span>
          </Link>
          <button
            onClick={fetchOverview}
            className="p-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* 6 Vibrant Multi-Color ERP KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5">
        <div className="rounded-2xl p-4 bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-md shadow-blue-600/20">
          <div className="flex items-center justify-between text-xs text-blue-100 font-bold">
            <span>Total Users</span>
            <Users className="w-4 h-4 text-amber-300" />
          </div>
          <div className="text-2xl font-extrabold text-white mt-2">
            {stats?.total_users ?? "-"}
          </div>
          <div className="text-[11px] text-blue-100 mt-0.5">
            {stats?.pro_users ?? 0} PRO accounts
          </div>
        </div>

        <div className="rounded-2xl p-4 bg-gradient-to-br from-emerald-600 to-teal-700 text-white shadow-md shadow-emerald-600/20">
          <div className="flex items-center justify-between text-xs text-emerald-100 font-bold">
            <span>Active / Verified</span>
            <UserCheck className="w-4 h-4 text-emerald-200" />
          </div>
          <div className="text-2xl font-extrabold text-white mt-2">
            {stats?.active_users ?? "-"} / {stats?.verified_users ?? "-"}
          </div>
          <div className="text-[11px] text-emerald-100 mt-0.5">
            Email verified accounts
          </div>
        </div>

        <div className="rounded-2xl p-4 bg-gradient-to-br from-violet-600 to-purple-700 text-white shadow-md shadow-violet-600/20">
          <div className="flex items-center justify-between text-xs text-violet-100 font-bold">
            <span>Web / APK Access</span>
            <MonitorSmartphone className="w-4 h-4 text-amber-300" />
          </div>
          <div className="text-2xl font-extrabold text-white mt-2">
            {stats?.desktop_enabled_users ?? 0}W / {stats?.mobile_enabled_users ?? 0}M
          </div>
          <div className="text-[11px] text-violet-100 mt-0.5">
            Platform permissions
          </div>
        </div>

        <div className="rounded-2xl p-4 bg-gradient-to-br from-cyan-600 to-blue-700 text-white shadow-md shadow-cyan-600/20">
          <div className="flex items-center justify-between text-xs text-cyan-100 font-bold">
            <span>Active Reminders</span>
            <CalendarClock className="w-4 h-4 text-cyan-200" />
          </div>
          <div className="text-2xl font-extrabold text-white mt-2">
            {stats?.active_reminders ?? "-"}
          </div>
          <div className="text-[11px] text-cyan-100 mt-0.5">
            Recurring bills tracked
          </div>
        </div>

        <div className="rounded-2xl p-4 bg-gradient-to-br from-amber-500 to-orange-600 text-white shadow-md shadow-amber-500/25">
          <div className="flex items-center justify-between text-xs text-amber-50 font-bold">
            <span>Pending Alerts</span>
            <BellRing className="w-4 h-4 text-white" />
          </div>
          <div className="text-2xl font-extrabold text-white mt-2">
            {stats?.pending_custom_alerts ?? "-"}
          </div>
          <div className="text-[11px] text-amber-100 mt-0.5">
            Exact-time queue
          </div>
        </div>

        <div className="rounded-2xl p-4 bg-gradient-to-br from-rose-600 to-pink-700 text-white shadow-md shadow-rose-600/20">
          <div className="flex items-center justify-between text-xs text-rose-100 font-bold">
            <span>Open Errors</span>
            <AlertOctagon className="w-4 h-4 text-amber-200" />
          </div>
          <div className="text-2xl font-extrabold text-white mt-2">
            {stats?.unresolved_errors ?? 0}
          </div>
          <Link
            href="/admin/logs"
            className="text-[11px] text-amber-200 font-bold hover:underline mt-0.5 inline-block"
          >
            Inspect Logs &rarr;
          </Link>
        </div>
      </div>

      {/* Analytics Charts Grid — Distinct Color-Bordered Areas */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Most Used Tools Graph */}
        <div className="premium-card rounded-2xl p-5 border-t-4 border-t-blue-600 bg-gradient-to-b from-blue-50/35 to-white">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-2">
              <Activity className="w-4 h-4 text-[#2563EB]" />
              Most Used Utility Tools ({stats?.total_tool_runs ?? 0} total runs)
            </h2>
            <Link
              href="/admin/reports"
              className="text-xs text-[#2563EB] font-bold hover:underline inline-flex items-center gap-1"
            >
              <FileBarChart2 className="w-3.5 h-3.5" />
              <span>User Reports</span>
            </Link>
          </div>

          <div className="space-y-3">
            {(data?.mostUsedTools || []).length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                No tool runs recorded yet.
              </div>
            ) : (
              data?.mostUsedTools.map((tool) => {
                const pct = Math.max(
                  8,
                  Math.round((tool.count / maxToolCount) * 100)
                );
                return (
                  <div key={tool.name} className="text-xs">
                    <div className="flex justify-between mb-1">
                      <span className="font-semibold text-slate-700">
                        {tool.name}
                      </span>
                      <span className="font-bold text-slate-900">
                        {tool.count} runs
                      </span>
                    </div>
                    <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-[#2563EB] to-indigo-500 rounded-full transition-all duration-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Registered Bill Categories Distribution Graph */}
        <div className="premium-card rounded-2xl p-5 border-t-4 border-t-amber-500 bg-gradient-to-b from-amber-50/35 to-white">
          <h2 className="text-sm sm:text-base font-bold text-slate-900 mb-4">
            Platform-Wide Bill Categories &amp; Volume
          </h2>
          <div className="space-y-3">
            {(data?.categoryBreakdown || []).length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                No active bill reminders across users yet.
              </div>
            ) : (
              data?.categoryBreakdown.map((cat) => {
                const pct = Math.max(
                  10,
                  Math.round((cat.count / maxCatCount) * 100)
                );
                return (
                  <div key={cat.category} className="text-xs">
                    <div className="flex justify-between mb-1">
                      <span className="font-semibold text-slate-700">
                        {cat.category}
                      </span>
                      <span className="text-slate-600">
                        <strong>{cat.count}</strong> items &bull;{" "}
                        <strong>₹{cat.amount.toLocaleString("en-IN")}</strong>
                      </span>
                    </div>
                    <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-amber-400 to-orange-500 rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Recent System & Error Diagnostics Feed */}
      <div className="premium-card rounded-2xl overflow-hidden border-t-4 border-t-violet-600">
        <div className="px-5 py-4 bg-violet-50/60 border-b-2 border-violet-200 flex items-center justify-between">
          <h2 className="text-sm sm:text-base font-bold text-slate-900">
            Live System, Auth, SMTP &amp; Error Diagnostics
          </h2>
          <Link
            href="/admin/logs"
            className="text-xs font-bold text-[#2563EB] hover:underline"
          >
            View All Logs &rarr;
          </Link>
        </div>
        <div className="divide-y divide-slate-100">
          {(data?.recentSystemLogs || []).slice(0, 6).map((log) => (
            <div
              key={log.id}
              className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`px-2 py-0.5 rounded font-bold uppercase text-[10px] ${
                    log.level === "error"
                      ? "bg-rose-100 text-rose-800"
                      : log.level === "warn"
                      ? "bg-amber-100 text-amber-800"
                      : "bg-blue-100 text-blue-800"
                  }`}
                >
                  {log.level}
                </span>
                <span className="font-bold text-slate-800">[{log.source}]</span>
                <span className="text-slate-600 truncate">{log.message}</span>
              </div>
              <span className="text-slate-400 text-[11px]">
                {new Date(log.created_at).toLocaleString("en-IN")}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
