"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlarmClock,
  ArrowRight,
  BarChart3,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  History,
  Layers,
  RefreshCw,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Upload,
  Zap,
} from "lucide-react";
import DashboardClassic from "@/app/DashboardClassic";
import { BrandLogo } from "@/components/BrandLogo";
import { useAuth } from "@/components/AuthProvider";
import { AlertHistoryModal } from "@/components/AlertHistoryModal";
import { AlertHistoryModalV2 } from "@/components/v2/AlertHistoryModalV2";
import { BorderedCategoryDonut } from "@/components/v2/MoneyViewV2";
import { CountUpNumber } from "@/components/v2/CountUpNumber";
import { FocusTimerCard } from "@/components/v2/FocusTimerCard";
import { MonthlyReviewCard } from "@/components/v2/MonthlyReviewCard";
import { PinnedNotesCard } from "@/components/v2/PinnedNotesCard";
import { SkyScene, useDeviceSkyClock } from "@/components/v2/SkyScene";
import { SmartAddBox } from "@/components/v2/SmartAddBox";
import { SnoozeModalV2 } from "@/components/v2/SnoozeModalV2";
import { V2UndoToast } from "@/components/v2/V2UndoToast";
import { WeekStrip } from "@/components/v2/WeekStrip";
import { WidgetLayoutModal } from "@/components/v2/WidgetLayoutModal";
import { useV2 } from "@/components/v2/UiProvider";
import {
  V2ChartSkeleton,
  V2ErrorState,
  V2QueueSkeleton,
  V2SkeletonBlock,
  V2SummaryCardSkeleton,
} from "@/components/v2/V2LoadStates";
import {
  formatMoneyINR,
  formatRelativeDueLabel,
  formatShortDate,
  formatStoredDateTime,
  formatStoredTime,
  getDefaultLocalDateTimeInput,
  isSameLocalDay,
  toLocalYmd,
} from "@/lib/v2/dates";
import {
  DEFAULT_WIDGET_ORDER,
  type V2WidgetId,
} from "@/lib/v2/phase4-helpers";
import type { V2Snooze } from "@/lib/v2/store";
import { validateCustomAlertForm } from "@/lib/validation";
import type {
  CustomAlert,
  CustomAlertType,
  Reminder,
  ReminderCategory,
  UserProfile,
} from "@/lib/types";

export interface DashboardV2Props {
  initialUser?: UserProfile | null;
  initialReminders?: Reminder[] | null;
  initialAlerts?: CustomAlert[] | null;
}

function displayCategoryName(cat: ReminderCategory): string {
  if (cat === "LIC/Insurance") return "Insurance Policy";
  return cat;
}

function getDaysDiffFromToday(dueDate: string): number {
  const now = new Date();
  const todayMidnight = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  );
  const [y, m, d] = dueDate.split("-").map(Number);
  const target = new Date(y, (m || 1) - 1, d || 1);
  return Math.round(
    (target.getTime() - todayMidnight.getTime()) / (1000 * 60 * 60 * 24)
  );
}

interface UnifiedTodayItem {
  key: string;
  id: string;
  kind: "custom" | "bill";
  title: string;
  subtitle: string;
  timeLabel: string;
  dueDateYmd?: string;
  isLatest: boolean;
  autoArrived: boolean;
}

export function DashboardV2(props: DashboardV2Props) {
  const fLoading = useV2("loadingState");
  const fSummary = useV2("summaryLayout");
  const fOverlay = useV2("fullOverlay");
  const fAlertTime = useV2("alertTimeFix");
  const fMobileQueue = useV2("mobileQueueFirst");
  const fPlain = useV2("plainLabels");
  const fSky = useV2("skyScene");
  const fCalm = useV2("frostedCards");
  const fWeekStrip = useV2("weekStrip");
  const fTickUndo = useV2("tickUndo");
  const fMotion = useV2("cardMotion");
  const fSmartAdd = useV2("smartAdd");
  const fMoneyView = useV2("moneyView");
  const fLateSnooze = useV2("lateSnooze");
  const fWidgetLayout = useV2("widgetLayout");
  const fPinnedNotes = useV2("pinnedNotes");
  const fMonthlyReview = useV2("monthlyReview");
  const fFocusTimer = useV2("focusTimer");

  if (
    !fLoading &&
    !fSummary &&
    !fOverlay &&
    !fAlertTime &&
    !fMobileQueue &&
    !fPlain &&
    !fSky &&
    !fCalm &&
    !fWeekStrip &&
    !fTickUndo &&
    !fMotion &&
    !fSmartAdd &&
    !fMoneyView &&
    !fLateSnooze &&
    !fWidgetLayout &&
    !fPinnedNotes &&
    !fMonthlyReview &&
    !fFocusTimer
  ) {
    return <DashboardClassic />;
  }

  return (
    <DashboardV2Inner
      {...props}
      fLoading={fLoading}
      fSummary={fSummary}
      fOverlay={fOverlay}
      fAlertTime={fAlertTime}
      fMobileQueue={fMobileQueue}
      fPlain={fPlain}
      fSky={fSky}
      fCalm={fCalm}
      fWeekStrip={fWeekStrip}
      fTickUndo={fTickUndo}
      fMotion={fMotion}
      fSmartAdd={fSmartAdd}
      fMoneyView={fMoneyView}
      fLateSnooze={fLateSnooze}
      fWidgetLayout={fWidgetLayout}
      fPinnedNotes={fPinnedNotes}
      fMonthlyReview={fMonthlyReview}
      fFocusTimer={fFocusTimer}
    />
  );
}

