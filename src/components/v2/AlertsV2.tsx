"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Bell, Check, Clock, History, Mail, RefreshCw, Trash2, Zap } from "lucide-react";
import AlertsClassic from "@/app/alerts/AlertsClassic";
import { useAuth } from "@/components/AuthProvider";
import { AlertHistoryModal } from "@/components/AlertHistoryModal";
import { AlertHistoryModalV2 } from "@/components/v2/AlertHistoryModalV2";
import { AlertTypePillV2 } from "@/components/v2/CategoryPillV2";
import { useV2 } from "@/components/v2/UiProvider";
import { V2ErrorState, V2QueueSkeleton } from "@/components/v2/V2LoadStates";
import {
  fetchV2Bootstrap,
  getV2CacheSnapshot,
} from "@/lib/v2/client-cache";
import {
  formatStoredDateTime,
  formatStoredTime,
  isSameLocalDay,
} from "@/lib/v2/dates";
import { validateCustomAlertForm } from "@/lib/validation";
import type { CustomAlert, CustomAlertType } from "@/lib/types";

export interface AlertsV2Props {
  initialAlerts?: CustomAlert[] | null;
}

function typeStyle(type: CustomAlertType): string {
  switch (type) {
    case "Meeting":
      return "bg-blue-50 text-blue-700 border-blue-200";
    case "Call":
      return "bg-amber-50 text-amber-800 border-amber-200";
    case "Email":
      return "bg-purple-50 text-purple-700 border-purple-200";
    default:
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
  }
}

export function AlertsV2(props: AlertsV2Props) {
  const fLoading = useV2("loadingState");
  const fOverlay = useV2("fullOverlay");
  const fAlertTime = useV2("alertTimeFix");
  const fPlain = useV2("plainLabels");
  const fCalm = useV2("frostedCards");

  if (!fLoading && !fOverlay && !fAlertTime && !fPlain && !fCalm) {
    return <AlertsClassic />;
  }

  return (
    <AlertsV2Inner
      {...props}
      fLoading={fLoading}
      fOverlay={fOverlay}
      fAlertTime={fAlertTime}
      fPlain={fPlain}
      fCalm={fCalm}
    />
  );
}

