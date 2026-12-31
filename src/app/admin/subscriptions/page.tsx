"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Cpu,
  CreditCard,
  Lock,
  Mail,
  RefreshCw,
  ShieldAlert,
  Smartphone,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import type { UserProfile } from "@/lib/types";

interface SubLoadRow {
  user: UserProfile;
  active_reminders: number;
  pending_alerts: number;
  tools_used_count: number;
  load_units: number;
  load_percent: number;
  storage_kb: number;
  days_until_expiry: number | null;
  is_expired: boolean;
}

interface OverviewPayload {
  stats: {
    monthly_recurring_revenue: number;
    expired_users: number;
    expiring_soon_users: number;
    total_load_units: number;
    active_users: number;
  };
  userReports: SubLoadRow[];
}

export default function AdminSubscriptionsAndLoadPage() {
  const { notify } = useAuth();
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/overview", { cache: "no-store" });
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/overview", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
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

  const renewPackage = async (
    userId: string,
    packageType: "monthly" | "yearly"
  ) => {
    setBusyId(userId);
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: userId,
          action: "renew_package",
          package_type: packageType,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        notify(json.message || "Subscription renewed & devices unlocked!");
        fetchAll();
      } else {
        notify(json.error || "Renewal failed", "error");
      }
    } finally {
      setBusyId(null);
    }
  };

  const sendPaymentEmail = async (userId: string) => {
    setBusyId(userId);
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: userId, action: "send_payment_email" }),
      });
      const json = await res.json();
      if (res.ok) {
        notify(
          json.emailDispatched
            ? "Payment renewal email sent!"
            : json.emailNote || "Payment notice queued (configure SMTP to send live)"
        );
        fetchAll();
      }
    } finally {
      setBusyId(null);
    }
  };

  const runExpirySweep = async () => {
    setBusyId("sweep");
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sweep_expired" }),
      });
      const json = await res.json();
      if (res.ok) {
        notify(
          `Auto-lock sweep complete: ${json.lockedCount || 0} expired account(s) locked on Mobile + Desktop.`
        );
        fetchAll();
      }
    } finally {
      setBusyId(null);
    }
  };

  const rows = (data?.userReports || []).filter(
    (r) => r.user.role !== "admin"
  );

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 flex items-center gap-2">
            <CreditCard className="w-6 h-6 text-[#2563EB]" />
            <span>Multi-User Packages, Auto-Lock &amp; Load Monitor</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Manage Monthly/Yearly packages, monitor each user&apos;s device &amp; server load, send payment emails, and auto-lock expired Mobile APK + Desktop access.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/admin/settings/email-templates"
            className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold"
          >
            Edit Payment Email Template
          </Link>
          <button
            onClick={runExpirySweep}
            disabled={busyId === "sweep"}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Auto-Lock Expired Now</span>
          </button>
          <button
            onClick={fetchAll}
            className="p-2 rounded-xl bg-white border border-slate-200 text-slate-700 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* 4 Vibrant Highlighted Subscription & Load KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl p-4 bg-gradient-to-br from-emerald-50 via-teal-50 to-white border-2 border-emerald-400 shadow-md">
          <div className="text-xs font-extrabold text-emerald-900">
            Est. Monthly Revenue
          </div>
          <div className="text-2xl font-black text-emerald-700 mt-1.5">
            ₹{(data?.stats?.monthly_recurring_revenue || 0).toLocaleString("en-IN")}
          </div>
          <div className="text-[11px] font-semibold text-emerald-800 mt-0.5">
            Active paid packages
          </div>
        </div>

        <div className="rounded-2xl p-4 bg-gradient-to-br from-amber-50 via-orange-50 to-white border-2 border-amber-400 shadow-md">
          <div className="text-xs font-extrabold text-amber-950 flex items-center justify-between">
            <span>Expiring in 5 Days</span>
            <AlertTriangle className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-black text-amber-700 mt-1.5">
            {data?.stats?.expiring_soon_users ?? 0}
          </div>
          <div className="text-[11px] font-semibold text-amber-900 mt-0.5">
            Payment email ready
          </div>
        </div>

        <div className="rounded-2xl p-4 bg-gradient-to-br from-rose-50 via-pink-50 to-white border-2 border-rose-400 shadow-md">
          <div className="text-xs font-extrabold text-rose-950 flex items-center justify-between">
            <span>Expired / Auto-Locked</span>
            <ShieldAlert className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-2xl font-black text-rose-700 mt-1.5">
            {data?.stats?.expired_users ?? 0}
          </div>
          <div className="text-[11px] font-semibold text-rose-800 mt-0.5">
            Web + APK auto-paused
          </div>
        </div>

        <div className="rounded-2xl p-4 bg-gradient-to-br from-blue-50 via-indigo-50 to-white border-2 border-blue-400 shadow-md">
          <div className="text-xs font-extrabold text-blue-950 flex items-center justify-between">
            <span>Total Platform Load</span>
            <Cpu className="w-4 h-4 text-[#2563EB]" />
          </div>
          <div className="text-2xl font-black text-blue-800 mt-1.5">
            {data?.stats?.total_load_units ?? 0} u
          </div>
          <div className="text-[11px] font-semibold text-blue-900 mt-0.5">
            Bandwidth-optimized
          </div>
        </div>
      </div>

      {/* Multi-User Packages & Device Load Cards (Responsive Mobile + Desktop) */}
      <div className="space-y-3">
        {rows.length === 0 ? (
          <div className="premium-card rounded-2xl p-8 text-center text-xs text-slate-500">
            No customer accounts registered yet. Go to <strong>Users &amp; Device Access</strong> to add users.
          </div>
        ) : (
          rows.map((row) => {
            const u = row.user;
            const days = row.days_until_expiry;
            const isExpiringSoon =
              !row.is_expired && days !== null && days >= 0 && days <= 5;

            return (
              <div
                key={u.id}
                className={`premium-card rounded-2xl p-4 sm:p-5 space-y-4 ${
                  row.is_expired
                    ? "border-rose-300 bg-rose-50/30"
                    : isExpiringSoon
                    ? "border-amber-300"
                    : ""
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm sm:text-base font-extrabold text-slate-900">
                        {u.full_name}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-blue-50 text-[#2563EB] text-[10px] font-extrabold uppercase border border-blue-200">
                        {u.package_type} • ₹{u.package_price}
                      </span>
                      {row.is_expired ? (
                        <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-extrabold">
                          EXPIRED — AUTO-LOCKED
                        </span>
                      ) : isExpiringSoon ? (
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-extrabold">
                          Expires in {days} day(s)
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                          Active till {u.subscription_end_date || "Unlimited"}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {u.email} {u.phone ? `• ${u.phone}` : ""}
                    </div>
                  </div>

                  {/* Quick Renew & Payment Reminder Buttons */}
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <button
                      disabled={busyId === u.id}
                      onClick={() => renewPackage(u.id, "monthly")}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                    >
                      +1 Month
                    </button>
                    <button
                      disabled={busyId === u.id}
                      onClick={() => renewPackage(u.id, "yearly")}
                      className="px-3 py-1.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-bold cursor-pointer"
                    >
                      +1 Year
                    </button>
                    <button
                      disabled={busyId === u.id}
                      onClick={() => sendPaymentEmail(u.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-950 font-bold cursor-pointer"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Send Payment Email</span>
                    </button>
                  </div>
                </div>

                {/* Device Usage + Server Load Bar */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-3 border-t border-slate-100 text-xs">
                  <div className="md:col-span-5 space-y-1">
                    <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
                      <Smartphone className="w-3.5 h-3.5 text-[#2563EB]" />
                      <span>Active Devices &amp; Permitted Platforms</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded font-semibold ${
                          u.allow_desktop
                            ? "bg-blue-50 text-[#2563EB]"
                            : "bg-slate-100 text-slate-400 line-through"
                        }`}
                      >
                        Desktop Web
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded font-semibold ${
                          u.allow_mobile
                            ? "bg-indigo-50 text-indigo-700"
                            : "bg-slate-100 text-slate-400 line-through"
                        }`}
                      >
                        Mobile APK
                      </span>
                      {(u.active_devices || []).map((dev) => (
                        <span
                          key={dev}
                          className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium"
                        >
                          Seen: {dev}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="md:col-span-7 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-slate-600">
                        Account Server Load ({row.load_units} units • {row.storage_kb} KB)
                      </span>
                      <span className="font-extrabold text-slate-900">
                        {row.load_percent}% of platform
                      </span>
                    </div>
                    <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          row.load_percent > 65
                            ? "bg-amber-500"
                            : "bg-gradient-to-r from-[#2563EB] to-indigo-500"
                        }`}
                        style={{ width: `${row.load_percent}%` }}
                      />
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {row.active_reminders} Bills &bull; {row.pending_alerts} Quick Alerts &bull;{" "}
                      {row.tools_used_count} Tool Runs
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