function DashboardV2Inner({
  initialUser = null,
  initialReminders = null,
  initialAlerts = null,
  fLoading,
  fSummary,
  fOverlay,
  fAlertTime,
  fMobileQueue,
  fPlain,
  fSky,
  fCalm,
  fWeekStrip,
  fTickUndo,
  fMotion,
  fSmartAdd,
  fMoneyView,
  fLateSnooze,
  fWidgetLayout,
  fPinnedNotes,
  fMonthlyReview,
  fFocusTimer,
}: DashboardV2Props & {
  fLoading: boolean;
  fSummary: boolean;
  fOverlay: boolean;
  fAlertTime: boolean;
  fMobileQueue: boolean;
  fPlain: boolean;
  fSky: boolean;
  fCalm: boolean;
  fWeekStrip: boolean;
  fTickUndo: boolean;
  fMotion: boolean;
  fSmartAdd: boolean;
  fMoneyView: boolean;
  fLateSnooze: boolean;
  fWidgetLayout: boolean;
  fPinnedNotes: boolean;
  fMonthlyReview: boolean;
  fFocusTimer: boolean;
}) {
  const {
    user,
    loading: authLoading,
    platform,
    notify,
    openUpgradeModal,
    refreshSession,
  } = useAuth();

  const effectiveUser = fLoading ? user ?? initialUser : user;
  const hasServerSeed =
    fLoading && initialReminders !== null && initialAlerts !== null;

  const [reminders, setReminders] = useState<Reminder[]>(
    () => (hasServerSeed ? initialReminders! : [])
  );
  const [customAlerts, setCustomAlerts] = useState<CustomAlert[]>(
    () => (hasServerSeed ? initialAlerts! : [])
  );
  const [loadingData, setLoadingData] = useState(!hasServerSeed);
  const [hasLoaded, setHasLoaded] = useState(hasServerSeed);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [tickingKeys, setTickingKeys] = useState<Record<string, boolean>>({});
  const [tickStage, setTickStage] = useState<
    Record<string, "filling" | "sliding">
  >({});
  const [optimisticDoneKeys, setOptimisticDoneKeys] = useState<
    Record<string, true>
  >({});
  const [activeUndo, setActiveUndo] = useState<{
    key: string;
    title: string;
    kind: "bill" | "custom";
  } | null>(null);
  const undoPausedRef = useRef(false);
  const pendingCommitsRef = useRef<
    Map<
      string,
      {
        item: UnifiedTodayItem;
        remainingMs: number;
        intervalId: number;
        stageTimerId?: number;
        hideTimerId?: number;
        committed: boolean;
      }
    >
  >(new Map());
  const [dismissedAutoIds, setDismissedAutoIds] = useState<
    Record<string, boolean>
  >({});
  const [showClearedToday, setShowClearedToday] = useState(false);
  const [selectedDayYmd, setSelectedDayYmd] = useState<string | null>(null);
  const [snoozes, setSnoozes] = useState<V2Snooze[]>([]);
  const [showSnoozedList, setShowSnoozedList] = useState(false);
  const [snoozeTarget, setSnoozeTarget] = useState<UnifiedTodayItem | null>(
    null
  );
  const [widgetOrder, setWidgetOrder] = useState<V2WidgetId[]>(
    DEFAULT_WIDGET_ORDER
  );
  const [hiddenWidgets, setHiddenWidgets] = useState<V2WidgetId[]>([]);
  const [layoutModalOpen, setLayoutModalOpen] = useState(false);
  const [dismissedReviewMonth, setDismissedReviewMonth] = useState<
    string | null
  >(null);
  const [logModalTarget, setLogModalTarget] = useState<{
    id: string;
    title: string;
    subtitle?: string;
  } | null>(null);

  const [qaTitle, setQaTitle] = useState("");
  const [qaType, setQaType] = useState<CustomAlertType>("Meeting");
  const [qaTime, setQaTime] = useState(() =>
    fAlertTime ? getDefaultLocalDateTimeInput() : "2026-12-26T21:30"
  );
  const [qaSyncGcal, setQaSyncGcal] = useState(true);

  const fetchSyncedData = useCallback(async () => {
    setLoadingData(true);
    setLoadError(null);
    try {
      const [remRes, alertRes] = await Promise.all([
        fetch("/api/reminders", { cache: "no-store" }),
        fetch("/api/custom-alerts", { cache: "no-store" }),
      ]);
      if (!remRes.ok || !alertRes.ok) {
        if (fLoading) {
          setLoadError("Could not load your alerts");
        }
        return;
      }
      const [rd, ad] = await Promise.all([remRes.json(), alertRes.json()]);
      setReminders(rd.reminders || []);
      setCustomAlerts(ad.alerts || []);
      setHasLoaded(true);
    } catch {
      if (fLoading) {
        setLoadError("Could not load your alerts");
      }
    } finally {
      setLoadingData(false);
    }
  }, [fLoading]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/reminders", { cache: "no-store" }),
      fetch("/api/custom-alerts", { cache: "no-store" }),
    ])
      .then(async ([remRes, alertRes]) => {
        if (!active) return;
        if (!remRes.ok || !alertRes.ok) {
          if (fLoading) {
            setLoadError("Could not load your alerts");
          }
          return;
        }
        const [rd, ad] = await Promise.all([remRes.json(), alertRes.json()]);
        if (!active) return;
        setReminders(rd.reminders || []);
        setCustomAlerts(ad.alerts || []);
        setHasLoaded(true);
        setLoadError(null);
      })
      .catch(() => {
        if (active && fLoading) {
          setLoadError("Could not load your alerts");
        }
      })
      .finally(() => {
        if (active) setLoadingData(false);
      });
    return () => {
      active = false;
    };
  }, [fLoading]);

  // Load active V2 snoozes (Phase 3 Item 14)
  const fetchSnoozes = useCallback(async () => {
    if (!fLateSnooze) return;
    try {
      const res = await fetch("/api/v2/snoozes", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setSnoozes(data.snoozes || []);
      }
    } catch {
      // ignore non-fatal snooze read error
    }
  }, [fLateSnooze]);

  useEffect(() => {
    if (!fLateSnooze) return;
    let active = true;
    fetch("/api/v2/snoozes", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) setSnoozes(data.snoozes || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [fLateSnooze]);

  // Load V2 dashboard widget layout & monthly review dismissal preferences (Items 5 & 19)
  useEffect(() => {
    if (!fWidgetLayout && !fMonthlyReview) return;
    let active = true;
    try {
      const saved = window.localStorage.getItem("am_v2_widget_layout");
      if (saved && fWidgetLayout) {
        const parsed = JSON.parse(saved) as {
          order?: V2WidgetId[];
          hidden?: V2WidgetId[];
        };
        if (Array.isArray(parsed.order) && parsed.order.length > 0) {
          Promise.resolve().then(() => {
            if (!active) return;
            setWidgetOrder(parsed.order!);
            setHiddenWidgets(
              (parsed.hidden || []).filter((id) => id !== "today_queue")
            );
          });
        }
      }
    } catch {
      // ignore
    }

    fetch("/api/v2/preferences", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.preferences) return;
        const p = data.preferences;
        if (fWidgetLayout && Array.isArray(p.widget_order)) {
          setWidgetOrder(p.widget_order);
          setHiddenWidgets(
            (p.hidden_widgets || []).filter(
              (id: V2WidgetId) => id !== "today_queue"
            )
          );
        }
        if (fMonthlyReview && p.dismissed_review_month) {
          setDismissedReviewMonth(p.dismissed_review_month);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [fWidgetLayout, fMonthlyReview]);

  const activeSnoozeMap = useMemo(() => {
    const map = new Map<string, V2Snooze>();
    for (const s of snoozes) {
      const key = `${s.item_kind === "alert" ? "custom" : "bill"}:${s.item_id}`;
      map.set(key, s);
    }
    return map;
  }, [snoozes]);

  // Auto-Tick Watcher (disabled under V2 tickUndo so items never disappear without Undo)
  useEffect(() => {
    if (fTickUndo) return;
    const timer = setInterval(() => {
      const nowMs = Date.now();
      for (const a of customAlerts) {
        if (
          a.status === "pending" &&
          !dismissedAutoIds[a.id] &&
          !tickingKeys[`custom:${a.id}`] &&
          (a.is_sent || new Date(a.alert_at).getTime() <= nowMs)
        ) {
          const key = `custom:${a.id}`;
          setTickingKeys((prev) => ({ ...prev, [key]: true }));
          fetch("/api/custom-alerts", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: a.id, status: "completed" }),
          }).then(() => {
            setTimeout(() => {
              setDismissedAutoIds((prev) => ({ ...prev, [a.id]: true }));
              setCustomAlerts((prev) =>
                prev.map((x) =>
                  x.id === a.id
                    ? { ...x, status: "completed", is_sent: true }
                    : x
                )
              );
            }, 1100);
          });
        }
      }
    }, 15000);
    return () => clearInterval(timer);
  }, [customAlerts, dismissedAutoIds, tickingKeys, fTickUndo]);

  const activeReminders = useMemo(
    () => reminders.filter((r) => r.status === "active"),
    [reminders]
  );

  const { todayIncoming, todayCleared } = useMemo(() => {
    const now = new Date();
    const todayLocalStr = `${now.getFullYear()}-${String(
      now.getMonth() + 1
    ).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

    const incoming: UnifiedTodayItem[] = [];
    const cleared: { key: string; title: string; timeLabel: string }[] = [];

    const sortedCustom = [...customAlerts].sort((a, b) =>
      a.alert_at.localeCompare(b.alert_at)
    );
    sortedCustom.forEach((a, index) => {
      const d = new Date(a.alert_at);
      if (fAlertTime) {
        if (!isSameLocalDay(a.alert_at, now)) return;
      } else {
        const localDate = `${d.getFullYear()}-${String(
          d.getMonth() + 1
        ).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        if (localDate !== todayLocalStr) return;
      }

      const tStr = fAlertTime
        ? formatStoredTime(a.alert_at)
        : d.toLocaleTimeString("en-IN", {
            hour: "2-digit",
            minute: "2-digit",
          });
      const itemKey = `custom:${a.id}`;
      if (
        (a.status === "completed" && !tickingKeys[itemKey]) ||
        (fTickUndo && optimisticDoneKeys[itemKey])
      ) {
        cleared.push({
          key: `done-c-${a.id}`,
          title: a.title,
          timeLabel: `${a.alert_type} • ${tStr}`,
        });
      } else {
        incoming.push({
          key: itemKey,
          id: a.id,
          kind: "custom",
          title: a.title,
          subtitle: a.alert_type,
          timeLabel: tStr,
          isLatest: index === 0,
          autoArrived: a.is_sent || d.getTime() <= now.getTime(),
        });
      }
    });

    activeReminders.forEach((r) => {
      if (r.reminder_enabled === false) return;
      const diff = getDaysDiffFromToday(r.due_date);
      const itemKey = `bill:${r.id}`;
      if (diff <= 0) {
        if (fTickUndo && optimisticDoneKeys[itemKey]) {
          cleared.push({
            key: `done-b-${r.id}`,
            title: r.title,
            timeLabel: displayCategoryName(r.category),
          });
          return;
        }
        incoming.push({
          key: itemKey,
          id: r.id,
          kind: "bill",
          title: r.title,
          subtitle: `${displayCategoryName(r.category)}${
            r.amount ? ` • ₹${Number(r.amount).toLocaleString("en-IN")}` : ""
          }`,
          timeLabel: fLateSnooze
            ? formatRelativeDueLabel(diff)
            : diff === 0
            ? "Due Today"
            : `Overdue ${Math.abs(diff)}d`,
          dueDateYmd: r.due_date,
          isLatest: incoming.length === 0,
          autoArrived: false,
        });
      }
    });

    reminders
      .filter((r) => r.status === "completed")
      .slice(0, 5)
      .forEach((r) => {
        cleared.push({
          key: `done-r-${r.id}`,
          title: r.title,
          timeLabel: displayCategoryName(r.category),
        });
      });

    return { todayIncoming: incoming, todayCleared: cleared };
  }, [
    customAlerts,
    activeReminders,
    reminders,
    tickingKeys,
    optimisticDoneKeys,
    fAlertTime,
    fTickUndo,
    fLateSnooze,
  ]);

  // Day-filtered list when user taps a day on the 7-day WeekStrip
  const displayedQueueItems = useMemo(() => {
    if (!fWeekStrip || !selectedDayYmd) return todayIncoming;
    const todayYmd = toLocalYmd(new Date());
    if (selectedDayYmd === todayYmd) return todayIncoming;

    const items: UnifiedTodayItem[] = [];
    const sortedCustom = [...customAlerts].sort((a, b) =>
      a.alert_at.localeCompare(b.alert_at)
    );
    sortedCustom.forEach((a) => {
      if (a.status !== "pending") return;
      if (toLocalYmd(a.alert_at) !== selectedDayYmd) return;
      items.push({
        key: `custom:${a.id}`,
        id: a.id,
        kind: "custom",
        title: a.title,
        subtitle: a.alert_type,
        timeLabel: formatStoredTime(a.alert_at),
        isLatest: false,
        autoArrived: false,
      });
    });

    activeReminders.forEach((r) => {
      if (r.due_date !== selectedDayYmd) return;
      const itemKey = `bill:${r.id}`;
      if (fTickUndo && optimisticDoneKeys[itemKey]) return;
      const diff = getDaysDiffFromToday(r.due_date);
      items.push({
        key: itemKey,
        id: r.id,
        kind: "bill",
        title: r.title,
        subtitle: `${displayCategoryName(r.category)}${
          r.amount ? ` • ${formatMoneyINR(r.amount)}` : ""
        }`,
        timeLabel: fLateSnooze
          ? formatRelativeDueLabel(diff)
          : diff === 0
          ? "Due Today"
          : diff < 0
          ? `Overdue ${Math.abs(diff)}d`
          : `In ${diff}d`,
        dueDateYmd: r.due_date,
        isLatest: false,
        autoArrived: false,
      });
    });

    return items;
  }, [
    fWeekStrip,
    fTickUndo,
    fLateSnooze,
    selectedDayYmd,
    todayIncoming,
    customAlerts,
    activeReminders,
    optimisticDoneKeys,
  ]);

  const visibleQueueItems = useMemo(() => {
    if (!fLateSnooze) return displayedQueueItems;
    return displayedQueueItems.filter((item) => !activeSnoozeMap.has(item.key));
  }, [fLateSnooze, displayedQueueItems, activeSnoozeMap]);

  const snoozedQueueItems = useMemo(() => {
    if (!fLateSnooze) return [];
    return displayedQueueItems
      .filter((item) => activeSnoozeMap.has(item.key))
      .map((item) => ({ item, snooze: activeSnoozeMap.get(item.key)! }));
  }, [fLateSnooze, displayedQueueItems, activeSnoozeMap]);

  const handleSaveSnooze = async (
    item: UnifiedTodayItem,
    snoozeUntilIso: string
  ) => {
    const res = await fetch("/api/v2/snoozes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        item_kind: item.kind === "custom" ? "alert" : "bill",
        item_id: item.id,
        snooze_until: snoozeUntilIso,
      }),
    });
    if (res.ok) {
      await fetchSnoozes();
      notify(`Snoozed "${item.title}" until ${formatStoredDateTime(snoozeUntilIso)}.`);
    } else {
      notify("Could not snooze item.", "error");
    }
  };

  const handleUnsnooze = async (item: UnifiedTodayItem) => {
    const kind = item.kind === "custom" ? "alert" : "bill";
    const res = await fetch(
      `/api/v2/snoozes?item_kind=${kind}&item_id=${encodeURIComponent(item.id)}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      await fetchSnoozes();
      notify(`Restored "${item.title}" to your queue.`);
    }
  };

  const commitTickToServer = useCallback(
    async (item: UnifiedTodayItem, keepalive = false) => {
      try {
        const res =
          item.kind === "custom"
            ? await fetch("/api/custom-alerts", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ id: item.id, status: "completed" }),
                keepalive,
              })
            : await fetch("/api/reminders", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ id: item.id, action: "mark_paid" }),
                keepalive,
              });

        if (!res.ok) {
          throw new Error("Save failed");
        }

        // Record real V2 payment history when marking a bill paid
        if (fMoneyView && item.kind === "bill") {
          const bill = reminders.find((r) => r.id === item.id);
          if (bill) {
            void fetch("/api/v2/payments", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                reminder_id: bill.id,
                title: bill.title,
                category: bill.category,
                amount: Number(bill.amount || 0),
                due_date: bill.due_date,
              }),
              keepalive,
            }).catch(() => {});
          }
        }

        if (!keepalive) {
          await fetchSyncedData();
          setOptimisticDoneKeys((prev) => {
            const next = { ...prev };
            delete next[item.key];
            return next;
          });
        }
      } catch {
        if (!keepalive) {
          // Bring the card back and notify user if saving fails
          setOptimisticDoneKeys((prev) => {
            const next = { ...prev };
            delete next[item.key];
            return next;
          });
          notify(
            `Could not save "${item.title}". The item has been restored.`,
            "error"
          );
        }
      }
    },
    [fetchSyncedData, notify, fMoneyView, reminders]
  );

  // Flush any pending undo commits immediately if the user closes or leaves the page
  useEffect(() => {
    if (!fTickUndo) return;
    const flushPending = () => {
      for (const [key, entry] of pendingCommitsRef.current.entries()) {
        if (entry.committed) continue;
        entry.committed = true;
        window.clearInterval(entry.intervalId);
        if (entry.stageTimerId) window.clearTimeout(entry.stageTimerId);
        if (entry.hideTimerId) window.clearTimeout(entry.hideTimerId);
        pendingCommitsRef.current.delete(key);
        void commitTickToServer(entry.item, true);
      }
    };
    window.addEventListener("pagehide", flushPending);
    window.addEventListener("beforeunload", flushPending);
    return () => {
      window.removeEventListener("pagehide", flushPending);
      window.removeEventListener("beforeunload", flushPending);
      flushPending();
    };
  }, [fTickUndo, commitTickToServer]);

  const handleUndoTick = useCallback((key: string) => {
    const entry = pendingCommitsRef.current.get(key);
    if (entry) {
      window.clearInterval(entry.intervalId);
      if (entry.stageTimerId) window.clearTimeout(entry.stageTimerId);
      if (entry.hideTimerId) window.clearTimeout(entry.hideTimerId);
      pendingCommitsRef.current.delete(key);
    }
    setTickStage((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setOptimisticDoneKeys((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setActiveUndo((curr) => (curr?.key === key ? null : curr));
    undoPausedRef.current = false;
  }, []);

  const handleDismissUndo = useCallback(
    (key: string) => {
      const entry = pendingCommitsRef.current.get(key);
      if (entry && !entry.committed) {
        entry.committed = true;
        window.clearInterval(entry.intervalId);
        if (entry.stageTimerId) window.clearTimeout(entry.stageTimerId);
        if (entry.hideTimerId) window.clearTimeout(entry.hideTimerId);
        pendingCommitsRef.current.delete(key);
        void commitTickToServer(entry.item, false);
      }
      setActiveUndo((curr) => (curr?.key === key ? null : curr));
      undoPausedRef.current = false;
    },
    [commitTickToServer]
  );

  const handlePocketTick = async (item: UnifiedTodayItem) => {
    if (fTickUndo) {
      // Fast double-tap guard: never queue or advance twice!
      if (
        pendingCommitsRef.current.has(item.key) ||
        optimisticDoneKeys[item.key] ||
        tickStage[item.key]
      ) {
        return;
      }

      // Stage 1: fill card with blue & draw SVG tick
      setTickStage((prev) => ({ ...prev, [item.key]: "filling" }));

      // Stage 2: slide card away
      const stageTimerId = window.setTimeout(() => {
        setTickStage((prev) =>
          prev[item.key] ? { ...prev, [item.key]: "sliding" } : prev
        );
      }, 280);

      // Stage 3: remove card from queue (cloud drifts away in SkyScene)
      const hideTimerId = window.setTimeout(() => {
        setTickStage((prev) => {
          const next = { ...prev };
          delete next[item.key];
          return next;
        });
        setOptimisticDoneKeys((prev) => ({ ...prev, [item.key]: true }));
      }, 600);

      // Wait 5 seconds before saving (paused while Undo bar is hovered or focused)
      const entry = {
        item,
        remainingMs: 5000,
        intervalId: 0,
        stageTimerId,
        hideTimerId,
        committed: false,
      };
      entry.intervalId = window.setInterval(() => {
        if (undoPausedRef.current) return;
        entry.remainingMs -= 100;
        if (entry.remainingMs <= 0 && !entry.committed) {
          entry.committed = true;
          window.clearInterval(entry.intervalId);
          pendingCommitsRef.current.delete(item.key);
          setActiveUndo((curr) => (curr?.key === item.key ? null : curr));
          void commitTickToServer(item, false);
        }
      }, 100);

      pendingCommitsRef.current.set(item.key, entry);
      setActiveUndo({ key: item.key, title: item.title, kind: item.kind });
      return;
    }

    // Classic fallback when tickUndo flag is false
    setTickingKeys((prev) => ({ ...prev, [item.key]: true }));
    if (item.kind === "custom") {
      await fetch("/api/custom-alerts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id, status: "completed" }),
      });
    } else {
      await fetch("/api/reminders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id, action: "mark_paid" }),
      });
    }
    setTimeout(() => {
      setTickingKeys((prev) => {
        const next = { ...prev };
        delete next[item.key];
        return next;
      });
      notify(`✓ "${item.title}" completed & archived!`);
      fetchSyncedData();
    }, 1050);
  };

  const upcoming7Count = useMemo(
    () =>
      activeReminders.filter((r) => {
        const d = getDaysDiffFromToday(r.due_date);
        return d >= 0 && d <= 7;
      }).length,
    [activeReminders]
  );

  const upcoming7Amount = useMemo(
    () =>
      activeReminders
        .filter((r) => {
          const d = getDaysDiffFromToday(r.due_date);
          return d >= 0 && d <= 7;
        })
        .reduce((acc, r) => acc + Number(r.amount || 0), 0),
    [activeReminders]
  );

  const overdueCount = useMemo(
    () =>
      activeReminders.filter((r) => getDaysDiffFromToday(r.due_date) < 0)
        .length,
    [activeReminders]
  );

  const totalScheduledAmount = useMemo(
    () => activeReminders.reduce((acc, r) => acc + Number(r.amount || 0), 0),
    [activeReminders]
  );

  const circularMetrics = useMemo(() => {
    const totalTracked = reminders.length + customAlerts.length;
    if (totalTracked === 0) {
      return { score: 100, clearedCount: 0, activeCount: 0 };
    }
    const clearedCount =
      reminders.filter((r) => r.status === "completed").length +
      customAlerts.filter((a) => a.status === "completed").length;
    const onTimeActive = activeReminders.filter(
      (r) => getDaysDiffFromToday(r.due_date) >= 0
    ).length;
    const healthyRatio = Math.min(
      100,
      Math.max(
        18,
        Math.round(
          ((clearedCount + onTimeActive) /
            Math.max(1, totalTracked + overdueCount)) *
            100
        )
      )
    );
    return {
      score: healthyRatio,
      clearedCount,
      activeCount:
        activeReminders.length +
        customAlerts.filter((a) => a.status === "pending").length,
    };
  }, [reminders, customAlerts, activeReminders, overdueCount]);

  const monthlyForecast = useMemo(() => {
    const buckets: { label: string; key: string; amount: number; count: number }[] = [];
    const now = new Date();
    for (let i = 0; i < 6; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
        2,
        "0"
      )}`;
      const label = d.toLocaleString("en-IN", { month: "short" });
      buckets.push({ label, key, amount: 0, count: 0 });
    }
    for (const r of activeReminders) {
      const ym = r.due_date.slice(0, 7);
      const b = buckets.find((x) => x.key === ym);
      if (b) {
        b.amount += Number(r.amount || 0);
        b.count += 1;
      }
    }
    return buckets;
  }, [activeReminders]);

  const maxMonthlyVal = Math.max(
    ...monthlyForecast.map((m) => m.amount || m.count * 1000),
    1
  );

  // Current month category split for Money View dashboard card (Phase 3 Item 13)
  const currentMonthMoney = useMemo(() => {
    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const monthBills = activeReminders.filter((r) => r.due_date.startsWith(ym));
    const palette = ["#2563EB", "#7C3AED", "#059669", "#D97706", "#0891B2", "#E11D48"];
    const byCat = new Map<string, number>();
    let total = 0;
    for (const r of monthBills) {
      const cat = displayCategoryName(r.category);
      const amt = Number(r.amount || 0);
      byCat.set(cat, (byCat.get(cat) || 0) + amt);
      total += amt;
    }
    const slices = Array.from(byCat.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([label, amount], idx) => ({
        label,
        amount,
        color: palette[idx % palette.length],
      }));
    const monthLabel = now.toLocaleDateString("en-IN", { month: "long" });
    return { monthLabel, total, slices };
  }, [activeReminders]);

  const handleQuickAlertSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateCustomAlertForm({ title: qaTitle, alert_at: qaTime });
    if (err) {
      notify(err, "error");
      return;
    }
    const res = await fetch("/api/custom-alerts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: qaTitle.trim(),
        alert_type: qaType,
        alert_at: new Date(qaTime).toISOString(),
        notify_email: true,
        notify_push: true,
        sync_google_calendar: qaSyncGcal,
      }),
    });
    if (res.ok) {
      setQaTitle("");
      notify("⚡ Quick Alert added to Today's Queue!");
      fetchSyncedData();
      refreshSession();
    } else {
      const errData = await res.json().catch(() => ({}));
      if (res.status === 402 || errData.quota_exceeded) {
        await refreshSession();
        openUpgradeModal(errData.error);
        return;
      }
      notify(errData.error || "Could not add alert", "error");
    }
  };

  const skyClock = useDeviceSkyClock();
  const showSkeleton = fLoading && !hasLoaded && !loadError;
  const showError = fLoading && Boolean(loadError);
  const greetingNamePending = fLoading && !effectiveUser && (authLoading || loadingData);

  // Never show a clear sky on failed or pending load
  const skyTotal = showSkeleton || showError ? 4 : todayIncoming.length + todayCleared.length;
  const skyOpen = showSkeleton || showError ? 4 : todayIncoming.length;
  const firstName = effectiveUser?.full_name?.split(" ")[0] || "";
  const isWidgetHidden = (id: V2WidgetId): boolean =>
    fWidgetLayout && id !== "today_queue" && hiddenWidgets.includes(id);

  const widgetStyle = (
    id: V2WidgetId,
    motionIdx?: number
  ): React.CSSProperties | undefined => {
    const base: React.CSSProperties =
      motionIdx !== undefined && fMotion
        ? ({ "--i": Math.min(motionIdx, 7) } as React.CSSProperties)
        : {};
    if (fWidgetLayout) {
      const pos = widgetOrder.indexOf(id);
      base.order = 2 + (pos >= 0 ? pos : 9);
    }
    return Object.keys(base).length > 0 ? base : undefined;
  };

  const handleSaveWidgetLayout = (
    nextOrder: V2WidgetId[],
    nextHidden: V2WidgetId[]
  ) => {
    const safeHidden = nextHidden.filter((id) => id !== "today_queue");
    setWidgetOrder(nextOrder);
    setHiddenWidgets(safeHidden);
    try {
      window.localStorage.setItem(
        "am_v2_widget_layout",
        JSON.stringify({ order: nextOrder, hidden: safeHidden })
      );
    } catch {
      // ignore
    }
    fetch("/api/v2/preferences", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        widget_order: nextOrder,
        hidden_widgets: safeHidden,
      }),
    }).catch(() => {});
    notify("Dashboard layout saved.");
  };

  const handleDismissMonthlyReview = (monthKey: string) => {
    setDismissedReviewMonth(monthKey);
    fetch("/api/v2/preferences", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dismissed_review_month: monthKey }),
    }).catch(() => {});
  };

  const focusLinkOptions = useMemo(
    () =>
      todayIncoming.map((item) => ({
        id: item.key,
        label: item.title,
      })),
    [todayIncoming]
  );

  return (
    <div
      className={
        fMobileQueue || fWidgetLayout
          ? "flex flex-col gap-4 sm:gap-5"
          : "space-y-5"
      }
    >
      {/* Hero Banner: SkyScene (Phase 2) or Classic Vibrant Banner */}
      {fSky ? (
        <SkyScene
          total={skyTotal}
          open={skyOpen}
          period={skyClock.period}
          className={fMobileQueue ? "order-1" : ""}
        >
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="v2-sky-card rounded-2xl p-4 sm:p-5 max-w-xl">
              <div className="flex items-center gap-3">
                <div className="hidden sm:flex bg-white p-1.5 rounded-2xl shadow-xs shrink-0">
                  <BrandLogo size={34} showTagline={false} compact />
                </div>
                <div className="min-w-0">
                  {greetingNamePending ? (
                    <div
                      className="v2-skeleton h-6 w-40 rounded-lg"
                      role="status"
                      aria-label="Loading profile"
                    />
                  ) : (
                    <h1 className="text-lg sm:text-2xl font-extrabold leading-tight">
                      {skyClock.greeting}
                      {firstName ? `, ${firstName}` : ""}
                    </h1>
                  )}
                  {showSkeleton ? (
                    <div className="v2-skeleton h-4 w-56 max-w-full rounded mt-1.5" />
                  ) : showError ? (
                    <p className="text-sm font-semibold mt-1 text-[#b3261e]">
                      Could not load your alerts. Tap Retry below.
                    </p>
                  ) : todayIncoming.length === 0 ? (
                    <p className="text-sm font-semibold mt-1">
                      All clear. Nothing left for today.
                    </p>
                  ) : (
                    <p className="text-sm v2-sky-muted mt-1 font-medium">
                      {todayIncoming.length} item
                      {todayIncoming.length > 1 ? "s" : ""} due today — tick each
                      one off to clear the sky.
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="v2-sky-card rounded-2xl px-4 py-3 min-w-[175px]">
                <div className="text-xs font-semibold v2-sky-muted">
                  Due in next 7 days
                </div>
                {showSkeleton ? (
                  <div className="v2-skeleton h-6 w-24 rounded mt-1" />
                ) : showError ? (
                  <div className="text-sm font-bold mt-0.5">—</div>
                ) : (
                  <div className="text-lg sm:text-xl font-extrabold tabular-nums mt-0.5">
                    <CountUpNumber
                      visitKey="dash-7d-amount"
                      value={upcoming7Amount}
                      format={formatMoneyINR}
                      enabled={fMotion}
                    />
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={fetchSyncedData}
                className="v2-sky-card min-w-[44px] min-h-[44px] px-3 rounded-2xl flex items-center justify-center cursor-pointer transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d5be0]"
                title="Refresh"
                aria-label="Refresh alerts"
              >
                <RefreshCw
                  className={`w-4 h-4 ${loadingData ? "animate-spin" : ""}`}
                />
              </button>

              {fWidgetLayout && (
                <button
                  type="button"
                  onClick={() => setLayoutModalOpen(true)}
                  className="v2-sky-card inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-2xl text-xs font-extrabold cursor-pointer transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d5be0]"
                  title="Arrange dashboard cards"
                >
                  <SlidersHorizontal className="w-4 h-4" />
                  <span className="hidden sm:inline">Arrange</span>
                </button>
              )}

              <Link
                href="/records"
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#1d5be0] hover:bg-[#1748b8] text-white text-sm font-bold shadow-xs transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <BookOpen className="w-4 h-4" />
                <span>
                  Records
                  {showSkeleton || showError ? "" : ` (${activeReminders.length})`}
                </span>
              </Link>
            </div>
          </div>
        </SkyScene>
      ) : (
        <div
          className={`vibrant-banner rounded-2xl text-white animate-fade-up ${
            fMobileQueue ? "order-1 p-3.5 sm:p-5" : "p-4 sm:p-5"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="hidden sm:flex bg-white p-1.5 rounded-2xl shadow-md">
                <BrandLogo size={36} showTagline={false} compact />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  {greetingNamePending ? (
                    <div
                      className="h-6 w-32 rounded-lg bg-white/25 animate-pulse"
                      role="status"
                      aria-label="Loading profile"
                    />
                  ) : (
                    <h1 className="text-lg sm:text-xl font-extrabold text-white">
                      {effectiveUser?.full_name
                        ? `Hi, ${effectiveUser.full_name.split(" ")[0]}`
                        : fLoading
                        ? "Welcome back"
                        : "Hi, Member"}
                    </h1>
                  )}
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-extrabold uppercase tracking-wide shadow-xs">
                    <Sparkles className="w-2.5 h-2.5" />
                    Today&apos;s View
                  </span>
                </div>
                {showSkeleton ? (
                  <div className="h-4 w-56 max-w-full rounded bg-white/25 mt-1.5 animate-pulse" />
                ) : showError ? (
                  <p className="text-xs text-amber-200 mt-0.5 font-semibold">
                    Could not load your alerts. Tap Retry below.
                  </p>
                ) : (
                  <p className="text-xs text-blue-100 mt-0.5 font-medium">
                    {todayIncoming.length > 0
                      ? fPlain
                        ? `${todayIncoming.length} item${
                            todayIncoming.length > 1 ? "s" : ""
                          } due today — tick each one off as you finish.`
                        : `${todayIncoming.length} alert${
                            todayIncoming.length > 1 ? "s" : ""
                          } on queue for today — tap tick once done.`
                      : "All clear for today — zero pending alerts remaining!"}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={fetchSyncedData}
                className="p-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white cursor-pointer transition"
                title="Refresh Sync"
              >
                <RefreshCw
                  className={`w-4 h-4 ${loadingData ? "animate-spin" : ""}`}
                />
              </button>
              {fWidgetLayout && (
                <button
                  type="button"
                  onClick={() => setLayoutModalOpen(true)}
                  className="v2-sky-card inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-2xl text-xs font-extrabold cursor-pointer transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d5be0]"
                  title="Arrange dashboard cards"
                >
                  <SlidersHorizontal className="w-4 h-4" />
                  <span className="hidden sm:inline">Arrange</span>
                </button>
              )}

              <Link
                href="/records"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 text-xs font-extrabold shadow-md transition"
              >
                <BookOpen className="w-4 h-4" />
                <span>
                  All Policies, Cards &amp; Bills
                  {showSkeleton || showError ? "" : ` (${activeReminders.length})`}
                </span>
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* SMART ONE-LINE ADD BOX (Phase 3 Item 11 — Press N anywhere) */}
      {fSmartAdd && (
        <SmartAddBox
          onSaved={async () => {
            await fetchSyncedData();
            await refreshSession();
          }}
          onNotify={notify}
          onQuotaExceeded={async (reason) => {
            await refreshSession();
            openUpgradeModal(reason);
          }}
          className={fMobileQueue ? "order-3 md:order-2" : ""}
        />
      )}

      {/* WEEK STRIP (Phase 2 Item 6) */}
      {fWeekStrip && !showSkeleton && !showError && !isWidgetHidden("week_strip") && (
        <div
          className={`${!fWidgetLayout && fMobileQueue ? "order-3 md:order-2" : ""} ${
            fMotion ? "v2-rise" : ""
          }`}
          style={widgetStyle("week_strip", 1)}
        >
          <WeekStrip
            reminders={reminders}
            alerts={customAlerts}
            selectedDayYmd={selectedDayYmd}
            onSelectDay={setSelectedDayYmd}
          />
        </div>
      )}

      {/* TOP VISUAL GRAPH & SUMMARY TRIO */}
      {!isWidgetHidden("summary_cards") && (
      <div
        className={`grid grid-cols-1 lg:grid-cols-12 gap-4 ${
          fMotion ? "v2-rise" : "animate-fade-up animate-delay-1"
        } ${!fWidgetLayout && fMobileQueue ? "order-4 md:order-4" : ""}`}
        style={widgetStyle("summary_cards", 3)}
      >
        {/* 1. Circular Alert Summary Ring */}
        <div
          className={`${fPlain ? "lg:col-span-6" : "lg:col-span-4"} ${
            fCalm
              ? "v2-card p-5 flex flex-col justify-between border-t-[3px] border-t-[#2563EB]"
              : "premium-card rounded-2xl p-5 flex flex-col justify-between bg-gradient-to-br from-white via-blue-50/50 to-sky-50/60 border-t-4 border-t-blue-600"
          } ${fSummary ? "v2-summary-card" : ""}`}
        >
          <div className="flex items-center justify-between gap-2 mb-2 min-w-0">
            <span
              className={`text-sm font-extrabold truncate ${
                fCalm ? "text-[#10233f]" : "text-xs sm:text-sm text-blue-950"
              }`}
            >
              {fPlain ? "Today at a glance" : "Circular Alert Summary"}
            </span>
            {!showSkeleton && !showError && (
              <span
                className={
                  fCalm
                    ? overdueCount > 0
                      ? "v2-status-late px-2.5 py-0.5 rounded-full text-xs font-bold shrink-0"
                      : "v2-status-paid px-2.5 py-0.5 rounded-full text-xs font-bold shrink-0"
                    : "px-2.5 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-extrabold shadow-xs shrink-0"
                }
              >
                {fCalm && overdueCount > 0 ? `${overdueCount} overdue` : "On track"}
              </span>
            )}
          </div>

          {showSkeleton ? (
            <V2SummaryCardSkeleton />
          ) : showError ? (
            <div className="my-2 text-sm text-[#b3261e] font-semibold">
              Summary unavailable until your alerts finish loading.
            </div>
          ) : (
            <div
              className={
                fSummary
                  ? "v2-summary-body my-2"
                  : "flex items-center gap-4 my-2"
              }
            >
              <div
                className={`relative w-32 h-32 shrink-0 ${
                  fCalm ? "v2-chart-well p-2" : ""
                } ${fSummary ? "v2-summary-ring" : ""}`}
              >
                <svg viewBox="0 0 42 42" className="w-full h-full -rotate-90">
                  <defs>
                    <linearGradient
                      id="ringGrad"
                      x1="0%"
                      y1="0%"
                      x2="100%"
                      y2="100%"
                    >
                      <stop offset="0%" stopColor="#2563EB" />
                      <stop offset="50%" stopColor="#4F46E5" />
                      <stop offset="100%" stopColor="#10B981" />
                    </linearGradient>
                  </defs>
                  {/* Crisp outer & inner ring borders for pie/donut clarity */}
                  <circle
                    cx="21"
                    cy="21"
                    r="18.6"
                    fill="transparent"
                    stroke="var(--v2-chart-border, #94a3b8)"
                    strokeWidth="0.6"
                  />
                  <circle
                    cx="21"
                    cy="21"
                    r="15.9155"
                    fill="transparent"
                    stroke="var(--v2-chart-track, #dbeafe)"
                    strokeWidth="4.8"
                  />
                  <circle
                    cx="21"
                    cy="21"
                    r="15.9155"
                    fill="transparent"
                    stroke="url(#ringGrad)"
                    strokeWidth="4.8"
                    strokeLinecap="round"
                    strokeDasharray={`${circularMetrics.score} ${
                      100 - circularMetrics.score
                    }`}
                  />
                  <circle
                    cx="21"
                    cy="21"
                    r="13.2"
                    fill="transparent"
                    stroke="var(--v2-chart-border, #94a3b8)"
                    strokeWidth="0.5"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-lg font-extrabold text-[#10233f] tabular-nums">
                    <CountUpNumber
                      visitKey="dash-health-score"
                      value={circularMetrics.score}
                      format={(n) => `${n}%`}
                      enabled={fMotion}
                    />
                  </span>
                  <span className="text-[10px] uppercase font-bold text-[#4a5d7a]">
                    Health
                  </span>
                </div>
              </div>

              <div
                className={`space-y-1.5 text-sm ${
                  fSummary ? "v2-summary-figures" : "flex-1"
                }`}
              >
                <div
                  className={`${
                    fSummary ? "v2-summary-row" : "flex justify-between"
                  } px-2.5 py-1.5 rounded-xl ${
                    fCalm ? "bg-blue-50/70 border border-blue-200" : "bg-blue-100/60"
                  }`}
                >
                  <span
                    className={`font-semibold truncate ${
                      fCalm ? "text-blue-950" : "text-blue-900"
                    }`}
                  >
                    {fPlain ? "Due today:" : "Today Queue:"}
                  </span>
                  <strong
                    className={`${fCalm ? "text-blue-700" : "text-blue-700"} ${
                      fSummary ? "v2-summary-val" : ""
                    }`}
                  >
                    {todayIncoming.length}
                  </strong>
                </div>
                <div
                  className={`${
                    fSummary ? "v2-summary-row" : "flex justify-between"
                  } px-2.5 py-1.5 rounded-xl ${
                    fCalm ? "bg-indigo-50/70 border border-indigo-200" : "bg-violet-100/60"
                  }`}
                >
                  <span
                    className={`font-semibold truncate ${
                      fCalm ? "text-indigo-950" : "text-violet-900"
                    }`}
                  >
                    Next 7 Days:
                  </span>
                  <strong
                    className={`${fCalm ? "text-indigo-700" : "text-violet-700"} ${
                      fSummary ? "v2-summary-val" : ""
                    }`}
                  >
                    {upcoming7Count}
                  </strong>
                </div>
                <div
                  className={`${
                    fSummary ? "v2-summary-row" : "flex justify-between"
                  } px-2.5 py-1.5 rounded-xl ${
                    fCalm
                      ? overdueCount > 0
                        ? "bg-rose-50 border border-rose-300"
                        : "bg-slate-50 border border-slate-200"
                      : "bg-rose-50"
                  }`}
                >
                  <span
                    className={`font-semibold truncate ${
                      fCalm
                        ? overdueCount > 0
                          ? "text-rose-800"
                          : "text-slate-700"
                        : "text-rose-900"
                    }`}
                  >
                    Overdue:
                  </span>
                  <strong
                    className={`${
                      overdueCount > 0
                        ? "text-rose-700"
                        : "text-emerald-700"
                    } ${fSummary ? "v2-summary-val" : ""}`}
                  >
                    {overdueCount}
                  </strong>
                </div>
                <div
                  className={`${
                    fSummary ? "v2-summary-row" : "flex justify-between"
                  } px-2.5 py-1.5 rounded-xl ${
                    fCalm ? "bg-emerald-50/70 border border-emerald-200" : "bg-emerald-100/60"
                  }`}
                >
                  <span
                    className={`font-semibold truncate ${
                      fCalm ? "text-emerald-950" : "text-emerald-950"
                    }`}
                  >
                    Tracked:
                  </span>
                  <strong
                    className={`${fCalm ? "text-emerald-800" : "text-emerald-700"} ${
                      fSummary ? "v2-summary-val" : ""
                    }`}
                  >
                    {fSummary ? (
                      <CountUpNumber
                        visitKey="dash-tracked-amount"
                        value={totalScheduledAmount}
                        format={formatMoneyINR}
                        enabled={fMotion}
                      />
                    ) : (
                      `₹${(totalScheduledAmount / 1000).toFixed(1)}k`
                    )}
                  </strong>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 2. Money View Card (Phase 3 Item 13) OR 6-Month Bar Chart View */}
        <div
          className={`${fPlain ? "lg:col-span-6" : "lg:col-span-4"} ${
            fCalm
              ? "v2-card p-5 flex flex-col justify-between border-t-[3px] border-t-emerald-500"
              : "premium-card rounded-2xl p-5 flex flex-col justify-between bg-gradient-to-br from-white via-emerald-50/45 to-teal-50/55 border-t-4 border-t-emerald-500"
          }`}
        >
          <div className="flex items-center justify-between mb-3">
            <span
              className={`text-sm font-extrabold flex items-center gap-1.5 ${
                fCalm ? "text-[#10233f]" : "text-xs sm:text-sm text-emerald-950"
              }`}
            >
              <BarChart3
                className={`w-4 h-4 ${fCalm ? "text-emerald-600" : "text-emerald-600"}`}
              />
              <span>
                {fMoneyView
                  ? `Money View (${currentMonthMoney.monthLabel})`
                  : "6-Month Schedule Chart"}
              </span>
            </span>
            <Link
              href={fMoneyView ? "/money" : "/records"}
              className={
                fCalm
                  ? "text-xs font-bold text-[#2563EB] hover:underline"
                  : "px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold hover:bg-emerald-200"
              }
            >
              {fMoneyView ? "Full report →" : "Details →"}
            </Link>
          </div>

          {showSkeleton ? (
            <V2ChartSkeleton />
          ) : showError ? (
            <div className="my-2 text-sm text-[#b3261e] font-semibold">
              Chart unavailable right now.
            </div>
          ) : fMoneyView ? (
            <BorderedCategoryDonut
              slices={currentMonthMoney.slices}
              total={currentMonthMoney.total}
            />
          ) : (
            <div
              className={`grid grid-cols-6 gap-2 items-end h-32 pt-3 ${
                fCalm ? "v2-chart-well px-3 pb-2.5" : ""
              }`}
            >
              {monthlyForecast.map((m, idx) => {
                const rawVal = m.amount || m.count * 1000;
                const heightPct = Math.max(
                  16,
                  Math.round((rawVal / maxMonthlyVal) * 100)
                );
                const barGradients = [
                  "from-blue-600 to-sky-400 border-blue-700/30",
                  "from-indigo-600 to-violet-400 border-indigo-700/30",
                  "from-emerald-600 to-teal-400 border-emerald-700/30",
                  "from-amber-500 to-orange-400 border-amber-700/30",
                  "from-fuchsia-600 to-pink-400 border-fuchsia-700/30",
                  "from-cyan-600 to-blue-400 border-cyan-700/30",
                ];
                return (
                  <div
                    key={m.key}
                    className="flex flex-col items-center justify-end h-full gap-1"
                  >
                    <div className="w-full max-w-[30px] bg-white border border-slate-300 rounded-t-lg h-20 flex items-end overflow-hidden p-[1px]">
                      <div
                        className={`w-full rounded-t-md transition-all duration-300 border ${
                          rawVal > 0
                            ? `bg-gradient-to-t ${barGradients[idx % barGradients.length]}`
                            : "bg-slate-200 border-slate-300"
                        }`}
                        style={{ height: `${rawVal > 0 ? heightPct : 12}%` }}
                      />
                    </div>
                    <span className="text-xs font-bold text-slate-700">
                      {m.label}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 3. Smart Sync & Auto-Fill Flow Diagram (removed to Help under F7 plainLabels) */}
        {!fPlain && (
          <div className="lg:col-span-4 premium-card rounded-2xl p-5 flex flex-col justify-between bg-gradient-to-br from-white via-violet-50/45 to-amber-50/45 border-t-4 border-t-violet-600">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs sm:text-sm font-extrabold text-violet-950 flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-violet-600" />
                <span>Smart Sync &amp; Auto-Fill Flow</span>
              </span>
              <span className="px-2 py-0.5 rounded-full bg-violet-100 text-violet-800 text-[10px] font-extrabold capitalize">
                {platform}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 items-center my-auto py-2 text-center">
              <div className="p-2.5 rounded-xl bg-gradient-to-b from-blue-100/80 to-blue-50 border border-blue-200 shadow-xs">
                <Upload className="w-4 h-4 text-blue-700 mx-auto mb-1" />
                <div className="text-[10px] font-extrabold text-blue-950">
                  1. Scan Doc
                </div>
                <div className="text-[9px] text-blue-700 font-semibold">Auto-Fill</div>
              </div>

              <div className="p-2.5 rounded-xl bg-gradient-to-b from-amber-100/90 to-amber-50 border border-amber-300 shadow-xs">
                <Clock className="w-4 h-4 text-amber-700 mx-auto mb-1" />
                <div className="text-[10px] font-extrabold text-amber-950">
                  2. Auto Ping
                </div>
                <div className="text-[9px] text-amber-800 font-semibold">Web + APK</div>
              </div>

              <div className="p-2.5 rounded-xl bg-gradient-to-b from-emerald-100/90 to-emerald-50 border border-emerald-300 shadow-xs">
                <Smartphone className="w-4 h-4 text-emerald-700 mx-auto mb-1" />
                <div className="text-[10px] font-extrabold text-emerald-950">
                  3. Auto-Tick
                </div>
                <div className="text-[9px] text-emerald-800 font-semibold">Clears Queue</div>
              </div>
            </div>

            <div className="flex items-center justify-center gap-1 text-[10px] text-violet-700 font-bold pt-1">
              <span>Synced in real time</span>
              <ArrowRight className="w-3 h-3 text-amber-500" />
              <span>Zero manual cleanup</span>
            </div>
          </div>
        )}
      </div>
      )}

      {/* ONLY TODAY'S ON-QUEUE ALERTS & REMINDERS (or chosen WeekStrip day) */}
      <div
        className={`${
          fCalm
            ? "v2-card overflow-hidden border-t-[4px] border-t-[#2563EB]"
            : "premium-card rounded-2xl overflow-hidden animate-fade-up animate-delay-2 border-indigo-200/80"
        } ${fMotion ? "v2-rise" : ""} ${!fWidgetLayout && fMobileQueue ? "order-2 md:order-3" : ""}`}
        style={widgetStyle("today_queue", 2)}
      >
        <div
          className={
            fCalm
              ? "px-4 sm:px-5 py-3.5 bg-gradient-to-r from-blue-100/80 via-indigo-100/65 to-sky-100/60 border-b-2 border-slate-500 flex flex-wrap items-center justify-between gap-2"
              : "px-4 sm:px-5 py-3.5 bg-gradient-to-r from-[#1E1B4B] via-[#312E81] to-[#1D4ED8] text-white flex flex-wrap items-center justify-between gap-2"
          }
        >
          <div className="flex items-center gap-2">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                fCalm ? "bg-[#1d5be0]" : "bg-amber-400 animate-pulse-soft"
              }`}
            />
            <h2
              className={`text-sm sm:text-base font-extrabold ${
                fCalm ? "text-[#10233f]" : "text-white"
              }`}
            >
              {fWeekStrip && selectedDayYmd
                ? `Due on ${formatShortDate(selectedDayYmd)}`
                : fPlain
                ? "Due today"
                : "On Queue for Today"}
              {showSkeleton || showError
                ? ""
                : ` (${visibleQueueItems.length})`}
            </h2>
          </div>
          <div className="flex items-center gap-3">
            {fWeekStrip && selectedDayYmd && (
              <button
                type="button"
                onClick={() => setSelectedDayYmd(null)}
                className="text-xs font-bold text-[#4a5d7a] hover:text-[#10233f] underline cursor-pointer"
              >
                Show today
              </button>
            )}
            <Link
              href="/records"
              className={
                fCalm
                  ? "text-sm font-bold text-[#1d5be0] hover:underline inline-flex items-center gap-1"
                  : "px-3 py-1 rounded-full bg-amber-400 text-slate-950 text-[11px] font-extrabold hover:bg-amber-300 flex items-center gap-1 shadow-xs"
              }
            >
              <span>
                {fCalm ? "Manage records" : "Manage All Policies, Cards & Uploads"}
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-2.5">
          {showSkeleton ? (
            <V2QueueSkeleton rows={3} />
          ) : showError ? (
            <V2ErrorState
              message={loadError || "Could not load your alerts"}
              onRetry={fetchSyncedData}
            />
          ) : visibleQueueItems.length === 0 ? (
            <div className="py-6 px-4 rounded-xl bg-emerald-50/70 border border-emerald-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-emerald-950">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-[#1b6e47] shrink-0" />
                <div className="text-sm font-semibold">
                  {fWeekStrip && selectedDayYmd
                    ? `Nothing due on ${formatShortDate(selectedDayYmd)}.`
                    : snoozedQueueItems.length > 0
                    ? `All active items cleared (${snoozedQueueItems.length} snoozed below).`
                    : "All clear. Nothing left for today."}
                </div>
              </div>
              {fWidgetLayout && (
                <button
                  type="button"
                  onClick={() => setLayoutModalOpen(true)}
                  className="v2-sky-card inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-2xl text-xs font-extrabold cursor-pointer transition hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d5be0]"
                  title="Arrange dashboard cards"
                >
                  <SlidersHorizontal className="w-4 h-4" />
                  <span className="hidden sm:inline">Arrange</span>
                </button>
              )}

              <Link
                href="/records"
                className="px-3.5 py-2 rounded-xl bg-white border border-emerald-200 text-[#1b6e47] text-xs font-bold hover:bg-emerald-100 whitespace-nowrap"
              >
                Open Record Book &rarr;
              </Link>
            </div>
          ) : (
            visibleQueueItems.map((item, idx) => {
              const isTicking = Boolean(tickingKeys[item.key]);
              const v2Stage = fTickUndo ? tickStage[item.key] : undefined;
              const isV2Filling = v2Stage === "filling";
              const isV2Sliding = v2Stage === "sliding";
              const isAnyTick = isTicking || Boolean(v2Stage);

              return (
                <div
                  key={item.key}
                  style={
                    fMotion && !isAnyTick
                      ? ({ "--i": Math.min(idx, 7) } as React.CSSProperties)
                      : undefined
                  }
                  className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 transition-all ${
                    fMotion && !isAnyTick ? "v2-rise" : ""
                  } ${
                    isV2Sliding
                      ? "v2-tick-card-sliding"
                      : isV2Filling
                      ? "v2-tick-card-filling"
                      : isTicking
                      ? "animate-tick-away border-emerald-400 bg-emerald-50"
                      : fCalm
                      ? "bg-white border-[#d5deea] hover:border-[#1d5be0]"
                      : "bg-white border-slate-200 hover:border-blue-300"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      disabled={isAnyTick}
                      onClick={() => handlePocketTick(item)}
                      className={`min-w-[44px] min-h-[44px] -ml-1.5 flex items-center justify-center rounded-full cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d5be0] ${
                        isAnyTick ? "pointer-events-none" : ""
                      }`}
                      title={
                        fPlain
                          ? item.kind === "bill"
                            ? "Mark paid"
                            : "Mark done"
                          : "Mark Completed"
                      }
                      aria-label={
                        fPlain
                          ? `${
                              item.kind === "bill" ? "Mark paid" : "Mark done"
                            }: ${item.title}`
                          : `Mark Completed: ${item.title}`
                      }
                    >
                      <span
                        className={`w-7 h-7 rounded-full flex items-center justify-center border-2 transition ${
                          isV2Filling || isV2Sliding
                            ? "bg-white border-white text-[#1d5be0]"
                            : isTicking
                            ? "bg-emerald-500 border-emerald-500 text-white scale-110"
                            : "border-slate-300 hover:border-[#1d5be0] text-transparent hover:text-[#1d5be0]"
                        }`}
                      >
                        {isV2Filling || isV2Sliding ? (
                          <svg
                            viewBox="0 0 24 24"
                            className="w-4 h-4"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="3"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <path
                              className="v2-tick-path"
                              d="M5 13l4 4L19 7"
                            />
                          </svg>
                        ) : (
                          <Check className="w-4 h-4 stroke-[3]" />
                        )}
                      </span>
                    </button>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`text-sm font-bold truncate ${
                            isV2Filling || isV2Sliding
                              ? "text-white"
                              : isTicking
                              ? "line-through text-emerald-800"
                              : "text-[#10233f]"
                          }`}
                        >
                          {item.title}
                        </span>
                        {item.isLatest && !isAnyTick && !fCalm && (
                          <span className="px-1.5 py-0.5 rounded bg-blue-50 text-[#2563EB] border border-blue-200 text-[9px] font-extrabold uppercase">
                            Latest
                          </span>
                        )}
                      </div>
                      <div
                        className={`text-xs truncate ${
                          isV2Filling || isV2Sliding
                            ? "text-blue-100"
                            : "text-[#4a5d7a]"
                        }`}
                      >
                        {item.subtitle}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {fLateSnooze && !isAnyTick && (
                      <button
                        type="button"
                        onClick={() => setSnoozeTarget(item)}
                        className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1 rounded-lg bg-slate-50 hover:bg-amber-50 text-slate-700 hover:text-amber-900 border border-slate-300 text-xs font-semibold cursor-pointer"
                        title="Snooze alert"
                      >
                        <AlarmClock className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Snooze</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setLogModalTarget({
                          id: item.id,
                          title: item.title,
                          subtitle: item.subtitle,
                        })
                      }
                      className={
                        fCalm
                          ? "inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1 rounded-lg bg-[#f4f8fd] hover:bg-slate-200/70 text-[#4a5d7a] border border-[#d5deea] text-xs font-semibold cursor-pointer"
                          : "inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-violet-50 hover:bg-violet-100 text-violet-800 border border-violet-200 text-[10px] font-extrabold cursor-pointer"
                      }
                      title="View Alert History Log"
                    >
                      <History className="w-3.5 h-3.5" />
                      <span>Log</span>
                    </button>
                    <span
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold whitespace-nowrap ${
                        isTicking
                          ? fCalm
                            ? "v2-status-paid"
                            : "bg-emerald-600 text-white"
                          : item.timeLabel.includes("Overdue") ||
                            item.timeLabel.includes("late")
                          ? fCalm
                            ? "v2-status-late"
                            : "bg-rose-50 text-rose-700 border border-rose-200"
                          : item.timeLabel.toLowerCase() === "due today"
                          ? fCalm
                            ? "v2-status-soon"
                            : "bg-amber-50 text-amber-800 border border-amber-200"
                          : fCalm
                          ? "v2-status-neutral"
                          : "bg-amber-50 text-amber-800 border border-amber-200"
                      }`}
                    >
                      {isTicking ? "Done" : item.timeLabel}
                    </span>
                  </div>
                </div>
              );
            })
          )}

          {!showSkeleton && !showError && snoozedQueueItems.length > 0 && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowSnoozedList((v) => !v)}
                className="w-full py-2 px-3 rounded-xl bg-amber-50/70 hover:bg-amber-100/70 border border-amber-200 text-xs font-bold text-amber-950 flex items-center justify-between cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <AlarmClock className="w-3.5 h-3.5 text-amber-700" />
                  <span>Snoozed ({snoozedQueueItems.length})</span>
                </span>
                {showSnoozedList ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>

              {showSnoozedList && (
                <div className="mt-2 space-y-1.5 pl-2">
                  {snoozedQueueItems.map(({ item, snooze }) => (
                    <div
                      key={item.key}
                      className="flex items-center justify-between gap-2 text-xs py-1.5 px-3 rounded-xl bg-white border border-slate-200"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-800 truncate">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Snoozed until {formatStoredDateTime(snooze.snooze_until)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleUnsnooze(item)}
                        className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-[#2563EB] font-bold cursor-pointer shrink-0"
                      >
                        Unsnooze
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {!showSkeleton && !showError && todayCleared.length > 0 && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowClearedToday((v) => !v)}
                className="w-full py-2 px-3 rounded-xl bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-600 flex items-center justify-between cursor-pointer"
              >
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Auto-Ticked &amp; Cleared Today ({todayCleared.length})</span>
                </span>
                {showClearedToday ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>

              {showClearedToday && (
                <div className="mt-2 space-y-1.5 pl-2">
                  {todayCleared.map((c) => (
                    <div
                      key={c.key}
                      className="flex items-center justify-between text-xs text-slate-400 py-1 px-2 rounded-lg bg-slate-50/60"
                    >
                      <span className="line-through truncate">{c.title}</span>
                      <span className="text-[11px] text-emerald-600 font-semibold shrink-0 ml-2">
                        ✓ {c.timeLabel}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* MONTHLY REVIEW (Phase 4 Item 19) */}
      {fMonthlyReview && !showSkeleton && !showError && !isWidgetHidden("monthly_review") && (
        <div style={widgetStyle("monthly_review", 4)} className={fMotion ? "v2-rise" : ""}>
          <MonthlyReviewCard
            reminders={reminders}
            dismissedMonthFromServer={dismissedReviewMonth}
            onDismissMonth={handleDismissMonthlyReview}
          />
        </div>
      )}

      {/* PINNED NOTES (Phase 4 Item 18) */}
      {fPinnedNotes && !isWidgetHidden("pinned_notes") && (
        <div style={widgetStyle("pinned_notes", 5)} className={fMotion ? "v2-rise" : ""}>
          <PinnedNotesCard
            onAlertCreated={async () => {
              await fetchSyncedData();
              await refreshSession();
            }}
            onNotify={notify}
          />
        </div>
      )}

      {/* FOCUS TIMER (Phase 4 Item 20) */}
      {fFocusTimer && !isWidgetHidden("focus_timer") && (
        <div style={widgetStyle("focus_timer", 6)} className={fMotion ? "v2-rise" : ""}>
          <FocusTimerCard
            linkOptions={focusLinkOptions}
            onNotify={notify}
          />
        </div>
      )}

      {/* POCKET 1-LINE QUICK ALERT SETTER FOR TODAY */}
      {!isWidgetHidden("quick_alert") && (
      <div
        className={`${
          fCalm
            ? "v2-card p-4 sm:p-5 border-t-[4px] border-t-amber-500"
            : "premium-card rounded-2xl p-4 sm:p-5 animate-fade-up animate-delay-3"
        } ${!fWidgetLayout && fMobileQueue ? "order-5" : ""}`}
        style={widgetStyle("quick_alert", 7)}
      >
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <span
              className={`w-8 h-8 rounded-xl flex items-center justify-center shadow-xs ${
                fCalm
                  ? "bg-gradient-to-br from-amber-500 to-orange-500 text-white"
                  : "bg-amber-100 text-amber-700"
              }`}
            >
              <Zap className="w-4 h-4" />
            </span>
            <span className="text-sm font-bold text-[#10233f]">
              Quick Add Exact-Time Alert
            </span>
          </div>
          <Link
            href="/alerts"
            className="text-sm font-bold text-[#1d5be0] hover:underline"
          >
            All alerts &rarr;
          </Link>
        </div>

        <form
          onSubmit={handleQuickAlertSubmit}
          className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs"
        >
          <input
            value={qaTitle}
            onChange={(e) => setQaTitle(e.target.value)}
            required
            placeholder="Type alert note (e.g., 4:00 PM Client Call)..."
            className="sm:col-span-5 px-3 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-[#2563EB]"
          />
          <select
            value={qaType}
            onChange={(e) => setQaType(e.target.value as CustomAlertType)}
            className="sm:col-span-2 px-3 py-2.5 rounded-xl border border-slate-200 bg-white"
          >
            <option value="Meeting">Meeting</option>
            <option value="Call">Call</option>
            <option value="Email">Email</option>
            <option value="Personal Task">Task</option>
          </select>
          <input
            type="datetime-local"
            value={qaTime}
            onChange={(e) => setQaTime(e.target.value)}
            required
            className="sm:col-span-3 px-3 py-2.5 rounded-xl border border-slate-200"
          />
          <button
            type="submit"
            className="sm:col-span-2 py-2.5 px-3 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-bold cursor-pointer"
          >
            + Set Alert
          </button>
          <div className="sm:col-span-12 flex flex-wrap items-center justify-between gap-2 pt-1">
            <label className="inline-flex items-center gap-2 text-[11px] font-bold text-emerald-800 cursor-pointer">
              <input
                type="checkbox"
                checked={qaSyncGcal}
                onChange={(e) => setQaSyncGcal(e.target.checked)}
                className="accent-emerald-600"
              />
              <span>
                📅 Sync this alert to Google Calendar (Uncheck to exclude)
              </span>
            </label>
            {effectiveUser && !effectiveUser.google_calendar_connected && (
              <a
                href="/api/google-calendar/connect?returnTo=/"
                className="text-[11px] font-extrabold text-[#2563EB] hover:underline"
              >
                Connect Google Calendar (1-Click) &rarr;
              </a>
            )}
          </div>
        </form>
      </div>
      )}

      {fWidgetLayout && (
        <WidgetLayoutModal
          open={layoutModalOpen}
          order={widgetOrder}
          hidden={hiddenWidgets}
          onSave={handleSaveWidgetLayout}
          onClose={() => setLayoutModalOpen(false)}
        />
      )}

      {fLateSnooze && snoozeTarget && (
        <SnoozeModalV2
          itemTitle={snoozeTarget.title}
          dueDateYmd={snoozeTarget.dueDateYmd}
          onConfirm={(iso) => handleSaveSnooze(snoozeTarget, iso)}
          onClose={() => setSnoozeTarget(null)}
        />
      )}

      {fTickUndo && activeUndo && (
        <V2UndoToast
          title={activeUndo.title}
          kind={activeUndo.kind}
          onUndo={() => handleUndoTick(activeUndo.key)}
          onDismiss={() => handleDismissUndo(activeUndo.key)}
          onPauseChange={(paused) => {
            undoPausedRef.current = paused;
          }}
        />
      )}

      {showSkeleton && <V2SkeletonBlock className="sr-only" label="Loading dashboard" />}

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
