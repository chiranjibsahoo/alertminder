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
  MonitorSmartphone,
  Shield,
  Sparkles,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { detectClientPlatform, useAuth } from "@/components/AuthProvider";
import { GlobalFooter } from "@/components/GlobalFooter";

function UserLoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { refreshSession, notify, security } = useAuth();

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
      setErrorMsg(
        "Unable to reach server. Please ensure AlertMinder server is running and try again."
      );
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between">
      <div className="flex-1 flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 rounded-3xl overflow-hidden shadow-2xl border-2 border-indigo-200/90 bg-white animate-fade-up">
          {/* Left Vibrant Multi-Color Hero Showcase */}
          <div className="lg:col-span-5 bg-gradient-to-br from-[#1D4ED8] via-[#4F46E5] to-[#7C3AED] p-7 sm:p-8 text-white flex flex-col justify-between relative overflow-hidden">
            <div className="relative z-10">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 backdrop-blur-xs text-xs font-semibold mb-6">
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>Synced Web + Mobile APK</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-snug">
                Never Miss a Bill, Renewal, or Meeting.
              </h1>
              <p className="text-blue-100 text-xs sm:text-sm mt-3 leading-relaxed">
                Sign in with your single synced AlertMinder ID across Desktop
                Web, PWA, and Android Mobile App.
              </p>
            </div>

            <div className="relative z-10 mt-8 space-y-3 text-xs text-blue-100">
              <div className="flex items-center gap-2.5 bg-white/10 rounded-xl p-3 border border-white/15">
                <MonitorSmartphone className="w-5 h-5 text-amber-300 shrink-0" />
                <span>
                  100% Real-Time Cloud Sync between Desktop &amp; Mobile APK
                </span>
              </div>
              <div className="text-[11px] text-blue-200/90">
                Accounts are provisioned by your Administrator with email
                verification.
              </div>
            </div>
          </div>

          {/* Right Login Form */}
          <div className="lg:col-span-7 p-6 sm:p-9 flex flex-col justify-center bg-white">
            <div className="flex items-center justify-between mb-6 pb-4 border-b border-slate-200">
              <BrandLogo size={40} />
              <Link
                href="/admin/login"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 text-xs font-bold transition"
              >
                <Shield className="w-3.5 h-3.5 text-[#2563EB]" />
                <span>Admin Login</span>
              </Link>
            </div>

            <h2 className="text-xl font-extrabold text-slate-900">
              User Portal &amp; App Sign In
            </h2>
            <p className="text-xs text-slate-600 mt-1 mb-5">
              Enter your registered Login ID and Password below.
            </p>

            {verified && (
              <div className="mb-4 p-3.5 rounded-xl bg-emerald-50 border-2 border-emerald-300 text-emerald-900 text-xs flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <strong>Email Verified Successfully!</strong> Your Login ID
                  &amp; Password have been activated and sent to your email. You
                  may sign in below.
                </div>
              </div>
            )}

            {(verifyError || blockedMsg || errorMsg) && (
              <div className="mb-4 p-3.5 rounded-xl bg-rose-50 border-2 border-rose-300 text-rose-900 text-xs font-semibold flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div>{errorMsg || blockedMsg || verifyError}</div>
              </div>
            )}

            <form
              onSubmit={handleSubmit}
              className="space-y-4 text-sm p-4 sm:p-5 rounded-2xl bg-slate-50/80 border-2 border-slate-200"
            >
              <div>
                <label className="block text-xs font-extrabold text-slate-800 mb-1.5">
                  Login ID / Registered Email *
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-3.5" />
                  <input
                    type="text"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    autoComplete="username"
                    placeholder="Enter your Login ID or Email"
                    className="w-full pl-10 pr-3.5 py-3 rounded-xl border-2 border-slate-400 bg-white text-slate-900 font-semibold placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-4 focus:ring-blue-500/20 text-sm transition"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-800 mb-1.5">
                  Password *
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-3.5" />
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    autoComplete="current-password"
                    placeholder="Enter your Password"
                    className="w-full pl-10 pr-11 py-3 rounded-xl border-2 border-slate-400 bg-white text-slate-900 font-semibold placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-4 focus:ring-blue-500/20 text-sm transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-2.5 p-1.5 rounded-lg text-slate-500 hover:text-[#2563EB] hover:bg-blue-50 cursor-pointer transition"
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
                className="w-full py-3.5 rounded-xl bg-gradient-to-r from-[#2563EB] to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white font-extrabold text-sm shadow-lg shadow-blue-600/25 transition cursor-pointer disabled:opacity-60"
              >
                {submitting
                  ? "Verifying Access..."
                  : "Sign In to Synced Workspace"}
              </button>
            </form>
          </div>
        </div>
      </div>

      <GlobalFooter
        developerName={security?.developer_credit_name}
        developerUrl={security?.developer_credit_url}
      />
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
          Loading Secure Login...
        </div>
      }
    >
      <UserLoginContent />
    </Suspense>
  );
}
