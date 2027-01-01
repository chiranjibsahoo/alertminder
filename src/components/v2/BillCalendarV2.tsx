"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Bell,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  MoveRight,
  Receipt,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { V2Modal } from "@/components/v2/V2Modal";
import { V2ErrorState, V2RecordsSkeleton } from "@/components/v2/V2LoadStates";
import {
  buildMonthGrid,
  buildWeekGrid,
  formatYmd,
  moveAlertIsoToYmd,
} from "@/lib/v2/calendar-math";
import {
  formatMoneyINR,
  formatShortDate,
  formatStoredTime,
  toLocalYmd,
} from "@/lib/v2/dates";
import type { CustomAlert, Reminder } from "@/lib/types";

interface CalendarItem {
  key: string;
  id: string;
  kind: "bill" | "alert";
  title: string;
  dateYmd: string;
  amount: number | null;
  timeLabel: string;
  frequency?: string;
  rawAlertAt?: string;
}

const WEEKDAY_HEADERS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function BillCalendarV2({
  initialReminders = null,
  initialAlerts = null,
}: {
  initialReminders?: Reminder[] | null;
  initialAlerts?: CustomAlert[] | null;
}) {
  const { notify } = useAuth();
  const hasSeed = initialReminders !== null && initialAlerts !== null;

  const [reminders, setReminders] = useState<Reminder[]>(() =>
    hasSeed ? initialReminders! : []
  );
  const [alerts, setAlerts] = useState<CustomAlert[]>(() =>
    hasSeed ? initialAlerts! : []
  );
  const [loading, setLoading] = useState(!hasSeed);
  const [hasLoaded, setHasLoaded] = useState(hasSeed);
  const [loadError, setLoadError] = useState<string | null>(null);

  const todayYmd = useMemo(() => toLocalYmd(new Date()), []);
  const [viewMode, setViewMode] = useState<"month" | "week">("month");
  const [cursorYear, setCursorYear] = useState(() => new Date().getFullYear());
  const [cursorMonth, setCursorMonth] = useState(
    () => new Date().getMonth() + 1
  );
  const [weekAnchorYmd, setWeekAnchorYmd] = useState(todayYmd);

  const [draggedItem, setDraggedItem] = useState<CalendarItem | null>(null);
  const [dragOverYmd, setDragOverYmd] = useState<string | null>(null);
  const [moveModalItem, setMoveModalItem] = useState<CalendarItem | null>(null);
  const [moveTargetYmd, setMoveTargetYmd] = useState("");
  const [savingMove, setSavingMove] = useState(false);

  const [lastMoveUndo, setLastMoveUndo] = useState<{
    item: CalendarItem;
    previousDueDate: string;
    previousAlertAt?: string;
    newDateYmd: string;
  } | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [rRes, aRes] = await Promise.all([
        fetch("/api/reminders", { cache: "no-store" }),
        fetch("/api/custom-alerts", { cache: "no-store" }),
      ]);
      if (!rRes.ok || !aRes.ok) {
        setLoadError("Could not load your alerts");
        return;
      }
      const [rd, ad] = await Promise.all([rRes.json(), aRes.json()]);
      setReminders(rd.reminders || []);
      setAlerts(ad.alerts || []);
      setHasLoaded(true);
    } catch {
      setLoadError("Could not load your alerts");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (hasSeed) return;
    let active = true;
    Promise.all([
      fetch("/api/reminders", { cache: "no-store" }),
      fetch("/api/custom-alerts", { cache: "no-store" }),
    ])
      .then(async ([rRes, aRes]) => {
        if (!active) return;
        if (!rRes.ok || !aRes.ok) {
          setLoadError("Could not load your alerts");
          return;
        }
        const [rd, ad] = await Promise.all([rRes.json(), aRes.json()]);
        if (!active) return;
        setReminders(rd.reminders || []);
        setAlerts(ad.alerts || []);
        setHasLoaded(true);
      })
      .catch(() => {
        if (active) setLoadError("Could not load your alerts");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [hasSeed]);

  const calendarItems = useMemo<CalendarItem[]>(() => {
    const out: CalendarItem[] = [];
    for (const r of reminders) {
      if (r.status !== "active") continue;
      out.push({
        key: `bill:${r.id}`,
        id: r.id,
        kind: "bill",
        title: r.title,
        dateYmd: r.due_date,
        amount: r.amount ? Number(r.amount) : null,
        timeLabel: r.frequency.replace("_", " "),
        frequency: r.frequency,
      });
    }
    for (const a of alerts) {
      if (a.status !== "pending") continue;
      out.push({
        key: `alert:${a.id}`,
        id: a.id,
        kind: "alert",
        title: a.title,
        dateYmd: toLocalYmd(a.alert_at),
        amount: null,
        timeLabel: formatStoredTime(a.alert_at),
        rawAlertAt: a.alert_at,
      });
    }
    return out;
  }, [reminders, alerts]);

  const itemsByDay = useMemo(() => {
    const map = new Map<string, CalendarItem[]>();
    for (const item of calendarItems) {
      const list = map.get(item.dateYmd) || [];
      list.push(item);
      map.set(item.dateYmd, list);
    }
    return map;
  }, [calendarItems]);

  const gridCells = useMemo(() => {
    if (viewMode === "month") {
      return buildMonthGrid(cursorYear, cursorMonth, todayYmd);
    }
    return buildWeekGrid(weekAnchorYmd, todayYmd);
  }, [viewMode, cursorYear, cursorMonth, weekAnchorYmd, todayYmd]);

  const visibleTotal = useMemo(() => {
    const visibleDates = new Set(
      gridCells.filter((c) => c.inCurrentMonth).map((c) => c.ymd)
    );
    return calendarItems
      .filter((i) => i.kind === "bill" && visibleDates.has(i.dateYmd))
      .reduce((sum, i) => sum + Number(i.amount || 0), 0);
  }, [gridCells, calendarItems]);

  const headingLabel = useMemo(() => {
    if (viewMode === "month") {
      return new Date(cursorYear, cursorMonth - 1, 1).toLocaleDateString(
        "en-IN",
        { month: "long", year: "numeric" }
      );
    }
    const first = gridCells[0]?.ymd;
    const last = gridCells[gridCells.length - 1]?.ymd;
    return first && last
      ? `${formatShortDate(first)} – ${formatShortDate(last)}`
      : "Week view";
  }, [viewMode, cursorYear, cursorMonth, gridCells]);

  const goPrev = () => {
    if (viewMode === "month") {
      if (cursorMonth === 1) {
        setCursorYear((y) => y - 1);
        setCursorMonth(12);
      } else {
        setCursorMonth((m) => m - 1);
      }
    } else {
      const [y, m, d] = weekAnchorYmd.split("-").map(Number);
      const dt = new Date(y, (m || 1) - 1, (d || 1) - 7);
      setWeekAnchorYmd(formatYmd(dt.getFullYear(), dt.getMonth() + 1, dt.getDate()));
    }
  };

  const goNext = () => {
    if (viewMode === "month") {
      if (cursorMonth === 12) {
        setCursorYear((y) => y + 1);
        setCursorMonth(1);
      } else {
        setCursorMonth((m) => m + 1);
      }
    } else {
      const [y, m, d] = weekAnchorYmd.split("-").map(Number);
      const dt = new Date(y, (m || 1) - 1, (d || 1) + 7);
      setWeekAnchorYmd(formatYmd(dt.getFullYear(), dt.getMonth() + 1, dt.getDate()));
    }
  };

  const goToday = () => {
    const now = new Date();
    setCursorYear(now.getFullYear());
    setCursorMonth(now.getMonth() + 1);
    setWeekAnchorYmd(todayYmd);
  };

  const executeMove = async (item: CalendarItem, targetYmd: string) => {
    if (!targetYmd || targetYmd === item.dateYmd) return;
    setSavingMove(true);
    try {
      if (item.kind === "bill") {
        const res = await fetch("/api/reminders", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: item.id, due_date: targetYmd }),
        });
        if (!res.ok) throw new Error("Failed");
        setReminders((prev) =>
          prev.map((r) => (r.id === item.id ? { ...r, due_date: targetYmd } : r))
        );
      } else {
        const movedIso = moveAlertIsoToYmd(
          item.rawAlertAt || new Date().toISOString(),
          targetYmd
        );
        const res = await fetch("/api/custom-alerts", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: item.id, alert_at: movedIso }),
        });
        if (!res.ok) throw new Error("Failed");
        setAlerts((prev) =>
          prev.map((a) => (a.id === item.id ? { ...a, alert_at: movedIso } : a))
        );
      }

      setLastMoveUndo({
        item,
        previousDueDate: item.dateYmd,
        previousAlertAt: item.rawAlertAt,
        newDateYmd: targetYmd,
      });
      notify(`Moved "${item.title}" to ${formatShortDate(targetYmd)}.`);
    } catch {
      notify("Could not move item. Please try again.", "error");
    } finally {
      setSavingMove(false);
    }
  };

  const handleUndoMove = async () => {
    if (!lastMoveUndo) return;
    const { item, previousDueDate, previousAlertAt } = lastMoveUndo;
    setLastMoveUndo(null);
    if (item.kind === "bill") {
      await fetch("/api/reminders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id, due_date: previousDueDate }),
      });
      setReminders((prev) =>
        prev.map((r) =>
          r.id === item.id ? { ...r, due_date: previousDueDate } : r
        )
      );
    } else if (previousAlertAt) {
      await fetch("/api/custom-alerts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id, alert_at: previousAlertAt }),
      });
      setAlerts((prev) =>
        prev.map((a) =>
          a.id === item.id ? { ...a, alert_at: previousAlertAt } : a
        )
      );
    }
    notify(`Restored "${item.title}" to ${formatShortDate(previousDueDate)}.`);
  };

  return (
    <div className="space-y-5">
      {/* Header Card */}
      <div className="v2-card p-5 border-t-[3px] border-t-[#2563EB] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 flex items-center gap-2">
            <CalendarIcon className="w-6 h-6 text-[#2563EB]" />
            <span>Bill &amp; Alert Calendar</span>
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Drag any bill or alert to another date, or tap an item to choose a new date with keyboard or touch.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={fetchData}
            aria-label="Refresh calendar"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-bold"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Dashboard</span>
          </Link>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="v2-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={goPrev}
            aria-label={viewMode === "month" ? "Previous month" : "Previous week"}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-slate-300 bg-white hover:bg-blue-50 text-slate-700 cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={goToday}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-blue-50 text-slate-800 text-sm font-bold cursor-pointer"
          >
            Today
          </button>
          <button
            type="button"
            onClick={goNext}
            aria-label={viewMode === "month" ? "Next month" : "Next week"}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-slate-300 bg-white hover:bg-blue-50 text-slate-700 cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
          <h2 className="text-base sm:text-lg font-extrabold text-slate-900 ml-1">
            {headingLabel}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="px-3.5 py-2 rounded-xl bg-blue-50 border border-blue-200 text-sm font-bold text-blue-950 tabular-nums">
            Total due: {formatMoneyINR(visibleTotal)}
          </div>

          <div className="inline-flex rounded-xl border border-slate-300 bg-slate-50 p-0.5 text-sm font-bold">
            <button
              type="button"
              onClick={() => setViewMode("month")}
              aria-pressed={viewMode === "month"}
              className={`min-h-[40px] px-3.5 rounded-lg cursor-pointer transition ${
                viewMode === "month"
                  ? "bg-gradient-to-r from-[#2563EB] to-[#4F46E5] text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Month
            </button>
            <button
              type="button"
              onClick={() => setViewMode("week")}
              aria-pressed={viewMode === "week"}
              className={`min-h-[40px] px-3.5 rounded-lg cursor-pointer transition ${
                viewMode === "week"
                  ? "bg-gradient-to-r from-[#2563EB] to-[#4F46E5] text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Week
            </button>
          </div>
        </div>
      </div>

      {/* Calendar Grid */}
      {!hasLoaded && !loadError ? (
        <div className="v2-card">
          <V2RecordsSkeleton rows={4} />
        </div>
      ) : loadError ? (
        <V2ErrorState message={loadError} onRetry={fetchData} />
      ) : (
        <div className="v2-card overflow-hidden">
          <div className="overflow-x-auto">
            <div className="min-w-[680px]">
              <div className="grid grid-cols-7 bg-gradient-to-r from-indigo-50 via-blue-50 to-indigo-50 border-b border-slate-300">
                {WEEKDAY_HEADERS.map((wd) => (
                  <div
                    key={wd}
                    className="py-2.5 px-3 text-xs font-extrabold uppercase tracking-wide text-blue-950 border-r last:border-r-0 border-blue-200/80"
                  >
                    {wd}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7">
                {gridCells.map((cell) => {
                  const dayItems = itemsByDay.get(cell.ymd) || [];
                  const dayTotal = dayItems.reduce(
                    (s, i) => s + Number(i.amount || 0),
                    0
                  );
                  const isDropTarget = dragOverYmd === cell.ymd;

                  return (
                    <div
                      key={cell.ymd}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (dragOverYmd !== cell.ymd) setDragOverYmd(cell.ymd);
                      }}
                      onDragLeave={() => {
                        if (dragOverYmd === cell.ymd) setDragOverYmd(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDragOverYmd(null);
                        if (draggedItem) {
                          const target = draggedItem;
                          setDraggedItem(null);
                          void executeMove(target, cell.ymd);
                        }
                      }}
                      className={`min-h-[120px] p-2 border-r border-b border-slate-200 flex flex-col gap-1.5 transition ${
                        isDropTarget
                          ? "bg-blue-100/80 ring-2 ring-inset ring-[#2563EB]"
                          : cell.isToday
                          ? "bg-blue-50/50"
                          : cell.inCurrentMonth
                          ? "bg-white"
                          : "bg-slate-50/80 text-slate-400"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`inline-flex items-center justify-center min-w-[26px] h-[26px] px-1.5 rounded-full text-xs font-extrabold ${
                            cell.isToday
                              ? "bg-[#2563EB] text-white"
                              : cell.inCurrentMonth
                              ? "text-slate-900"
                              : "text-slate-400"
                          }`}
                        >
                          {cell.day}
                        </span>
                        {dayTotal > 0 && (
                          <span className="text-[11px] font-extrabold text-[#2563EB] tabular-nums whitespace-nowrap">
                            {formatMoneyINR(dayTotal)}
                          </span>
                        )}
                      </div>

                      <div className="space-y-1 flex-1">
                        {dayItems.map((item) => (
                          <button
                            key={item.key}
                            type="button"
                            draggable
                            onDragStart={() => setDraggedItem(item)}
                            onDragEnd={() => {
                              setDraggedItem(null);
                              setDragOverYmd(null);
                            }}
                            onClick={() => {
                              setMoveModalItem(item);
                              setMoveTargetYmd(item.dateYmd);
                            }}
                            className={`w-full text-left px-2 py-1.5 rounded-lg border text-xs transition cursor-grab active:cursor-grabbing flex items-start gap-1 ${
                              item.kind === "bill"
                                ? "bg-blue-50/80 border-blue-200 hover:border-[#2563EB] text-slate-900"
                                : "bg-amber-50/80 border-amber-200 hover:border-amber-500 text-slate-900"
                            }`}
                            title={`Drag or click to move "${item.title}"`}
                          >
                            <GripVertical
                              className="w-3 h-3 text-slate-400 shrink-0 mt-0.5"
                              aria-hidden="true"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="font-bold truncate leading-tight flex items-center gap-1">
                                {item.kind === "bill" ? (
                                  <Receipt className="w-3 h-3 text-[#2563EB] shrink-0" />
                                ) : (
                                  <Bell className="w-3 h-3 text-amber-700 shrink-0" />
                                )}
                                <span className="truncate">{item.title}</span>
                              </div>
                              <div className="text-[10px] font-semibold text-slate-600 truncate">
                                {item.amount
                                  ? formatMoneyINR(item.amount)
                                  : item.timeLabel}
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Move to Date Modal (Keyboard & Touch friendly) */}
      {moveModalItem && (
        <V2Modal
          open
          onClose={() => setMoveModalItem(null)}
          ariaLabel={`Move ${moveModalItem.title} to another date`}
          panelClassName="bg-white border border-slate-300 rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-4 my-auto"
        >
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-200">
            <div>
              <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-1.5">
                <MoveRight className="w-4 h-4 text-[#2563EB]" />
                <span>Move to date</span>
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                {moveModalItem.title}
                {moveModalItem.amount
                  ? ` • ${formatMoneyINR(moveModalItem.amount)}`
                  : ""}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setMoveModalItem(null)}
              aria-label="Close"
              className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 text-xl cursor-pointer"
            >
              &times;
            </button>
          </div>

          <div className="space-y-3 text-sm">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                New date
              </label>
              <input
                type="date"
                value={moveTargetYmd}
                onChange={(e) => setMoveTargetYmd(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl"
              />
            </div>

            {moveModalItem.kind === "bill" &&
              moveModalItem.frequency &&
              moveModalItem.frequency !== "one_time" && (
                <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-950 space-y-1">
                  <div className="font-bold">
                    Repeating bill ({moveModalItem.frequency.replace("_", " ")})
                  </div>
                  <p className="text-blue-900">
                    Moving updates this bill&apos;s due date so{" "}
                    <strong>this and future cycles</strong> follow the new date
                    (existing reminders follow automatically).
                  </p>
                </div>
              )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setMoveModalItem(null)}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={savingMove || !moveTargetYmd || moveTargetYmd === moveModalItem.dateYmd}
              onClick={async () => {
                const target = moveModalItem;
                const nextDate = moveTargetYmd;
                setMoveModalItem(null);
                await executeMove(target, nextDate);
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#4F46E5] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              {moveModalItem.kind === "bill" &&
              moveModalItem.frequency &&
              moveModalItem.frequency !== "one_time"
                ? "Move this and future dates"
                : "Move to date"}
            </button>
          </div>
        </V2Modal>
      )}

      {/* Undo Move Bar */}
      {lastMoveUndo && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 left-4 right-4 sm:left-auto sm:right-6 sm:w-[390px] z-[90] bg-slate-900 text-white border border-white/15 rounded-2xl px-4 py-3 shadow-xl flex items-center justify-between gap-3"
        >
          <div className="min-w-0">
            <div className="text-xs text-blue-200 font-semibold">
              Moved to {formatShortDate(lastMoveUndo.newDateYmd)}
            </div>
            <div className="text-sm font-bold truncate">
              {lastMoveUndo.item.title}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleUndoMove}
              className="inline-flex items-center gap-1 min-h-[44px] px-3.5 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-600 text-white text-sm font-bold cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Undo</span>
            </button>
            <button
              type="button"
              onClick={() => setLastMoveUndo(null)}
              aria-label="Dismiss"
              className="min-w-[40px] min-h-[40px] rounded-xl text-slate-300 hover:bg-white/10 cursor-pointer"
            >
              &times;
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
