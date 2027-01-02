"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { detectClientPlatform, useAuth } from "@/components/AuthProvider";

function UserLoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { refreshSession, notify } = useAuth();

  const verified = searchParams.get("verified") === "1";
  const verifiedEmail = searchParams.get("email") || "";
  const verifyError = searchParams.get("verify_error");
  const blockedMsg = searchParams.get("blocked");

  const [email, setEmail] = useState(verifiedEmail);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);

    try {
      const platform = detectClientPlatform();
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-client-platform": platform,
        },
        credentials: "same-origin",
        body: JSON.stringify({
          email: email.trim(),
          password,
          portal: "user",
          platform,
        }),
      });

      let data: { error?: string; user?: { full_name?: string; role?: string } } =
        {};
      try {
        data = await res.json();
      } catch {
        setErrorMsg("Server returned an unexpected response. Please retry.");
        setSubmitting(false);
        return;
      }

      if (!res.ok || !data.user) {
        setErrorMsg(data.error || "Invalid Login ID or Password.");
        setSubmitting(false);
        return;
      }

      try {
        await refreshSession();
      } catch {
        // Session cookie is already set; proceed cleanly
      }
      notify(`Welcome back, ${data.user.full_name || "Member"}!`);
      router.push(data.user.role === "admin" ? "/admin" : "/");
      router.refresh();
    } catch {
      setErrorMsg("Unable to reach server. Please try again.");
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] flex items-center justify-center p-4 bg-slate-50">
      <div className="w-full max-w-sm rounded-2xl bg-white border-2 border-slate-300 shadow-lg p-6">
        <div className="flex flex-col items-center text-center mb-5">
          <BrandLogo size={38} compact showTagline={false} />
          <h1 className="mt-2.5 text-lg font-extrabold text-slate-900 tracking-tight">
            AlertMinder
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">Sign in to your account</p>
        </div>

        {verified && (
          <div className="mb-3.5 p-2.5 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>Email verified. You can sign in below.</span>
          </div>
        )}

        {(verifyError || blockedMsg || errorMsg) && (
          <div className="mb-3.5 p-2.5 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 text-xs font-semibold flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{errorMsg || blockedMsg || verifyError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5 text-sm">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Login ID / Email
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="username"
                placeholder="Enter email or login ID"
                className="w-full pl-9 pr-3 py-2.5 rounded-xl border-2 border-slate-300 bg-white text-slate-900 font-medium placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/20 text-sm transition"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
                placeholder="Enter password"
                className="w-full pl-9 pr-10 py-2.5 rounded-xl border-2 border-slate-300 bg-white text-slate-900 font-medium placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/20 text-sm transition"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-[#2563EB] cursor-pointer transition"
                title={showPassword ? "Hide Password" : "Show Password"}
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
            disabled={submitting}
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#2563EB] to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-bold text-sm shadow-sm transition cursor-pointer disabled:opacity-60"
          >
            {submitting ? "Signing in..." : "Sign In"}
          </button>
        </form>

        <div className="mt-4 pt-3.5 border-t border-slate-200 text-center">
          <Link
            href="/admin/login"
            className="text-xs font-semibold text-slate-500 hover:text-[#2563EB] transition"
          >
            Admin Login
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[100dvh] flex items-center justify-center text-sm text-slate-500 bg-slate-50">
          Loading...
        </div>
      }
    >
      <UserLoginContent />
    </Suspense>
  );
}
