"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  Calendar as CalendarIcon,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  GripVertical,
  IndianRupee,
  Layers,
  MoveRight,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { V2Modal } from "@/components/v2/V2Modal";
import { V2ErrorState, V2RecordsSkeleton } from "@/components/v2/V2LoadStates";
import { useV2 } from "@/components/v2/UiProvider";
import {
  buildMonthGrid,
  buildWeekGrid,
  formatYmd,
  moveAlertIsoToYmd,
} from "@/lib/v2/calendar-math";
import {
  formatMoneyINR,
  formatRelativeDueLabel,
  formatShortDate,
  formatStoredTime,
  toLocalYmd,
} from "@/lib/v2/dates";
import type {
  CustomAlert,
  CustomAlertType,
  Reminder,
  ReminderCategory,
} from "@/lib/types";

interface CalendarItem {
  key: string;
  id: string;
  kind: "bill" | "alert";
  title: string;
  category?: string;
  alertType?: CustomAlertType;
  dateYmd: string;
  amount: number | null;
  timeLabel: string;
  frequency?: string;
  rawAlertAt?: string;
}

type CalendarFilter = "all" | "bills" | "alerts" | "overdue";

const WEEKDAY_HEADERS = [
  { label: "Sun", weekend: true },
  { label: "Mon", weekend: false },
  { label: "Tue", weekend: false },
  { label: "Wed", weekend: false },
  { label: "Thu", weekend: false },
  { label: "Fri", weekend: false },
  { label: "Sat", weekend: true },
];

const CATEGORY_DOT_COLORS: Record<string, string> = {
  "Insurance Policy": "#2563EB",
  "LIC/Insurance": "#2563EB",
  "Credit Card": "#7C3AED",
  "Electricity/Utility": "#D97706",
  EMI: "#0891B2",
  "Vehicle/PUC": "#059669",
  Renewal: "#E11D48",
  Other: "#475569",
};

function getDotColor(item: CalendarItem): string {
  if (item.kind === "alert") return "#D97706";
  return CATEGORY_DOT_COLORS[item.category || "Other"] || "#2563EB";
}

function getHeatBarColor(dayTotal: number, maxDayTotal: number): string {
  if (dayTotal <= 0) return "transparent";
  const ratio = maxDayTotal > 0 ? dayTotal / maxDayTotal : 0.5;
  if (ratio >= 0.72) return "#DC2626";
  if (ratio >= 0.4) return "#4F46E5";
  return "#2563EB";
}

function formatFullDayHeading(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1).toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function diffDaysYmd(targetYmd: string, baseYmd: string): number {
  const [ty, tm, td] = targetYmd.split("-").map(Number);
  const [by, bm, bd] = baseYmd.split("-").map(Number);
  const t = Date.UTC(ty, (tm || 1) - 1, td || 1);
  const b = Date.UTC(by, (bm || 1) - 1, bd || 1);
  return Math.round((t - b) / 86_400_000);
}

