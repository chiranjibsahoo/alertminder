"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  CheckCircle2,
  Download,
  Lock,
  ShieldAlert,
  Smartphone,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { GlobalFooter } from "@/components/GlobalFooter";

interface QrStatusResponse {
  allowed: boolean;
  code: string;
  message: string;
  user_name?: string | null;
  used_device?: string | null;
  used_at?: string | null;
}

export default function OneTimeApkQrScanPage() {
  const params = useParams();
  const token = String(params?.token || "");

  const [status, setStatus] = useState<QrStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloadStarted, setDownloadStarted] = useState(false);

  useEffect(() => {
    if (!token) return;
    let active = true;
    fetch(`/api/qr-apk/${encodeURIComponent(token)}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((data: QrStatusResponse) => {
        if (!active) return;
        setStatus(data);
      })
      .catch(() => {
        if (active) {
          setStatus({
            allowed: false,
            code: "error",
            message: "Unable to verify QR code right now.",
          });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const handleStartSingleDeviceDownload = () => {
    setDownloadStarted(true);
    window.location.href = `/api/qr-apk/${encodeURIComponent(token)}?download=1`;
  };

  return (
    <div className="min-h-screen flex flex-col justify-between bg-gradient-to-br from-blue-50 via-indigo-50 to-violet-50">
      <div className="flex-1 flex items-center justify-center p-4">
        <div className="bg-white border-2 border-indigo-200 rounded-3xl max-w-md w-full shadow-2xl overflow-hidden animate-fade-up">
          <div className="p-6 text-white bg-gradient-to-r from-[#1D4ED8] via-[#4F46E5] to-[#7C3AED] text-center">
            <div className="inline-flex bg-white p-2 rounded-2xl shadow-md mb-3">
              <BrandLogo size={38} showTagline={false} compact />
            </div>
            <h1 className="text-xl font-extrabold">AlertMinder Mobile App</h1>
            <p className="text-xs text-blue-100 mt-1">
              Personal Single-Device One-Time QR Installer
            </p>
          </div>

          <div className="p-6 space-y-5 text-center">
            {loading ? (
              <div className="py-8 text-sm font-semibold text-slate-500">
                Verifying your personal One-Time QR Code...
              </div>
            ) : status?.allowed ? (
              <>
                <div className="w-16 h-16 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-9 h-9" />
                </div>
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900">
                    Welcome, {status.user_name || "Member"}!
                  </h2>
                  <p className="text-xs text-slate-600 mt-1">
                    Your personal QR Code is verified. Tap below to download the{" "}
                    <strong>AlertMinder Android APK</strong> on this device.
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 font-semibold flex items-start gap-2 text-left">
                  <Lock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    <strong>Single-Device Security:</strong> Once downloaded on
                    this phone, this QR Code automatically becomes{" "}
                    <strong>INVALID</strong> for any other device.
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleStartSingleDeviceDownload}
                  className="w-full py-3.5 px-5 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-extrabold text-sm shadow-lg shadow-emerald-600/25 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Download className="w-5 h-5" />
                  <span>
                    {downloadStarted
                      ? "Downloading AlertMinder.apk..."
                      : "Download AlertMinder APK Now"}
                  </span>
                </button>

                {downloadStarted && (
                  <div className="text-xs text-emerald-700 font-bold">
                    ✓ APK Download triggered! Install it and sign in with the
                    Email ID &amp; Password sent to your inbox.
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="w-16 h-16 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
                  <ShieldAlert className="w-9 h-9" />
                </div>
                <div>
                  <span className="inline-block px-3 py-1 rounded-full bg-rose-100 text-rose-800 text-[11px] font-extrabold uppercase mb-2">
                    {status?.code === "already_used"
                      ? "QR Code Already Used"
                      : "Invalid / Expired QR Code"}
                  </span>
                  <h2 className="text-lg font-extrabold text-slate-900">
                    Access Denied — Single-Device QR
                  </h2>
                  <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                    {status?.message ||
                      "This One-Time QR Code is no longer valid."}
                  </p>
                </div>

                {status?.used_device && (
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 space-y-1">
                    <div>
                      <strong>Already claimed on:</strong> {status.used_device}
                    </div>
                    {status.used_at && (
                      <div>
                        <strong>Used at:</strong>{" "}
                        {new Date(status.used_at).toLocaleString("en-IN")}
                      </div>
                    )}
                  </div>
                )}

                <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900 font-semibold">
                  Need to install on a new phone? Contact your Administrator to
                  issue a fresh One-Time QR Code.
                </div>
              </>
            )}

            <div className="pt-2 border-t border-slate-100 flex items-center justify-center gap-3 text-xs">
              <Link
                href="/login"
                className="inline-flex items-center gap-1 text-[#2563EB] font-bold hover:underline"
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Open Web App Login</span>
              </Link>
            </div>
          </div>
        </div>
      </div>

      <GlobalFooter />
    </div>
  );
}
