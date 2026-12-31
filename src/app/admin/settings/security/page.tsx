"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Lock, Save, ShieldCheck } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import type { SecuritySettings } from "@/lib/types";

export default function AdminSecuritySettingsPage() {
  const { notify, refreshSession } = useAuth();
  const [cfg, setCfg] = useState<SecuritySettings | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/admin/settings", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d.security) setCfg(d.security);
      });
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cfg) return;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ section: "security", settings: cfg }),
      });
      if (res.ok) {
        await refreshSession();
        notify("Security, Anti-Copy & Footer Ownership settings updated!");
      }
    } finally {
      setSaving(false);
    }
  };

  if (!cfg) {
    return (
      <div className="p-10 text-center text-xs text-slate-500">
        Loading Security Configuration...
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-up">
      <div>
        <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-900 text-xs font-bold">
          Settings &rarr; Security, Anti-Copy &amp; Ownership
        </span>
        <h1 className="text-2xl font-extrabold text-slate-900 mt-2">
          Application Hardening, Code Protection &amp; Branding
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Control client-side anti-copy guards, session security, and global developer copyright attribution.
        </p>
      </div>

      {/* Active Server Hardening Status */}
      <div className="premium-card rounded-2xl p-6 space-y-3 text-xs">
        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-600" />
          <span>Active Multi-Layer Security Protections</span>
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {[
            "Production Source Maps Disabled (No Code Leak)",
            "Content-Security-Policy (CSP) & HSTS Active",
            "X-Frame-Options: DENY (Clickjacking Blocked)",
            "AES-256-GCM Encrypted SMTP & Temp Secrets",
            "HttpOnly HMAC-SHA256 Session Cookies",
            "Supabase PostgreSQL Row Level Security (RLS)",
          ].map((item) => (
            <div
              key={item}
              className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 text-emerald-900 font-semibold flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{item}</span>
            </div>
          ))}
        </div>
      </div>

      <form onSubmit={handleSave} className="premium-card rounded-2xl p-6 space-y-5 text-xs">
        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <Lock className="w-4 h-4 text-[#2563EB]" />
          <span>Client Content Protection &amp; Developer Attribution</span>
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-2.5 cursor-pointer font-bold text-slate-800">
            <input
              type="checkbox"
              checked={cfg.anti_copy_protection}
              onChange={(e) =>
                setCfg({ ...cfg, anti_copy_protection: e.target.checked })
              }
              className="accent-[#2563EB]"
            />
            <span>Prevent UI Text &amp; Content Copying</span>
          </label>

          <label className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-2.5 cursor-pointer font-bold text-slate-800">
            <input
              type="checkbox"
              checked={cfg.disable_right_click}
              onChange={(e) =>
                setCfg({ ...cfg, disable_right_click: e.target.checked })
              }
              className="accent-[#2563EB]"
            />
            <span>Disable Right-Click Context Menu</span>
          </label>

          <label className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-2.5 cursor-pointer font-bold text-slate-800">
            <input
              type="checkbox"
              checked={cfg.block_devtools_shortcuts}
              onChange={(e) =>
                setCfg({ ...cfg, block_devtools_shortcuts: e.target.checked })
              }
              className="accent-[#2563EB]"
            />
            <span>Block Inspect / View-Source Shortcuts</span>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-slate-100">
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Session Validity (Days)
            </label>
            <input
              type="number"
              min={1}
              max={90}
              value={cfg.session_max_days}
              onChange={(e) =>
                setCfg({ ...cfg, session_max_days: Number(e.target.value) })
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Footer Developer Credit Name
            </label>
            <input
              value={cfg.developer_credit_name}
              onChange={(e) =>
                setCfg({ ...cfg, developer_credit_name: e.target.value })
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              Footer Developer Website URL
            </label>
            <input
              value={cfg.developer_credit_url}
              onChange={(e) =>
                setCfg({ ...cfg, developer_credit_url: e.target.value })
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <Link
            href="/legal"
            target="_blank"
            className="text-[#2563EB] font-bold hover:underline"
          >
            Preview Public Ownership &amp; Disclaimer Page (/legal) &rarr;
          </Link>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-bold cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? "Saving..." : "Save Security Settings"}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
