"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, AlertOctagon, CheckCircle2, RefreshCw } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import type { SystemLog, UsageLog } from "@/lib/types";

export default function AdminLogsPage() {
  const { notify } = useAuth();
  const [tab, setTab] = useState<"errors" | "usage">("errors");
  const [systemLogs, setSystemLogs] = useState<SystemLog[]>([]);
  const [usageLogs, setUsageLogs] = useState<UsageLog[]>([]);
  const [loading, setLoading] = useState(true);

  const [levelFilter, setLevelFilter] = useState<"all" | "error" | "warn" | "info">("all");
  const [toolFilter, setToolFilter] = useState("All");
  const [userFilter, setUserFilter] = useState("All");

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/logs", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setSystemLogs(data.systemLogs || []);
        setUsageLogs(data.usageLogs || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/logs", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) {
          setSystemLogs(data.systemLogs || []);
          setUsageLogs(data.usageLogs || []);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const markResolved = async (id: string) => {
    const res = await fetch("/api/admin/logs", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (res.ok) {
      notify("Diagnostic entry marked resolved.");
      loadLogs();
    }
  };

  const filteredSys = useMemo(() => {
    return systemLogs.filter(
      (s) => levelFilter === "all" || s.level === levelFilter
    );
  }, [systemLogs, levelFilter]);

  const uniqueTools = useMemo(
    () => Array.from(new Set(usageLogs.map((u) => u.tool_name))),
    [usageLogs]
  );
  const uniqueUsers = useMemo(
    () => Array.from(new Set(usageLogs.map((u) => u.user_name || "User"))),
    [usageLogs]
  );

  const filteredUsage = useMemo(() => {
    return usageLogs.filter((l) => {
      const tOk = toolFilter === "All" || l.tool_name === toolFilter;
      const uOk = userFilter === "All" || (l.user_name || "User") === userFilter;
      return tOk && uOk;
    });
  }, [usageLogs, toolFilter, userFilter]);

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            System Error Diagnostics &amp; Tool Usage Logs
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Monitor SMTP/email delivery errors, blocked device attempts, cron executions, and user tool usage.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex bg-white border border-slate-200 p-1 rounded-xl text-xs font-bold">
            <button
              onClick={() => setTab("errors")}
              className={`px-3.5 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer ${
                tab === "errors"
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              <AlertOctagon className="w-3.5 h-3.5" />
              <span>System &amp; Error Logs ({systemLogs.length})</span>
            </button>
            <button
              onClick={() => setTab("usage")}
              className={`px-3.5 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer ${
                tab === "usage"
                  ? "bg-[#2563EB] text-white"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Tool Usage ({usageLogs.length})</span>
            </button>
          </div>
          <button
            onClick={loadLogs}
            className="p-2.5 rounded-xl bg-white border border-slate-200 text-slate-700 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {tab === "errors" ? (
        <div className="premium-card rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-bold text-slate-900">
              Audit &amp; Error Stream
            </span>
            <div className="flex gap-1.5 text-xs">
              {(["all", "error", "warn", "info"] as const).map((lv) => (
                <button
                  key={lv}
                  onClick={() => setLevelFilter(lv)}
                  className={`px-3 py-1 rounded-lg font-bold uppercase cursor-pointer ${
                    levelFilter === lv
                      ? "bg-[#2563EB] text-white"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {lv}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {filteredSys.map((log) => (
              <div
                key={log.id}
                className="p-4 flex flex-wrap items-start justify-between gap-3 text-xs"
              >
                <div className="space-y-1 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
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
                    <span className="font-bold text-slate-900">
                      [{log.source}]
                    </span>
                    <span className="text-slate-400">
                      {new Date(log.created_at).toLocaleString("en-IN")}
                    </span>
                  </div>
                  <div className="text-slate-700 font-medium">{log.message}</div>
                  {log.details && Object.keys(log.details).length > 0 && (
                    <pre
                      data-allow-copy="true"
                      className="mt-1.5 p-2 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600 overflow-x-auto"
                    >
                      {JSON.stringify(log.details)}
                    </pre>
                  )}
                </div>

                {!log.resolved && log.level !== "info" && (
                  <button
                    onClick={() => markResolved(log.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Mark Resolved</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="premium-card rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-sm font-bold text-slate-900">
              Filterable Tool Usage History
            </span>
            <div className="flex gap-2">
              <select
                value={userFilter}
                onChange={(e) => setUserFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white font-semibold"
              >
                <option value="All">All Users</option>
                {uniqueUsers.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>

              <select
                value={toolFilter}
                onChange={(e) => setToolFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white font-semibold"
              >
                <option value="All">All Tools</option>
                {uniqueTools.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="p-3.5">User</th>
                <th className="p-3.5">Tool Name</th>
                <th className="p-3.5">Device Platform</th>
                <th className="p-3.5">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredUsage.map((l) => (
                <tr key={l.id} className="hover:bg-slate-50">
                  <td className="p-3.5">
                    <div className="font-bold text-slate-900">
                      {l.user_name || "User"}
                    </div>
                    <div className="text-slate-500">{l.user_email}</div>
                  </td>
                  <td className="p-3.5 font-semibold text-slate-800">
                    {l.tool_name}
                  </td>
                  <td className="p-3.5">
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-bold uppercase text-[10px]">
                      {l.platform || "desktop"}
                    </span>
                  </td>
                  <td className="p-3.5 text-slate-500">
                    {new Date(l.created_at).toLocaleString("en-IN")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
