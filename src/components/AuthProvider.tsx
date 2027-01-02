"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import type {
  AppDownloadSettings,
  DevicePlatform,
  SecuritySettings,
  UserProfile,
  UserQuotaStatus,
} from "@/lib/types";
import { SecurityGuard } from "@/components/SecurityGuard";
import { PlanLockOverlay } from "@/components/PlanLockOverlay";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface AuthContextValue {
  user: UserProfile | null;
  quota: UserQuotaStatus | null;
  loading: boolean;
  platform: DevicePlatform;
  isLocalEngine: boolean;
  security: SecuritySettings | null;
  downloads: AppDownloadSettings | null;
  canInstallPwa: boolean;
  triggerPwaInstall: () => Promise<void>;
  refreshSession: () => Promise<void>;
  openUpgradeModal: (reason?: string) => void;
  logout: (redirectTo?: string) => Promise<void>;
  notify: (msg: string, type?: "success" | "error" | "info") => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function detectClientPlatform(): DevicePlatform {
  if (typeof window === "undefined") return "desktop";
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes("alertminderapk") || ua.includes("; wv)")) {
    return "apk";
  }
  if (/android|iphone|ipad|ipod|mobile/.test(ua) || window.innerWidth < 768) {
    return "mobile";
  }
  return "desktop";
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  const [user, setUser] = useState<UserProfile | null>(null);
  const [quota, setQuota] = useState<UserQuotaStatus | null>(null);
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [upgradeModalReason, setUpgradeModalReason] = useState<string | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [platform, setPlatform] = useState<DevicePlatform>(() =>
    detectClientPlatform()
  );
  const [isLocalEngine, setIsLocalEngine] = useState(false);
  const [security, setSecurity] = useState<SecuritySettings | null>(null);
  const [downloads, setDownloads] = useState<AppDownloadSettings | null>(null);
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [toast, setToast] = useState<{
    msg: string;
    type: "success" | "error" | "info";
  } | null>(null);
  // UI-V2 START
  const lastAuthSyncRef = useRef<{ time: number; hadUser: boolean }>({
    time: 0,
    hadUser: false,
  });
  // UI-V2 END

  const notify = useCallback(
    (msg: string, type: "success" | "error" | "info" = "success") => {
      setToast({ msg, type });
      setTimeout(() => {
        setToast((curr) => (curr?.msg === msg ? null : curr));
      }, 3400);
    },
    []
  );

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  const triggerPwaInstall = useCallback(async () => {
    if (!deferredPrompt) {
      notify(
        "Use your browser menu -> 'Add to Home Screen' or 'Install App' to install AlertMinder PWA.",
        "info"
      );
      return;
    }
    await deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    setDeferredPrompt(null);
  }, [deferredPrompt, notify]);

  const refreshSession = useCallback(async () => {
    try {
      const detected = detectClientPlatform();
      const res = await fetch("/api/auth/me", {
        headers: { "x-client-platform": detected },
        cache: "no-store",
      });
      const data = await res.json();
      setPlatform(detected);
      setIsLocalEngine(Boolean(data.isLocalEngine));
      if (data.security) setSecurity(data.security);
      if (data.downloads) setDownloads(data.downloads);

      if (res.ok && data.authenticated && data.user) {
        setUser(data.user);
        setQuota(data.quota || null);
      } else {
        setUser(null);
        setQuota(null);
        if (
          data.blockedReason &&
          pathname !== "/login" &&
          pathname !== "/admin/login" &&
          pathname !== "/legal"
        ) {
          notify(data.blockedReason, "error");
          router.push("/login?blocked=" + encodeURIComponent(data.blockedReason));
        }
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [notify, pathname, router]);

  useEffect(() => {
    // UI-V2 START
    // Avoid redundant /api/auth/me Supabase round-trips on every sidebar/tab click when session was verified < 60s ago
    const isAuthRoute =
      pathname === "/login" ||
      pathname === "/admin/login" ||
      pathname.startsWith("/auth");
    if (
      !isAuthRoute &&
      lastAuthSyncRef.current.hadUser &&
      Date.now() - lastAuthSyncRef.current.time < 60_000
    ) {
      return;
    }
    // UI-V2 END
    let active = true;
    const detected = detectClientPlatform();
    fetch("/api/auth/me", {
      headers: { "x-client-platform": detected },
      cache: "no-store",
    })
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (!active) return;
        setPlatform(detected);
        setIsLocalEngine(Boolean(data.isLocalEngine));
        if (data.security) setSecurity(data.security);
        if (data.downloads) setDownloads(data.downloads);
        if (ok && data.authenticated && data.user) {
          setUser(data.user);
          setQuota(data.quota || null);
          // UI-V2 START
          lastAuthSyncRef.current = { time: Date.now(), hadUser: true };
          // UI-V2 END
        } else {
          setUser(null);
          setQuota(null);
          // UI-V2 START
          lastAuthSyncRef.current = { time: 0, hadUser: false };
          // UI-V2 END
          if (
            data.blockedReason &&
            pathname !== "/login" &&
            pathname !== "/admin/login" &&
            pathname !== "/legal"
          ) {
            notify(data.blockedReason, "error");
            router.push(
              "/login?blocked=" + encodeURIComponent(data.blockedReason)
            );
          }
        }
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [notify, pathname, router]);

  const logout = useCallback(
    async (redirectTo?: string) => {
      await fetch("/api/auth/logout", { method: "POST" });
      setUser(null);
      const dest =
        redirectTo ||
        (pathname.startsWith("/admin") ? "/admin/login" : "/login");
      router.push(dest);
      router.refresh();
    },
    [pathname, router]
  );

  const openUpgradeModal = useCallback((reason?: string) => {
    setUpgradeModalReason(reason || null);
    setUpgradeModalOpen(true);
  }, []);

  const isUserAppSurface =
    Boolean(user) &&
    user?.role !== "admin" &&
    !pathname.startsWith("/admin") &&
    pathname !== "/login" &&
    pathname !== "/legal";

  const showPlanOverlay =
    isUserAppSurface &&
    Boolean(quota) &&
    (Boolean(quota?.is_hard_locked) || upgradeModalOpen);

  return (
    <AuthContext.Provider
      value={{
        user,
        quota,
        loading,
        platform,
        isLocalEngine,
        security,
        downloads,
        canInstallPwa: Boolean(deferredPrompt),
        triggerPwaInstall,
        refreshSession,
        openUpgradeModal,
        logout,
        notify,
      }}
    >
      <SecurityGuard settings={security} />
      {children}
      {showPlanOverlay && quota && (
        <PlanLockOverlay
          user={user}
          quota={quota}
          hardLocked={Boolean(quota.is_hard_locked)}
          reason={upgradeModalReason}
          onClose={() => {
            setUpgradeModalOpen(false);
            setUpgradeModalReason(null);
          }}
          onLogout={() => logout("/login")}
          onRefresh={refreshSession}
          onNotify={notify}
        />
      )}
      {toast && (
        <div
          className={`fixed bottom-20 md:bottom-6 right-4 md:right-6 z-50 max-w-sm px-4 py-3 rounded-xl shadow-xl border text-xs font-semibold flex items-center gap-2.5 animate-fade-up ${
            toast.type === "error"
              ? "bg-rose-950 text-white border-rose-700"
              : toast.type === "info"
              ? "bg-slate-900 text-white border-blue-500"
              : "bg-slate-900 text-white border-emerald-500"
          }`}
        >
          <span
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
              toast.type === "error"
                ? "bg-rose-400"
                : toast.type === "info"
                ? "bg-blue-400"
                : "bg-emerald-400"
            }`}
          />
          <span>{toast.msg}</span>
        </div>
      )}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