export function BillCalendarV2({
  initialReminders = null,
  initialAlerts = null,
}: {
  initialReminders?: Reminder[] | null;
  initialAlerts?: CustomAlert[] | null;
}) {
  const { notify } = useAuth();
  const fPageTurn = useV2("pageTurn");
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
  const [filterMode, setFilterMode] = useState<CalendarFilter>("all");
  const [cursorYear, setCursorYear] = useState(() => new Date().getFullYear());
  const [cursorMonth, setCursorMonth] = useState(
    () => new Date().getMonth() + 1
  );
  const [weekAnchorYmd, setWeekAnchorYmd] = useState(todayYmd);
  const [selectedYmd, setSelectedYmd] = useState(todayYmd);

  // Phase 4 Item 10: Non-blocking 400ms outgoing page-turn ghost
  const [turningGhost, setTurningGhost] = useState<{
    id: number;
    label: string;
    total: number;
    billCount: number;
    alertCount: number;
    direction: "next" | "prev";
  } | null>(null);
  const turnTimerRef = useRef<number | null>(null);
  const turnSeqRef = useRef(0);

  const [draggedItem, setDraggedItem] = useState<CalendarItem | null>(null);
  const [dragOverYmd, setDragOverYmd] = useState<string | null>(null);
  const [moveModalItem, setMoveModalItem] = useState<CalendarItem | null>(null);
  const [moveTargetYmd, setMoveTargetYmd] = useState("");
  const [savingMove, setSavingMove] = useState(false);
  const [busyItemKey, setBusyItemKey] = useState<string | null>(null);

  // Inline quick add on selected day inside Day Inspector
  const [quickAddMode, setQuickAddMode] = useState<"none" | "alert" | "bill">(
    "none"
  );
  const [qaTitle, setQaTitle] = useState("");
  const [qaTime, setQaTime] = useState("10:00");
  const [qaAlertType, setQaAlertType] = useState<CustomAlertType>("Meeting");
  const [qaAmount, setQaAmount] = useState("");
  const [qaCategory, setQaCategory] =
    useState<ReminderCategory>("Electricity/Utility");
  const [savingQuickAdd, setSavingQuickAdd] = useState(false);

  const [lastMoveUndo, setLastMoveUndo] = useState<{
    item: CalendarItem;
    previousDueDate: string;
    previousAlertAt?: string;
    newDateYmd: string;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (turnTimerRef.current) window.clearTimeout(turnTimerRef.current);
    };
  }, []);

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

  const allCalendarItems = useMemo<CalendarItem[]>(() => {
    const out: CalendarItem[] = [];
    for (const r of reminders) {
      if (r.status !== "active") continue;
      out.push({
        key: `bill:${r.id}`,
        id: r.id,
        kind: "bill",
        title: r.title,
        category: r.category === "LIC/Insurance" ? "Insurance Policy" : r.category,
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
        alertType: a.alert_type,
        dateYmd: toLocalYmd(a.alert_at),
        amount: null,
        timeLabel: formatStoredTime(a.alert_at),
        rawAlertAt: a.alert_at,
      });
    }
    return out;
  }, [reminders, alerts]);

  const filteredItems = useMemo(() => {
    if (filterMode === "all") return allCalendarItems;
    if (filterMode === "bills") {
      return allCalendarItems.filter((i) => i.kind === "bill");
    }
    if (filterMode === "alerts") {
      return allCalendarItems.filter((i) => i.kind === "alert");
    }
    return allCalendarItems.filter((i) => i.dateYmd < todayYmd);
  }, [allCalendarItems, filterMode, todayYmd]);

  const itemsByDay = useMemo(() => {
    const map = new Map<string, CalendarItem[]>();
    for (const item of filteredItems) {
      const list = map.get(item.dateYmd) || [];
      list.push(item);
      map.set(item.dateYmd, list);
    }
    return map;
  }, [filteredItems]);

  const gridCells = useMemo(() => {
    if (viewMode === "month") {
      return buildMonthGrid(cursorYear, cursorMonth, todayYmd);
    }
    return buildWeekGrid(weekAnchorYmd, todayYmd);
  }, [viewMode, cursorYear, cursorMonth, weekAnchorYmd, todayYmd]);

  const visibleStats = useMemo(() => {
    const visibleDates = new Set(
      gridCells.filter((c) => c.inCurrentMonth).map((c) => c.ymd)
    );
    const inPeriod = allCalendarItems.filter((i) => visibleDates.has(i.dateYmd));
    const bills = inPeriod.filter((i) => i.kind === "bill");
    const periodAlerts = inPeriod.filter((i) => i.kind === "alert");
    const overdueCount = inPeriod.filter((i) => i.dateYmd < todayYmd).length;
    const totalAmount = bills.reduce((sum, i) => sum + Number(i.amount || 0), 0);

    // Peak daily rupee total for spend-intensity micro-bars
    const dayTotals = new Map<string, number>();
    for (const b of bills) {
      dayTotals.set(
        b.dateYmd,
        (dayTotals.get(b.dateYmd) || 0) + Number(b.amount || 0)
      );
    }
    let maxDayTotal = 0;
    for (const val of dayTotals.values()) {
      if (val > maxDayTotal) maxDayTotal = val;
    }

    return {
      totalAmount,
      billCount: bills.length,
      alertCount: periodAlerts.length,
      overdueCount,
      maxDayTotal,
    };
  }, [gridCells, allCalendarItems, todayYmd]);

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

  const triggerPageTurn = useCallback(
    (direction: "next" | "prev") => {
      if (!fPageTurn || viewMode !== "month") return;
      if (turnTimerRef.current) window.clearTimeout(turnTimerRef.current);
      turnSeqRef.current += 1;
      setTurningGhost({
        id: turnSeqRef.current,
        label: headingLabel,
        total: visibleStats.totalAmount,
        billCount: visibleStats.billCount,
        alertCount: visibleStats.alertCount,
        direction,
      });
      turnTimerRef.current = window.setTimeout(() => {
        setTurningGhost(null);
      }, 420);
    },
    [fPageTurn, viewMode, headingLabel, visibleStats]
  );

  const goPrev = useCallback(() => {
    triggerPageTurn("prev");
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
  }, [cursorMonth, triggerPageTurn, viewMode, weekAnchorYmd]);

  const goNext = useCallback(() => {
    triggerPageTurn("next");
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
  }, [cursorMonth, triggerPageTurn, viewMode, weekAnchorYmd]);

  const goToday = useCallback(() => {
    const now = new Date();
    setCursorYear(now.getFullYear());
    setCursorMonth(now.getMonth() + 1);
    setWeekAnchorYmd(todayYmd);
    setSelectedYmd(todayYmd);
  }, [todayYmd]);

  // Keyboard navigation: Left/Right arrows & T for Today when not typing in inputs
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (moveModalItem) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        goPrev();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        goNext();
      } else if (e.key === "t" || e.key === "T") {
        e.preventDefault();
        goToday();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [goNext, goPrev, goToday, moveModalItem]);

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

      setSelectedYmd(targetYmd);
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
    setSelectedYmd(previousDueDate);
    notify(`Restored "${item.title}" to ${formatShortDate(previousDueDate)}.`);
  };

  const handleMarkItemDone = async (item: CalendarItem) => {
    setBusyItemKey(item.key);
    try {
      if (item.kind === "bill") {
        const res = await fetch("/api/reminders", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: item.id, action: "mark_paid" }),
        });
        if (!res.ok) throw new Error("Failed");
        // Record in V2 payment history too
        await fetch("/api/v2/payments", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            reminder_id: item.id,
            title: item.title,
            category: item.category || "Other",
            amount: Number(item.amount || 0),
            due_date: item.dateYmd,
          }),
        }).catch(() => {});
        notify(`Marked "${item.title}" paid.`);
      } else {
        const res = await fetch("/api/custom-alerts", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: item.id, action: "mark_done" }),
        });
        if (!res.ok) throw new Error("Failed");
        notify(`Marked "${item.title}" done.`);
      }
      await fetchData();
    } catch {
      notify("Could not update item. Please try again.", "error");
    } finally {
      setBusyItemKey(null);
    }
  };

  const handleQuickAddOnSelectedDay = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = qaTitle.trim();
    if (cleanTitle.length < 2) {
      notify("Please enter a short title.", "error");
      return;
    }
    setSavingQuickAdd(true);
    try {
      if (quickAddMode === "alert") {
        const [y, m, d] = selectedYmd.split("-").map(Number);
        const [hh, mm] = (qaTime || "10:00").split(":").map(Number);
        const localDate = new Date(y, (m || 1) - 1, d || 1, hh || 10, mm || 0, 0);
        const res = await fetch("/api/custom-alerts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: cleanTitle,
            alert_type: qaAlertType,
            alert_at: localDate.toISOString(),
            notify_email: true,
            notify_push: true,
            sync_google_calendar: true,
          }),
        });
        if (!res.ok) throw new Error("Failed");
        notify(`Alert added for ${formatShortDate(selectedYmd)}.`);
      } else if (quickAddMode === "bill") {
        const parsedAmount = qaAmount.trim() ? Number(qaAmount) : null;
        const res = await fetch("/api/reminders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: cleanTitle,
            category: qaCategory,
            amount:
              parsedAmount !== null && !Number.isNaN(parsedAmount)
                ? parsedAmount
                : null,
            due_date: selectedYmd,
            frequency: "monthly",
            notify_email: true,
            notify_push: true,
            sync_google_calendar: true,
          }),
        });
        if (!res.ok) throw new Error("Failed");
        notify(`Bill scheduled for ${formatShortDate(selectedYmd)}.`);
      }
      setQaTitle("");
      setQaAmount("");
      setQuickAddMode("none");
      await fetchData();
    } catch {
      notify("Could not save item. Please try again.", "error");
    } finally {
      setSavingQuickAdd(false);
    }
  };

  const selectedDayItems = useMemo(
    () =>
      allCalendarItems.filter((i) => i.dateYmd === selectedYmd),
    [allCalendarItems, selectedYmd]
  );

  const selectedDayTotal = useMemo(
    () =>
      selectedDayItems.reduce((sum, i) => sum + Number(i.amount || 0), 0),
    [selectedDayItems]
  );

  return (
    <div className="space-y-5">
      {/* Studio Header Card */}
      <div className="v2-card p-4 border-t-[4px] border-t-indigo-600 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-400 text-[11px] font-extrabold text-indigo-800 mb-1">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Interactive Bill &amp; Alert Studio</span>
            </div>
            <h1 className="text-xl font-extrabold text-slate-900 flex items-center gap-2">
              <CalendarIcon className="w-5 h-5 text-indigo-600" />
              <span>Bill Calendar</span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              Hover any date to preview its schedule, click to inspect or add items, drag pills to reschedule, or press{" "}
              <kbd className="px-1.5 py-0.5 rounded border border-slate-500 bg-slate-100 text-[11px] font-bold">
                &larr;
              </kbd>{" "}
              <kbd className="px-1.5 py-0.5 rounded border border-slate-500 bg-slate-100 text-[11px] font-bold">
                &rarr;
              </kbd>{" "}
              to turn pages.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={fetchData}
              aria-label="Refresh calendar"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border-[1.5px] border-slate-300 bg-white hover:bg-blue-50 hover:border-blue-300 text-slate-700 cursor-pointer transition"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl border-[1.5px] border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-bold transition"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Dashboard</span>
            </Link>
          </div>
        </div>

        {/* Month KPI Mini-Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <div className="p-3.5 rounded-2xl bg-gradient-to-br from-blue-50/90 to-indigo-50/70 border-[1.5px] border-blue-200 flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-extrabold uppercase tracking-wide text-blue-800">
                {viewMode === "month" ? "Month Total" : "Week Total"}
              </div>
              <div className="text-lg font-extrabold text-slate-900 tabular-nums mt-0.5">
                {formatMoneyINR(visibleStats.totalAmount)}
              </div>
            </div>
            <div className="w-9 h-9 rounded-xl bg-[#2563EB] text-white flex items-center justify-center shrink-0">
              <IndianRupee className="w-4 h-4" />
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-gradient-to-br from-indigo-50/90 to-violet-50/60 border-[1.5px] border-indigo-200 flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-extrabold uppercase tracking-wide text-indigo-800">
                Bills Scheduled
              </div>
              <div className="text-lg font-extrabold text-slate-900 tabular-nums mt-0.5">
                {visibleStats.billCount}
              </div>
            </div>
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <Receipt className="w-4 h-4" />
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-gradient-to-br from-amber-50/90 to-orange-50/60 border-[1.5px] border-amber-200 flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-extrabold uppercase tracking-wide text-amber-800">
                Quick Alerts
              </div>
              <div className="text-lg font-extrabold text-slate-900 tabular-nums mt-0.5">
                {visibleStats.alertCount}
              </div>
            </div>
            <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
              <Bell className="w-4 h-4" />
            </div>
          </div>

          <div
            className={`p-3.5 rounded-2xl border-[1.5px] flex items-center justify-between gap-2 ${
              visibleStats.overdueCount > 0
                ? "bg-gradient-to-br from-rose-50 to-red-50/70 border-rose-300"
                : "bg-gradient-to-br from-emerald-50 to-teal-50/70 border-emerald-200"
            }`}
          >
            <div>
              <div
                className={`text-[11px] font-extrabold uppercase tracking-wide ${
                  visibleStats.overdueCount > 0
                    ? "text-rose-800"
                    : "text-emerald-800"
                }`}
              >
                {visibleStats.overdueCount > 0 ? "Overdue Items" : "On Track"}
              </div>
              <div className="text-lg font-extrabold text-slate-900 tabular-nums mt-0.5">
                {visibleStats.overdueCount > 0
                  ? `${visibleStats.overdueCount} late`
                  : "0 late"}
              </div>
            </div>
            <div
              className={`w-9 h-9 rounded-xl text-white flex items-center justify-center shrink-0 ${
                visibleStats.overdueCount > 0
                  ? "bg-rose-600"
                  : "bg-emerald-600"
              }`}
            >
              {visibleStats.overdueCount > 0 ? (
                <AlertTriangle className="w-4 h-4" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Controls & Filter Bar */}
      <div className="v2-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={goPrev}
            aria-label={viewMode === "month" ? "Previous month" : "Previous week"}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border-[1.5px] border-slate-300 bg-white hover:bg-blue-50 hover:border-blue-400 text-slate-800 cursor-pointer transition"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={goToday}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border-[1.5px] border-slate-300 bg-white hover:bg-blue-50 hover:border-blue-400 text-slate-800 text-sm font-bold cursor-pointer transition"
          >
            Today
          </button>
          <button
            type="button"
            onClick={goNext}
            aria-label={viewMode === "month" ? "Next month" : "Next week"}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border-[1.5px] border-slate-300 bg-white hover:bg-blue-50 hover:border-blue-400 text-slate-800 cursor-pointer transition"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
          <h2 className="text-base sm:text-lg font-extrabold text-slate-900 ml-1">
            {headingLabel}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Filter Pills */}
          <div
            role="group"
            aria-label="Filter calendar items"
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl border-[1.5px] border-slate-300 bg-slate-50"
          >
            {(
              [
                { id: "all", label: "All" },
                { id: "bills", label: "Bills" },
                { id: "alerts", label: "Alerts" },
                { id: "overdue", label: "Overdue" },
              ] as { id: CalendarFilter; label: string }[]
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterMode(f.id)}
                aria-pressed={filterMode === f.id}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-extrabold cursor-pointer transition ${
                  filterMode === f.id
                    ? f.id === "overdue"
                      ? "bg-rose-600 text-white shadow-xs"
                      : "bg-[#2563EB] text-white shadow-xs"
                    : "text-slate-700 hover:bg-white"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Month / Week Switcher */}
          <div className="inline-flex rounded-xl border-[1.5px] border-slate-300 bg-slate-50 p-1 text-xs font-extrabold">
            <button
              type="button"
              onClick={() => setViewMode("month")}
              aria-pressed={viewMode === "month"}
              className={`min-h-[36px] px-3.5 rounded-lg cursor-pointer transition ${
                viewMode === "month"
                  ? "bg-gradient-to-r from-[#2563EB] to-[#4F46E5] text-white shadow-xs"
                  : "text-slate-700 hover:bg-white"
              }`}
            >
              Month
            </button>
            <button
              type="button"
              onClick={() => setViewMode("week")}
              aria-pressed={viewMode === "week"}
              className={`min-h-[36px] px-3.5 rounded-lg cursor-pointer transition ${
                viewMode === "week"
                  ? "bg-gradient-to-r from-[#2563EB] to-[#4F46E5] text-white shadow-xs"
                  : "text-slate-700 hover:bg-white"
              }`}
            >
              Week
            </button>
          </div>
        </div>
      </div>

      {/* Main Split: Calendar Grid + Interactive Day Inspector */}
      {!hasLoaded && !loadError ? (
        <div className="v2-card">
          <V2RecordsSkeleton rows={4} />
        </div>
      ) : loadError ? (
        <V2ErrorState message={loadError} onRetry={fetchData} />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_350px] gap-5 items-start">
          {/* Calendar Sheet Stage (with 400ms non-blocking page-turn overlay) */}
          <div className="v2-cal-stage rounded-[18px]">
            {/* Outgoing Page-Turn Ghost (pointer-events-none so new month is 100% interactive immediately!) */}
            {turningGhost && (
              <div
                key={turningGhost.id}
                aria-hidden="true"
                className={
                  turningGhost.direction === "next"
                    ? "v2-page-turn-next"
                    : "v2-page-turn-prev"
                }
              >
                <div className="h-full w-full rounded-[18px] border-2 border-blue-300 bg-gradient-to-br from-white via-blue-50/70 to-indigo-50/80 shadow-2xl p-6 flex flex-col justify-between">
                  <div className="flex items-center justify-between border-b border-blue-200 pb-3">
                    <div className="text-lg font-extrabold text-slate-900">
                      {turningGhost.label}
                    </div>
                    <div className="px-3 py-1 rounded-full bg-blue-100 text-[#1d5be0] text-xs font-extrabold">
                      {formatMoneyINR(turningGhost.total)}
                    </div>
                  </div>
                  <div className="grid grid-cols-7 gap-2 flex-1 py-4 opacity-50">
                    {Array.from({ length: 28 }).map((_, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-slate-300/80 bg-white/80"
                      />
                    ))}
                  </div>
                  <div className="text-xs font-bold text-slate-500">
                    {turningGhost.billCount} bills &middot; {turningGhost.alertCount} alerts
                  </div>
                </div>
              </div>
            )}

            {/* Active Interactive Compact Calendar Grid */}
            <div
              key={`${viewMode}-${cursorYear}-${cursorMonth}-${weekAnchorYmd}`}
              className={`v2-cal-grid shadow-sm ${
                fPageTurn ? "v2-cal-sheet-in" : ""
              }`}
            >
              <div className="overflow-x-auto xl:overflow-visible">
                <div className="min-w-[540px] xl:min-w-0">
                  {/* Weekday Headers */}
                  <div className="grid grid-cols-7 rounded-t-[14px] overflow-hidden bg-gradient-to-r from-indigo-100 via-blue-100 to-violet-100 border-b-2 border-slate-600">
                    {WEEKDAY_HEADERS.map((wd) => (
                      <div
                        key={wd.label}
                        className={`py-2 px-2.5 text-[11px] font-extrabold uppercase tracking-wider border-r-[1.5px] last:border-r-0 border-slate-500/80 flex items-center justify-between ${
                          wd.weekend ? "text-indigo-900 bg-indigo-200/50" : "text-slate-900"
                        }`}
                      >
                        <span>{wd.label}</span>
                        {wd.weekend && (
                          <span className="w-1.5 h-1.5 rounded-full bg-indigo-600" />
                        )}
                      </div>
                    ))}
                  </div>

                  {/* Compact Symmetrical Day Cells with Hover Schedule Popovers */}
                  <div className="grid grid-cols-7">
                    {gridCells.map((cell, idx) => {
                      const dayItems = itemsByDay.get(cell.ymd) || [];
                      const dayTotal = dayItems.reduce(
                        (s, i) => s + Number(i.amount || 0),
                        0
                      );
                      const isDropTarget = dragOverYmd === cell.ymd;
                      const isSelected = selectedYmd === cell.ymd;
                      const col = idx % 7;
                      const row = Math.floor(idx / 7);
                      const totalRows = Math.ceil(gridCells.length / 7);
                      const isWeekend = col === 0 || col === 6;
                      const hasOverdue = dayItems.some(
                        (i) => i.dateYmd < todayYmd
                      );
                      const maxVisible = viewMode === "week" ? 6 : 1;
                      const visibleDayItems = dayItems.slice(0, maxVisible);
                      const hiddenCount = dayItems.length - visibleDayItems.length;
                      const heatPct =
                        dayTotal > 0 && visibleStats.maxDayTotal > 0
                          ? Math.max(
                              18,
                              Math.round(
                                (dayTotal / visibleStats.maxDayTotal) * 100
                              )
                            )
                          : 0;

                      const popoverHorizontal =
                        col >= 4 ? "right-0" : "left-0";
                      const popoverVertical =
                        row >= totalRows - 2 && viewMode === "month"
                          ? "bottom-full mb-1.5"
                          : "top-full mt-1.5";

                      return (
                        <div
                          key={cell.ymd}
                          role="button"
                          tabIndex={0}
                          aria-label={`${formatFullDayHeading(cell.ymd)}, ${dayItems.length} items${
                            dayTotal > 0 ? `, total ${formatMoneyINR(dayTotal)}` : ""
                          }`}
                          aria-pressed={isSelected}
                          onClick={() => setSelectedYmd(cell.ymd)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              setSelectedYmd(cell.ymd);
                            }
                          }}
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
                          className={`v2-cal-cell ${
                            viewMode === "week" ? "min-h-[190px]" : "min-h-[78px]"
                          } p-1.5 flex flex-col gap-1 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#2563EB] ${
                            isSelected ? "v2-cal-cell-selected" : ""
                          } ${
                            isDropTarget
                              ? "bg-blue-100/90 ring-2 ring-inset ring-[#2563EB]"
                              : cell.isToday
                              ? "bg-blue-50/75"
                              : cell.inCurrentMonth
                              ? isWeekend
                                ? "bg-indigo-50/35 hover:bg-blue-50/55"
                                : "bg-white hover:bg-blue-50/55"
                              : "bg-slate-100/80 text-slate-400"
                          }`}
                        >
                          {/* Top row: Day badge + Compact total or count pill */}
                          <div className="flex items-center justify-between gap-1">
                            <div className="flex items-center gap-1">
                              <span
                                className={`inline-flex items-center justify-center min-w-[23px] h-[23px] px-1 rounded-full text-[11px] font-extrabold transition ${
                                  cell.isToday
                                    ? "bg-gradient-to-br from-[#2563EB] to-indigo-600 text-white shadow-sm ring-2 ring-blue-300"
                                    : isSelected
                                    ? "bg-blue-100 text-[#1d5be0] border border-blue-500"
                                    : cell.inCurrentMonth
                                    ? "text-slate-900"
                                    : "text-slate-400"
                                }`}
                              >
                                {cell.day}
                              </span>
                              {hasOverdue && (
                                <span
                                  className="w-2 h-2 rounded-full bg-rose-600"
                                  title="Has overdue item"
                                />
                              )}
                            </div>

                            {dayTotal > 0 ? (
                              <span className="px-1.5 py-0.5 rounded bg-blue-50 border border-blue-400 text-[9px] font-extrabold text-[#1d5be0] tabular-nums whitespace-nowrap">
                                {formatMoneyINR(dayTotal)}
                              </span>
                            ) : dayItems.length > 0 ? (
                              <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-400 text-[9px] font-extrabold text-amber-900 whitespace-nowrap">
                                {dayItems.length} alert{dayItems.length > 1 ? "s" : ""}
                              </span>
                            ) : null}
                          </div>

                          {/* Category Accent Dots */}
                          {dayItems.length > 0 && (
                            <div className="flex items-center gap-1 px-0.5">
                              {dayItems.slice(0, 5).map((it) => (
                                <span
                                  key={it.key}
                                  className="w-2 h-2 rounded-full border border-slate-900/20"
                                  style={{ backgroundColor: getDotColor(it) }}
                                />
                              ))}
                              {hiddenCount > 0 && (
                                <span className="text-[9px] font-extrabold text-indigo-700 ml-auto">
                                  +{hiddenCount}
                                </span>
                              )}
                            </div>
                          )}

                          {/* Compact Draggable Preview Chip */}
                          <div className="space-y-1 flex-1">
                            {visibleDayItems.map((item) => {
                              const isOverdue = item.dateYmd < todayYmd;
                              return (
                                <button
                                  key={item.key}
                                  type="button"
                                  draggable
                                  onDragStart={(e) => {
                                    e.stopPropagation();
                                    setDraggedItem(item);
                                  }}
                                  onDragEnd={() => {
                                    setDraggedItem(null);
                                    setDragOverYmd(null);
                                  }}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedYmd(cell.ymd);
                                    setMoveModalItem(item);
                                    setMoveTargetYmd(item.dateYmd);
                                  }}
                                  className={`w-full text-left px-1.5 py-0.5 rounded-md border text-[10px] transition cursor-grab active:cursor-grabbing flex items-center gap-1 ${
                                    isOverdue
                                      ? "bg-rose-50 border-rose-400 text-rose-950"
                                      : item.kind === "bill"
                                      ? "bg-blue-50/90 border-blue-400 text-slate-900"
                                      : "bg-amber-50/90 border-amber-400 text-slate-900"
                                  }`}
                                >
                                  <GripVertical
                                    className="w-2.5 h-2.5 text-slate-500 shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span className="font-bold truncate flex-1 leading-tight">
                                    {item.title}
                                  </span>
                                </button>
                              );
                            })}
                          </div>

                          {/* Spend-Intensity Heat Micro-Bar */}
                          {heatPct > 0 && (
                            <div className="w-full h-1 rounded-full bg-slate-200 overflow-hidden mt-auto">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${heatPct}%`,
                                  backgroundColor: getHeatBarColor(
                                    dayTotal,
                                    visibleStats.maxDayTotal
                                  ),
                                }}
                              />
                            </div>
                          )}

                          {/* Hover / Focus Schedule Preview Card */}
                          {dayItems.length > 0 && (
                            <div
                              role="tooltip"
                              className={`v2-cal-hover-card hidden md:block p-3 text-left ${popoverHorizontal} ${popoverVertical}`}
                            >
                              <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-300">
                                <span className="text-xs font-extrabold text-slate-900">
                                  {formatShortDate(cell.ymd)}
                                </span>
                                <span className="text-[11px] font-extrabold text-[#1d5be0] tabular-nums">
                                  {dayTotal > 0
                                    ? formatMoneyINR(dayTotal)
                                    : `${dayItems.length} scheduled`}
                                </span>
                              </div>
                              <div className="space-y-1.5 max-h-48 overflow-hidden">
                                {dayItems.slice(0, 5).map((item) => {
                                  const isOverdue = item.dateYmd < todayYmd;
                                  return (
                                    <div
                                      key={`hover-${item.key}`}
                                      className="flex items-start justify-between gap-2 text-[11px]"
                                    >
                                      <div className="flex items-start gap-1.5 min-w-0">
                                        <span
                                          className="w-2 h-2 rounded-full mt-1 shrink-0"
                                          style={{
                                            backgroundColor: getDotColor(item),
                                          }}
                                        />
                                        <div className="min-w-0">
                                          <div className="font-bold text-slate-900 truncate">
                                            {item.title}
                                          </div>
                                          <div className="text-[10px] text-slate-600">
                                            {item.kind === "bill"
                                              ? item.category || "Bill"
                                              : `${item.alertType || "Alert"} • ${item.timeLabel}`}
                                          </div>
                                        </div>
                                      </div>
                                      <div className="shrink-0 text-right">
                                        {item.amount ? (
                                          <div className="font-extrabold text-slate-900 tabular-nums">
                                            {formatMoneyINR(item.amount)}
                                          </div>
                                        ) : (
                                          <div className="font-bold text-amber-800">
                                            {item.timeLabel}
                                          </div>
                                        )}
                                        {isOverdue && (
                                          <span className="text-[9px] font-extrabold text-rose-700">
                                            Late
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                                {dayItems.length > 5 && (
                                  <div className="text-[10px] font-bold text-indigo-700 pt-0.5">
                                    +{dayItems.length - 5} more in Day Inspector
                                  </div>
                                )}
                              </div>
                              <div className="mt-2 pt-1.5 border-t border-slate-200 text-[10px] font-semibold text-slate-500">
                                Click date to inspect, mark paid, or add
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Interactive Day Inspector Panel */}
          <aside
            aria-label="Selected day details"
            className="v2-card p-5 border-t-[4px] border-t-indigo-600 space-y-4 xl:sticky xl:top-5"
          >
            <div className="flex items-start justify-between gap-2 pb-3 border-b-[1.5px] border-slate-200">
              <div>
                <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-indigo-700">
                  <Layers className="w-3.5 h-3.5" />
                  <span>Day Inspector</span>
                </div>
                <h3 className="text-base font-extrabold text-slate-900 mt-1 leading-snug">
                  {formatFullDayHeading(selectedYmd)}
                </h3>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold border ${
                      selectedYmd < todayYmd
                        ? "v2-status-late"
                        : selectedYmd === todayYmd
                        ? "bg-blue-50 text-[#1d5be0] border-blue-300"
                        : "v2-status-neutral"
                    }`}
                  >
                    {formatRelativeDueLabel(diffDaysYmd(selectedYmd, todayYmd))}
                  </span>
                  {selectedDayTotal > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-900 border border-indigo-200 text-[11px] font-extrabold tabular-nums">
                      {formatMoneyINR(selectedDayTotal)} due
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Selected Day Agenda Items */}
            {selectedDayItems.length === 0 ? (
              <div className="p-4 rounded-2xl bg-slate-50 border-[1.5px] border-dashed border-slate-300 text-center space-y-1.5">
                <CheckCircle2 className="w-7 h-7 text-emerald-600 mx-auto" />
                <div className="text-sm font-extrabold text-slate-800">
                  Clear day
                </div>
                <p className="text-xs text-slate-600">
                  No bills or alerts scheduled for {formatShortDate(selectedYmd)}.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-0.5">
                {selectedDayItems.map((item) => {
                  const isBusy = busyItemKey === item.key;
                  const isOverdue = item.dateYmd < todayYmd;
                  return (
                    <div
                      key={item.key}
                      className={`p-3 rounded-2xl border-[1.5px] space-y-2.5 ${
                        isOverdue
                          ? "bg-rose-50/60 border-rose-300"
                          : item.kind === "bill"
                          ? "bg-blue-50/45 border-blue-200"
                          : "bg-amber-50/50 border-amber-200"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: getDotColor(item) }}
                            />
                            <span className="text-sm font-extrabold text-slate-900 truncate">
                              {item.title}
                            </span>
                          </div>
                          <div className="text-xs text-slate-600 font-semibold mt-0.5 flex items-center gap-1.5">
                            {item.kind === "bill" ? (
                              <>
                                <span>{item.category || "Bill"}</span>
                                <span>&middot;</span>
                                <span className="capitalize">{item.timeLabel}</span>
                              </>
                            ) : (
                              <>
                                <Clock className="w-3 h-3 text-amber-700" />
                                <span>{item.timeLabel}</span>
                                <span>&middot;</span>
                                <span>{item.alertType || "Alert"}</span>
                              </>
                            )}
                          </div>
                        </div>
                        {item.amount ? (
                          <span className="text-sm font-extrabold text-slate-900 tabular-nums shrink-0">
                            {formatMoneyINR(item.amount)}
                          </span>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-200/80">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleMarkItemDone(item)}
                          className="flex-1 inline-flex items-center justify-center gap-1 min-h-[38px] px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#4F46E5] hover:opacity-95 text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>
                            {isBusy
                              ? "Saving…"
                              : item.kind === "bill"
                              ? "Mark paid"
                              : "Mark done"}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMoveModalItem(item);
                            setMoveTargetYmd(item.dateYmd);
                          }}
                          className="inline-flex items-center justify-center gap-1 min-h-[38px] px-2.5 py-1.5 rounded-xl border-[1.5px] border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold cursor-pointer"
                        >
                          <MoveRight className="w-3.5 h-3.5" />
                          <span>Move</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Quick Add on Selected Day */}
            <div className="pt-3 border-t-[1.5px] border-slate-200 space-y-2.5">
              <div className="text-xs font-extrabold text-slate-800">
                Add to {formatShortDate(selectedYmd)}
              </div>

              {quickAddMode === "none" ? (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setQuickAddMode("bill")}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 py-2 rounded-xl border-[1.5px] border-blue-300 bg-blue-50 hover:bg-blue-100 text-[#1d5be0] text-xs font-extrabold cursor-pointer transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Bill</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setQuickAddMode("alert")}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 py-2 rounded-xl border-[1.5px] border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-extrabold cursor-pointer transition"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Alert</span>
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={handleQuickAddOnSelectedDay}
                  className="p-3 rounded-2xl bg-slate-50 border-[1.5px] border-slate-300 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-slate-900">
                      {quickAddMode === "bill"
                        ? `New Bill on ${formatShortDate(selectedYmd)}`
                        : `New Alert on ${formatShortDate(selectedYmd)}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuickAddMode("none")}
                      aria-label="Cancel quick add"
                      className="p-1 rounded-lg text-slate-500 hover:bg-slate-200 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <input
                    type="text"
                    required
                    value={qaTitle}
                    onChange={(e) => setQaTitle(e.target.value)}
                    placeholder={
                      quickAddMode === "bill"
                        ? "e.g., Internet bill"
                        : "e.g., Call client"
                    }
                    className="w-full px-3 py-2 rounded-xl border-[1.5px] border-slate-300 bg-white text-sm text-slate-900"
                  />

                  {quickAddMode === "bill" ? (
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={qaAmount}
                        onChange={(e) => setQaAmount(e.target.value)}
                        placeholder="Amount (₹)"
                        className="w-full px-3 py-2 rounded-xl border-[1.5px] border-slate-300 bg-white text-sm text-slate-900"
                      />
                      <select
                        value={qaCategory}
                        onChange={(e) =>
                          setQaCategory(e.target.value as ReminderCategory)
                        }
                        className="w-full px-2.5 py-2 rounded-xl border-[1.5px] border-slate-300 bg-white text-xs font-bold text-slate-800"
                      >
                        <option value="Electricity/Utility">Utility</option>
                        <option value="Insurance Policy">Insurance</option>
                        <option value="Credit Card">Credit Card</option>
                        <option value="EMI">EMI</option>
                        <option value="Renewal">Renewal</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="time"
                        value={qaTime}
                        onChange={(e) => setQaTime(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border-[1.5px] border-slate-300 bg-white text-sm text-slate-900"
                      />
                      <select
                        value={qaAlertType}
                        onChange={(e) =>
                          setQaAlertType(e.target.value as CustomAlertType)
                        }
                        className="w-full px-2.5 py-2 rounded-xl border-[1.5px] border-slate-300 bg-white text-xs font-bold text-slate-800"
                      >
                        <option value="Meeting">Meeting</option>
                        <option value="Call">Call</option>
                        <option value="Email">Email</option>
                        <option value="Personal Task">Personal Task</option>
                      </select>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={savingQuickAdd}
                    className="w-full min-h-[40px] rounded-xl bg-gradient-to-r from-[#2563EB] to-[#4F46E5] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    {savingQuickAdd ? "Saving…" : "Save to Calendar"}
                  </button>
                </form>
              )}
            </div>

            {/* Compact Color Legend */}
            <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-slate-600">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB]" />
                Bills
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#7C3AED]" />
                Cards
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#D97706]" />
                Alerts
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-[#DC2626]" />
                Overdue
              </span>
            </div>
          </aside>
        </div>
      )}

      {/* Move to Date Modal (Keyboard & Touch friendly) */}
      {moveModalItem && (
        <V2Modal
          open
          onClose={() => setMoveModalItem(null)}
          ariaLabel={`Move ${moveModalItem.title} to another date`}
          panelClassName="bg-white border-[1.5px] border-slate-300 rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-4 my-auto"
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
                className="w-full px-3.5 py-2.5 rounded-xl border-[1.5px] border-slate-300"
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
              className="min-h-[44px] px-4 py-2 rounded-xl border-[1.5px] border-slate-300 bg-white text-slate-700 text-xs font-bold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={
                savingMove ||
                !moveTargetYmd ||
                moveTargetYmd === moveModalItem.dateYmd
              }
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
