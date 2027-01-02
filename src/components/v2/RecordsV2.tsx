"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Bell,
  BellOff,
  BookOpen,
  Camera,
  CheckCircle2,
  FileCheck2,
  FileUp,
  History,
  Paperclip,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import RecordsClassic from "@/app/records/RecordsClassic";
import { useAuth } from "@/components/AuthProvider";
import { AlertHistoryModal } from "@/components/AlertHistoryModal";
import { AlertHistoryModalV2 } from "@/components/v2/AlertHistoryModalV2";
import { CategoryPillV2 } from "@/components/v2/CategoryPillV2";
import { CountUpNumber } from "@/components/v2/CountUpNumber";
import { RecordFilesPanel } from "@/components/v2/RecordFilesPanel";
import { RecordJourneyBar } from "@/components/v2/RecordJourneyBar";
import { RecordUpiPayPanel } from "@/components/v2/RecordUpiPayPanel";
import { V2Modal } from "@/components/v2/V2Modal";
import { useV2 } from "@/components/v2/UiProvider";
import {
  V2ErrorState,
  V2RecordsSkeleton,
} from "@/components/v2/V2LoadStates";
import {
  fetchV2Bootstrap,
  getV2CacheSnapshot,
} from "@/lib/v2/client-cache";
import {
  formatMoneyINR,
  formatRelativeDueLabel,
  formatShortDate,
} from "@/lib/v2/dates";
import {
  CATEGORY_SUBTYPES,
  extractFieldsFromText,
  optimizeAndExtractDocument,
  type ExtractableFieldKey,
} from "@/lib/document-parser";
import { validateReminderForm } from "@/lib/validation";
import type {
  Reminder,
  ReminderCategory,
  ReminderFrequency,
} from "@/lib/types";
import type { V2ReminderRule } from "@/lib/v2/store";

export interface RecordsV2Props {
  initialReminders?: Reminder[] | null;
}

const CATEGORIES: ("All" | ReminderCategory)[] = [
  "All",
  "Insurance Policy",
  "Credit Card",
  "Electricity/Utility",
  "EMI",
  "Vehicle/PUC",
  "Renewal",
  "Other",
];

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

function getCategoryBadge(category: ReminderCategory): string {
  switch (category) {
    case "Insurance Policy":
    case "LIC/Insurance":
      return "bg-blue-50 text-blue-700 border-blue-200";
    case "Credit Card":
      return "bg-indigo-50 text-indigo-700 border-indigo-200";
    case "Electricity/Utility":
      return "bg-amber-50 text-amber-800 border-amber-200";
    case "EMI":
      return "bg-violet-50 text-violet-700 border-violet-200";
    case "Vehicle/PUC":
      return "bg-emerald-50 text-emerald-700 border-emerald-200";
    case "Renewal":
      return "bg-cyan-50 text-cyan-700 border-cyan-200";
    default:
      return "bg-slate-100 text-slate-700 border-slate-200";
  }
}

export function RecordsV2(props: RecordsV2Props) {
  const fLoading = useV2("loadingState");
  const fShortDates = useV2("shortDates");
  const fOverlay = useV2("fullOverlay");
  const fPlain = useV2("plainLabels");
  const fCalm = useV2("frostedCards");
  const fMotion = useV2("cardMotion");
  const fLateSnooze = useV2("lateSnooze");
  const fRepeatReminders = useV2("repeatReminders");
  const fJourney = useV2("journey");
  const fUpiPay = useV2("upiPay");
  const fRecordFiles = useV2("recordFiles");

  if (
    !fLoading &&
    !fShortDates &&
    !fOverlay &&
    !fPlain &&
    !fCalm &&
    !fMotion &&
    !fLateSnooze &&
    !fRepeatReminders &&
    !fJourney &&
    !fUpiPay &&
    !fRecordFiles
  ) {
    return <RecordsClassic />;
  }

  return (
    <RecordsV2Inner
      {...props}
      fLoading={fLoading}
      fShortDates={fShortDates}
      fOverlay={fOverlay}
      fPlain={fPlain}
      fCalm={fCalm}
      fMotion={fMotion}
      fLateSnooze={fLateSnooze}
      fRepeatReminders={fRepeatReminders}
      fJourney={fJourney}
      fUpiPay={fUpiPay}
      fRecordFiles={fRecordFiles}
    />
  );
}

