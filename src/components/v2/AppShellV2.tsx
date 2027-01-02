"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  BellPlus,
  BookOpen,
  Building2,
  Calculator,
  Calendar,
  CalendarCheck2,
  ChevronDown,
  ChevronRight,
  Download,
  FileImage,
  FileText,
  Grid,
  LayoutDashboard,
  LogOut,
  MapPin,
  MessageSquareShare,
  PanelLeftClose,
  PanelLeftOpen,
  QrCode,
  RefreshCw,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Smartphone,
  Wrench,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { BrandLogo } from "@/components/BrandLogo";
import { useAuth } from "@/components/AuthProvider";
import { GlobalFooter } from "@/components/GlobalFooter";
import { GoogleCalendarConnectModal } from "@/components/GoogleCalendarConnectModal";
import { CommandSearchModal } from "@/components/v2/CommandSearchModal";
import { useV2, useV2Prefs } from "@/components/v2/UiProvider";
import { clearV2Cache, prefetchV2Bootstrap } from "@/lib/v2/client-cache";

const DAILY_TOOLS_SUBMENU = [
  { id: "pincode", label: "Pincode Directory", icon: MapPin, color: "text-sky-600" },
  { id: "ifsc", label: "Bank IFSC Check", icon: Building2, color: "text-indigo-600" },
  { id: "whatsapp", label: "Direct Chat Link", icon: MessageSquareShare, color: "text-emerald-600" },
  { id: "resizer", label: "Photo KB Resizer", icon: FileImage, color: "text-amber-600" },
  { id: "img2pdf", label: "Images to PDF", icon: FileText, color: "text-rose-600" },
  { id: "calculators", label: "EMI / SIP / GST / Age", icon: Calculator, color: "text-violet-600" },
  { id: "qr", label: "Quick QR Maker", icon: QrCode, color: "text-cyan-600" },
];

const SIDEBAR_STORAGE_KEY = "am_v2_sidebar_expanded";

export function AppShellV2({ children }: { children: React.ReactNode }) {
  const fPlain = useV2("plainLabels");
  const fIconSidebar = useV2("iconSidebar");
  const fCalm = useV2("frostedCards");
  const fBillCalendar = useV2("billCalendar");
  const fMoneyView = useV2("moneyView");
  const fCommandSearch = useV2("commandSearch");

  if (!fPlain && !fIconSidebar && !fCalm && !fBillCalendar && !fMoneyView && !fCommandSearch) {
    return <AppShell>{children}</AppShell>;
  }

  return (
    <AppShellV2Inner
      fPlain={fPlain}
      fIconSidebar={fIconSidebar}
      fCalm={fCalm}
      fBillCalendar={fBillCalendar}
      fMoneyView={fMoneyView}
      fCommandSearch={fCommandSearch}
    >
      {children}
    </AppShellV2Inner>
  );
}

