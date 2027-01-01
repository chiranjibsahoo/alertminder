"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  BookOpen,
  Building2,
  Calculator,
  Calendar,
  FileImage,
  FileText,
  LayoutDashboard,
  MapPin,
  MessageSquareShare,
  QrCode,
  Receipt,
  Search,
  Settings,
  Wrench,
} from "lucide-react";
import { V2Modal } from "@/components/v2/V2Modal";
import { useV2Prefs } from "@/components/v2/UiProvider";
import { formatMoneyINR, formatShortDate, formatStoredTime } from "@/lib/v2/dates";
import type { CustomAlert, Reminder } from "@/lib/types";

interface SearchResultItem {
  id: string;
  group: "Pages" | "Daily Tools" | "Records & Bills" | "Quick Alerts";
  title: string;
  subtitle: string;
  href: string;
  keywords: string;
}

const STATIC_PAGES: SearchResultItem[] = [
  {
    id: "page-dashboard",
    group: "Pages",
    title: "Today's Dashboard",
    subtitle: "Due today, week strip, and summary",
    href: "/",
    keywords: "home dashboard today overview",
  },
  {
    id: "page-records",
    group: "Pages",
    title: "Policies, Cards & Bills",
    subtitle: "All recurring records, receipts, and reminders",
    href: "/records",
    keywords: "records policies bills insurance credit card emi",
  },
  {
    id: "page-alerts",
    group: "Pages",
    title: "Quick Alerts",
    subtitle: "Meetings, calls, emails, and exact-time tasks",
    href: "/alerts",
    keywords: "alerts meetings calls tasks schedule",
  },
  {
    id: "page-calendar",
    group: "Pages",
    title: "Bill Calendar",
    subtitle: "Month and week schedule with drag-to-move",
    href: "/calendar",
    keywords: "calendar month week schedule due dates",
  },
  {
    id: "page-money",
    group: "Pages",
    title: "Money View",
    subtitle: "Monthly due, paid, category split, on-time record, budgets",
    href: "/money",
    keywords: "money spend budget subscriptions on-time payments",
  },
  {
    id: "page-settings",
    group: "Pages",
    title: "Settings & Help",
    subtitle: "Theme, dark mode, language, backup export, Classic switch",
    href: "/ui/settings",
    keywords: "settings dark mode theme hindi language backup export classic",
  },
];

const STATIC_TOOLS: SearchResultItem[] = [
  {
    id: "tool-pincode",
    group: "Daily Tools",
    title: "Pincode Directory",
    subtitle: "Lookup Indian post office, district, and state",
    href: "/tools?tool=pincode",
    keywords: "pincode postal india zip",
  },
  {
    id: "tool-ifsc",
    group: "Daily Tools",
    title: "Bank IFSC Check",
    subtitle: "Verify bank branch, MICR, and address",
    href: "/tools?tool=ifsc",
    keywords: "ifsc bank micr branch",
  },
  {
    id: "tool-whatsapp",
    group: "Daily Tools",
    title: "Direct Chat Link",
    subtitle: "Message any 10-digit Indian number without saving contact",
    href: "/tools?tool=whatsapp",
    keywords: "whatsapp chat direct number",
  },
  {
    id: "tool-resizer",
    group: "Daily Tools",
    title: "Photo KB Resizer",
    subtitle: "Compress photos and documents to 50KB, 100KB, or 200KB",
    href: "/tools?tool=resizer",
    keywords: "photo resize compress kb image",
  },
  {
    id: "tool-img2pdf",
    group: "Daily Tools",
    title: "Images to PDF",
    subtitle: "Combine multiple images into a single PDF",
    href: "/tools?tool=img2pdf",
    keywords: "pdf image convert merge",
  },
  {
    id: "tool-calculators",
    group: "Daily Tools",
    title: "EMI / SIP / GST / Age Calculators",
    subtitle: "Daily financial and age calculators",
    href: "/tools?tool=calculators",
    keywords: "emi sip gst age calculator loan",
  },
  {
    id: "tool-qr",
    group: "Daily Tools",
    title: "Quick QR Maker",
    subtitle: "Generate UPI, Wi-Fi, or text QR codes",
    href: "/tools?tool=qr",
    keywords: "qr code upi wifi link",
  },
];

function iconForResult(item: SearchResultItem) {
  if (item.group === "Records & Bills") {
    return <Receipt className="w-4 h-4 text-[#2563EB] shrink-0" />;
  }
  if (item.group === "Quick Alerts") {
    return <Bell className="w-4 h-4 text-amber-600 shrink-0" />;
  }
  if (item.id === "page-dashboard") return <LayoutDashboard className="w-4 h-4 text-[#2563EB] shrink-0" />;
  if (item.id === "page-records") return <BookOpen className="w-4 h-4 text-[#2563EB] shrink-0" />;
  if (item.id === "page-alerts") return <Bell className="w-4 h-4 text-[#2563EB] shrink-0" />;
  if (item.id === "page-calendar") return <Calendar className="w-4 h-4 text-[#2563EB] shrink-0" />;
  if (item.id === "page-money") return <Calculator className="w-4 h-4 text-emerald-600 shrink-0" />;
  if (item.id === "page-settings") return <Settings className="w-4 h-4 text-slate-600 shrink-0" />;
  if (item.id === "tool-pincode") return <MapPin className="w-4 h-4 text-sky-600 shrink-0" />;
  if (item.id === "tool-ifsc") return <Building2 className="w-4 h-4 text-indigo-600 shrink-0" />;
  if (item.id === "tool-whatsapp") return <MessageSquareShare className="w-4 h-4 text-emerald-600 shrink-0" />;
  if (item.id === "tool-resizer") return <FileImage className="w-4 h-4 text-amber-600 shrink-0" />;
  if (item.id === "tool-img2pdf") return <FileText className="w-4 h-4 text-rose-600 shrink-0" />;
  if (item.id === "tool-qr") return <QrCode className="w-4 h-4 text-cyan-600 shrink-0" />;
  return <Wrench className="w-4 h-4 text-violet-600 shrink-0" />;
}