function RecordsV2Inner({
  initialReminders = null,
  fLoading,
  fShortDates,
  fOverlay,
  fPlain,
  fCalm,
  fMotion,
  fLateSnooze,
  fRepeatReminders,
  fJourney,
  fUpiPay,
  fRecordFiles,
}: RecordsV2Props & {
  fLoading: boolean;
  fShortDates: boolean;
  fOverlay: boolean;
  fPlain: boolean;
  fCalm: boolean;
  fMotion: boolean;
  fLateSnooze: boolean;
  fRepeatReminders: boolean;
  fJourney: boolean;
  fUpiPay: boolean;
  fRecordFiles: boolean;
}) {
  const { quota, notify, openUpgradeModal, refreshSession } = useAuth();
  const cachedSeed = getV2CacheSnapshot();
  const hasSeed =
    (fLoading && initialReminders !== null) || Boolean(cachedSeed);

  const [reminders, setReminders] = useState<Reminder[]>(
    () => initialReminders ?? cachedSeed?.reminders ?? []
  );
  const [loadingData, setLoadingData] = useState(!hasSeed);
  const [hasLoaded, setHasLoaded] = useState(hasSeed);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedCategory, setSelectedCategory] =
    useState<"All" | ReminderCategory>("All");
  const [alertFilter, setAlertFilter] = useState<"all" | "on" | "off">("all");
  const [searchQuery, setSearchQuery] = useState("");

  const [bookModalItem, setBookModalItem] = useState<Reminder | null>(null);
  const [logModalTarget, setLogModalTarget] = useState<{
    id: string;
    title: string;
    subtitle?: string;
  } | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Reminder | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<ReminderCategory | "">(
    "Insurance Policy"
  );
  const [policyType, setPolicyType] = useState("");
  const [policyNumber, setPolicyNumber] = useState("");
  const [startDate, setStartDate] = useState("");
  const [maturityDate, setMaturityDate] = useState("");
  const [sumAssured, setSumAssured] = useState("");
  const [amount, setAmount] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [frequency, setFrequency] = useState<ReminderFrequency | "">("");
  const [reminderEnabled, setReminderEnabled] = useState(true);
  const [reminderDaysBefore, setReminderDaysBefore] = useState(7);
  const [notifyEmail, setNotifyEmail] = useState(true);
  const [notifyPush, setNotifyPush] = useState(true);
  const [syncGoogleCalendar, setSyncGoogleCalendar] = useState(true);
  const [notes, setNotes] = useState("");

  // Phase 3 Item 21: V2 Repeat Reminder Rules (stored in v2_reminder_rules; Classic single lead time untouched)
  const [v2RulesMap, setV2RulesMap] = useState<Record<string, V2ReminderRule>>(
    {}
  );
  const [rule7d, setRule7d] = useState(true);
  const [rule3d, setRule3d] = useState(true);
  const [rule1d, setRule1d] = useState(true);
  const [ruleDue, setRuleDue] = useState(true);
  const [ruleDailyLate, setRuleDailyLate] = useState(false);

  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [scanPerformed, setScanPerformed] = useState(false);
  const [autoFilledKeys, setAutoFilledKeys] = useState<ExtractableFieldKey[]>(
    []
  );
  const [missingKeys, setMissingKeys] = useState<ExtractableFieldKey[]>([]);
  const [autoFillSummary, setAutoFillSummary] = useState<string | null>(null);
  const [scanWarning, setScanWarning] = useState<string | null>(null);
  const [pasteTextOpen, setPasteTextOpen] = useState(false);
  const [pastedReceiptText, setPastedReceiptText] = useState("");
  const [attachmentName, setAttachmentName] = useState<string | null>(null);
  const [attachmentType, setAttachmentType] = useState<string | null>(null);
  const [attachmentSizeKb, setAttachmentSizeKb] = useState<number | null>(null);
  const [attachmentDataUrl, setAttachmentDataUrl] = useState<string | null>(
    null
  );

  const markFieldEdited = (key: ExtractableFieldKey) => {
    setMissingKeys((prev) => prev.filter((k) => k !== key));
  };

  const getFieldBoxClass = (key: ExtractableFieldKey, base = "") => {
    if (scanPerformed && missingKeys.includes(key)) {
      return `${base} border-amber-400 bg-amber-50/50 focus:border-amber-500 ring-1 ring-amber-200`;
    }
    if (scanPerformed && autoFilledKeys.includes(key)) {
      return `${base} border-emerald-300 bg-emerald-50/30 focus:border-[#2563EB]`;
    }
    return `${base} border-slate-200 bg-white focus:border-[#2563EB]`;
  };

  const renderFieldStatusBadge = (key: ExtractableFieldKey) => {
    if (!scanPerformed) return null;
    if (missingKeys.includes(key)) {
      return (
        <span className="ml-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[9px] font-extrabold">
          Not detected
        </span>
      );
    }
    if (autoFilledKeys.includes(key)) {
      return (
        <span className="ml-1.5 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9px] font-extrabold">
          Auto-filled
        </span>
      );
    }
    return null;
  };

  const fetchRecords = useCallback(async () => {
    setLoadingData(true);
    setLoadError(null);
    try {
      const snap = await fetchV2Bootstrap(true);
      if (!snap) {
        if (fLoading) setLoadError("Could not load your alerts");
        return;
      }
      setReminders(snap.reminders);
      setHasLoaded(true);
    } catch {
      if (fLoading) setLoadError("Could not load your alerts");
    } finally {
      setLoadingData(false);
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
        setReminders(snap.reminders);
        setHasLoaded(true);
        setLoadError(null);
      })
      .catch(() => {
        if (active && fLoading && !getV2CacheSnapshot()) {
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

  useEffect(() => {
    if (!fRepeatReminders) return;
    let active = true;
    fetch("/api/v2/reminder-rules", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data?.rules) return;
        const map: Record<string, V2ReminderRule> = {};
        for (const r of data.rules as V2ReminderRule[]) {
          map[r.reminder_id] = r;
        }
        setV2RulesMap(map);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [fRepeatReminders]);

  const activeReminders = useMemo(
    () => reminders.filter((r) => r.status === "active"),
    [reminders]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { All: activeReminders.length };
    for (const r of activeReminders) {
      const norm = displayCategoryName(r.category);
      counts[norm] = (counts[norm] || 0) + 1;
    }
    return counts;
  }, [activeReminders]);

  const filteredReminders = useMemo(() => {
    return activeReminders.filter((r) => {
      const normCat = displayCategoryName(r.category);
      const catOk =
        selectedCategory === "All" ||
        r.category === selectedCategory ||
        normCat === selectedCategory;
      const alertOk =
        alertFilter === "all" ||
        (alertFilter === "on" && r.reminder_enabled !== false) ||
        (alertFilter === "off" && r.reminder_enabled === false);
      const q = searchQuery.trim().toLowerCase();
      const searchOk =
        !q ||
        r.title.toLowerCase().includes(q) ||
        normCat.toLowerCase().includes(q) ||
        (r.policy_type || "").toLowerCase().includes(q) ||
        (r.policy_number || "").toLowerCase().includes(q) ||
        (r.notes || "").toLowerCase().includes(q);
      return catOk && alertOk && searchOk;
    });
  }, [activeReminders, selectedCategory, alertFilter, searchQuery]);

  const filteredTotals = useMemo(() => {
    const totalPremium = filteredReminders.reduce(
      (s, r) => s + Number(r.amount || 0),
      0
    );
    const totalCover = filteredReminders.reduce(
      (s, r) => s + Number(r.sum_assured || 0),
      0
    );
    const alertsOnCount = filteredReminders.filter(
      (r) => r.reminder_enabled !== false
    ).length;
    return { totalPremium, totalCover, alertsOnCount };
  }, [filteredReminders]);

  const resetModalForm = (keepCategory?: ReminderCategory) => {
    setEditingItem(null);
    setTitle("");
    setCategory(keepCategory || "");
    setPolicyType("");
    setPolicyNumber("");
    setStartDate("");
    setMaturityDate("");
    setSumAssured("");
    setAmount("");
    setDueDate("");
    setFrequency("");
    setReminderEnabled(true);
    setReminderDaysBefore(7);
    setNotifyEmail(true);
    setNotifyPush(true);
    setSyncGoogleCalendar(true);
    setRule7d(true);
    setRule3d(true);
    setRule1d(true);
    setRuleDue(true);
    setRuleDailyLate(false);
    setNotes("");
    setScanPerformed(false);
    setAutoFilledKeys([]);
    setMissingKeys([]);
    setAutoFillSummary(null);
    setScanWarning(null);
    setPasteTextOpen(false);
    setPastedReceiptText("");
    setAttachmentName(null);
    setAttachmentType(null);
    setAttachmentSizeKb(null);
    setAttachmentDataUrl(null);
  };

  const openAddModal = (defaultCat?: ReminderCategory) => {
    resetModalForm(defaultCat);
    setModalOpen(true);
  };

  const openEditModal = (item: Reminder) => {
    setEditingItem(item);
    setTitle(item.title);
    setCategory(
      item.category === "LIC/Insurance" ? "Insurance Policy" : item.category
    );
    setPolicyType(item.policy_type || "");
    setPolicyNumber(item.policy_number || "");
    setStartDate(item.start_date || "");
    setMaturityDate(item.maturity_date || "");
    setSumAssured(item.sum_assured ? String(item.sum_assured) : "");
    setAmount(item.amount ? String(item.amount) : "");
    setDueDate(item.due_date);
    setFrequency(item.frequency);
    setReminderEnabled(item.reminder_enabled !== false);
    setReminderDaysBefore(item.reminder_days_before ?? 7);
    setNotifyEmail(item.notify_email);
    setNotifyPush(item.notify_push);
    setSyncGoogleCalendar(item.sync_google_calendar !== false);
    const existingRule = v2RulesMap[item.id];
    setRule7d(existingRule ? existingRule.remind_7d : true);
    setRule3d(existingRule ? existingRule.remind_3d : true);
    setRule1d(existingRule ? existingRule.remind_1d : true);
    setRuleDue(existingRule ? existingRule.remind_due : true);
    setRuleDailyLate(existingRule ? existingRule.remind_daily_late : false);
    setNotes(item.notes || "");
    setScanPerformed(false);
    setAutoFilledKeys([]);
    setMissingKeys([]);
    setAutoFillSummary(null);
    setScanWarning(null);
    setAttachmentName(item.attachment_name || null);
    setAttachmentType(item.attachment_type || null);
    setAttachmentSizeKb(item.attachment_size_kb || null);
    setAttachmentDataUrl(item.attachment_data_url || null);
    setModalOpen(true);
  };

  const handleDocumentUpload = async (file: File | null, label: string) => {
    if (!file) return;
    if (
      quota &&
      quota.uploads_limit >= 0 &&
      quota.uploads_used >= quota.uploads_limit
    ) {
      setModalOpen(false);
      openUpgradeModal(
        `Your system is now locked. Free Document Scan limit (${quota.uploads_used}/${quota.uploads_limit}) reached. Please contact your administration for renewal the package.`
      );
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      notify("File too large (max 10 MB).", "error");
      return;
    }
    setUploadingDoc(true);
    try {
      const extracted = await optimizeAndExtractDocument(file);
      setTitle(extracted.title || "");
      setCategory(extracted.category || "");
      setPolicyType(extracted.policy_type || "");
      setPolicyNumber(extracted.policy_number || "");
      setStartDate(extracted.start_date || "");
      setMaturityDate(extracted.maturity_date || "");
      setSumAssured(extracted.sum_assured || "");
      setAmount(extracted.amount || "");
      setDueDate(extracted.due_date || "");
      setFrequency(extracted.frequency || "");
      setNotes(extracted.notes || "");
      setAttachmentName(extracted.attachment_name);
      setAttachmentType(extracted.attachment_type);
      setAttachmentSizeKb(extracted.attachment_size_kb);
      setAttachmentDataUrl(extracted.attachment_data_url);
      setReminderEnabled(true);
      setScanPerformed(true);
      setAutoFilledKeys(extracted.autoFilledKeys);
      setMissingKeys(extracted.missingKeys);

      const savedPct =
        extracted.original_size_kb > extracted.attachment_size_kb
          ? ` (Optimized ${extracted.original_size_kb} KB → ${extracted.attachment_size_kb} KB)`
          : ` (${extracted.attachment_size_kb} KB)`;

      if (extracted.autoFilledKeys.length > 0) {
        setAutoFillSummary(
          `${label} scanned${savedPct} — Auto-filled ${extracted.autoFilledKeys.length} field(s): ${extracted.matchedFields.join(", ")}.`
        );
      } else {
        setAutoFillSummary(null);
      }

      if (extracted.isScannedImagePdf && extracted.autoFilledKeys.length <= 1) {
        setScanWarning(
          "This file looks like a low-text scan/photo. Highlighted amber fields could not be read — please fill them below and click Save."
        );
      } else if (extracted.missingKeys.length > 0) {
        setScanWarning(
          `${extracted.missingKeys.length} field(s) were not found in this document and are highlighted in amber below. Review & click Save Record.`
        );
      } else {
        setScanWarning(null);
      }

      notify(
        extracted.autoFilledKeys.length > 0
          ? `Auto-filled ${extracted.autoFilledKeys.length} fields! Review & click Save.`
          : "File attached! Please fill the highlighted fields below."
      );
    } catch {
      notify("Could not read this file. Try a clear PDF, JPG, or PNG.", "error");
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleParsePastedText = () => {
    if (!pastedReceiptText.trim()) return;
    const extracted = extractFieldsFromText(pastedReceiptText, "");
    setTitle(extracted.title || "");
    setCategory(extracted.category || "");
    setPolicyType(extracted.policy_type || "");
    setPolicyNumber(extracted.policy_number || "");
    setAmount(extracted.amount || "");
    setSumAssured(extracted.sum_assured || "");
    setStartDate(extracted.start_date || "");
    setMaturityDate(extracted.maturity_date || "");
    setDueDate(extracted.due_date || "");
    setFrequency(extracted.frequency || "");
    setNotes(extracted.notes || "");
    setScanPerformed(true);
    setAutoFilledKeys(extracted.autoFilledKeys);
    setMissingKeys(extracted.missingKeys);
    setAutoFillSummary(
      `Auto-filled ${extracted.autoFilledKeys.length} field(s) from text: ${
        extracted.matchedFields.join(", ") || "None"
      }.`
    );
    setScanWarning(
      extracted.missingKeys.length > 0
        ? `${extracted.missingKeys.length} field(s) not detected — highlighted in amber below.`
        : null
    );
    setPasteTextOpen(false);
    notify("Auto-filled fields from pasted text!");
  };

  const submitReminderRecord = async (addAnother = false) => {
    if (!category) {
      notify(
        "Please select a Category (Insurance, Credit Card, Bill, etc.).",
        "error"
      );
      return;
    }
    if (!frequency) {
      notify(
        "Please select Repeat Cycle (Monthly, Quarterly, Half-Yearly, Yearly, etc.).",
        "error"
      );
      return;
    }
    const validationErr = validateReminderForm({
      title,
      due_date: dueDate,
      amount,
      notes,
    });
    if (validationErr) {
      notify(validationErr, "error");
      return;
    }

    const method = editingItem ? "PATCH" : "POST";
    const res = await fetch("/api/reminders", {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: editingItem?.id,
        title,
        category,
        policy_type: policyType,
        policy_number: policyNumber,
        start_date: startDate || null,
        maturity_date: maturityDate || null,
        sum_assured: sumAssured ? Number(sumAssured) : null,
        amount: amount ? Number(amount) : null,
        due_date: dueDate,
        frequency,
        reminder_enabled: reminderEnabled,
        reminder_days_before: reminderDaysBefore,
        notify_email: reminderEnabled && notifyEmail,
        notify_push: reminderEnabled && notifyPush,
        sync_google_calendar: syncGoogleCalendar,
        notes,
        attachment_name: attachmentName,
        attachment_type: attachmentType,
        attachment_size_kb: attachmentSizeKb,
        attachment_data_url: attachmentDataUrl,
      }),
    });

    if (res.ok) {
      const savedPayload = await res.json().catch(() => null);
      const savedId: string | undefined =
        savedPayload?.reminder?.id || editingItem?.id;

      if (fRepeatReminders && savedId) {
        const ruleRes = await fetch("/api/v2/reminder-rules", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            reminder_id: savedId,
            remind_7d: rule7d,
            remind_3d: rule3d,
            remind_1d: rule1d,
            remind_due: ruleDue,
            remind_daily_late: ruleDailyLate,
          }),
        }).catch(() => null);
        if (ruleRes && ruleRes.ok) {
          const rj = await ruleRes.json().catch(() => null);
          if (rj?.rule) {
            setV2RulesMap((prev) => ({ ...prev, [savedId]: rj.rule }));
          }
        }
      }

      notify(
        addAnother
          ? "Saved! Ready to add your next policy or card."
          : editingItem
          ? "Record updated & synced!"
          : "Record saved & synced!"
      );
      await fetchRecords();
      await refreshSession();
      if (addAnother) resetModalForm(category || undefined);
      else setModalOpen(false);
    } else {
      const errData = await res.json().catch(() => ({}));
      if (res.status === 402 || errData.quota_exceeded) {
        setModalOpen(false);
        await refreshSession();
        openUpgradeModal(errData.error);
        return;
      }
      notify(errData.error || "Could not save record", "error");
    }
  };

  const handleToggleAlert = async (rem: Reminder) => {
    const nextState = rem.reminder_enabled === false;
    const res = await fetch("/api/reminders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: rem.id, reminder_enabled: nextState }),
    });
    if (res.ok) {
      const savedPayload = await res.json().catch(() => null);
      const savedId: string | undefined =
        savedPayload?.reminder?.id || editingItem?.id;

      if (fRepeatReminders && savedId) {
        const ruleRes = await fetch("/api/v2/reminder-rules", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            reminder_id: savedId,
            remind_7d: rule7d,
            remind_3d: rule3d,
            remind_1d: rule1d,
            remind_due: ruleDue,
            remind_daily_late: ruleDailyLate,
          }),
        }).catch(() => null);
        if (ruleRes && ruleRes.ok) {
          const rj = await ruleRes.json().catch(() => null);
          if (rj?.rule) {
            setV2RulesMap((prev) => ({ ...prev, [savedId]: rj.rule }));
          }
        }
      }

      notify(
        nextState
          ? `🔔 Reminder ON for "${rem.title}"`
          : `🔕 Reminder paused for "${rem.title}"`
      );
      fetchRecords();
    }
  };

  const handleMarkPaid = async (id: string) => {
    const billBefore = reminders.find((r) => r.id === id);
    const res = await fetch("/api/reminders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action: "mark_paid" }),
    });
    if (res.ok) {
      if (billBefore) {
        void fetch("/api/v2/payments", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            reminder_id: billBefore.id,
            title: billBefore.title,
            category: billBefore.category,
            amount: Number(billBefore.amount || 0),
            due_date: billBefore.due_date,
          }),
        }).catch(() => {});
      }
      const data = await res.json();
      notify(data.message || "Marked Paid!");
      fetchRecords();
    }
  };

  const handleDeleteReminder = async (id: string) => {
    const res = await fetch(`/api/reminders?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      const savedPayload = await res.json().catch(() => null);
      const savedId: string | undefined =
        savedPayload?.reminder?.id || editingItem?.id;

      if (fRepeatReminders && savedId) {
        const ruleRes = await fetch("/api/v2/reminder-rules", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            reminder_id: savedId,
            remind_7d: rule7d,
            remind_3d: rule3d,
            remind_1d: rule1d,
            remind_due: ruleDue,
            remind_daily_late: ruleDailyLate,
          }),
        }).catch(() => null);
        if (ruleRes && ruleRes.ok) {
          const rj = await ruleRes.json().catch(() => null);
          if (rj?.rule) {
            setV2RulesMap((prev) => ({ ...prev, [savedId]: rj.rule }));
          }
        }
      }

      notify("Record deleted.");
      fetchRecords();
    }
  };

  const showSkeleton = fLoading && !hasLoaded && !loadError;
  const showError = fLoading && Boolean(loadError);

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Page Header Banner */}
      <div
        className={
          fCalm
            ? "v2-card p-5 flex flex-wrap items-center justify-between gap-3"
            : "vibrant-banner rounded-2xl p-4 sm:p-5 text-white flex flex-wrap items-center justify-between gap-3"
        }
      >
        <div>
          <h1
            className={`text-xl sm:text-2xl font-extrabold flex items-center gap-2 ${
              fCalm ? "text-[#10233f]" : "text-white"
            }`}
          >
            <BookOpen
              className={`w-6 h-6 ${fCalm ? "text-[#1d5be0]" : "text-amber-300"}`}
            />
            <span>All Policies, Cards &amp; Bills</span>
          </h1>
          <p
            className={`text-sm mt-0.5 ${
              fCalm ? "text-[#4a5d7a]" : "text-xs sm:text-sm text-blue-100"
            }`}
          >
            Scan receipts to auto-fill, filter by category, and open any digital passbook.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={fetchRecords}
            className={
              fCalm
                ? "min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-white hover:bg-[#f4f8fd] border border-[#d5deea] text-[#4a5d7a] cursor-pointer transition"
                : "p-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white cursor-pointer transition"
            }
            title="Refresh"
            aria-label="Refresh records"
          >
            <RefreshCw
              className={`w-4 h-4 ${loadingData ? "animate-spin" : ""}`}
            />
          </button>
          <button
            onClick={() => openAddModal("Insurance Policy")}
            className={
              fCalm
                ? "inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl bg-white hover:bg-[#f4f8fd] border border-[#d5deea] text-[#10233f] text-sm font-bold cursor-pointer transition"
                : "inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 text-xs font-extrabold shadow-md cursor-pointer transition"
            }
          >
            <FileUp className={`w-4 h-4 ${fCalm ? "text-[#1d5be0]" : ""}`} />
            <span>Scan / Upload Receipt</span>
          </button>
          <button
            onClick={() => openAddModal()}
            className={
              fCalm
                ? "inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-[#1d5be0] hover:bg-[#1748b8] text-white text-sm font-bold cursor-pointer transition"
                : "inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white text-xs font-extrabold shadow-md cursor-pointer transition"
            }
          >
            <Plus className="w-4 h-4" />
            <span>Add Record</span>
          </button>
        </div>
      </div>

      {/* Master Portfolio Card */}
      <div className={fCalm ? "v2-card overflow-hidden" : "premium-card rounded-2xl overflow-hidden"}>
        <div className="p-4 sm:p-5 border-b border-slate-100 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {CATEGORIES.map((cat) => {
                const count = categoryCounts[cat] || 0;
                return (
                  <button
                    key={cat}
                    onClick={() => setSelectedCategory(cat)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border whitespace-nowrap transition cursor-pointer ${
                      selectedCategory === cat
                        ? "bg-[#2563EB] text-white border-[#2563EB] shadow-xs"
                        : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    <span>{cat}</span>
                    {!showSkeleton && !showError && (
                      <span
                        className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                          selectedCategory === cat
                            ? "bg-white/20 text-white"
                            : "bg-slate-200/80 text-slate-600"
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-48 sm:w-56">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search policy, card, ref..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#2563EB]"
                />
              </div>
              <select
                value={alertFilter}
                onChange={(e) =>
                  setAlertFilter(e.target.value as "all" | "on" | "off")
                }
                className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
              >
                <option value="all">All Alert States</option>
                <option value="on">🔔 Alert ON Only</option>
                <option value="off">🔕 No Alert Set</option>
              </select>
            </div>
          </div>

          {/* Summary Strip */}
          {showSkeleton ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-2"
                >
                  <div className="v2-skeleton h-3 w-20 rounded" />
                  <div className="v2-skeleton h-5 w-24 rounded" />
                </div>
              ))}
            </div>
          ) : !showError ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-sm">
              <div className="p-3 rounded-2xl bg-gradient-to-br from-blue-50 to-sky-100/60 border border-blue-200">
                <span className="font-bold block text-xs text-blue-900">
                  {selectedCategory === "All"
                    ? "Total Records"
                    : `${selectedCategory} Count`}
                </span>
                <strong className="text-base font-extrabold tabular-nums text-blue-950">
                  {filteredReminders.length}
                </strong>
              </div>
              <div className="p-3 rounded-2xl bg-gradient-to-br from-indigo-50 to-violet-100/60 border border-indigo-200">
                <span className="font-bold block text-xs text-indigo-900">
                  {fPlain ? "Total amount due" : "Total Premium / Bill"}
                </span>
                <strong className="text-base font-extrabold tabular-nums text-indigo-950">
                  <CountUpNumber
                    visitKey="records-total-amount"
                    value={filteredTotals.totalPremium}
                    format={formatMoneyINR}
                    enabled={fMotion}
                  />
                </strong>
              </div>
              <div className="p-3 rounded-2xl bg-gradient-to-br from-amber-50 to-orange-100/60 border border-amber-200">
                <span className="font-bold block text-xs text-amber-900">
                  Total Cover / Limit
                </span>
                <strong className="text-base font-extrabold tabular-nums text-amber-950">
                  {filteredTotals.totalCover > 0
                    ? `₹${filteredTotals.totalCover.toLocaleString("en-IN")}`
                    : "—"}
                </strong>
              </div>
              <div className="p-3 rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-100/60 border border-emerald-200">
                <span className="font-bold block text-xs text-emerald-900">
                  Alerts Active
                </span>
                <strong className="text-base font-extrabold tabular-nums text-emerald-800">
                  {filteredTotals.alertsOnCount} / {filteredReminders.length} ON
                </strong>
              </div>
            </div>
          ) : null}
        </div>

        {showSkeleton ? (
          <V2RecordsSkeleton rows={4} />
        ) : showError ? (
          <div className="p-4 sm:p-5">
            <V2ErrorState
              message={loadError || "Could not load your alerts"}
              onRetry={fetchRecords}
            />
          </div>
        ) : (
          <>
            {/* DESKTOP TABLE */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="p-3.5">Category</th>
                    <th className="p-3.5">Policy / Card Name &amp; Type</th>
                    <th className="p-3.5">Policy / Card No.</th>
                    <th className="p-3.5">
                      {fPlain ? "Amount due" : "Premium / Bill"}
                    </th>
                    <th className="p-3.5">Next Due</th>
                    <th className="p-3.5">Alert Status</th>
                    <th className="p-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredReminders.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-500">
                        No records in this category yet. Click{" "}
                        <button
                          onClick={() =>
                            openAddModal(
                              selectedCategory === "All"
                                ? "Insurance Policy"
                                : selectedCategory
                            )
                          }
                          className="text-[#2563EB] font-bold hover:underline cursor-pointer"
                        >
                          + Upload Receipt / Add Record
                        </button>
                        .
                      </td>
                    </tr>
                  ) : (
                    filteredReminders.map((rem) => {
                      const diff = getDaysDiffFromToday(rem.due_date);
                      const alertOn = rem.reminder_enabled !== false;

                      return (
                        <tr
                          key={rem.id}
                          onClick={() => setBookModalItem(rem)}
                          className="hover:bg-blue-50/40 transition cursor-pointer"
                          title="Click to open Full Record Book View"
                        >
                          <td className="p-3.5">
                            {fCalm ? (
                              <CategoryPillV2 category={rem.category} />
                            ) : (
                              <span
                                className={`inline-block px-2.5 py-1 text-[11px] font-bold rounded-lg border whitespace-nowrap ${getCategoryBadge(
                                  rem.category
                                )}`}
                              >
                                {displayCategoryName(rem.category)}
                              </span>
                            )}
                          </td>

                          <td className="p-3.5">
                            <div className="font-bold text-slate-900 hover:text-[#2563EB]">
                              {rem.title}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                              {rem.policy_type && (
                                <span className="font-semibold text-slate-600">
                                  {rem.policy_type}
                                </span>
                              )}
                              {rem.attachment_name && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-blue-50 text-[#2563EB] text-[10px] font-bold">
                                  <Paperclip className="w-2.5 h-2.5" />
                                  <span>Doc</span>
                                </span>
                              )}
                              {rem.google_calendar_event_url && (
                                <a
                                  href={rem.google_calendar_event_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-extrabold hover:bg-emerald-100"
                                  title="Open in Google Calendar"
                                >
                                  📅 GCal
                                </a>
                              )}
                            </div>
                          </td>

                          <td className="p-3.5 font-mono font-bold text-slate-700">
                            {rem.policy_number || "—"}
                          </td>

                          <td className="p-3.5">
                            <div className="font-extrabold text-slate-900">
                              {rem.amount
                                ? `₹${Number(rem.amount).toLocaleString("en-IN")}`
                                : "—"}
                            </div>
                            <div className="text-[11px] text-slate-500 capitalize">
                              {rem.frequency.replace("_", " ")}
                            </div>
                          </td>

                          <td className="p-3.5 whitespace-nowrap">
                            <div className="font-bold text-[#10233f] whitespace-nowrap">
                              {fShortDates
                                ? formatShortDate(rem.due_date)
                                : rem.due_date}
                            </div>
                            {diff < 0 ? (
                              <span
                                className={`inline-block mt-0.5 px-2 py-0.5 rounded text-xs font-bold ${
                                  fCalm
                                    ? "v2-status-late"
                                    : "bg-rose-50 text-rose-700 text-[10px]"
                                }`}
                              >
                                {fLateSnooze
                                  ? formatRelativeDueLabel(diff)
                                  : `Overdue ${Math.abs(diff)}d`}
                              </span>
                            ) : diff === 0 ? (
                              <span
                                className={`inline-block mt-0.5 px-2 py-0.5 rounded text-xs font-bold ${
                                  fCalm
                                    ? "v2-status-soon"
                                    : "bg-amber-100 text-amber-900 text-[10px]"
                                }`}
                              >
                                Due today
                              </span>
                            ) : diff <= 3 ? (
                              <span
                                className={`inline-block mt-0.5 px-2 py-0.5 rounded text-xs font-bold ${
                                  fCalm
                                    ? "v2-status-soon"
                                    : "bg-amber-50 text-amber-800 text-[10px]"
                                }`}
                              >
                                {fLateSnooze
                                  ? formatRelativeDueLabel(diff)
                                  : `In ${diff} days`}
                              </span>
                            ) : (
                              <span className="text-xs text-[#4a5d7a]">
                                {fLateSnooze
                                  ? formatRelativeDueLabel(diff)
                                  : `In ${diff}d`}
                              </span>
                            )}
                          </td>

                          <td
                            className="p-3.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              type="button"
                              onClick={() => handleToggleAlert(rem)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer transition ${
                                alertOn
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                                  : "bg-slate-100 text-slate-500 border-slate-200 hover:bg-amber-50 hover:text-amber-800"
                              }`}
                            >
                              {alertOn ? (
                                <>
                                  <Bell className="w-3 h-3" />
                                  <span>ON ({rem.reminder_days_before ?? 7}d)</span>
                                </>
                              ) : (
                                <>
                                  <BellOff className="w-3 h-3" />
                                  <span>No Alert</span>
                                </>
                              )}
                            </button>
                          </td>

                          <td
                            className="p-3.5 text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                onClick={() =>
                                  setLogModalTarget({
                                    id: rem.id,
                                    title: rem.title,
                                    subtitle: `${displayCategoryName(
                                      rem.category
                                    )}${
                                      rem.policy_number
                                        ? ` • #${rem.policy_number}`
                                        : ""
                                    }`,
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-violet-50 hover:bg-violet-100 text-violet-800 border border-violet-200 font-bold cursor-pointer"
                                title="View Alert History Log"
                              >
                                <History className="w-3.5 h-3.5" />
                                <span>Log</span>
                              </button>
                              <button
                                onClick={() => setBookModalItem(rem)}
                                className="px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-[#2563EB] font-bold cursor-pointer"
                              >
                                View All
                              </button>
                              <button
                                onClick={() => handleMarkPaid(rem.id)}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold cursor-pointer whitespace-nowrap"
                              >
                                {fPlain ? "Mark paid" : "✓ Paid"}
                              </button>
                              <button
                                onClick={() => openEditModal(rem)}
                                className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-900 cursor-pointer"
                                title="Edit"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteReminder(rem.id)}
                                className="p-1.5 rounded-lg border border-slate-200 text-slate-400 hover:text-rose-600 cursor-pointer"
                                title="Delete"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* MOBILE POCKET CARDS VIEW */}
            <div
              className={
                fShortDates
                  ? "md:hidden p-3 space-y-3 bg-slate-50/70"
                  : "md:hidden divide-y divide-slate-100"
              }
            >
              {filteredReminders.length === 0 ? (
                <div className="p-7 text-center text-xs text-slate-500">
                  No records in this category. Tap{" "}
                  <strong>Upload Receipt</strong> to auto-add.
                </div>
              ) : (
                filteredReminders.map((rem) => {
                  const alertOn = rem.reminder_enabled !== false;
                  const diff = getDaysDiffFromToday(rem.due_date);
                  const dueLabel = fShortDates
                    ? formatShortDate(rem.due_date)
                    : rem.due_date;
                  return (
                    <div
                      key={rem.id}
                      onClick={() => setBookModalItem(rem)}
                      className={
                        fShortDates
                          ? "p-4 rounded-2xl border border-slate-200 bg-white shadow-xs space-y-2.5 text-sm active:bg-blue-50/40"
                          : "p-4 space-y-2.5 text-xs active:bg-blue-50/40"
                      }
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="mb-1">
                            {fCalm ? (
                              <CategoryPillV2 category={rem.category} />
                            ) : (
                              <span
                                className={`inline-block px-2 py-0.5 text-[11px] font-bold rounded border ${getCategoryBadge(
                                  rem.category
                                )}`}
                              >
                                {displayCategoryName(rem.category)}
                              </span>
                            )}
                          </div>
                          <div className="font-bold text-slate-900 text-sm break-words">
                            {rem.title}
                          </div>
                          <div className="text-xs text-slate-500">
                            {rem.policy_type ? `${rem.policy_type} • ` : ""}
                            {rem.policy_number
                              ? `#${rem.policy_number}`
                              : "Tap for full passbook"}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleAlert(rem);
                          }}
                          className={`px-2.5 py-1.5 rounded-full text-[11px] font-bold border shrink-0 whitespace-nowrap ${
                            fShortDates ? "min-h-[36px]" : ""
                          } ${
                            alertOn
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-slate-100 text-slate-500 border-slate-200"
                          }`}
                        >
                          {alertOn
                            ? `🔔 ON (${rem.reminder_days_before ?? 7}d)`
                            : "🔕 No Alert"}
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <span className="font-extrabold text-[#2563EB] whitespace-nowrap">
                            {rem.amount
                              ? `₹${Number(rem.amount).toLocaleString("en-IN")}`
                              : "—"}
                          </span>
                          <span className="text-slate-400">•</span>
                          <span className="font-semibold text-slate-700 whitespace-nowrap">
                            Due {dueLabel}
                          </span>
                          {fShortDates && diff < 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 text-[10px] font-bold whitespace-nowrap">
                              Overdue {Math.abs(diff)}d
                            </span>
                          )}
                          {fShortDates && diff === 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold whitespace-nowrap">
                              Due Today
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setLogModalTarget({
                                id: rem.id,
                                title: rem.title,
                                subtitle: displayCategoryName(rem.category),
                              });
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-violet-50 text-violet-800 border border-violet-200 text-xs font-bold"
                          >
                            <History className="w-3.5 h-3.5" />
                            <span>Log</span>
                          </button>
                          <span className="text-xs font-bold text-[#2563EB] whitespace-nowrap">
                            View Book &rarr;
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}
      </div>

      {/* ADD / EDIT MODAL */}
      {modalOpen && (() => {
        const modalContent = (
          <>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-extrabold text-slate-900 text-base">
                  {editingItem
                    ? "Edit Policy / Card / Bill Record"
                    : "Fast Add Policy, Card or Bill (Smart Auto-Fill)"}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Upload a PDF or JPG receipt to auto-optimize, auto-fill &amp; save directly to your Record Book.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setModalOpen(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 text-2xl leading-none cursor-pointer"
              >
                &times;
              </button>
            </div>

            <div className="mt-4 p-3.5 rounded-2xl bg-gradient-to-r from-blue-50/90 to-indigo-50/70 border border-blue-200/80 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-extrabold text-blue-950 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#2563EB]" />
                  <span>Smart Scan &amp; Auto-Fill (Camera / PDF / Gallery)</span>
                </span>
                <button
                  type="button"
                  onClick={() => setPasteTextOpen((v) => !v)}
                  className="text-[11px] font-bold text-[#2563EB] hover:underline cursor-pointer"
                >
                  {pasteTextOpen
                    ? "Hide Text Paste"
                    : "Or Paste SMS / Receipt Text"}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-white hover:bg-emerald-50 border-2 border-dashed border-emerald-400 text-emerald-800 font-bold cursor-pointer transition">
                  <Camera className="w-4 h-4" />
                  <span>
                    {uploadingDoc
                      ? "Reading Photo..."
                      : "Scan with Camera (Mobile)"}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      e.target.value = "";
                      handleDocumentUpload(f, "Camera Photo");
                    }}
                  />
                </label>

                <label className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-white hover:bg-blue-50 border-2 border-dashed border-blue-400 text-[#2563EB] font-bold cursor-pointer transition">
                  <FileUp className="w-4 h-4" />
                  <span>
                    {uploadingDoc
                      ? "Extracting PDF..."
                      : "Upload PDF / Gallery Photo"}
                  </span>
                  <input
                    type="file"
                    accept=".pdf,image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      e.target.value = "";
                      handleDocumentUpload(f, "Document");
                    }}
                  />
                </label>
              </div>

              {pasteTextOpen && (
                <div className="space-y-2 pt-1">
                  <textarea
                    rows={2}
                    value={pastedReceiptText}
                    onChange={(e) => setPastedReceiptText(e.target.value)}
                    placeholder="Paste policy, credit card, or bill SMS / PDF text..."
                    className="w-full p-2.5 rounded-xl bg-white border border-blue-200 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleParsePastedText}
                    className="px-3 py-1.5 rounded-lg bg-[#2563EB] text-white font-bold text-[11px] cursor-pointer"
                  >
                    ✨ Auto-Fill Form Now
                  </button>
                </div>
              )}

              {autoFillSummary && (
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 font-semibold flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{autoFillSummary}</span>
                </div>
              )}

              {scanWarning && (
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 font-semibold flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>{scanWarning}</span>
                </div>
              )}

              {attachmentName && (
                <div className="flex items-center justify-between text-[11px] text-slate-600 px-1">
                  <span className="inline-flex items-center gap-1 font-semibold">
                    <FileCheck2 className="w-3.5 h-3.5 text-[#2563EB]" />
                    Attached file ready ({attachmentSizeKb || 1} KB)
                  </span>
                  <span className="text-[10px] text-slate-400">
                    Green = Auto-filled • Amber = Please verify/fill
                  </span>
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                submitReminderRecord(false);
              }}
              className="mt-4 space-y-4 text-xs"
            >
              <div className="p-3.5 rounded-2xl bg-blue-50/40 border-2 border-blue-200/90 space-y-3">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-blue-900 flex items-center gap-1.5 pb-1.5 border-b border-blue-200/70">
                  <span className="w-2 h-2 rounded-full bg-blue-600" />
                  <span>Section 1: Record Name, Category &amp; Plan Type</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-5">
                    <label className="block font-bold text-slate-700 mb-1">
                      Policy / Card / Bill Name *{renderFieldStatusBadge("title")}
                    </label>
                    <input
                      value={title}
                      onChange={(e) => {
                        setTitle(e.target.value);
                        markFieldEdited("title");
                      }}
                      required
                      placeholder="e.g., Endowment Life (Plan 815)"
                      className={getFieldBoxClass(
                        "title",
                        "w-full px-3 py-2.5 rounded-xl border focus:outline-none"
                      )}
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block font-bold text-slate-700 mb-1">
                      Category *{renderFieldStatusBadge("category")}
                    </label>
                    <select
                      value={category}
                      required
                      onChange={(e) => {
                        const nextCat = e.target.value as ReminderCategory | "";
                        setCategory(nextCat);
                        markFieldEdited("category");
                        if (
                          nextCat &&
                          policyType &&
                          !CATEGORY_SUBTYPES[nextCat].includes(policyType)
                        ) {
                          setPolicyType("");
                        }
                      }}
                      className={getFieldBoxClass(
                        "category",
                        "w-full px-2.5 py-2.5 rounded-xl border font-semibold"
                      )}
                    >
                      <option value="">-- Select Category --</option>
                      {CATEGORIES.filter((c) => c !== "All").map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block font-bold text-slate-700 mb-1">
                      Type / Plan Sub-Category
                      {renderFieldStatusBadge("policy_type")}
                    </label>
                    <select
                      value={policyType}
                      onChange={(e) => {
                        setPolicyType(e.target.value);
                        markFieldEdited("policy_type");
                      }}
                      className={getFieldBoxClass(
                        "policy_type",
                        "w-full px-2.5 py-2.5 rounded-xl border font-semibold"
                      )}
                    >
                      <option value="">-- Select Plan / Sub-Type --</option>
                      {(category
                        ? CATEGORY_SUBTYPES[category]
                        : CATEGORY_SUBTYPES["Insurance Policy"]
                      ).map((sub) => (
                        <option key={sub} value={sub}>
                          {sub}
                        </option>
                      ))}
                      {policyType &&
                        !(category
                          ? CATEGORY_SUBTYPES[category]
                          : CATEGORY_SUBTYPES["Insurance Policy"]
                        ).includes(policyType) && (
                          <option value={policyType}>{policyType}</option>
                        )}
                    </select>
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-indigo-50/35 border-2 border-indigo-200/90 space-y-3">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-950 flex items-center gap-1.5 pb-1.5 border-b border-indigo-200/70">
                  <span className="w-2 h-2 rounded-full bg-indigo-600" />
                  <span>
                    Section 2: Numbers, Validity Dates &amp; Premium / Cover
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-4">
                    <label className="block font-bold text-slate-700 mb-1">
                      Policy / Card / Account No.
                      {renderFieldStatusBadge("policy_number")}
                    </label>
                    <input
                      value={policyNumber}
                      onChange={(e) => {
                        setPolicyNumber(e.target.value);
                        markFieldEdited("policy_number");
                      }}
                      placeholder="e.g., 127284658 / XXXX-4821"
                      className={getFieldBoxClass(
                        "policy_number",
                        "w-full px-3 py-2.5 rounded-xl border font-mono font-bold"
                      )}
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block font-bold text-slate-700 mb-1">
                      Start / D.O.C. Date{renderFieldStatusBadge("start_date")}
                    </label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => {
                        setStartDate(e.target.value);
                        markFieldEdited("start_date");
                      }}
                      className={getFieldBoxClass(
                        "start_date",
                        "w-full px-2.5 py-2.5 rounded-xl border"
                      )}
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block font-bold text-slate-700 mb-1">
                      Maturity / Expiry Date
                      {renderFieldStatusBadge("maturity_date")}
                    </label>
                    <input
                      type="date"
                      value={maturityDate}
                      onChange={(e) => {
                        setMaturityDate(e.target.value);
                        markFieldEdited("maturity_date");
                      }}
                      className={getFieldBoxClass(
                        "maturity_date",
                        "w-full px-2.5 py-2.5 rounded-xl border"
                      )}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Total Cover / Credit Limit (₹)
                      {renderFieldStatusBadge("sum_assured")}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={sumAssured}
                      onChange={(e) => {
                        setSumAssured(e.target.value);
                        markFieldEdited("sum_assured");
                      }}
                      placeholder="e.g., 100000"
                      className={getFieldBoxClass(
                        "sum_assured",
                        "w-full px-3 py-2.5 rounded-xl border"
                      )}
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      {fPlain ? "Amount due (₹)" : "Premium / Bill Payable (₹)"}
                      {renderFieldStatusBadge("amount")}
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={amount}
                      onChange={(e) => {
                        setAmount(e.target.value);
                        markFieldEdited("amount");
                      }}
                      placeholder="e.g., 3946"
                      className={getFieldBoxClass(
                        "amount",
                        "w-full px-3 py-2.5 rounded-xl border font-bold"
                      )}
                    />
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-amber-50/70 border-2 border-amber-300 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-extrabold text-amber-950 flex items-center gap-1.5">
                    <Bell className="w-4 h-4 text-amber-600" />
                    <span>When would you like to receive the Reminder?</span>
                  </span>
                  <label className="inline-flex items-center gap-1.5 font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={reminderEnabled}
                      onChange={(e) => setReminderEnabled(e.target.checked)}
                      className="accent-[#2563EB]"
                    />
                    <span>Enable Alert Reminder</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Next Due Date *{renderFieldStatusBadge("due_date")}
                    </label>
                    <input
                      type="date"
                      value={dueDate}
                      onChange={(e) => {
                        setDueDate(e.target.value);
                        markFieldEdited("due_date");
                      }}
                      required
                      className={getFieldBoxClass(
                        "due_date",
                        "w-full px-3 py-2 rounded-xl border font-bold"
                      )}
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Remind Me Before
                    </label>
                    <select
                      disabled={!reminderEnabled}
                      value={reminderDaysBefore}
                      onChange={(e) =>
                        setReminderDaysBefore(Number(e.target.value))
                      }
                      className="w-full px-2.5 py-2 rounded-xl border border-amber-200 bg-white disabled:opacity-50 font-semibold"
                    >
                      <option value={0}>On Due Date Only</option>
                      <option value={1}>1 Day Before</option>
                      <option value={2}>2 Days Before</option>
                      <option value={3}>3 Days Before</option>
                      <option value={7}>7 Days Before (Recommended)</option>
                      <option value={15}>15 Days Before</option>
                      <option value={30}>30 Days Before</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Repeat Cycle *{renderFieldStatusBadge("frequency")}
                    </label>
                    <select
                      value={frequency}
                      required
                      onChange={(e) => {
                        setFrequency(e.target.value as ReminderFrequency | "");
                        markFieldEdited("frequency");
                      }}
                      className={getFieldBoxClass(
                        "frequency",
                        "w-full px-2.5 py-2 rounded-xl border font-semibold"
                      )}
                    >
                      <option value="">-- Select Cycle --</option>
                      <option value="yearly">Yearly (YLY)</option>
                      <option value="half_yearly">Half-Yearly (HLY)</option>
                      <option value="quarterly">Quarterly (QLY)</option>
                      <option value="monthly">Monthly (MLY)</option>
                      <option value="weekly">Weekly</option>
                      <option value="one_time">One-Time</option>
                    </select>
                  </div>
                </div>

                {reminderEnabled && (
                  <div className="space-y-2.5 pt-0.5">
                    <div className="flex flex-wrap items-center gap-5 text-[11px] font-semibold text-slate-700">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={notifyEmail}
                          onChange={(e) => setNotifyEmail(e.target.checked)}
                          className="accent-[#2563EB]"
                        />
                        <span>Send Email Alert</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={notifyPush}
                          onChange={(e) => setNotifyPush(e.target.checked)}
                          className="accent-[#2563EB]"
                        />
                        <span>Send Mobile / Web Push</span>
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer text-emerald-800 font-bold">
                        <input
                          type="checkbox"
                          checked={syncGoogleCalendar}
                          onChange={(e) =>
                            setSyncGoogleCalendar(e.target.checked)
                          }
                          className="accent-emerald-600"
                        />
                        <span>📅 Sync to Google Calendar</span>
                      </label>
                    </div>

                    {fRepeatReminders && (
                      <div className="p-3 rounded-xl bg-white border border-amber-300 space-y-2">
                        <div className="text-[11px] font-extrabold text-slate-900">
                          Remind until paid (stops automatically once marked paid)
                        </div>
                        <div className="flex flex-wrap gap-3 text-[11px] font-semibold text-slate-700">
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={rule7d}
                              onChange={(e) => setRule7d(e.target.checked)}
                              className="accent-[#2563EB]"
                            />
                            <span>7 days before</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={rule3d}
                              onChange={(e) => setRule3d(e.target.checked)}
                              className="accent-[#2563EB]"
                            />
                            <span>3 days before</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={rule1d}
                              onChange={(e) => setRule1d(e.target.checked)}
                              className="accent-[#2563EB]"
                            />
                            <span>1 day before</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={ruleDue}
                              onChange={(e) => setRuleDue(e.target.checked)}
                              className="accent-[#2563EB]"
                            />
                            <span>On due date</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 cursor-pointer text-rose-800">
                            <input
                              type="checkbox"
                              checked={ruleDailyLate}
                              onChange={(e) =>
                                setRuleDailyLate(e.target.checked)
                              }
                              className="accent-rose-600"
                            />
                            <span>Daily when late (up to 7 days)</span>
                          </label>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Notes (Optional)
                </label>
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Nominee, bank auto-debit details, or branch notes..."
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200"
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                {!editingItem && (
                  <button
                    type="button"
                    onClick={() => submitReminderRecord(true)}
                    className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer"
                  >
                    + Save &amp; Add Next
                  </button>
                )}
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-bold cursor-pointer shadow-sm"
                >
                  {editingItem ? "Update Record" : "Save Record & Set Alert"}
                </button>
              </div>
            </form>
          </>
        );
        if (fOverlay) {
          return (
            <V2Modal
              open
              onClose={() => setModalOpen(false)}
              ariaLabel={
                editingItem
                  ? "Edit Policy, Card or Bill Record"
                  : "Add Policy, Card or Bill Record"
              }
              panelClassName="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl my-auto max-h-[92vh] overflow-y-auto"
            >
              {modalContent}
            </V2Modal>
          );
        }
        return (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
            <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl animate-fade-up my-auto max-h-[92vh] overflow-y-auto">
              {modalContent}
            </div>
          </div>
        );
      })()}

      {/* FULL DIGITAL RECORD BOOK POP-UP MODAL */}
      {bookModalItem && (() => {
        const bookContent = (
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  {fCalm ? (
                    <CategoryPillV2 category={bookModalItem.category} />
                  ) : (
                    <span
                      className={`px-2.5 py-0.5 text-[11px] font-bold rounded-lg border ${getCategoryBadge(
                        bookModalItem.category
                      )}`}
                    >
                      {displayCategoryName(bookModalItem.category)}
                    </span>
                  )}
                  {bookModalItem.policy_type && (
                    <span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 text-[11px] font-bold">
                      {bookModalItem.policy_type}
                    </span>
                  )}
                </div>
                <h3 className="text-lg font-extrabold text-slate-900">
                  {bookModalItem.title}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setBookModalItem(null)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 text-2xl leading-none cursor-pointer"
              >
                &times;
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                <div className="text-[10px] font-bold uppercase text-slate-400">
                  Policy / Card No.
                </div>
                <div className="font-mono font-extrabold text-slate-900 mt-0.5">
                  {bookModalItem.policy_number || "Not added"}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-100">
                <div className="text-[10px] font-bold uppercase text-blue-600">
                  {fPlain ? "Amount due" : "Premium / Payable"}
                </div>
                <div className="font-extrabold text-[#2563EB] text-sm mt-0.5">
                  {bookModalItem.amount
                    ? `₹${Number(bookModalItem.amount).toLocaleString("en-IN")}`
                    : "—"}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                <div className="text-[10px] font-bold uppercase text-slate-400">
                  Cover / Limit
                </div>
                <div className="font-extrabold text-slate-900 text-sm mt-0.5">
                  {bookModalItem.sum_assured
                    ? `₹${Number(bookModalItem.sum_assured).toLocaleString(
                        "en-IN"
                      )}`
                    : "—"}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                <div className="text-[10px] font-bold uppercase text-slate-400">
                  Start / Taken Date
                </div>
                <div className="font-bold text-slate-800 mt-0.5 whitespace-nowrap">
                  {fShortDates
                    ? formatShortDate(bookModalItem.start_date)
                    : bookModalItem.start_date || "—"}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80">
                <div className="text-[10px] font-bold uppercase text-slate-400">
                  Maturity / Expiry
                </div>
                <div className="font-bold text-slate-800 mt-0.5 whitespace-nowrap">
                  {fShortDates
                    ? formatShortDate(bookModalItem.maturity_date)
                    : bookModalItem.maturity_date || "—"}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200">
                <div className="text-[10px] font-bold uppercase text-amber-800">
                  Next Due ({bookModalItem.frequency.replace("_", " ")})
                </div>
                <div className="font-extrabold text-amber-950 mt-0.5 whitespace-nowrap">
                  {fShortDates
                    ? formatShortDate(bookModalItem.due_date)
                    : bookModalItem.due_date}
                </div>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-700">
                  Automated Reminder Status:
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full font-bold ${
                    bookModalItem.reminder_enabled !== false
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-slate-200 text-slate-600"
                  }`}
                >
                  {bookModalItem.reminder_enabled !== false
                    ? `🔔 Alert ON (${
                        bookModalItem.reminder_days_before ?? 7
                      } days before)`
                    : "🔕 Alert Paused"}
                </span>
              </div>
              {bookModalItem.notes && (
                <div className="text-slate-600 pt-1 border-t border-slate-200/60">
                  <strong>Notes:</strong> {bookModalItem.notes}
                </div>
              )}
            </div>

            {/* Phase 4 Item 15: Loan & Policy Journey */}
            {fJourney && <RecordJourneyBar record={bookModalItem} />}

            {/* Phase 4 Item 22: Pay by UPI */}
            {fUpiPay && (
              <RecordUpiPayPanel
                record={bookModalItem}
                onConfirmPaid={() => {
                  const id = bookModalItem.id;
                  setBookModalItem(null);
                  handleMarkPaid(id);
                }}
              />
            )}

            {/* Phase 4 Item 25: Private Attached Files (PDF/JPG/PNG <= 10 MB) */}
            {fRecordFiles && <RecordFilesPanel reminderId={bookModalItem.id} />}

            {bookModalItem.attachment_name && (
              <div className="p-3.5 rounded-xl bg-blue-50/40 border border-blue-200/80 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800">
                    📎 Stored Receipt: {bookModalItem.attachment_name}
                  </span>
                  {bookModalItem.attachment_size_kb && (
                    <span className="text-[11px] text-slate-500">
                      {bookModalItem.attachment_size_kb} KB
                    </span>
                  )}
                </div>
                {bookModalItem.attachment_data_url ? (
                  bookModalItem.attachment_type?.startsWith("image/") ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={bookModalItem.attachment_data_url}
                      alt={bookModalItem.attachment_name}
                      className="w-full max-h-56 object-contain rounded-xl border border-slate-200 bg-white"
                    />
                  ) : (
                    <a
                      href={bookModalItem.attachment_data_url}
                      download={bookModalItem.attachment_name}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2563EB] text-white font-bold"
                    >
                      Download Stored PDF Document
                    </a>
                  )
                ) : (
                  <div className="text-[11px] text-slate-500">
                    Receipt metadata saved cleanly.
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-100 text-xs">
              <button
                onClick={() => {
                  const target = bookModalItem;
                  setBookModalItem(null);
                  setLogModalTarget({
                    id: target.id,
                    title: target.title,
                    subtitle: displayCategoryName(target.category),
                  });
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-violet-50 hover:bg-violet-100 border border-violet-200 font-bold text-violet-800 cursor-pointer"
              >
                <History className="w-3.5 h-3.5" />
                <span>View Alert Log</span>
              </button>
              <button
                onClick={() => {
                  const target = bookModalItem;
                  setBookModalItem(null);
                  openEditModal(target);
                }}
                className="px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 font-bold text-slate-700 cursor-pointer"
              >
                Edit Details
              </button>
              <button
                onClick={() => {
                  const id = bookModalItem.id;
                  setBookModalItem(null);
                  handleMarkPaid(id);
                }}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
              >
                {fPlain ? "Mark paid" : "✓ Mark Paid / Advance Due"}
              </button>
              <button
                onClick={() => setBookModalItem(null)}
                className="px-4 py-2 rounded-xl bg-slate-900 text-white font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        );
        if (fOverlay) {
          return (
            <V2Modal
              open
              onClose={() => setBookModalItem(null)}
              ariaLabel={`Record details for ${bookModalItem.title}`}
              panelClassName="bg-white border border-slate-200 rounded-2xl max-w-xl w-full p-5 sm:p-6 shadow-2xl my-auto max-h-[90vh] overflow-y-auto"
            >
              {bookContent}
            </V2Modal>
          );
        }
        return (
          <div
            className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
            onClick={() => setBookModalItem(null)}
          >
            <div
              className="bg-white border border-slate-200 rounded-2xl max-w-xl w-full p-5 sm:p-6 shadow-2xl space-y-4 my-auto max-h-[90vh] overflow-y-auto animate-fade-up"
              onClick={(e) => e.stopPropagation()}
            >
              {bookContent}
            </div>
          </div>
        );
      })()}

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
