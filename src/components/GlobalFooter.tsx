"use client";

import React from "react";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";

interface GlobalFooterProps {
  developerName?: string;
  developerUrl?: string;
  dark?: boolean;
}

export function GlobalFooter({
  developerName = process.env.NEXT_PUBLIC_DEVELOPER_NAME || "E-Creation IT Solution",
  developerUrl = process.env.NEXT_PUBLIC_DEVELOPER_URL || "https://ecreationitsolution.com",
  dark = false,
}: GlobalFooterProps) {
  const year = 2026;

  return (
    <footer
      className={`mt-10 border-t py-5 px-4 text-xs ${
        dark
          ? "border-slate-800 bg-slate-950/60 text-slate-400"
          : "border-slate-200/80 bg-white/70 backdrop-blur-xs text-slate-500"
      }`}
    >
      <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2.5 text-center sm:text-left">
        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-2 gap-y-1">
          <span className="font-semibold text-slate-700 dark:text-slate-300">
            &copy; {year} AlertMinder.
          </span>
          <span>All Rights Reserved.</span>
          <span className="hidden sm:inline">&bull;</span>
          <Link
            href="/legal"
            className="inline-flex items-center gap-1 text-[#2563EB] hover:underline font-medium"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Ownership, Security &amp; Legal Disclaimer</span>
          </Link>
        </div>

        <div className="font-medium">
          Developed by{" "}
          <a
            href={developerUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-bold text-[#2563EB] hover:text-blue-700 hover:underline"
          >
            {developerName}
          </a>
        </div>
      </div>
    </footer>
  );
}
