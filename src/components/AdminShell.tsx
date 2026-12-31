"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BarChart3,
  ChevronDown,
  ChevronRight,
  CreditCard,
  Crown,
  DownloadCloud,
  ExternalLink,
  FileBarChart2,
  FileText,
  Lock,
  LogOut,
  MailCheck,
  Menu,
  QrCode,
  Settings,
  ShieldAlert,
  Users,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { useAuth } from "@/components/AuthProvider";
import { GlobalFooter } from "@/components/GlobalFooter";

type AdminMenuGroupId = "users_plans" | "email_templates" | "app_security";

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, security, logout } = useAuth();
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  // All main accordion groups start MINIMIZED (collapsed) by default until clicked!
  const [openGroups, setOpenGroups] = useState<Record<AdminMenuGroupId, boolean>>({
    users_plans: false,
    email_templates: false,
    app_security: false,
  });

  if (pathname === "/admin/login") {
    return <>{children}</>;
  }

  const toggleGroup = (id: AdminMenuGroupId) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const groups: {
    id: AdminMenuGroupId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    activeGrad: string;
    iconColor: string;
    items: {
      href: string;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
    }[];
  }[] = [
    {
      id: "users_plans",
      label: "Users, Plans & Reports",
      icon: Users,
      activeGrad: "from-emerald-600 to-teal-600",
      iconColor: "text-emerald-300",
      items: [
        { href: "/admin/plans", label: "Plans & Free Limits", icon: Crown },
        {
          href: "/admin/subscriptions",
          label: "Packages & Load Monitor",
          icon: CreditCard,
        },
        { href: "/admin/users", label: "Users & Device Access", icon: Users },
        {
          href: "/admin/reports",
          label: "Activity, Lock & Renewal Hub",
          icon: FileBarChart2,
        },
      ],
    },
    {
      id: "email_templates",
      label: "Email & Templates",
      icon: MailCheck,
      activeGrad: "from-amber-500 to-orange-500",
      iconColor: "text-amber-300",
      items: [
        {
          href: "/admin/settings/email",
          label: "SMTP & Email Server",
          icon: MailCheck,
        },
        {
          href: "/admin/settings/email-templates",
          label: "Email Templates Studio",
          icon: FileText,
        },
      ],
    },
    {
      id: "app_security",
      label: "App Files, QR & Security",
      icon: Settings,
      activeGrad: "from-violet-600 to-fuchsia-600",
      iconColor: "text-fuchsia-300",
      items: [
        {
          href: "/admin/settings/qr-access",
          label: "QR Code APK System",
          icon: QrCode,
        },
        {
          href: "/admin/settings/app-downloads",
          label: "APK + PWA Downloads",
          icon: DownloadCloud,
        },
        { href: "/admin/logs", label: "Usage & Error Logs", icon: Activity },
        {
          href: "/admin/settings/security",
          label: "Security & Anti-Copy",
          icon: Lock,
        },
      ],
    },
  ];

  const renderSidebarLinks = (closeOnClick = false) => (
    <nav className="mt-4 space-y-2 text-xs sm:text-sm">
      {/* Main Menu 1: Executive Dashboard */}
      <Link
        href="/admin"
        onClick={() => closeOnClick && setMobileDrawerOpen(false)}
        className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl font-extrabold transition border ${
          pathname === "/admin"
            ? "bg-gradient-to-r from-blue-500 to-indigo-500 text-white border-blue-400 shadow-md"
            : "bg-white/5 text-indigo-100 border-white/10 hover:bg-white/10 hover:text-white"
        }`}
      >
        <span className="flex items-center gap-2.5">
          <BarChart3
            className={`w-4 h-4 shrink-0 ${
              pathname === "/admin" ? "text-amber-300" : "text-sky-300"
            }`}
          />
          <span>Executive Dashboard</span>
        </span>
        {pathname === "/admin" && <ChevronRight className="w-3.5 h-3.5" />}
      </Link>

      {/* Main Menus 2, 3, 4: Collapsible Accordion Groups (Minimized by default) */}
      {groups.map((grp) => {
        const GroupIcon = grp.icon;
        const isGroupActive = grp.items.some((sub) =>
          pathname.startsWith(sub.href)
        );
        const isOpen = openGroups[grp.id];

        return (
          <div key={grp.id} className="space-y-1">
            <button
              type="button"
              onClick={() => toggleGroup(grp.id)}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl font-extrabold transition border cursor-pointer ${
                isGroupActive
                  ? `bg-gradient-to-r ${grp.activeGrad} text-white border-white/30 shadow-md`
                  : "bg-white/5 text-indigo-100 border-white/10 hover:bg-white/10 hover:text-white"
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <GroupIcon
                  className={`w-4 h-4 shrink-0 ${
                    isGroupActive ? "text-white" : grp.iconColor
                  }`}
                />
                <span className="truncate">{grp.label}</span>
              </span>
              {isOpen ? (
                <ChevronDown className="w-4 h-4 shrink-0" />
              ) : (
                <ChevronRight className="w-4 h-4 shrink-0 opacity-80" />
              )}
            </button>

            {isOpen && (
              <div className="ml-3 pl-2.5 border-l-2 border-indigo-500/50 space-y-1 py-1 animate-fade-up">
                {grp.items.map((sub) => {
                  const SubIcon = sub.icon;
                  const subActive = pathname === sub.href;
                  return (
                    <Link
                      key={sub.href}
                      href={sub.href}
                      onClick={() => closeOnClick && setMobileDrawerOpen(false)}
                      className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold transition ${
                        subActive
                          ? "bg-amber-400 text-slate-950 font-extrabold shadow-xs"
                          : "text-indigo-200 hover:bg-white/10 hover:text-white"
                      }`}
                    >
                      <SubIcon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{sub.label}</span>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* MOBILE TOP ADMIN ERP BAR */}
      <header className="lg:hidden sticky top-0 z-40 bg-gradient-to-r from-[#0F172A] via-[#1E1B4B] to-[#1D4ED8] text-white border-b border-indigo-500/30 px-4 py-3 flex items-center justify-between shadow-md">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            className="p-2 rounded-xl bg-white/10 border border-white/20 text-white"
            aria-label="Open Admin Menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <BrandLogo size={30} compact />
          <div>
            <div className="font-extrabold text-sm leading-tight">
              AlertMinder
            </div>
            <div className="text-[10px] text-amber-300 font-extrabold uppercase tracking-wide">
              Admin ERP Mobile
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <Link
            href="/admin/reports"
            className="px-2.5 py-1.5 rounded-lg bg-gradient-to-r from-amber-400 to-orange-400 text-slate-950 text-[10px] font-extrabold shadow-xs"
          >
            Renewals
          </Link>
          <button
            type="button"
            onClick={() => logout("/admin/login")}
            className="p-2 rounded-lg bg-rose-500/20 text-rose-200 border border-rose-400/30"
            aria-label="Sign Out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* MOBILE SLIDE-OVER ADMIN ERP DRAWER */}
      {mobileDrawerOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex"
          onClick={() => setMobileDrawerOpen(false)}
        >
          <div
            className="w-72 max-w-[85vw] bg-gradient-to-b from-[#0F172A] via-[#1E1B4B] to-[#172554] text-indigo-100 h-full p-5 overflow-y-auto flex flex-col justify-between border-r border-indigo-500/30"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-indigo-800/80">
                <span className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
                  Admin ERP Menu
                </span>
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  className="p-1.5 rounded-lg bg-white/10 text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {renderSidebarLinks(true)}
            </div>

            <div className="pt-4 mt-4 border-t border-indigo-800/80 space-y-2">
              <Link
                href="/"
                onClick={() => setMobileDrawerOpen(false)}
                className="flex items-center justify-center gap-1.5 w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white text-xs font-extrabold"
              >
                <span>Open User Panel</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* DESKTOP COLORFUL ENTERPRISE ADMIN ERP SIDEBAR (4 COLLAPSIBLE MAIN MENUS) */}
      <aside className="hidden lg:flex lg:w-72 bg-gradient-to-b from-[#0F172A] via-[#1E1B4B] to-[#172554] text-indigo-100 flex-col justify-between shrink-0 lg:sticky lg:top-0 lg:h-screen border-r border-indigo-500/30 overflow-y-auto shadow-xl">
        <div className="p-5">
          <div className="flex items-center gap-2.5 pb-4 border-b border-indigo-800/80">
            <BrandLogo size={36} compact />
            <div>
              <div className="font-extrabold text-white text-base leading-tight">
                AlertMinder
              </div>
              <div className="text-[11px] text-amber-300 font-extrabold tracking-wide uppercase">
                Admin ERP Control
              </div>
            </div>
          </div>
          {renderSidebarLinks(false)}
        </div>

        <div className="p-4 border-t border-indigo-800/80 bg-indigo-950/60 space-y-3">
          <Link
            href="/"
            className="flex items-center justify-center gap-1.5 w-full py-2 px-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-white text-xs font-extrabold transition shadow-xs"
          >
            <span>Open User Web Panel</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>

          <div className="flex items-center justify-between">
            <div className="min-w-0">
              <div className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>{user?.full_name || "Administrator"}</span>
              </div>
              <div className="text-[11px] text-indigo-300 truncate">
                {user?.email}
              </div>
            </div>
            <button
              onClick={() => logout("/admin/login")}
              className="p-2 rounded-lg bg-rose-500/20 text-rose-300 hover:bg-rose-500 hover:text-white cursor-pointer transition"
              title="Sign Out Admin"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Admin Workspace */}
      <div className="flex-1 flex flex-col min-h-screen min-w-0">
        <main className="flex-1 p-3.5 sm:p-6 lg:p-8 pb-24 lg:pb-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
        <div className="pb-16 lg:pb-0">
          <GlobalFooter
            developerName={security?.developer_credit_name}
            developerUrl={security?.developer_credit_url}
          />
        </div>
      </div>

      {/* MOBILE QUICK-OPEN ADMIN BOTTOM BAR */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-slate-950 border-t border-indigo-800 grid grid-cols-4 py-1.5 px-2 text-slate-400">
        <Link
          href="/admin"
          className={`flex flex-col items-center py-1 rounded-lg text-[10px] font-bold ${
            pathname === "/admin" ? "text-amber-400" : ""
          }`}
        >
          <BarChart3 className="w-4 h-4 mb-0.5" />
          <span>Home</span>
        </Link>
        <Link
          href="/admin/reports"
          className={`flex flex-col items-center py-1 rounded-lg text-[10px] font-bold ${
            pathname.startsWith("/admin/reports") ? "text-amber-400" : ""
          }`}
        >
          <FileBarChart2 className="w-4 h-4 mb-0.5" />
          <span>Renewals</span>
        </Link>
        <Link
          href="/admin/plans"
          className={`flex flex-col items-center py-1 rounded-lg text-[10px] font-bold ${
            pathname.startsWith("/admin/plans") ? "text-amber-400" : ""
          }`}
        >
          <Crown className="w-4 h-4 mb-0.5" />
          <span>Plans</span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileDrawerOpen(true)}
          className="flex flex-col items-center py-1 rounded-lg text-[10px] font-bold"
        >
          <Menu className="w-4 h-4 mb-0.5" />
          <span>Menu</span>
        </button>
      </nav>
    </div>
  );
}
