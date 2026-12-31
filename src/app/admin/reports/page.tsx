"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  BellRing,
  CheckCircle2,
  Crown,
  Download,
  FileBarChart2,
  Lock,
  Phone,
  RefreshCw,
  Search,
  Users,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import type { UpgradeRequest, UserProfile } from "@/lib/types";

interface UserReportRow {
  user: UserProfile;
  active_reminders: number;
  completed_reminders: number;
  total_reminders: number;
  total_bill_amount: number;
  pending_alerts: number;
  total_alerts: number;
  doc_uploads_count: number;
  tools_used_count: number;
  tools_used_breakdown?: { name: string; count: number }[];
  plan_name?: string;
  is_free_plan?: boolean;
  is_locked_now?: boolean;
  lock_reason_short?: string | null;
  is_renewed_active?: boolean;
  days_until_expiry?: number | null;
  limits?: {
    reminders: number;
    alerts: number;
    uploads: number;
    tools: number;
  };
  latest_inquiry?: UpgradeRequest | null;
  pending_inquiry_count?: number;
  categories_registered: string[];
}

function fmtLimit(used: number, limit?: number): string {
  if (limit === undefined || limit < 0) return `${used} / ∞`;
  return `${used} / ${limit}`;
}

export default function AdminReportsPage() {
  const { notify } = useAuth();
  const [rows, setRows] = useState<UserReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [customDaysMap, setCustomDaysMap] = useState<Record<string, string>>({});
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<
    | "all"
    | "locked"
    | "has_inquiry"
    | "push_renewal"
    | "renewed"
    | "free_active"
  >("all");

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/overview", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setRows(
          (data.userReports || []).filter(
            (r: UserReportRow) => r.user.role !== "admin"
          )
        );
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/overview", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) {
          setRows(
            (data.userReports || []).filter(
              (r: UserReportRow) => r.user.role !== "admin"
            )
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleMarkRenewalDone = async (userId: string, days: number) => {
    if (!days || days < 1) {
      notify("Enter at least 1 day for renewal.", "error");
      return;
    }
    setBusyUserId(userId);
    try {
      const res = await fetch("/api/admin/plans", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "mark_renewal_done",
          user_id: userId,
          days,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        notify(
          data.message ||
            `✅ Renewal marked DONE for ${days} days! Auto-locks after expiry.`
        );
        loadReports();
      } else {
        notify(data.error || "Could not mark renewal done", "error");
      }
    } finally {
      setBusyUserId(null);
    }
  };

  const summaryCounts = useMemo(() => {
    const total = rows.length;
    const locked = rows.filter((r) => r.is_locked_now).length;
    const inquiries = rows.filter(
      (r) => r.latest_inquiry && r.latest_inquiry.status === "pending"
    ).length;
    const renewed = rows.filter((r) => r.is_renewed_active).length;
    const pushForRenewal = rows.filter(
      (r) =>
        r.is_locked_now ||
        (r.is_free_plan &&
          (r.tools_used_count >= 1 ||
            r.total_reminders >= 1 ||
            r.total_alerts >= 1))
    ).length;
    return { total, locked, inquiries, renewed, pushForRenewal };
  }, [rows]);

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      const q = search.trim().toLowerCase();
      if (
        q &&
        !r.user.full_name.toLowerCase().includes(q) &&
        !r.user.email.toLowerCase().includes(q) &&
        !(r.user.phone || "").includes(q) &&
        !(r.latest_inquiry?.user_phone || "").includes(q)
      ) {
        return false;
      }
      if (filterMode === "locked") return Boolean(r.is_locked_now);
      if (filterMode === "has_inquiry")
        return Boolean(
          r.latest_inquiry && r.latest_inquiry.status === "pending"
        );
      if (filterMode === "push_renewal")
        return Boolean(
          r.is_locked_now ||
            (r.is_free_plan &&
              (r.tools_used_count >= 1 ||
                r.total_reminders >= 1 ||
                r.total_alerts >= 1))
        );
      if (filterMode === "renewed") return Boolean(r.is_renewed_active);
      if (filterMode === "free_active")
        return Boolean(r.is_free_plan && !r.is_locked_now);
      return true;
    });
  }, [rows, search, filterMode]);

  const exportCsv = () => {
    const header = [
      "Full Name",
      "Email",
      "Phone",
      "Status",
      "Plan",
      "Valid Until",
      "Reminders",
      "Alerts",
      "Doc Scans",
      "Tools Used",
      "Inquiry Name",
      "Inquiry Mobile",
      "Requested Plan",
    ];
    const csvLines = [
      header.join(","),
      ...filtered.map((r) =>
        [
          `"${r.user.full_name}"`,
          `"${r.user.email}"`,
          `"${r.user.phone || ""}"`,
          r.is_locked_now
            ? `"LOCKED (${r.lock_reason_short || "Limit"})"`
            : r.is_renewed_active
            ? `"RENEWED ACTIVE"`
            : `"FREE ACTIVE"`,
          `"${r.plan_name || r.user.package_type}"`,
          `"${r.user.subscription_end_date || ""}"`,
          `"${fmtLimit(r.total_reminders, r.limits?.reminders)}"`,
          `"${fmtLimit(r.total_alerts, r.limits?.alerts)}"`,
          `"${fmtLimit(r.doc_uploads_count || 0, r.limits?.uploads)}"`,
          `"${fmtLimit(r.tools_used_count, r.limits?.tools)}"`,
          `"${r.latest_inquiry?.user_name || ""}"`,
          `"${r.latest_inquiry?.user_phone || ""}"`,
          `"${r.latest_inquiry?.requested_plan_name || ""}"`,
        ].join(",")
      ),
    ];

    const blob = new Blob([csvLines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `AlertMinder-User-Lock-Renewal-Report-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Header Banner */}
      <div className="rounded-2xl p-5 bg-gradient-to-r from-[#1E1B4B] via-[#3730A3] to-[#2563EB] text-white shadow-xl flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-extrabold uppercase tracking-wider mb-1.5">
            All-In-One Control • Locked Users, Inquiries &amp; Manual Renewal Done
          </span>
          <h1 className="text-xl sm:text-2xl font-extrabold text-white flex items-center gap-2">
            <FileBarChart2 className="w-6 h-6 text-amber-300" />
            <span>User Activity, Lock Status &amp; Renewal Hub</span>
          </h1>
          <p className="text-xs sm:text-sm text-indigo-100 mt-0.5">
            Track locked users, tool/reminder usage, renewal inquiries (Name &amp; Mobile), and mark Renewal Done for any number of days (auto-locks 1 day after expiry).
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={loadReports}
            className="p-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white text-xs font-extrabold cursor-pointer shadow-md"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* 5 Clickable Executive Status Cards (Instant Clarity!) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <button
          type="button"
          onClick={() => setFilterMode("all")}
          className={`p-3.5 rounded-2xl text-left transition cursor-pointer border-2 ${
            filterMode === "all"
              ? "bg-blue-600 text-white border-blue-700 shadow-lg"
              : "bg-white border-blue-200 hover:bg-blue-50"
          }`}
        >
          <div className="flex items-center justify-between text-xs font-bold opacity-85">
            <span>Total Users</span>
            <Users className="w-4 h-4" />
          </div>
          <div className="text-2xl font-black mt-1">{summaryCounts.total}</div>
        </button>

        <button
          type="button"
          onClick={() => setFilterMode("locked")}
          className={`p-3.5 rounded-2xl text-left transition cursor-pointer border-2 ${
            filterMode === "locked"
              ? "bg-rose-600 text-white border-rose-700 shadow-lg"
              : "bg-rose-50/70 border-rose-300 text-rose-950 hover:bg-rose-100"
          }`}
        >
          <div className="flex items-center justify-between text-xs font-bold">
            <span>🔒 Locked Now</span>
            <Lock className="w-4 h-4" />
          </div>
          <div className="text-2xl font-black mt-1">{summaryCounts.locked}</div>
        </button>

        <button
          type="button"
          onClick={() => setFilterMode("has_inquiry")}
          className={`p-3.5 rounded-2xl text-left transition cursor-pointer border-2 ${
            filterMode === "has_inquiry"
              ? "bg-amber-500 text-slate-950 border-amber-600 shadow-lg"
              : "bg-amber-50/80 border-amber-300 text-amber-950 hover:bg-amber-100"
          }`}
        >
          <div className="flex items-center justify-between text-xs font-bold">
            <span>📩 Inquiry Came</span>
            <BellRing className="w-4 h-4" />
          </div>
          <div className="text-2xl font-black mt-1">
            {summaryCounts.inquiries}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFilterMode("push_renewal")}
          className={`p-3.5 rounded-2xl text-left transition cursor-pointer border-2 ${
            filterMode === "push_renewal"
              ? "bg-violet-600 text-white border-violet-700 shadow-lg"
              : "bg-violet-50/70 border-violet-300 text-violet-950 hover:bg-violet-100"
          }`}
        >
          <div className="flex items-center justify-between text-xs font-bold">
            <span>📢 Push Renewal</span>
            <Crown className="w-4 h-4" />
          </div>
          <div className="text-2xl font-black mt-1">
            {summaryCounts.pushForRenewal}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setFilterMode("renewed")}
          className={`p-3.5 rounded-2xl text-left transition cursor-pointer border-2 ${
            filterMode === "renewed"
              ? "bg-emerald-600 text-white border-emerald-700 shadow-lg"
              : "bg-emerald-50/70 border-emerald-300 text-emerald-950 hover:bg-emerald-100"
          }`}
        >
          <div className="flex items-center justify-between text-xs font-bold">
            <span>✅ Renewed Done</span>
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <div className="text-2xl font-black mt-1">
            {summaryCounts.renewed}
          </div>
        </button>
      </div>

      {/* Search Bar */}
      <div className="premium-card rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search user name, email, or inquiry mobile..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border text-xs"
          />
        </div>
        <div className="text-xs font-bold text-slate-600">
          Showing <strong>{filtered.length}</strong> of {rows.length} users
        </div>
      </div>

      {/* SINGLE UNIFIED USER TABLE: STATUS + USAGE + INQUIRY + MANUAL RENEWAL DONE */}
      <div className="premium-card rounded-2xl overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr>
              <th className="p-3.5">User &amp; Lock Status</th>
              <th className="p-3.5">Usage &amp; 7 Tools Searched</th>
              <th className="p-3.5">Renewal Inquiry (Name &amp; Mobile)</th>
              <th className="p-3.5">Mark Renewal Done (Unlock for X Days)</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={4} className="p-8 text-center text-slate-500">
                  No users found in this filter.
                </td>
              </tr>
            ) : (
              filtered.map((row) => {
                const inq = row.latest_inquiry;
                const lim = row.limits;
                const remMaxed =
                  lim && lim.reminders >= 0 && row.total_reminders >= lim.reminders;
                const alertMaxed =
                  lim && lim.alerts >= 0 && row.total_alerts >= lim.alerts;
                const toolsMaxed =
                  lim && lim.tools >= 0 && row.tools_used_count >= lim.tools;
                const customDays = customDaysMap[row.user.id] ?? "30";

                return (
                  <tr key={row.user.id}>
                    {/* Column 1: User + Clear Lock / Renewed Status */}
                    <td className="p-3.5 space-y-1.5">
                      <div className="font-extrabold text-slate-900 text-sm">
                        {row.user.full_name}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {row.user.email}
                        {row.user.phone ? ` • ${row.user.phone}` : ""}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        {row.is_locked_now ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-600 text-white text-[10px] font-extrabold shadow-xs">
                            <Lock className="w-3 h-3" />
                            <span>LOCKED ({row.lock_reason_short})</span>
                          </span>
                        ) : row.is_renewed_active ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[10px] font-extrabold shadow-xs">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>
                              RENEWED DONE
                              {row.days_until_expiry != null
                                ? ` (${row.days_until_expiry}d left)`
                                : ""}
                            </span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-100 text-blue-800 border border-blue-200 text-[10px] font-extrabold">
                            FREE ACTIVE
                          </span>
                        )}
                      </div>

                      {row.user.subscription_end_date && (
                        <div className="text-[10px] font-semibold text-slate-500">
                          Valid till: <strong>{row.user.subscription_end_date}</strong>
                        </div>
                      )}
                    </td>

                    {/* Column 2: Usage & 7 Tools Breakdown */}
                    <td className="p-3.5 space-y-1.5">
                      <div className="flex flex-wrap gap-1">
                        <span
                          className={`px-2 py-0.5 rounded-lg font-bold border ${
                            remMaxed
                              ? "bg-rose-100 text-rose-800 border-rose-300"
                              : "bg-blue-50 text-blue-800 border-blue-200"
                          }`}
                        >
                          Reminders: {fmtLimit(row.total_reminders, lim?.reminders)}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-lg font-bold border ${
                            alertMaxed
                              ? "bg-rose-100 text-rose-800 border-rose-300"
                              : "bg-amber-50 text-amber-900 border-amber-200"
                          }`}
                        >
                          Alerts: {fmtLimit(row.total_alerts, lim?.alerts)}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-lg font-bold border ${
                            toolsMaxed
                              ? "bg-rose-100 text-rose-800 border-rose-300"
                              : "bg-violet-50 text-violet-800 border-violet-200"
                          }`}
                        >
                          Tools: {fmtLimit(row.tools_used_count, lim?.tools)}
                        </span>
                      </div>

                      {row.tools_used_breakdown &&
                      row.tools_used_breakdown.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {row.tools_used_breakdown.map((t) => (
                            <span
                              key={t.name}
                              className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-semibold text-slate-700"
                            >
                              {t.name} ({t.count})
                            </span>
                          ))}
                        </div>
                      ) : (
                        <div className="text-[10px] text-slate-400">
                          No tool searches yet
                        </div>
                      )}
                    </td>

                    {/* Column 3: Renewal Inquiry Details */}
                    <td className="p-3.5">
                      {inq ? (
                        <div
                          className={`p-2.5 rounded-xl border-2 space-y-0.5 ${
                            inq.status === "pending"
                              ? "bg-amber-50 border-amber-300"
                              : "bg-emerald-50 border-emerald-200"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-extrabold text-slate-900">
                              {inq.user_name}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase ${
                                inq.status === "pending"
                                  ? "bg-amber-500 text-white"
                                  : "bg-emerald-600 text-white"
                              }`}
                            >
                              {inq.status}
                            </span>
                          </div>
                          <div className="font-mono font-bold text-[#2563EB] flex items-center gap-1">
                            <Phone className="w-3 h-3" />
                            <span>{inq.user_phone || "No mobile"}</span>
                          </div>
                          <div className="text-[10px] font-bold text-slate-700">
                            Plan: {inq.requested_plan_name} (₹
                            {inq.requested_price.toLocaleString("en-IN")})
                          </div>
                          {inq.note && (
                            <div className="text-[10px] text-slate-600">
                              Note: {inq.note}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          {row.is_locked_now
                            ? "Locked — Push for renewal"
                            : "No inquiry yet"}
                        </span>
                      )}
                    </td>

                    {/* Column 4: 1-Click Manual Mark Renewal Done (Custom Days) */}
                    <td className="p-3.5">
                      <div className="space-y-1.5 min-w-[205px]">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min={1}
                            max={1825}
                            value={customDays}
                            onChange={(e) =>
                              setCustomDaysMap((prev) => ({
                                ...prev,
                                [row.user.id]: e.target.value,
                              }))
                            }
                            className="w-16 px-2 py-1.5 rounded-lg border text-xs font-bold text-center"
                            title="Renewal duration in days"
                          />
                          <span className="text-[11px] font-bold text-slate-600">
                            days
                          </span>
                          <button
                            type="button"
                            disabled={busyUserId === row.user.id}
                            onClick={() =>
                              handleMarkRenewalDone(
                                row.user.id,
                                Number(customDays)
                              )
                            }
                            className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold cursor-pointer shadow-xs disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>
                              {busyUserId === row.user.id
                                ? "..."
                                : "Renewal Done"}
                            </span>
                          </button>
                        </div>

                        <div className="flex items-center gap-1 text-[10px]">
                          <button
                            type="button"
                            disabled={busyUserId === row.user.id}
                            onClick={() =>
                              handleMarkRenewalDone(row.user.id, 30)
                            }
                            className="flex-1 py-1 rounded-md bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 font-bold cursor-pointer"
                          >
                            +30d (1 Mo)
                          </button>
                          <button
                            type="button"
                            disabled={busyUserId === row.user.id}
                            onClick={() =>
                              handleMarkRenewalDone(row.user.id, 90)
                            }
                            className="flex-1 py-1 rounded-md bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 font-bold cursor-pointer"
                          >
                            +90d (3 Mo)
                          </button>
                          <button
                            type="button"
                            disabled={busyUserId === row.user.id}
                            onClick={() =>
                              handleMarkRenewalDone(row.user.id, 365)
                            }
                            className="flex-1 py-1 rounded-md bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 font-bold cursor-pointer"
                          >
                            +365d (1 Yr)
                          </button>
                        </div>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
