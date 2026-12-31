import React from "react";
import Link from "next/link";
import { ArrowLeft, Lock, Scale, ShieldCheck } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { GlobalFooter } from "@/components/GlobalFooter";

export default function LegalDisclaimerPage() {
  const devName =
    process.env.NEXT_PUBLIC_DEVELOPER_NAME || "E-Creation IT Solution";
  const devUrl =
    process.env.NEXT_PUBLIC_DEVELOPER_URL || "https://ecreationitsolution.com";

  return (
    <div className="min-h-screen flex flex-col justify-between">
      <div className="max-w-4xl mx-auto w-full p-5 sm:p-8 space-y-6 animate-fade-up">
        <div className="flex items-center justify-between">
          <BrandLogo />
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to App</span>
          </Link>
        </div>

        <div className="premium-card rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="border-b border-slate-100 pb-4">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 text-[#2563EB] text-xs font-bold">
              <ShieldCheck className="w-3.5 h-3.5" />
              Original Proprietary Product Notice
            </span>
            <h1 className="text-2xl font-bold text-slate-900 mt-2">
              Intellectual Property, Security &amp; Usage Disclaimer
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Last Updated: 2026 &bull; Engineered &amp; Maintained by{" "}
              <a
                href={devUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#2563EB] font-semibold hover:underline"
              >
                {devName}
              </a>
            </p>
          </div>

          <section className="space-y-2 text-sm text-slate-700 leading-relaxed">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Scale className="w-4 h-4 text-[#2563EB]" />
              1. 100% Original Proprietary Ownership &amp; Copyright
            </h2>
            <p>
              <strong>AlertMinder</strong> (including its Web Application, Progressive Web App, Android Mobile APK, custom SVG brand iconography, user interface layout, database architecture, and source code) is an original, bespoke software product owned exclusively by the platform proprietor and developed by{" "}
              <strong>{devName}</strong>. Unauthorized copying, scraping, reverse-engineering, redistribution, or commercial cloning of any part of this application is strictly prohibited under applicable copyright and intellectual property laws.
            </p>
          </section>

          <section className="space-y-2 text-sm text-slate-700 leading-relaxed">
            <h2 className="text-base font-bold text-slate-900">
              2. Third-Party Trademarks &amp; Public Data Disclaimer
            </h2>
            <p>
              All category names (such as generic insurance, banking, credit card, utility, or messaging terms) and public lookup utilities (Indian Postal Pincode directory via open postal data and Bank IFSC verification via RBI/open directory datasets) are provided strictly for informational and personal utility convenience. AlertMinder is an independent productivity tool and claims no affiliation with, nor endorsement by, any bank, insurer, government body, or messaging platform. No third-party copyrighted media or proprietary assets are bundled in this software.
            </p>
          </section>

          <section className="space-y-2 text-sm text-slate-700 leading-relaxed">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Lock className="w-4 h-4 text-emerald-600" />
              3. Data Privacy, Security &amp; Reminder Accuracy Disclaimer
            </h2>
            <p>
              Document compression (Photo KB Resizer) and Image-to-PDF conversion execute 100% locally inside the user&apos;s browser/device memory—personal documents are never uploaded to external servers. User credentials, SMTP secrets, and session tokens are protected with PBKDF2/Supabase Auth hashing, AES-256-GCM encryption, Row Level Security (RLS), and HttpOnly cookies.
            </p>
            <p>
              While AlertMinder uses automated scheduled jobs to dispatch timely Email and Push notifications, users remain responsible for verifying final statutory bill/EMI/policy due dates directly with their respective service providers. Neither the platform owner nor {devName} shall be liable for late fees caused by carrier delays, spam filtering, or device offline states.
            </p>
          </section>
        </div>
      </div>

      <GlobalFooter developerName={devName} developerUrl={devUrl} />
    </div>
  );
}