function AlertsV2Inner({
  initialAlerts = null,
  fLoading,
  fOverlay,
  fAlertTime,
  fPlain,
  fCalm,
}: AlertsV2Props & {
  fLoading: boolean;
  fOverlay: boolean;
  fAlertTime: boolean;
  fPlain: boolean;
  fCalm: boolean;
}) {
  const { notify, openUpgradeModal, refreshSession } = useAuth();
  const cachedSeed = getV2CacheSnapshot();
  const hasSeed =
    (fLoading && initialAlerts !== null) || Boolean(cachedSeed);

  const [alerts, setAlerts] = useState<CustomAlert[]>(
    () => initialAlerts ?? cachedSeed?.alerts ?? []
  );
  const [loading, setLoading] = useState(!hasSeed);
  const [hasLoaded, setHasLoaded] = useState(hasSeed);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [logModalTarget, setLogModalTarget] = useState<{
    id: string;
    title: string;
    subtitle?: string;
  } | null>(null);

  const [title, setTitle] = useState("");
  const [alertType, setAlertType] = useState<CustomAlertType>("Meeting");
  const [alertAt, setAlertAt] = useState(() => {
    const d = new Date(Date.now() + 3600 * 1000);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(
      d.getDate()
    )}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  });
  const [notifyEmail, setNotifyEmail] = useState(true);
  const [notifyPush, setNotifyPush] = useState(true);
  const [syncGoogleCalendar, setSyncGoogleCalendar] = useState(true);

  const loadAlerts = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const snap = await fetchV2Bootstrap(true);
      if (!snap) {
        if (fLoading) setLoadError("Could not load your alerts");
        return;
      }
      setAlerts(snap.alerts);
      setHasLoaded(true);
    } catch {
      if (fLoading) setLoadError("Could not load your alerts");
    } finally {
      setLoading(false);
    }
  }, [fLoading]);

  useEffect(() => {
    let active = true;
    fetchV2Bootstrap(false)
      .then((snap) => {
        if (!active) return;
        if (!snap) {
          if (fLoading && !getV2CacheSnapshot()) {
            setLoadError("Could not load your alerts");
          }
          return;
        }
        setAlerts(snap.alerts);
        setHasLoaded(true);
        setLoadError(null);
      })
      .catch(() => {
        if (active && fLoading && !getV2CacheSnapshot()) {
          setLoadError("Could not load your alerts");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fLoading]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateCustomAlertForm({ title, alert_at: alertAt });
    if (err) {
      notify(err, "error");
      return;
    }
    const res = await fetch("/api/custom-alerts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: title.trim(),
        alert_type: alertType,
        alert_at: new Date(alertAt).toISOString(),
        notify_email: notifyEmail,
        notify_push: notifyPush,
        sync_google_calendar: syncGoogleCalendar,
      }),
    });
    if (res.ok) {
      setTitle("");
      notify("Exact-Time Custom Alert scheduled & synced!");
      loadAlerts();
      refreshSession();
    } else {
      const errData = await res.json().catch(() => ({}));
      if (res.status === 402 || errData.quota_exceeded) {
        await refreshSession();
        openUpgradeModal(errData.error);
        return;
      }
      notify(errData.error || "Failed to schedule alert", "error");
    }
  };

  const markDone = async (id: string) => {
    const res = await fetch("/api/custom-alerts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status: "completed" }),
    });
    if (res.ok) {
      notify("Custom alert marked Done!");
      loadAlerts();
    }
  };

  const removeAlert = async (id: string) => {
    const res = await fetch(`/api/custom-alerts?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      notify("Alert removed.");
      loadAlerts();
    }
  };

  const now = new Date();
  const todayPrefix = now.toISOString().slice(0, 10);
  const pending = alerts.filter((a) => a.status === "pending");
  const todayList = pending.filter((a) =>
    fAlertTime
      ? isSameLocalDay(a.alert_at, now)
      : new Date(a.alert_at).toISOString().slice(0, 10) === todayPrefix
  );
  const upcomingList = pending.filter((a) =>
    fAlertTime
      ? !isSameLocalDay(a.alert_at, now)
      : new Date(a.alert_at).toISOString().slice(0, 10) !== todayPrefix
  );
  const completedList = alerts.filter((a) => a.status === "completed");

  const formatAlertTime = (iso: string, todayOnly = false) => {
    if (fAlertTime) {
      return todayOnly
        ? formatStoredTime(iso)
        : formatStoredDateTime(iso, now);
    }
    return new Date(iso).toLocaleString("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  };

  const showSkeleton = fLoading && !hasLoaded && !loadError;
  const showError = fLoading && Boolean(loadError);

  return (
    <div className="space-y-6 animate-fade-up">
      <div
        className={
          fCalm
            ? "v2-card p-5 flex items-center justify-between gap-3"
            : "rounded-2xl p-4 sm:p-5 bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 text-white shadow-lg shadow-orange-500/25 flex items-center justify-between gap-3"
        }
      >
        <div>
          {!fCalm && (
            <span className="inline-block px-2.5 py-0.5 rounded-full bg-white/20 text-white text-[10px] font-extrabold uppercase tracking-wider mb-1">
              Exact-Minute Reminders
            </span>
          )}
          <h1
            className={`text-xl sm:text-2xl font-extrabold ${
              fCalm ? "text-[#10233f]" : "text-white"
            }`}
          >
            {fPlain ? "Alerts" : "Quick Custom Alerts (Exact Date & Time)"}
          </h1>
          <p
            className={`text-sm mt-0.5 ${
              fCalm ? "text-[#4a5d7a]" : "text-xs sm:text-sm text-amber-50"
            }`}
          >
            Synced across Web &amp; Mobile APK — dispatches Email and Push notifications.
          </p>
        </div>
        <button
          onClick={loadAlerts}
          className={
            fCalm
              ? "min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-white hover:bg-[#f4f8fd] border border-[#d5deea] text-[#4a5d7a] cursor-pointer"
              : "p-2.5 rounded-xl bg-white/20 hover:bg-white/30 border border-white/30 text-white cursor-pointer"
          }
          title="Refresh"
          aria-label="Refresh alerts"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {/* Create Card */}
      <div className={fCalm ? "v2-card p-5 sm:p-6" : "premium-card rounded-2xl p-5 sm:p-6"}>
        <div className="flex items-center gap-2.5 mb-4">
          <span
            className={`w-8 h-8 rounded-xl flex items-center justify-center ${
              fCalm
                ? "bg-[#f4f8fd] text-[#1d5be0] border border-[#d5deea]"
                : "bg-gradient-to-br from-amber-400 to-orange-500 text-white"
            }`}
          >
            <Zap className="w-4 h-4" />
          </span>
          <h2 className="text-sm sm:text-base font-bold text-[#10233f]">
            Schedule Exact-Minute Alert
          </h2>
        </div>

        <form onSubmit={handleCreate} className="space-y-4 text-xs sm:text-sm">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Short Title / Note *
              </label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                placeholder="e.g., 10:00 AM Standup Meeting, Call Client, Send Invoice Email"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-[#2563EB]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Alert Type
              </label>
              <select
                value={alertType}
                onChange={(e) =>
                  setAlertType(e.target.value as CustomAlertType)
                }
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white"
              >
                <option value="Meeting">Meeting</option>
                <option value="Call">Call</option>
                <option value="Email">Email</option>
                <option value="Personal Task">Personal Task</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-wrap items-center gap-5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Exact Date &amp; Time *
                </label>
                <input
                  type="datetime-local"
                  value={alertAt}
                  onChange={(e) => setAlertAt(e.target.value)}
                  required
                  className="px-3.5 py-2.5 rounded-xl border border-slate-200"
                />
              </div>

              <div className="flex items-center gap-4 pt-4 text-xs">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={notifyEmail}
                    onChange={(e) => setNotifyEmail(e.target.checked)}
                    className="accent-[#2563EB]"
                  />
                  <span>Email Alert</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={notifyPush}
                    onChange={(e) => setNotifyPush(e.target.checked)}
                    className="accent-[#2563EB]"
                  />
                  <span>Push Notification</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer font-bold text-emerald-800">
                  <input
                    type="checkbox"
                    checked={syncGoogleCalendar}
                    onChange={(e) => setSyncGoogleCalendar(e.target.checked)}
                    className="accent-emerald-600"
                  />
                  <span>📅 Sync to Google Calendar</span>
                </label>
              </div>
            </div>

            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#2563EB] to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs sm:text-sm font-bold shadow-md shadow-blue-600/20 cursor-pointer"
            >
              ⚡ Schedule Quick Alert
            </button>
          </div>
        </form>
      </div>

      {showError ? (
        <V2ErrorState
          message={loadError || "Could not load your alerts"}
          onRetry={loadAlerts}
        />
      ) : (
        <>
          {/* Today's Alerts */}
          <div
            className={
              fCalm
                ? "v2-card overflow-hidden"
                : "premium-card rounded-2xl overflow-hidden border-amber-200"
            }
          >
            <div
              className={
                fCalm
                  ? "px-5 py-3.5 bg-white border-b border-[#d5deea] flex items-center justify-between"
                  : "px-5 py-3.5 bg-amber-50/70 border-b border-amber-100 flex items-center justify-between"
              }
            >
              <h3 className="text-sm font-bold text-[#10233f]">
                {fPlain ? "Due today" : "Today's Alerts"}
                {showSkeleton ? "" : ` (${todayList.length})`}
              </h3>
              {!fPlain && (
                <span className="text-xs font-semibold text-amber-800">
                  Real-Time Cron Delivery
                </span>
              )}
            </div>

            <div className="divide-y divide-slate-100">
              {showSkeleton ? (
                <div className="p-4">
                  <V2QueueSkeleton rows={2} />
                </div>
              ) : todayList.length === 0 ? (
                <div className="p-7 text-center text-xs text-slate-500">
                  No pending quick alerts for today.
                </div>
              ) : (
                todayList.map((item) => (
                  <div
                    key={item.id}
                    className="p-4 sm:px-5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        {fCalm ? (
                          <AlertTypePillV2 type={item.alert_type} />
                        ) : (
                          <span
                            className={`px-2 py-0.5 text-xs font-semibold rounded-md border ${typeStyle(
                              item.alert_type
                            )}`}
                          >
                            {item.alert_type}
                          </span>
                        )}
                        <span className="font-bold text-sm text-[#10233f]">
                          {item.title}
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-center gap-3 text-xs text-[#4a5d7a]">
                        <span
                          className={`inline-flex items-center gap-1 font-semibold whitespace-nowrap ${
                            fCalm ? "text-[#10233f]" : "text-amber-700"
                          }`}
                        >
                          <Clock className="w-3.5 h-3.5" />
                          {formatAlertTime(item.alert_at, true)}
                        </span>
                        <span>&bull;</span>
                        <span
                          className={
                            fCalm
                              ? item.is_sent
                                ? "v2-status-paid px-2 py-0.5 rounded-full text-xs font-bold"
                                : "v2-status-neutral px-2 py-0.5 rounded-full text-xs font-semibold"
                              : ""
                          }
                        >
                          {fPlain
                            ? item.is_sent
                              ? "Sent"
                              : "Scheduled"
                            : item.is_sent
                            ? "✅ Alert Dispatched"
                            : "⏳ Armed"}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          {item.notify_email && (
                            <Mail className="w-3.5 h-3.5 text-blue-500" />
                          )}
                          {item.notify_push && (
                            <Bell className="w-3.5 h-3.5 text-amber-500" />
                          )}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() =>
                          setLogModalTarget({
                            id: item.id,
                            title: item.title,
                            subtitle: `${item.alert_type} • ${formatAlertTime(
                              item.alert_at
                            )}`,
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-violet-50 hover:bg-violet-100 text-violet-800 border border-violet-200 text-xs font-bold cursor-pointer"
                      >
                        <History className="w-3.5 h-3.5" />
                        <span>Log</span>
                      </button>
                      <button
                        onClick={() => markDone(item.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{fPlain ? "Mark done" : "Mark Done"}</span>
                      </button>
                      <button
                        onClick={() => removeAlert(item.id)}
                        className="p-2 rounded-xl border border-slate-200 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Upcoming Alerts */}
          <div className={fCalm ? "v2-card overflow-hidden" : "premium-card rounded-2xl overflow-hidden"}>
            <div className="px-5 py-3.5 border-b border-[#d5deea]">
              <h3 className="text-sm font-bold text-[#10233f]">
                Upcoming Alerts{showSkeleton ? "" : ` (${upcomingList.length})`}
              </h3>
            </div>
            <div className="divide-y divide-slate-100">
              {showSkeleton ? (
                <div className="p-4">
                  <V2QueueSkeleton rows={2} />
                </div>
              ) : upcomingList.length === 0 ? (
                <div className="p-7 text-center text-sm text-[#4a5d7a]">
                  No future alerts scheduled beyond today.
                </div>
              ) : (
                upcomingList.map((item) => (
                  <div
                    key={item.id}
                    className="p-4 sm:px-5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        {fCalm ? (
                          <AlertTypePillV2 type={item.alert_type} />
                        ) : (
                          <span
                            className={`px-2 py-0.5 text-xs font-semibold rounded-md border ${typeStyle(
                              item.alert_type
                            )}`}
                          >
                            {item.alert_type}
                          </span>
                        )}
                        <span className="font-bold text-sm text-[#10233f]">
                          {item.title}
                        </span>
                      </div>
                      <div className="mt-1 text-xs text-slate-500">
                        {formatAlertTime(item.alert_at)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() =>
                          setLogModalTarget({
                            id: item.id,
                            title: item.title,
                            subtitle: `${item.alert_type} • ${formatAlertTime(
                              item.alert_at
                            )}`,
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-violet-50 hover:bg-violet-100 text-violet-800 border border-violet-200 text-xs font-bold cursor-pointer"
                      >
                        <History className="w-3.5 h-3.5" />
                        <span>Log</span>
                      </button>
                      <button
                        onClick={() => markDone(item.id)}
                        className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-emerald-50 text-xs font-bold cursor-pointer"
                      >
                        {fPlain ? "Mark done" : "✓ Mark Done"}
                      </button>
                      <button
                        onClick={() => removeAlert(item.id)}
                        className="p-2 rounded-xl border border-slate-200 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {!showSkeleton && completedList.length > 0 && (
            <div className="premium-card rounded-2xl p-5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2.5">
                Completed Alerts ({completedList.length})
              </h4>
              <div className="space-y-1.5">
                {completedList.slice(0, 10).map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between text-xs text-slate-400"
                  >
                    <span className="line-through">
                      {c.title} ({formatAlertTime(c.alert_at)})
                    </span>
                    <div className="flex items-center gap-2.5">
                      <button
                        onClick={() =>
                          setLogModalTarget({
                            id: c.id,
                            title: c.title,
                            subtitle: `${c.alert_type} • ${formatAlertTime(
                              c.alert_at
                            )}`,
                          })
                        }
                        className="text-violet-600 hover:text-violet-800 font-bold cursor-pointer"
                      >
                        View Log
                      </button>
                      <button
                        onClick={() => removeAlert(c.id)}
                        className="text-rose-400 hover:text-rose-600 cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {logModalTarget &&
        (fOverlay ? (
          <AlertHistoryModalV2
            itemId={logModalTarget.id}
            itemTitle={logModalTarget.title}
            itemSubtitle={logModalTarget.subtitle}
            onClose={() => setLogModalTarget(null)}
          />
        ) : (
          <AlertHistoryModal
            itemId={logModalTarget.id}
            itemTitle={logModalTarget.title}
            itemSubtitle={logModalTarget.subtitle}
            onClose={() => setLogModalTarget(null)}
          />
        ))}
    </div>
  );
}