export function CommandSearchModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const { t } = useV2Prefs();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState("");
  const [records, setRecords] = useState<Reminder[]>([]);
  const [alerts, setAlerts] = useState<CustomAlert[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 30);
    Promise.all([
      fetch("/api/reminders", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : { reminders: [] }))
        .catch(() => ({ reminders: [] })),
      fetch("/api/custom-alerts", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : { alerts: [] }))
        .catch(() => ({ alerts: [] })),
    ]).then(([rd, ad]) => {
      if (!alive) return;
      setRecords(rd.reminders || []);
      setAlerts(ad.alerts || []);
    });
    return () => {
      alive = false;
      window.clearTimeout(focusTimer);
    };
  }, [open]);

  const allItems = useMemo<SearchResultItem[]>(() => {
    const recItems: SearchResultItem[] = records.map((r) => ({
      id: `rec:${r.id}`,
      group: "Records & Bills",
      title: r.title,
      subtitle: `${r.category === "LIC/Insurance" ? "Insurance Policy" : r.category} • Due ${formatShortDate(r.due_date)}${
        r.amount ? ` • ${formatMoneyINR(Number(r.amount))}` : ""
      }`,
      href: "/records",
      keywords: `${r.title} ${r.category} ${r.policy_number || ""} ${r.notes || ""}`,
    }));
    const alertItems: SearchResultItem[] = alerts.map((a) => ({
      id: `alert:${a.id}`,
      group: "Quick Alerts",
      title: a.title,
      subtitle: `${a.alert_type} • ${formatShortDate(a.alert_at)} at ${formatStoredTime(a.alert_at)}`,
      href: "/alerts",
      keywords: `${a.title} ${a.alert_type}`,
    }));
    return [...recItems, ...alertItems, ...STATIC_PAGES, ...STATIC_TOOLS];
  }, [records, alerts]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      const topRecs = allItems.filter((i) => i.group === "Records & Bills").slice(0, 4);
      const topAlerts = allItems.filter((i) => i.group === "Quick Alerts").slice(0, 3);
      return [...topRecs, ...topAlerts, ...STATIC_PAGES, ...STATIC_TOOLS.slice(0, 4)];
    }
    return allItems
      .filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q) ||
          item.keywords.toLowerCase().includes(q)
      )
      .slice(0, 18);
  }, [allItems, query]);

  const clampedIndex = results.length > 0 ? Math.min(activeIndex, results.length - 1) : 0;

  const selectItem = (item: SearchResultItem) => {
    onClose();
    setQuery("");
    router.push(item.href);
  };

  if (!open) return null;

  return (
    <V2Modal
      open={open}
      onClose={onClose}
      ariaLabel="Search everything"
      panelClassName="bg-white border-[1.5px] border-slate-300 rounded-2xl max-w-xl w-full shadow-2xl overflow-hidden mt-8 sm:mt-16"
    >
      <div className="p-3.5 border-b border-slate-200 flex items-center gap-2.5">
        <Search className="w-5 h-5 text-[#2563EB] shrink-0" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActiveIndex((i) => Math.min(results.length - 1, i + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActiveIndex((i) => Math.max(0, i - 1));
            } else if (e.key === "Enter" && results[clampedIndex]) {
              e.preventDefault();
              selectItem(results[clampedIndex]);
            }
          }}
          placeholder={t("search.placeholder")}
          aria-label="Search records, alerts, tools, or pages"
          className="w-full text-sm font-medium bg-transparent border-0 outline-none text-slate-900 placeholder:text-slate-400"
        />
        <kbd className="hidden sm:inline-block px-2 py-0.5 rounded-md border border-slate-300 bg-slate-100 text-[11px] font-bold text-slate-600 shrink-0">
          Esc
        </kbd>
      </div>

      <div className="max-h-[60vh] overflow-y-auto p-2 space-y-1">
        {results.length === 0 ? (
          <div className="py-8 px-4 text-center text-sm text-slate-500">
            {t("search.noResults")}
          </div>
        ) : (
          results.map((item, idx) => {
            const isActive = idx === clampedIndex;
            return (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => selectItem(item)}
                className={`w-full text-left px-3 py-2.5 rounded-xl flex items-center justify-between gap-3 transition cursor-pointer ${
                  isActive
                    ? "bg-blue-50 border border-blue-200 text-slate-900"
                    : "border border-transparent hover:bg-slate-50 text-slate-800"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {iconForResult(item)}
                  <div className="min-w-0">
                    <div className="text-sm font-bold truncate">
                      {item.title}
                    </div>
                    <div className="text-xs text-slate-500 truncate">
                      {item.subtitle}
                    </div>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-600 shrink-0">
                  {item.group}
                </span>
              </button>
            );
          })
        )}
      </div>

      <div className="px-4 py-2.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-[11px] font-semibold text-slate-500">
        <span>{t("search.hint")}</span>
        <span>&uarr;&darr; navigate &middot; Enter open</span>
      </div>
    </V2Modal>
  );
}
