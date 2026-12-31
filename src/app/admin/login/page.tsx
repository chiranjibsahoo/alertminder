"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { useAuth } from "@/components/AuthProvider";
import { GlobalFooter } from "@/components/GlobalFooter";

export default function AdminLoginPage() {
  const router = useRouter();
  const { refreshSession, notify, isLocalEngine, security } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleAdminSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          portal: "admin",
          platform: "desktop",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Administrator login failed.");
        setLoading(false);
        return;
      }
      await refreshSession();
      notify("Administrator Control Center unlocked.");
      router.push("/admin");
      router.refresh();
    } catch {
      setErrorMsg("Network error.");
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#0F172A] via-[#1E1B4B] to-[#172554] text-white flex flex-col justify-between">
      <div className="flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-slate-900/90 backdrop-blur-md border border-indigo-500/40 rounded-3xl p-7 sm:p-8 shadow-2xl shadow-indigo-950/60 animate-fade-up">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-2.5">
              <BrandLogo size={38} compact />
              <div>
                <div className="font-extrabold text-lg text-white leading-tight">
                  AlertMinder
                </div>
                <div className="text-[11px] text-amber-400 font-bold uppercase tracking-wider">
                  Administrator Portal
                </div>
              </div>
            </div>
            <Link
              href="/login"
              className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>User Login</span>
            </Link>
          </div>

          <div className="mb-5 p-3 rounded-xl bg-slate-800/80 border border-slate-700/80 flex items-center gap-2.5 text-xs text-slate-300">
            <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              Restricted Control Panel — Authorized Administrators Only
            </span>
          </div>

          {errorMsg && (
            <div className="mb-4 p-3 rounded-xl bg-rose-950/90 border border-rose-800 text-rose-200 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleAdminSignIn} className="space-y-4 text-sm">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Admin Login ID / Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
                <input
                  type="text"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="admin"
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Admin Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  placeholder="Enter Admin Password"
                  className="w-full pl-10 pr-11 py-3 rounded-xl bg-slate-950 border-2 border-slate-600 text-white focus:outline-none focus:border-blue-400"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-2.5 p-1.5 rounded-lg text-slate-400 hover:text-amber-300 cursor-pointer"
                  aria-label={showPassword ? "Hide Password" : "Show Password"}
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-[#2563EB] to-indigo-600 hover:from-blue-600 hover:to-indigo-500 text-white font-bold shadow-lg shadow-blue-600/30 cursor-pointer disabled:opacity-60"
            >
              {loading ? "Authenticating Admin..." : "Unlock Admin Control Center"}
            </button>
          </form>

          {isLocalEngine && (
            <div className="mt-5 pt-4 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
              <span>Local Admin Credentials:</span>
              <button
                type="button"
                onClick={() => {
                  setEmail("admin");
                  setPassword("123");
                }}
                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-400 font-bold cursor-pointer"
              >
                Fill Admin (admin / 123)
              </button>
            </div>
          )}
        </div>
      </div>

      <GlobalFooter
        developerName={security?.developer_credit_name}
        developerUrl={security?.developer_credit_url}
        dark
      />
    </div>
  );
}