function AppShellV2Inner({
  children,
  fPlain,
  fIconSidebar,
  fCalm,
  fBillCalendar,
  fMoneyView,
  fCommandSearch,
}: {
  children: React.ReactNode;
  fPlain: boolean;
  fIconSidebar: boolean;
  fCalm: boolean;
  fBillCalendar: boolean;
  fMoneyView: boolean;
  fCommandSearch: boolean;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();

  const { t, resolvedTheme } = useV2Prefs();
  const [moreOpen, setMoreOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [gcalModalOpen, setGcalModalOpen] = useState(false);
  const [desktopToolsOpen, setDesktopToolsOpen] = useState(false);
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false);
  const [sidebarExpanded, setSidebarExpanded] = useState(false);
  const [pendingHref, setPendingHref] = useState<string | null>(null);

  // Clear optimistic pending highlight once route transition completes
  useEffect(() => {
    Promise.resolve().then(() => setPendingHref(null));
  }, [pathname]);

  // Remember slim/expanded sidebar preference
  useEffect(() => {
    if (!fIconSidebar) return;
    try {
      const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (saved === "1") {
        Promise.resolve().then(() => setSidebarExpanded(true));
      }
    } catch {
      // ignore storage errors
    }
  }, [fIconSidebar]);

  // Global Ctrl+K / Cmd+K shortcut for Search Everything (Item 26)
  useEffect(() => {
    if (!fCommandSearch) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [fCommandSearch]);

  const toggleSidebarExpanded = () => {
    setSidebarExpanded((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "1" : "0");
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const {
    user,
    quota,
    platform,
    security,
    downloads,
    canInstallPwa,
    triggerPwaInstall,
    openUpgradeModal,
    refreshSession,
    notify,
    logout,
  } = useAuth();

  // Pre-warm all primary route bundles + shared V2 data cache in the background for instant <30ms menu clicks
  useEffect(() => {
    if (!user) return;
    prefetchV2Bootstrap();
    const routesToWarm = [
      "/",
      "/records",
      "/alerts",
      "/calendar",
      "/money",
      "/tools",
      "/ui/settings",
    ];
    const timer = window.setTimeout(() => {
      for (const r of routesToWarm) {
        if (r !== pathname) {
          try {
            router.prefetch(r);
          } catch {
            // ignore prefetch errors
          }
        }
      }
    }, 150);
    return () => window.clearTimeout(timer);
  }, [user, pathname, router]);

  const handleLogout = () => {
    clearV2Cache();
    void logout("/login");
  };

  const gcalParam = searchParams.get("gcal");
  useEffect(() => {
    if (gcalParam === "connected") {
      refreshSession().then(() => {
        notify(
          "Google Calendar synced successfully! All new reminders & alerts will auto-sync."
        );
      });
      router.replace(pathname);
    } else if (gcalParam === "pick") {
      Promise.resolve().then(() => setGcalModalOpen(true));
      router.replace(pathname);
    } else if (gcalParam === "error") {
      notify("Could not connect Google Calendar. Please try again.", "error");
      router.replace(pathname);
    }
  }, [gcalParam, notify, pathname, refreshSession, router]);

  const handleDisconnectGcal = async () => {
    const res = await fetch("/api/google-calendar/disconnect", {
      method: "POST",
    });
    if (res.ok) {
      await refreshSession();
      notify("Google Calendar disconnected.");
    }
  };

  if (
    pathname === "/login" ||
    pathname === "/legal" ||
    pathname.startsWith("/apk-qr") ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/auth")
  ) {
    return <>{children}</>;
  }

  const apkHref = downloads?.apk_download_url || "/downloads/AlertMinder.apk";
  const isMoreRoute = pathname.startsWith("/tools");
  const isSettingsRoute = pathname.startsWith("/ui/settings");
  const activeToolQuery = searchParams.get("tool") || "pincode";
  const isProPlan = Boolean(
    user && (!quota?.is_free || user.plan_status === "pro")
  );
  const alertsNavLabel = fPlain ? "Alerts" : "Set Quick & Time Alerts";

  return (
    <div
      className={`min-h-screen flex flex-col md:flex-row ${
        fCalm ? "v2-calm-surface" : ""
      }`}
    >
      {/* DESKTOP SIDEBAR: Slim 72px Icon Sidebar (Phase 2) OR Standard Sidebar */}
      {fIconSidebar ? (
        <aside
          aria-label="Primary navigation"
          className={`hidden md:flex md:flex-col md:justify-between bg-white border-r-2 border-slate-600 shrink-0 sticky top-0 h-screen z-30 transition-[width] duration-200 ease-out ${
            sidebarExpanded ? "w-64" : "w-[72px]"
          }`}
        >
          <div className={sidebarExpanded ? "p-4 overflow-y-auto" : "py-4 px-2 flex flex-col items-center"}>
            {/* Brand + Expand/Collapse Toggle */}
            <div
              className={`w-full flex items-center pb-3 border-b border-[#d5deea] ${
                sidebarExpanded ? "justify-between" : "flex-col gap-2"
              }`}
            >
              <Link
                href="/"
                aria-label="AlertMinder home"
                title="AlertMinder"
                className="flex items-center justify-center rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d5be0]"
              >
                <BrandLogo
                  size={34}
                  compact={!sidebarExpanded}
                  showTagline={false}
                />
              </Link>
              <button
                type="button"
                onClick={toggleSidebarExpanded}
                aria-expanded={sidebarExpanded}
                aria-label={sidebarExpanded ? "Collapse sidebar" : "Expand sidebar"}
                title={sidebarExpanded ? "Collapse sidebar" : "Expand sidebar"}
                className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[#4a5d7a] hover:bg-slate-100 hover:text-[#10233f] cursor-pointer transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d5be0]"
              >
                {sidebarExpanded ? (
                  <PanelLeftClose className="w-5 h-5" />
                ) : (
                  <PanelLeftOpen className="w-5 h-5" />
                )}
              </button>
            </div>

            {/* Small Sync Dot */}
            <div
              className={`mt-3 flex items-center ${
                sidebarExpanded
                  ? "w-full gap-2 px-3 py-1.5 rounded-xl bg-[#f4f8fd] border border-[#d5deea]"
                  : "justify-center"
              }`}
              title="Desktop + APK Synced"
            >
              <span
                className="w-2.5 h-2.5 rounded-full bg-[#1b6e47] shrink-0"
                aria-label="Desktop and mobile app synced"
              />
              {sidebarExpanded && (
                <span className="text-xs font-semibold text-[#10233f] truncate">
                  {t("nav.synced")}
                </span>
              )}
            </div>

            {/* Unified Light-Blue Icon Navigation (Phase 4 draft layout) */}
            <nav className="mt-4 w-full space-y-1.5 text-sm">
              {fCommandSearch && (
                <button
                  type="button"
                  onClick={() => setSearchOpen(true)}
                  aria-label="Search everything (Ctrl+K)"
                  title="Search everything (Ctrl+K)"
                  className={`v2-nav-item flex items-center min-h-[44px] w-full rounded-xl font-semibold border border-sky-300/90 bg-sky-50/80 hover:bg-sky-100/90 text-sky-950 transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d5be0] ${
                    sidebarExpanded
                      ? "justify-between px-3"
                      : "justify-center px-0"
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Search className="w-4 h-4 text-sky-600 shrink-0" />
                    {sidebarExpanded && (
                      <span className="truncate text-xs">{t("nav.search")}</span>
                    )}
                  </span>
                  {sidebarExpanded && (
                    <kbd className="px-1.5 py-0.5 rounded bg-white border border-sky-300 text-[10px] font-bold text-sky-900">
                      Ctrl+K
                    </kbd>
                  )}
                </button>
              )}
              {[
                {
                  href: "/",
                  label: t("nav.dashboard"),
                  active: pathname === "/",
                  icon: LayoutDashboard,
                },
                {
                  href: "/records",
                  label: t("nav.records"),
                  active: pathname.startsWith("/records"),
                  icon: BookOpen,
                },
                {
                  href: "/alerts",
                  label: fPlain ? t("nav.alerts") : alertsNavLabel,
                  active: pathname.startsWith("/alerts"),
                  icon: BellPlus,
                },
                ...(fBillCalendar
                  ? [
                      {
                        href: "/calendar",
                        label: t("nav.calendar"),
                        active: pathname.startsWith("/calendar"),
                        icon: Calendar,
                      },
                    ]
                  : []),
                ...(fMoneyView
                  ? [
                      {
                        href: "/money",
                        label: t("nav.money"),
                        active: pathname.startsWith("/money"),
                        icon: Calculator,
                      },
                    ]
                  : []),
              ].map((item) => {
                const Icon = item.icon;
                const effectiveActive = pendingHref
                  ? pendingHref === item.href
                  : item.active;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    prefetch
                    onClick={() => {
                      if (item.href !== pathname) setPendingHref(item.href);
                    }}
                    aria-label={item.label}
                    aria-current={effectiveActive ? "page" : undefined}
                    title={item.label}
                    className={`v2-nav-item touch-manipulation group flex items-center min-h-[44px] rounded-xl font-semibold border transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d5be0] ${
                      sidebarExpanded
                        ? "gap-3 px-3"
                        : "justify-center px-0 w-full"
                    } ${
                      effectiveActive
                        ? "v2-nav-item-active bg-[#2563EB] text-white border-[#1d4ed8] shadow-xs"
                        : "bg-sky-50/75 text-sky-950 border-sky-200/90 hover:bg-sky-100/90 hover:border-sky-400"
                    }`}
                  >
                    <Icon
                      className={`w-5 h-5 shrink-0 ${
                        effectiveActive ? "text-white" : "text-sky-600"
                      }`}
                    />
                    {sidebarExpanded && (
                      <span className="truncate">{item.label}</span>
                    )}
                  </Link>
                );
              })}

              {/* 7 Daily Utility Tools */}
              {sidebarExpanded ? (
                <div>
                  <button
                    type="button"
                    onClick={() => setDesktopToolsOpen((v) => !v)}
                    aria-expanded={desktopToolsOpen}
                    aria-label="7 Daily Utility Tools"
                    title="7 Daily Utility Tools"
                    className={`v2-nav-item w-full flex items-center justify-between min-h-[44px] px-3 rounded-xl font-semibold border transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d5be0] ${
                      isMoreRoute
                        ? "v2-nav-item-active bg-[#2563EB] text-white border-[#1d4ed8] shadow-xs"
                        : "bg-sky-50/75 text-sky-950 border-sky-200/90 hover:bg-sky-100/90 hover:border-sky-400"
                    }`}
                  >
                    <span className="flex items-center gap-3 truncate">
                      <Wrench
                        className={`w-5 h-5 shrink-0 ${
                          isMoreRoute ? "text-white" : "text-sky-600"
                        }`}
                      />
                      <span className="truncate">{t("nav.tools")}</span>
                    </span>
                    {desktopToolsOpen ? (
                      <ChevronDown className="w-4 h-4 shrink-0" />
                    ) : (
                      <ChevronRight className="w-4 h-4 shrink-0" />
                    )}
                  </button>
                  {desktopToolsOpen && (
                    <div className="mt-1 ml-3 pl-2.5 border-l-2 border-sky-300 space-y-1">
                      {DAILY_TOOLS_SUBMENU.map((tool) => {
                        const ToolIcon = tool.icon;
                        const toolActive =
                          isMoreRoute && activeToolQuery === tool.id;
                        return (
                          <Link
                            key={tool.id}
                            href={`/tools?tool=${tool.id}`}
                            className={`v2-nav-item flex items-center gap-2.5 min-h-[40px] px-2.5 rounded-xl text-xs font-semibold border transition ${
                              toolActive
                                ? "v2-nav-item-active bg-[#2563EB] text-white border-[#1d4ed8]"
                                : "bg-sky-50/60 text-sky-950 border-sky-200 hover:bg-sky-100"
                            }`}
                          >
                            <ToolIcon
                              className={`w-4 h-4 shrink-0 ${
                                toolActive ? "text-white" : "text-sky-600"
                              }`}
                            />
                            <span className="truncate">{tool.label}</span>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <Link
                  href="/tools"
                  aria-label="7 Daily Utility Tools"
                  aria-current={isMoreRoute ? "page" : undefined}
                  title="7 Daily Utility Tools"
                  className={`v2-nav-item flex items-center justify-center min-h-[44px] w-full rounded-xl font-semibold border transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d5be0] ${
                    isMoreRoute
                      ? "v2-nav-item-active bg-[#2563EB] text-white border-[#1d4ed8] shadow-xs"
                      : "bg-sky-50/75 text-sky-600 border-sky-200/90 hover:bg-sky-100/90 hover:border-sky-400"
                  }`}
                >
                  <Wrench className="w-5 h-5 shrink-0" />
                </Link>
              )}

              {/* Settings & Help */}
              <Link
                href="/ui/settings"
                aria-label="Settings and Help"
                aria-current={isSettingsRoute ? "page" : undefined}
                title="Settings & Help"
                className={`v2-nav-item flex items-center min-h-[44px] rounded-xl font-semibold border transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d5be0] ${
                  sidebarExpanded ? "gap-3 px-3" : "justify-center px-0 w-full"
                } ${
                  isSettingsRoute
                    ? "v2-nav-item-active bg-[#2563EB] text-white border-[#1d4ed8] shadow-xs"
                    : "bg-sky-50/75 text-sky-950 border-sky-200/90 hover:bg-sky-100/90 hover:border-sky-400"
                }`}
              >
                <Settings
                  className={`w-5 h-5 shrink-0 ${
                    isSettingsRoute ? "text-white" : "text-sky-600"
                  }`}
                />
                {sidebarExpanded && (
                  <span className="truncate">{t("nav.settings")}</span>
                )}
              </Link>

              {user?.role === "admin" && (
                <Link
                  href="/admin"
                  aria-label="Admin ERP Center"
                  title="Admin ERP Center"
                  className={`v2-nav-item flex items-center min-h-[44px] rounded-xl font-semibold border transition bg-sky-50/75 text-sky-950 border-sky-200/90 hover:bg-sky-100/90 hover:border-sky-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d5be0] ${
                    sidebarExpanded ? "gap-3 px-3" : "justify-center px-0 w-full"
                  }`}
                >
                  <Shield className="w-5 h-5 shrink-0 text-sky-600" />
                  {sidebarExpanded && (
                    <span className="truncate">Admin ERP</span>
                  )}
                </Link>
              )}
            </nav>
          </div>

          {/* Slim Sidebar Footer */}
          <div
            className={`border-t border-[#d5deea] ${
              sidebarExpanded ? "p-3.5" : "p-2 flex flex-col items-center"
            }`}
          >
            {user && (
              <div
                className={`flex items-center ${
                  sidebarExpanded ? "justify-between gap-2 w-full" : "justify-center"
                }`}
              >
                {sidebarExpanded && (
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#10233f] truncate">
                      {user.full_name}
                    </div>
                    <div className="text-xs text-[#4a5d7a] truncate">
                      {user.email}
                    </div>
                  </div>
                )}
                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label="Sign out"
                  title="Sign out"
                  className="min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center text-[#4a5d7a] hover:bg-rose-50 hover:text-[#b3261e] transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d5be0]"
                >
                  <LogOut className="w-5 h-5" />
                </button>
              </div>
            )}
          </div>
        </aside>
      ) : (
        /* Classic-width V2 sidebar (when iconSidebar flag is false) */
        <aside className="hidden md:flex md:w-68 md:flex-col md:justify-between bg-gradient-to-b from-white via-blue-50/35 to-violet-50/40 backdrop-blur-md border-r border-indigo-200/70 shrink-0 sticky top-0 h-screen z-30 overflow-y-auto shadow-[4px_0_24px_rgba(79,70,229,0.06)]">
          <div className="p-5">
            <div className="pb-4 border-b border-indigo-100">
              <Link href="/">
                <BrandLogo size={38} badgeText="SYNC" />
              </Link>
            </div>

            <div className="mt-4 px-3 py-2 rounded-xl bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200/90 flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-800">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse-soft shadow-xs shadow-emerald-400" />
                <span>Desktop + APK Synced</span>
              </div>
              <RefreshCw className="w-3.5 h-3.5 text-emerald-600" />
            </div>

            <nav className="mt-5 space-y-2 text-sm">
              <Link
                href="/"
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl font-bold transition-all ${
                  pathname === "/"
                    ? "bg-gradient-to-r from-[#2563EB] to-indigo-600 text-white shadow-md shadow-blue-600/30"
                    : "bg-blue-50/60 text-blue-900 border border-blue-100 hover:bg-blue-100/80"
                }`}
              >
                <LayoutDashboard
                  className={`w-4 h-4 shrink-0 ${
                    pathname === "/" ? "text-amber-300" : "text-blue-600"
                  }`}
                />
                <span>Today&apos;s Dashboard</span>
              </Link>

              <Link
                href="/records"
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl font-bold transition-all ${
                  pathname.startsWith("/records")
                    ? "bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md shadow-emerald-600/30"
                    : "bg-emerald-50/60 text-emerald-950 border border-emerald-100 hover:bg-emerald-100/80"
                }`}
              >
                <BookOpen
                  className={`w-4 h-4 shrink-0 ${
                    pathname.startsWith("/records")
                      ? "text-amber-200"
                      : "text-emerald-600"
                  }`}
                />
                <span>Policies, Cards &amp; Bills</span>
              </Link>

              <Link
                href="/alerts"
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl font-bold transition-all ${
                  pathname.startsWith("/alerts")
                    ? "bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-md shadow-amber-500/30"
                    : "bg-amber-50/70 text-amber-950 border border-amber-200/70 hover:bg-amber-100/80"
                }`}
              >
                <BellPlus
                  className={`w-4 h-4 shrink-0 ${
                    pathname.startsWith("/alerts")
                      ? "text-white"
                      : "text-amber-600"
                  }`}
                />
                <span>{alertsNavLabel}</span>
              </Link>

              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setDesktopToolsOpen((v) => !v)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl font-bold transition-all cursor-pointer ${
                    isMoreRoute
                      ? "bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white shadow-md shadow-violet-600/25"
                      : "bg-violet-50/70 text-violet-950 border border-violet-200/70 hover:bg-violet-100/80"
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Wrench
                      className={`w-4 h-4 shrink-0 ${
                        isMoreRoute ? "text-amber-300" : "text-violet-600"
                      }`}
                    />
                    <span>7 Daily Utility Tools</span>
                  </span>
                  {desktopToolsOpen ? (
                    <ChevronDown className="w-4 h-4 shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 shrink-0" />
                  )}
                </button>

                {desktopToolsOpen && (
                  <div className="mt-1.5 ml-3 pl-2.5 border-l-2 border-violet-200 space-y-1 animate-fade-up">
                    {DAILY_TOOLS_SUBMENU.map((tool) => {
                      const ToolIcon = tool.icon;
                      const toolActive =
                        isMoreRoute && activeToolQuery === tool.id;
                      return (
                        <Link
                          key={tool.id}
                          href={`/tools?tool=${tool.id}`}
                          className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold transition ${
                            toolActive
                              ? "bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-xs"
                              : "bg-white/80 text-slate-700 hover:bg-violet-50 hover:text-violet-900 border border-slate-100"
                          }`}
                        >
                          <ToolIcon
                            className={`w-3.5 h-3.5 shrink-0 ${
                              toolActive ? "text-amber-300" : tool.color
                            }`}
                          />
                          <span className="truncate">{tool.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>

              <Link
                href="/ui/settings"
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl font-bold transition-all ${
                  isSettingsRoute
                    ? "bg-gradient-to-r from-slate-800 to-slate-900 text-white shadow-md"
                    : "bg-slate-50 text-slate-800 border border-slate-200 hover:bg-slate-100"
                }`}
              >
                <Settings
                  className={`w-4 h-4 shrink-0 ${
                    isSettingsRoute ? "text-amber-300" : "text-slate-600"
                  }`}
                />
                <span>Settings &amp; Help</span>
              </Link>
            </nav>

            {user && user.role !== "admin" && (
              <div className="mt-5 p-3.5 rounded-xl bg-gradient-to-br from-blue-50 via-indigo-50 to-violet-50 border border-indigo-200/80 text-xs space-y-2 shadow-xs">
                <div className="flex items-center justify-between gap-1">
                  <span className="font-extrabold text-indigo-950 truncate">
                    {quota?.plan_name || `${user.package_type} Plan`}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-white font-extrabold text-[10px] uppercase shadow-xs ${
                      quota?.is_free ? "bg-amber-500" : "bg-emerald-500"
                    }`}
                  >
                    {quota?.is_free ? "Free" : "Pro"}
                  </span>
                </div>

                {quota && (
                  <div className="space-y-1 text-[11px] text-indigo-900/90">
                    <div className="flex justify-between">
                      <span>Reminders:</span>
                      <strong>
                        {quota.reminders_used} /{" "}
                        {quota.reminders_limit < 0
                          ? "∞"
                          : quota.reminders_limit}
                      </strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Alerts:</span>
                      <strong>
                        {quota.alerts_used} /{" "}
                        {quota.alerts_limit < 0 ? "∞" : quota.alerts_limit}
                      </strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Doc Scans:</span>
                      <strong>
                        {quota.uploads_used} /{" "}
                        {quota.uploads_limit < 0 ? "∞" : quota.uploads_limit}
                      </strong>
                    </div>
                  </div>
                )}

                {user.subscription_end_date && (
                  <div className="text-[11px] text-indigo-800/80 font-medium flex items-center gap-1.5 pt-0.5">
                    <CalendarCheck2 className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                    <span>Valid till {user.subscription_end_date}</span>
                  </div>
                )}

                {fPlain && isProPlan ? (
                  <Link
                    href="/ui/settings"
                    className="block w-full text-center py-1.5 px-2.5 rounded-lg bg-white hover:bg-slate-50 border border-indigo-200 text-indigo-900 text-xs font-bold shadow-xs"
                  >
                    Manage plan
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => openUpgradeModal()}
                    className="w-full py-1.5 px-2.5 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-white text-[11px] font-extrabold shadow-xs cursor-pointer"
                  >
                    ✨ Upgrade / Buy Plan
                  </button>
                )}
              </div>
            )}

            {user && (
              <div className="mt-4 p-3.5 rounded-xl bg-white border-2 border-blue-200/90 text-xs space-y-2 shadow-xs">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="font-extrabold text-slate-900 flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-[#2563EB]" />
                    <span>Google Calendar</span>
                  </span>
                  {user.google_calendar_connected && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold">
                      Synced
                    </span>
                  )}
                </div>

                {user.google_calendar_connected ? (
                  <div className="space-y-1.5">
                    <div className="text-[11px] text-emerald-700 font-semibold truncate">
                      ✓ Linked: {user.google_calendar_email || user.email}
                    </div>
                    <button
                      type="button"
                      onClick={handleDisconnectGcal}
                      className="w-full py-1.5 rounded-lg bg-slate-100 hover:bg-rose-50 hover:text-rose-700 text-slate-600 text-[11px] font-bold cursor-pointer transition"
                    >
                      Disconnect Calendar
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setGcalModalOpen(true)}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg bg-gradient-to-r from-[#2563EB] to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-[11px] font-extrabold shadow-xs transition cursor-pointer"
                  >
                    <Calendar className="w-3.5 h-3.5 text-amber-300" />
                    <span>Connect Google Calendar</span>
                  </button>
                )}
              </div>
            )}

            {platform !== "apk" && (
              <div className="mt-4 p-3.5 rounded-xl bg-gradient-to-br from-[#1E1B4B] via-[#312E81] to-[#1D4ED8] text-white space-y-2 shadow-md shadow-indigo-900/20">
                <div className="flex items-center gap-2 text-xs font-extrabold">
                  <Smartphone className="w-4 h-4 text-amber-300" />
                  <span>Pocket Mobile App</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                  <a
                    href={apkHref}
                    download
                    className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 text-[11px] font-extrabold shadow-xs"
                  >
                    <Download className="w-3 h-3" />
                    <span>Get APK</span>
                  </a>
                  <button
                    onClick={triggerPwaInstall}
                    className="px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[11px] font-bold cursor-pointer"
                  >
                    {canInstallPwa ? "Install PWA" : "Web App"}
                  </button>
                </div>
              </div>
            )}

            {user?.role === "admin" && (
              <div className="mt-4 pt-3 border-t border-indigo-100">
                <Link
                  href="/admin"
                  className="flex items-center justify-center gap-2 w-full px-3 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 text-xs font-extrabold shadow-xs transition"
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span>Admin ERP Center</span>
                </Link>
              </div>
            )}
          </div>

          <div className="p-4 border-t border-indigo-100 bg-gradient-to-r from-blue-50/70 to-violet-50/70">
            {user && (
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-slate-900 truncate">
                    {user.full_name}
                  </div>
                  <div className="text-[11px] text-indigo-700 font-medium truncate">
                    {user.email}
                  </div>
                </div>
                <button
                  onClick={() => logout("/login")}
                  className="p-2 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-600 hover:text-white transition cursor-pointer"
                  title="Sign Out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </aside>
      )}

      {/* Mobile App Header */}
      <header
        className={`md:hidden sticky top-0 z-30 px-4 py-2.5 flex items-center justify-between ${
          fCalm
            ? "bg-gradient-to-r from-blue-50 via-white to-indigo-50 border-b-2 border-slate-600 text-[#10233f]"
            : "bg-gradient-to-r from-[#1D4ED8] via-[#2563EB] to-[#6D28D9] text-white shadow-md shadow-blue-900/20"
        }`}
      >
        <Link href="/" className="flex items-center gap-2">
          <div className={fCalm ? "" : "bg-white rounded-xl p-1 shadow-xs"}>
            <BrandLogo size={26} showTagline={false} compact />
          </div>
          <div>
            <div
              className={`font-extrabold text-sm leading-tight ${
                fCalm ? "text-[#10233f]" : "text-white"
              }`}
            >
              AlertMinder
            </div>
            <div
              className={`text-[10px] font-semibold ${
                fCalm ? "text-[#4a5d7a]" : "text-amber-300 uppercase tracking-wider font-bold"
              }`}
            >
              Smart Alerts. Daily Tools.
            </div>
          </div>
        </Link>
        <div className="flex items-center gap-1.5">
          {fCommandSearch && (
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search everything"
              title="Search everything"
              className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl cursor-pointer transition ${
                fCalm
                  ? "bg-[#f4f8fd] border border-[#d5deea] text-[#10233f] hover:bg-blue-50"
                  : "bg-white/15 text-white hover:bg-white/25"
              }`}
            >
              <Search className="w-4 h-4" />
            </button>
          )}
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${
              fCalm
                ? "bg-[#f4f8fd] border border-[#d5deea] text-[#10233f]"
                : "bg-emerald-400/20 border border-emerald-300/50 text-emerald-100 text-[10px] font-bold"
            }`}
            title="Synced"
          >
            <span className="w-2 h-2 rounded-full bg-[#1b6e47]" />
            <span>Live</span>
          </span>
          {user?.role === "admin" && (
            <Link
              href="/admin"
              className="px-2.5 py-1 rounded-lg bg-[#1d5be0] text-white text-xs font-bold"
            >
              ERP
            </Link>
          )}
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-h-screen min-w-0">
        <main className="flex-1 p-3.5 sm:p-6 lg:p-8 pb-24 md:pb-8 max-w-6xl w-full mx-auto">
          {children}
        </main>
        <div className="pb-16 md:pb-0">
          <GlobalFooter
            developerName={security?.developer_credit_name}
            developerUrl={security?.developer_credit_url}
            dark={resolvedTheme === "dark"}
          />
        </div>
      </div>

      {/* 3-TAB MOBILE BOTTOM BAR */}
      <nav
        aria-label="Mobile navigation"
        className={`md:hidden fixed bottom-0 inset-x-0 z-40 grid grid-cols-3 gap-1.5 py-1.5 px-3 ${
          fCalm
            ? "bg-gradient-to-r from-blue-50/90 via-white to-violet-50/90 border-t-2 border-slate-600"
            : "bg-white/98 backdrop-blur-md border-t border-indigo-200/80 shadow-[0_-6px_24px_rgba(79,70,229,0.12)]"
        }`}
      >
        <Link
          href="/"
          prefetch
          onClick={() => {
            setMoreOpen(false);
            if (pathname !== "/") setPendingHref("/");
          }}
          className={`touch-manipulation flex flex-col items-center justify-center min-h-[44px] py-1.5 rounded-xl text-xs transition border-[1.5px] ${
            (pendingHref ? pendingHref === "/" : pathname === "/") && !moreOpen
              ? "bg-gradient-to-r from-[#2563EB] to-indigo-600 text-white border-blue-900 font-extrabold shadow-sm"
              : "text-blue-900 bg-blue-50/75 border-blue-300 font-bold"
          }`}
        >
          <LayoutDashboard className="w-4 h-4 mb-0.5" />
          <span>Today</span>
        </Link>

        <Link
          href="/alerts"
          prefetch
          onClick={() => {
            setMoreOpen(false);
            if (!pathname.startsWith("/alerts")) setPendingHref("/alerts");
          }}
          className={`touch-manipulation flex flex-col items-center justify-center min-h-[44px] py-1.5 rounded-xl text-xs transition border-[1.5px] ${
            (pendingHref ? pendingHref === "/alerts" : pathname.startsWith("/alerts")) && !moreOpen
              ? "bg-gradient-to-r from-amber-500 to-orange-600 text-white border-amber-900 font-extrabold shadow-sm"
              : "text-amber-950 bg-amber-50/80 border-amber-300 font-bold"
          }`}
        >
          <BellPlus className="w-4 h-4 mb-0.5" />
          <span>{fPlain ? "Alerts" : "Set Alert"}</span>
        </Link>

        <button
          type="button"
          onClick={() => setMoreOpen((v) => !v)}
          className={`flex flex-col items-center justify-center min-h-[44px] py-1.5 rounded-xl text-xs transition cursor-pointer border-[1.5px] ${
            moreOpen ||
            isMoreRoute ||
            isSettingsRoute ||
            pathname.startsWith("/records") ||
            pathname.startsWith("/calendar") ||
            pathname.startsWith("/money")
              ? "bg-gradient-to-r from-violet-600 to-fuchsia-600 text-white border-violet-900 font-extrabold shadow-sm"
              : "text-violet-950 bg-violet-50/80 border-violet-300 font-bold"
          }`}
        >
          <Grid className="w-4 h-4 mb-0.5" />
          <span>More</span>
        </button>
      </nav>

      {/* MOBILE "MORE" DRAWER */}
      {moreOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex flex-col justify-end"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="bg-white rounded-t-3xl p-5 pb-8 shadow-2xl border-t border-slate-200 space-y-3.5 animate-sheet-up max-h-[82vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <div className="text-sm font-extrabold text-slate-900">
                  More &amp; Menu
                </div>
                <div className="text-xs text-slate-500">
                  {user?.full_name} &bull;{" "}
                  {user?.subscription_end_date
                    ? `Valid till ${user.subscription_end_date}`
                    : "Synced Account"}
                </div>
              </div>
              <button
                onClick={() => setMoreOpen(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full bg-slate-100 text-slate-600"
                aria-label="Close menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <Link
              href="/records"
              onClick={() => setMoreOpen(false)}
              className="w-full flex items-center justify-between min-h-[44px] px-4 py-3 rounded-2xl bg-[#1d5be0] text-white text-sm font-bold"
            >
              <span className="flex items-center gap-2">
                <BookOpen className="w-4 h-4" />
                <span>Policies, Cards &amp; Bills</span>
              </span>
              <ChevronRight className="w-4 h-4" />
            </Link>

            {(fBillCalendar || fMoneyView) && (
              <div className="grid grid-cols-2 gap-2">
                {fBillCalendar && (
                  <Link
                    href="/calendar"
                    onClick={() => setMoreOpen(false)}
                    className="flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2.5 rounded-2xl bg-blue-50 border border-blue-200 text-blue-950 text-sm font-bold"
                  >
                    <Calendar className="w-4 h-4 text-[#2563EB]" />
                    <span>Calendar</span>
                  </Link>
                )}
                {fMoneyView && (
                  <Link
                    href="/money"
                    onClick={() => setMoreOpen(false)}
                    className="flex items-center justify-center gap-1.5 min-h-[44px] px-3 py-2.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-950 text-sm font-bold"
                  >
                    <Calculator className="w-4 h-4 text-emerald-700" />
                    <span>Money View</span>
                  </Link>
                )}
              </div>
            )}

            <Link
              href="/ui/settings"
              onClick={() => setMoreOpen(false)}
              className="w-full flex items-center justify-between min-h-[44px] px-4 py-3 rounded-2xl bg-[#f4f8fd] border border-[#d5deea] text-[#10233f] text-sm font-bold"
            >
              <span className="flex items-center gap-2">
                <Settings className="w-4 h-4 text-[#1d5be0]" />
                <span>Settings &amp; Help</span>
              </span>
              <ChevronRight className="w-4 h-4 text-[#4a5d7a]" />
            </Link>

            <div className="rounded-2xl border border-[#d5deea] bg-[#f4f8fd] overflow-hidden">
              <button
                type="button"
                onClick={() => setMobileToolsOpen((v) => !v)}
                className="w-full min-h-[44px] px-4 py-3 flex items-center justify-between text-sm font-bold text-[#10233f]"
              >
                <span className="flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-[#1d5be0]" />
                  <span>7 Daily Utility Tools</span>
                </span>
                {mobileToolsOpen ? (
                  <ChevronDown className="w-4 h-4 text-[#1d5be0]" />
                ) : (
                  <ChevronRight className="w-4 h-4 text-[#4a5d7a]" />
                )}
              </button>

              {mobileToolsOpen && (
                <div className="px-3 pb-3 space-y-1.5">
                  {DAILY_TOOLS_SUBMENU.map((tool) => {
                    const Icon = tool.icon;
                    const active = isMoreRoute && activeToolQuery === tool.id;
                    return (
                      <button
                        key={tool.id}
                        type="button"
                        onClick={() => {
                          setMoreOpen(false);
                          router.push(`/tools?tool=${tool.id}`);
                        }}
                        className={`w-full flex items-center gap-2.5 min-h-[44px] px-3 py-2.5 rounded-xl text-sm font-semibold transition ${
                          active
                            ? "bg-[#1d5be0] text-white"
                            : "bg-white text-[#10233f] border border-[#d5deea]"
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{tool.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1 text-sm">
              <Link
                href="/legal"
                onClick={() => setMoreOpen(false)}
                className="flex items-center justify-center gap-1.5 min-h-[44px] py-2.5 px-3 rounded-xl bg-slate-100 text-[#10233f] font-semibold"
              >
                <ShieldCheck className="w-4 h-4 text-[#1d5be0]" />
                <span>Legal &amp; Info</span>
              </Link>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  logout("/login");
                }}
                className="flex items-center justify-center gap-1.5 min-h-[44px] py-2.5 px-3 rounded-xl bg-rose-50 text-[#b3261e] font-semibold border border-rose-200"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {fCommandSearch && (
        <CommandSearchModal
          open={searchOpen}
          onClose={() => setSearchOpen(false)}
        />
      )}

      {gcalModalOpen && (
        <GoogleCalendarConnectModal
          registeredEmail={user?.email}
          returnTo={pathname || "/"}
          onClose={() => setGcalModalOpen(false)}
          onConnected={async (linkedEmail) => {
            await refreshSession();
            notify(
              `Google Calendar connected with ${linkedEmail}! All new reminders & alerts will auto-sync.`
            );
          }}
          onNotify={notify}
        />
      )}
    </div>
  );
}
