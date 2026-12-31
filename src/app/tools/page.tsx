"use client";

import React, { Suspense, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Building2,
  Calculator,
  Copy,
  Download,
  FileImage,
  FileText,
  MapPin,
  MessageCircle,
  QrCode,
  Trash2,
  Upload,
} from "lucide-react";
import imageCompression from "browser-image-compression";
import { jsPDF } from "jspdf";
import { QRCodeCanvas } from "qrcode.react";
import { useAuth } from "@/components/AuthProvider";

type ToolId =
  | "pincode"
  | "ifsc"
  | "whatsapp"
  | "resizer"
  | "img2pdf"
  | "calculators"
  | "qr";

const TOOLS: {
  id: ToolId;
  name: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
  idleStyle: string;
  activeStyle: string;
  iconIdleColor: string;
}[] = [
  {
    id: "pincode",
    name: "Pincode Directory",
    desc: "Post Office & District",
    icon: MapPin,
    idleStyle: "bg-sky-50/90 border-sky-200 text-sky-950 hover:bg-sky-100/80 hover:border-sky-300",
    activeStyle: "bg-gradient-to-br from-sky-600 to-blue-600 text-white border-sky-600 ring-2 ring-sky-400/60 ring-offset-2 shadow-lg shadow-sky-600/25",
    iconIdleColor: "text-sky-600 bg-white",
  },
  {
    id: "ifsc",
    name: "Bank IFSC Check",
    desc: "Branch, Address & MICR",
    icon: Building2,
    idleStyle: "bg-indigo-50/90 border-indigo-200 text-indigo-950 hover:bg-indigo-100/80 hover:border-indigo-300",
    activeStyle: "bg-gradient-to-br from-indigo-600 to-blue-700 text-white border-indigo-600 ring-2 ring-indigo-400/60 ring-offset-2 shadow-lg shadow-indigo-600/25",
    iconIdleColor: "text-indigo-600 bg-white",
  },
  {
    id: "whatsapp",
    name: "Direct Chat Link",
    desc: "Message without saving",
    icon: MessageCircle,
    idleStyle: "bg-emerald-50/90 border-emerald-200 text-emerald-950 hover:bg-emerald-100/80 hover:border-emerald-300",
    activeStyle: "bg-gradient-to-br from-emerald-600 to-teal-600 text-white border-emerald-600 ring-2 ring-emerald-400/60 ring-offset-2 shadow-lg shadow-emerald-600/25",
    iconIdleColor: "text-emerald-600 bg-white",
  },
  {
    id: "resizer",
    name: "Photo KB Resizer",
    desc: "50KB / 100KB / 200KB",
    icon: FileImage,
    idleStyle: "bg-amber-50/90 border-amber-200 text-amber-950 hover:bg-amber-100/80 hover:border-amber-300",
    activeStyle: "bg-gradient-to-br from-amber-500 to-orange-500 text-white border-amber-500 ring-2 ring-amber-400/60 ring-offset-2 shadow-lg shadow-amber-500/25",
    iconIdleColor: "text-amber-600 bg-white",
  },
  {
    id: "img2pdf",
    name: "Images to PDF",
    desc: "Multi-photo A4 PDF",
    icon: FileText,
    idleStyle: "bg-rose-50/90 border-rose-200 text-rose-950 hover:bg-rose-100/80 hover:border-rose-300",
    activeStyle: "bg-gradient-to-br from-rose-600 to-pink-600 text-white border-rose-600 ring-2 ring-rose-400/60 ring-offset-2 shadow-lg shadow-rose-600/25",
    iconIdleColor: "text-rose-600 bg-white",
  },
  {
    id: "calculators",
    name: "Calculators",
    desc: "EMI, SIP, GST & Age",
    icon: Calculator,
    idleStyle: "bg-violet-50/90 border-violet-200 text-violet-950 hover:bg-violet-100/80 hover:border-violet-300",
    activeStyle: "bg-gradient-to-br from-violet-600 to-purple-600 text-white border-violet-600 ring-2 ring-violet-400/60 ring-offset-2 shadow-lg shadow-violet-600/25",
    iconIdleColor: "text-violet-600 bg-white",
  },
  {
    id: "qr",
    name: "Quick QR Maker",
    desc: "UPI, Wi-Fi & URL PNG",
    icon: QrCode,
    idleStyle: "bg-cyan-50/90 border-cyan-200 text-cyan-950 hover:bg-cyan-100/80 hover:border-cyan-300",
    activeStyle: "bg-gradient-to-br from-cyan-600 to-teal-600 text-white border-cyan-600 ring-2 ring-cyan-400/60 ring-offset-2 shadow-lg shadow-cyan-600/25",
    iconIdleColor: "text-cyan-700 bg-white",
  },
];

interface PostOfficeItem {
  Name: string;
  BranchType: string;
  DeliveryStatus: string;
  District: string;
  State: string;
}

interface IfscResponse {
  BANK: string;
  BRANCH: string;
  ADDRESS: string;
  CITY: string;
  DISTRICT: string;
  STATE: string;
  MICR: string;
  IFSC: string;
  UPI: boolean;
  NEFT: boolean;
  RTGS: boolean;
  IMPS: boolean;
}

function DailyToolsContent() {
  const { notify, openUpgradeModal, refreshSession } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedTool = searchParams.get("tool") as ToolId | null;
  const activeTool: ToolId =
    requestedTool && TOOLS.some((t) => t.id === requestedTool)
      ? requestedTool
      : "pincode";

  const checkAndLogUsage = async (toolLabel: string): Promise<boolean> => {
    try {
      const res = await fetch("/api/usage-logs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tool_name: toolLabel }),
      });
      if (res.status === 402) {
        const err = await res.json().catch(() => ({}));
        await refreshSession();
        openUpgradeModal(
          err.error ||
            "Your system is now locked. Please contact your administration for renewal the package."
        );
        return false;
      }
      refreshSession();
      return true;
    } catch {
      return true;
    }
  };

  // 1. Pincode Lookup State
  const [pincode, setPincode] = useState("");
  const [pinLoading, setPinLoading] = useState(false);
  const [postOffices, setPostOffices] = useState<PostOfficeItem[]>([]);
  const [pinError, setPinError] = useState<string | null>(null);

  const handlePincodeLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = pincode.trim();
    if (!/^\d{6}$/.test(clean)) {
      setPinError("Please enter a valid 6-digit Indian Pincode.");
      return;
    }
    setPinError(null);
    if (!(await checkAndLogUsage("Pincode Lookup"))) return;
    setPinLoading(true);
    try {
      const res = await fetch(`https://api.postalpincode.in/pincode/${clean}`);
      const json = await res.json();
      if (json?.[0]?.Status === "Success" && Array.isArray(json[0].PostOffice)) {
        setPostOffices(json[0].PostOffice);
      } else {
        setPostOffices([]);
        setPinError("No post offices found for this pincode.");
      }
    } catch {
      setPinError("Could not reach India Post directory. Check connection.");
    } finally {
      setPinLoading(false);
    }
  };

  // 2. Bank IFSC Lookup State
  const [ifscInput, setIfscInput] = useState("");
  const [ifscLoading, setIfscLoading] = useState(false);
  const [ifscData, setIfscData] = useState<IfscResponse | null>(null);
  const [ifscError, setIfscError] = useState<string | null>(null);

  const handleIfscLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = ifscInput.trim().toUpperCase();
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(clean)) {
      setIfscError("Enter a valid 11-character IFSC (e.g., SBIN0000300).");
      return;
    }
    setIfscError(null);
    if (!(await checkAndLogUsage("Bank IFSC Lookup"))) return;
    setIfscLoading(true);
    try {
      const res = await fetch(`https://ifsc.razorpay.com/${clean}`);
      if (!res.ok) {
        setIfscData(null);
        setIfscError("IFSC code not found.");
      } else {
        const data = (await res.json()) as IfscResponse;
        setIfscData(data);
      }
    } catch {
      setIfscError("Network error while verifying IFSC.");
    } finally {
      setIfscLoading(false);
    }
  };

  // 3. WhatsApp Direct State
  const [waNumber, setWaNumber] = useState("");
  const [waMessage, setWaMessage] = useState("");

  const handleOpenWhatsApp = async (e: React.FormEvent) => {
    e.preventDefault();
    const digits = waNumber.replace(/\D/g, "");
    if (digits.length !== 10) {
      notify("Enter a valid 10-digit Indian mobile number.", "error");
      return;
    }
    if (!(await checkAndLogUsage("WhatsApp Direct"))) return;
    const url = `https://wa.me/91${digits}${
      waMessage.trim() ? `?text=${encodeURIComponent(waMessage.trim())}` : ""
    }`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  // 4. Photo / Document Resizer State
  const [targetKb, setTargetKb] = useState<number>(100);
  const [origFile, setOrigFile] = useState<File | null>(null);
  const [compressedUrl, setCompressedUrl] = useState<string | null>(null);
  const [compressedSizeKb, setCompressedSizeKb] = useState<number | null>(null);
  const [compressing, setCompressing] = useState(false);

  const handleCompressImage = async (file: File, kbTarget = targetKb) => {
    if (!(await checkAndLogUsage("Photo/Document Resizer"))) return;
    setOrigFile(file);
    setCompressing(true);
    try {
      const compressed = await imageCompression(file, {
        maxSizeMB: Math.max(0.02, kbTarget / 1024),
        maxWidthOrHeight: kbTarget <= 60 ? 1000 : 1600,
        useWebWorker: true,
      });
      if (compressedUrl) URL.revokeObjectURL(compressedUrl);
      setCompressedUrl(URL.createObjectURL(compressed));
      setCompressedSizeKb(Math.round((compressed.size / 1024) * 10) / 10);
      notify(`Compressed cleanly to ${Math.round(compressed.size / 1024)} KB!`);
    } catch {
      notify("Could not compress this image file.", "error");
    } finally {
      setCompressing(false);
    }
  };

  // 5. Multi-Image to PDF State
  const [pdfImages, setPdfImages] = useState<
    { id: string; name: string; dataUrl: string }[]
  >([]);
  const [generatingPdf, setGeneratingPdf] = useState(false);

  const handleAddPdfImages = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const readAsDataUrl = (f: File) =>
      new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsDataURL(f);
      });

    const added: { id: string; name: string; dataUrl: string }[] = [];
    for (const file of Array.from(files)) {
      if (!file.type.startsWith("image/")) continue;
      const dataUrl = await readAsDataUrl(file);
      added.push({
        id: Math.random().toString(36).slice(2),
        name: file.name,
        dataUrl,
      });
    }
    setPdfImages((prev) => [...prev, ...added]);
  };

  const handleExportPdf = async () => {
    if (pdfImages.length === 0) return;
    if (!(await checkAndLogUsage("Image to PDF"))) return;
    setGeneratingPdf(true);
    try {
      const pdf = new jsPDF({ orientation: "p", unit: "mm", format: "a4" });
      const pageW = 210;
      const pageH = 297;
      const margin = 10;

      for (let i = 0; i < pdfImages.length; i++) {
        if (i > 0) pdf.addPage();
        const imgObj = new Image();
        imgObj.src = pdfImages[i].dataUrl;
        await new Promise((res) => {
          imgObj.onload = res;
        });
        const maxW = pageW - margin * 2;
        const maxH = pageH - margin * 2;
        const ratio = Math.min(maxW / imgObj.width, maxH / imgObj.height);
        const drawW = imgObj.width * ratio;
        const drawH = imgObj.height * ratio;
        const x = (pageW - drawW) / 2;
        const y = (pageH - drawH) / 2;
        const fmt = pdfImages[i].dataUrl.includes("image/png") ? "PNG" : "JPEG";
        pdf.addImage(pdfImages[i].dataUrl, fmt, x, y, drawW, drawH);
      }

      pdf.save(`AlertMinder-Document-${Date.now()}.pdf`);
      notify("Multi-page PDF generated & downloaded!");
    } catch {
      notify("Error generating PDF.", "error");
    } finally {
      setGeneratingPdf(false);
    }
  };

  // 6. Daily Calculators State (EMI, SIP, GST, Exact Age)
  const [calcTab, setCalcTab] = useState<"EMI" | "SIP" | "GST" | "AGE">("EMI");
  // EMI
  const [loanAmt, setLoanAmt] = useState(1000000);
  const [loanRate, setLoanRate] = useState(8.75);
  const [loanMonths, setLoanMonths] = useState(120);
  // SIP
  const [sipMonthly, setSipMonthly] = useState(5000);
  const [sipRate, setSipRate] = useState(12);
  const [sipYears, setSipYears] = useState(10);
  // GST
  const [gstAmount, setGstAmount] = useState(10000);
  const [gstRate, setGstRate] = useState(18);
  const [gstMode, setGstMode] = useState<"exclusive" | "inclusive">("exclusive");
  // Age
  const [dob, setDob] = useState("1995-08-15");

  const emiResult = useMemo(() => {
    const P = Math.max(0, Number(loanAmt));
    const r = Math.max(0.01, Number(loanRate)) / 12 / 100;
    const n = Math.max(1, Number(loanMonths));
    const emi = (P * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
    const total = emi * n;
    return {
      emi: Math.round(emi),
      total: Math.round(total),
      interest: Math.round(total - P),
    };
  }, [loanAmt, loanRate, loanMonths]);

  const sipResult = useMemo(() => {
    const P = Math.max(0, Number(sipMonthly));
    const i = Math.max(0.01, Number(sipRate)) / 12 / 100;
    const n = Math.max(1, Number(sipYears) * 12);
    const fv = P * ((Math.pow(1 + i, n) - 1) / i) * (1 + i);
    const invested = P * n;
    return {
      invested: Math.round(invested),
      wealth: Math.round(fv),
      returns: Math.round(fv - invested),
    };
  }, [sipMonthly, sipRate, sipYears]);

  const gstResult = useMemo(() => {
    const amt = Math.max(0, Number(gstAmount));
    const rate = Number(gstRate);
    if (gstMode === "exclusive") {
      const gst = (amt * rate) / 100;
      return { net: amt, gst, gross: amt + gst };
    }
    const net = (amt * 100) / (100 + rate);
    const gst = amt - net;
    return { net, gst, gross: amt };
  }, [gstAmount, gstRate, gstMode]);

  const ageResult = useMemo(() => {
    if (!dob) return null;
    const birth = new Date(dob + "T00:00:00");
    const today = new Date();
    if (Number.isNaN(birth.getTime()) || birth > today) return null;
    let years = today.getFullYear() - birth.getFullYear();
    let months = today.getMonth() - birth.getMonth();
    let days = today.getDate() - birth.getDate();
    if (days < 0) {
      months -= 1;
      const prevMonth = new Date(today.getFullYear(), today.getMonth(), 0);
      days += prevMonth.getDate();
    }
    if (months < 0) {
      years -= 1;
      months += 12;
    }
    return { years, months, days };
  }, [dob]);

  // 7. Quick QR Generator State
  const [qrTab, setQrTab] = useState<"UPI" | "WIFI" | "TEXT">("UPI");
  const [upiId, setUpiId] = useState("merchant@okicici");
  const [upiName, setUpiName] = useState("AlertMinder Payee");
  const [upiAmount, setUpiAmount] = useState("");
  const [wifiSsid, setWifiSsid] = useState("Office_5G_WiFi");
  const [wifiPass, setWifiPass] = useState("Welcome@123");
  const [wifiEnc, setWifiEnc] = useState<"WPA" | "WEP" | "nopass">("WPA");
  const [qrText, setQrText] = useState("https://ecreationitsolution.com");
  const qrWrapRef = useRef<HTMLDivElement | null>(null);

  const qrPayload = useMemo(() => {
    if (qrTab === "UPI") {
      const params = new URLSearchParams({
        pa: upiId.trim() || "merchant@upi",
        pn: upiName.trim() || "Payee",
        cu: "INR",
      });
      if (upiAmount && Number(upiAmount) > 0) {
        params.set("am", String(Number(upiAmount)));
      }
      return `upi://pay?${params.toString()}`;
    }
    if (qrTab === "WIFI") {
      return `WIFI:T:${wifiEnc};S:${wifiSsid};P:${wifiPass};;`;
    }
    return qrText || "AlertMinder";
  }, [qrTab, upiId, upiName, upiAmount, wifiEnc, wifiSsid, wifiPass, qrText]);

  const handleDownloadQrPng = async () => {
    if (!(await checkAndLogUsage("Quick QR Generator"))) return;
    const canvas = qrWrapRef.current?.querySelector("canvas");
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `AlertMinder-QR-${qrTab}-${Date.now()}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
    notify("High-resolution QR PNG downloaded!");
  };

  return (
    <div className="space-y-6 animate-fade-up">
      <div>
        <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">
          7 Free Daily Utility Tools
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Zero ads, zero paid APIs — instant Indian lookups &amp; private on-device utilities.
        </p>
      </div>

      {/* 7 Colorful Light-Pastel Clickable Tool Buttons */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {TOOLS.map((t) => {
          const Icon = t.icon;
          const active = activeTool === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={async () => {
                if (t.id === "calculators") {
                  if (!(await checkAndLogUsage("Daily Calculators"))) return;
                }
                router.push(`/tools?tool=${t.id}`, { scroll: false });
              }}
              className={`group relative text-left p-3.5 rounded-2xl border-2 transition-all duration-200 cursor-pointer hover:-translate-y-0.5 active:translate-y-0 shadow-xs ${
                active ? t.activeStyle : t.idleStyle
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shadow-xs ${
                    active ? "bg-white/20 text-white" : t.iconIdleColor
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </span>
                {active && (
                  <span className="px-1.5 py-0.5 rounded-full bg-white/25 text-white text-[9px] font-extrabold uppercase tracking-wider">
                    Open
                  </span>
                )}
              </div>
              <div className="text-xs font-extrabold mt-2.5 truncate">
                {t.name}
              </div>
              <div
                className={`text-[11px] truncate mt-0.5 ${
                  active ? "text-white/85" : "opacity-75"
                }`}
              >
                {t.desc}
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Tool Workspace */}
      <div className="premium-card rounded-2xl p-5 sm:p-6">
        {/* TOOL 1: PINCODE LOOKUP */}
        {activeTool === "pincode" && (
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Indian Pincode Directory Lookup
              </h2>
              <p className="text-xs text-slate-500">
                Enter any 6-digit Indian Postal Pincode to view Post Offices, District, and State.
              </p>
            </div>
            <form onSubmit={handlePincodeLookup} className="flex gap-2.5 max-w-md">
              <input
                value={pincode}
                onChange={(e) => setPincode(e.target.value)}
                maxLength={6}
                placeholder="e.g., 400001 or 110001"
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 font-mono text-sm focus:outline-none focus:border-[#2563EB]"
              />
              <button
                type="submit"
                disabled={pinLoading}
                className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs sm:text-sm font-bold cursor-pointer"
              >
                {pinLoading ? "Searching..." : "Search Pincode"}
              </button>
            </form>

            {pinError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {pinError}
              </div>
            )}

            {postOffices.length > 0 && (
              <div className="border border-slate-200 rounded-xl overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="p-3">Post Office</th>
                      <th className="p-3">Branch Type</th>
                      <th className="p-3">Delivery</th>
                      <th className="p-3">District</th>
                      <th className="p-3">State</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {postOffices.map((po, idx) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="p-3 font-bold text-slate-900">{po.Name}</td>
                        <td className="p-3">{po.BranchType}</td>
                        <td className="p-3">{po.DeliveryStatus}</td>
                        <td className="p-3">{po.District}</td>
                        <td className="p-3 font-semibold">{po.State}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* TOOL 2: BANK IFSC LOOKUP */}
        {activeTool === "ifsc" && (
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Bank IFSC Branch &amp; MICR Verification
              </h2>
              <p className="text-xs text-slate-500">
                Verify Bank Name, Branch, Address, City, MICR &amp; UPI/NEFT/RTGS capability.
              </p>
            </div>
            <form onSubmit={handleIfscLookup} className="flex gap-2.5 max-w-md">
              <input
                value={ifscInput}
                onChange={(e) => setIfscInput(e.target.value.toUpperCase())}
                maxLength={11}
                placeholder="e.g., SBIN0000300"
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 font-mono uppercase text-sm focus:outline-none focus:border-[#2563EB]"
              />
              <button
                type="submit"
                disabled={ifscLoading}
                className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs sm:text-sm font-bold cursor-pointer"
              >
                {ifscLoading ? "Verifying..." : "Verify IFSC"}
              </button>
            </form>

            {ifscError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                {ifscError}
              </div>
            )}

            {ifscData && (
              <div
                data-allow-copy="true"
                className="bg-slate-50 border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3 text-xs"
              >
                <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                  <div>
                    <div className="text-base font-extrabold text-slate-900">
                      {ifscData.BANK}
                    </div>
                    <div className="text-slate-600 font-medium">
                      {ifscData.BRANCH} ({ifscData.IFSC})
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(
                        `${ifscData.BANK} - ${ifscData.BRANCH}, IFSC: ${ifscData.IFSC}, Address: ${ifscData.ADDRESS}`
                      );
                      notify("Branch details copied!");
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-slate-200 font-semibold hover:bg-slate-100 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <span className="text-slate-400 block">City / State</span>
                    <strong className="text-slate-800">
                      {ifscData.CITY}, {ifscData.STATE}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block">MICR Code</span>
                    <strong className="text-slate-800">
                      {ifscData.MICR || "N/A"}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Payment Rails</span>
                    <div className="flex gap-1.5 mt-0.5">
                      {ifscData.UPI && (
                        <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">
                          UPI
                        </span>
                      )}
                      {ifscData.NEFT && (
                        <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-bold">
                          NEFT
                        </span>
                      )}
                      {ifscData.RTGS && (
                        <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 font-bold">
                          RTGS
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div>
                  <span className="text-slate-400 block">Full Address</span>
                  <span className="text-slate-700">{ifscData.ADDRESS}</span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TOOL 3: DIRECT INSTANT CHAT LINK */}
        {activeTool === "whatsapp" && (
          <form onSubmit={handleOpenWhatsApp} className="space-y-4 max-w-md">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Direct Mobile Chat Opener
              </h2>
              <p className="text-xs text-slate-500">
                Start an instant messaging chat with any 10-digit Indian mobile number without saving to contacts.
              </p>
            </div>

            <div className="flex">
              <span className="px-3.5 py-2.5 bg-slate-100 border border-r-0 border-slate-200 rounded-l-xl text-sm font-bold text-slate-700">
                +91
              </span>
              <input
                value={waNumber}
                onChange={(e) => setWaNumber(e.target.value)}
                maxLength={10}
                required
                placeholder="9876543210"
                className="flex-1 px-3.5 py-2.5 border border-slate-200 rounded-r-xl text-sm focus:outline-none focus:border-emerald-600"
              />
            </div>

            <textarea
              rows={3}
              value={waMessage}
              onChange={(e) => setWaMessage(e.target.value)}
              placeholder="Optional pre-filled greeting or message..."
              className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:border-emerald-600"
            />

            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-md shadow-emerald-600/20 cursor-pointer"
            >
              Open Direct Chat &rarr;
            </button>
          </form>
        )}

        {/* TOOL 4: PHOTO / DOCUMENT KB RESIZER */}
        {activeTool === "resizer" && (
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Photo &amp; Document Target KB Resizer
              </h2>
              <p className="text-xs text-slate-500">
                100% private client-side compression for Govt forms, KYC, PAN, Passport &amp; signatures.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-slate-700">Target Max Size:</span>
              {[50, 100, 200, 500].map((kb) => (
                <button
                  key={kb}
                  type="button"
                  onClick={() => {
                    setTargetKb(kb);
                    if (origFile) handleCompressImage(origFile, kb);
                  }}
                  className={`px-3 py-1.5 rounded-xl font-bold border cursor-pointer ${
                    targetKb === kb
                      ? "bg-[#2563EB] text-white border-[#2563EB]"
                      : "bg-slate-50 text-slate-700 border-slate-200"
                  }`}
                >
                  {kb} KB
                </button>
              ))}
            </div>

            <label className="block border-2 border-dashed border-blue-200 hover:border-[#2563EB] rounded-2xl p-8 text-center bg-blue-50/30 cursor-pointer transition">
              <Upload className="w-7 h-7 text-[#2563EB] mx-auto mb-2" />
              <div className="text-sm font-bold text-slate-800">
                {compressing
                  ? "Compressing locally in browser..."
                  : "Click to Select JPG / PNG / WebP Image"}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Files never leave your device
              </div>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleCompressImage(f, targetKb);
                }}
              />
            </label>

            {origFile && compressedUrl && (
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={compressedUrl}
                    alt="Compressed preview"
                    className="w-16 h-16 object-cover rounded-xl border border-slate-200"
                  />
                  <div className="text-xs space-y-1">
                    <div className="font-bold text-slate-900">{origFile.name}</div>
                    <div className="text-slate-500">
                      Original:{" "}
                      <strong>{Math.round(origFile.size / 1024)} KB</strong> &rarr;{" "}
                      Compressed:{" "}
                      <strong className="text-emerald-700">
                        {compressedSizeKb} KB
                      </strong>
                    </div>
                  </div>
                </div>

                <a
                  href={compressedUrl}
                  download={`Compressed-${targetKb}KB-${origFile.name}`}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Image</span>
                </a>
              </div>
            )}
          </div>
        )}

        {/* TOOL 5: MULTI-IMAGE TO PDF */}
        {activeTool === "img2pdf" && (
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Multi-Image to A4 PDF Converter
              </h2>
              <p className="text-xs text-slate-500">
                Combine multiple photos, receipts, or ID cards into a clean single PDF locally.
              </p>
            </div>

            <label className="block border-2 border-dashed border-slate-300 hover:border-[#2563EB] rounded-2xl p-7 text-center bg-slate-50/70 cursor-pointer transition">
              <Upload className="w-6 h-6 text-[#2563EB] mx-auto mb-2" />
              <div className="text-sm font-bold text-slate-800">
                + Select One or Multiple Images
              </div>
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => handleAddPdfImages(e.target.files)}
              />
            </label>

            {pdfImages.length > 0 && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {pdfImages.map((img, i) => (
                    <div
                      key={img.id}
                      className="relative bg-slate-50 border border-slate-200 rounded-xl p-2"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={img.dataUrl}
                        alt={img.name}
                        className="w-full h-24 object-cover rounded-lg"
                      />
                      <div className="mt-1.5 flex items-center justify-between text-[11px]">
                        <span className="font-bold text-slate-600">
                          Page {i + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setPdfImages((prev) =>
                              prev.filter((x) => x.id !== img.id)
                            )
                          }
                          className="text-rose-500 hover:text-rose-700 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={generatingPdf}
                  onClick={handleExportPdf}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs sm:text-sm font-bold cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>
                    {generatingPdf
                      ? "Building PDF..."
                      : `Export ${pdfImages.length}-Page PDF`}
                  </span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* TOOL 6: DAILY CALCULATORS (EMI, SIP, GST, EXACT AGE) */}
        {activeTool === "calculators" && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Daily Financial &amp; Exact Age Calculators
                </h2>
                <p className="text-xs text-slate-500">
                  Switch tabs for Loan EMI, Mutual Fund SIP, GST, and Exact Age.
                </p>
              </div>
              <div className="flex gap-1 bg-slate-100 p-1 rounded-xl text-xs">
                {(["EMI", "SIP", "GST", "AGE"] as const).map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setCalcTab(tab)}
                    className={`px-3.5 py-1.5 rounded-lg font-bold cursor-pointer ${
                      calcTab === tab
                        ? "bg-white text-[#2563EB] shadow-xs"
                        : "text-slate-600"
                    }`}
                  >
                    {tab === "AGE" ? "Exact Age" : tab}
                  </button>
                ))}
              </div>
            </div>

            {calcTab === "EMI" && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs sm:text-sm">
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Loan Principal Amount (₹)
                    </label>
                    <input
                      type="number"
                      value={loanAmt}
                      onChange={(e) => setLoanAmt(Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Annual Interest Rate (% p.a.)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={loanRate}
                      onChange={(e) => setLoanRate(Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Loan Tenure (Months)
                    </label>
                    <input
                      type="number"
                      value={loanMonths}
                      onChange={(e) => setLoanMonths(Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-bold"
                    />
                  </div>
                </div>
                <div className="bg-gradient-to-br from-blue-50 to-indigo-50 border border-blue-100 rounded-2xl p-5 flex flex-col justify-center">
                  <span className="text-xs font-semibold text-slate-500">
                    Monthly Loan EMI
                  </span>
                  <div className="text-3xl font-extrabold text-[#2563EB] mt-1">
                    ₹{emiResult.emi.toLocaleString("en-IN")}
                  </div>
                  <div className="mt-4 pt-3 border-t border-blue-200/60 space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span>Principal Amount:</span>
                      <strong>₹{Number(loanAmt).toLocaleString("en-IN")}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Total Interest Payable:</span>
                      <strong className="text-amber-700">
                        ₹{emiResult.interest.toLocaleString("en-IN")}
                      </strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Total Repayment:</span>
                      <strong>₹{emiResult.total.toLocaleString("en-IN")}</strong>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {calcTab === "SIP" && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs sm:text-sm">
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Monthly SIP Investment (₹)
                    </label>
                    <input
                      type="number"
                      value={sipMonthly}
                      onChange={(e) => setSipMonthly(Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Expected Annual Return (%)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      value={sipRate}
                      onChange={(e) => setSipRate(Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Duration (Years)
                    </label>
                    <input
                      type="number"
                      value={sipYears}
                      onChange={(e) => setSipYears(Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-bold"
                    />
                  </div>
                </div>
                <div className="bg-gradient-to-br from-emerald-50 to-teal-50 border border-emerald-200 rounded-2xl p-5 flex flex-col justify-center">
                  <span className="text-xs font-semibold text-slate-600">
                    Projected Maturity Value
                  </span>
                  <div className="text-3xl font-extrabold text-emerald-700 mt-1">
                    ₹{sipResult.wealth.toLocaleString("en-IN")}
                  </div>
                  <div className="mt-4 pt-3 border-t border-emerald-200/70 space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span>Total Invested:</span>
                      <strong>₹{sipResult.invested.toLocaleString("en-IN")}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Estimated Wealth Gain:</span>
                      <strong className="text-emerald-700">
                        +₹{sipResult.returns.toLocaleString("en-IN")}
                      </strong>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {calcTab === "GST" && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs sm:text-sm">
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Amount (₹)
                    </label>
                    <input
                      type="number"
                      value={gstAmount}
                      onChange={(e) => setGstAmount(Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      GST Slab
                    </label>
                    <div className="flex gap-2">
                      {[5, 12, 18, 28].map((slab) => (
                        <button
                          key={slab}
                          type="button"
                          onClick={() => setGstRate(slab)}
                          className={`flex-1 py-2 rounded-xl font-bold border cursor-pointer ${
                            gstRate === slab
                              ? "bg-[#2563EB] text-white border-[#2563EB]"
                              : "bg-slate-50 border-slate-200"
                          }`}
                        >
                          {slab}%
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setGstMode("exclusive")}
                      className={`flex-1 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                        gstMode === "exclusive"
                          ? "bg-slate-900 text-white border-slate-900"
                          : "bg-white border-slate-200"
                      }`}
                    >
                      Add GST (Exclusive)
                    </button>
                    <button
                      type="button"
                      onClick={() => setGstMode("inclusive")}
                      className={`flex-1 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                        gstMode === "inclusive"
                          ? "bg-slate-900 text-white border-slate-900"
                          : "bg-white border-slate-200"
                      }`}
                    >
                      Remove GST (Inclusive)
                    </button>
                  </div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 flex flex-col justify-center space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Net Pre-GST Amount:</span>
                    <strong className="text-sm">₹{gstResult.net.toFixed(2)}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">
                      Total GST ({gstRate}% | CGST {gstRate / 2}% + SGST {gstRate / 2}%):
                    </span>
                    <strong className="text-sm text-[#2563EB]">
                      ₹{gstResult.gst.toFixed(2)}
                    </strong>
                  </div>
                  <div className="pt-2 border-t border-slate-200 flex justify-between items-baseline">
                    <span className="font-bold text-slate-700">Gross Total:</span>
                    <span className="text-2xl font-extrabold text-slate-900">
                      ₹{gstResult.gross.toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {calcTab === "AGE" && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-center text-xs sm:text-sm">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                    Select Date of Birth
                  </label>
                  <input
                    type="date"
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-bold"
                  />
                </div>
                <div className="bg-blue-50/70 border border-blue-200 rounded-2xl p-5 text-center">
                  {ageResult ? (
                    <>
                      <div className="text-xs font-semibold text-slate-500">
                        Exact Chronological Age
                      </div>
                      <div className="text-2xl font-extrabold text-[#2563EB] mt-1.5">
                        {ageResult.years} Years, {ageResult.months} Months,{" "}
                        {ageResult.days} Days
                      </div>
                    </>
                  ) : (
                    <div className="text-xs text-slate-500">
                      Enter a valid past Date of Birth.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TOOL 7: QUICK QR GENERATOR */}
        {activeTool === "qr" && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Quick QR Code Generator (UPI, Wi-Fi &amp; URL)
                </h2>
                <p className="text-xs text-slate-500">
                  Generate high-resolution scannable QR codes and export as PNG.
                </p>
              </div>
              <div className="flex gap-1 bg-slate-100 p-1 rounded-xl text-xs">
                {(["UPI", "WIFI", "TEXT"] as const).map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setQrTab(tab)}
                    className={`px-3.5 py-1.5 rounded-lg font-bold cursor-pointer ${
                      qrTab === tab
                        ? "bg-white text-[#2563EB] shadow-xs"
                        : "text-slate-600"
                    }`}
                  >
                    {tab === "WIFI" ? "Wi-Fi" : tab === "TEXT" ? "Text / URL" : "UPI Pay"}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center text-xs sm:text-sm">
              <div className="md:col-span-7 space-y-3">
                {qrTab === "UPI" && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        UPI ID (VPA) *
                      </label>
                      <input
                        value={upiId}
                        onChange={(e) => setUpiId(e.target.value)}
                        placeholder="merchant@okicici"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Payee Name
                        </label>
                        <input
                          value={upiName}
                          onChange={(e) => setUpiName(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Amount (₹ Optional)
                        </label>
                        <input
                          type="number"
                          value={upiAmount}
                          onChange={(e) => setUpiAmount(e.target.value)}
                          placeholder="Any amount"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
                        />
                      </div>
                    </div>
                  </>
                )}

                {qrTab === "WIFI" && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        Wi-Fi Network Name (SSID)
                      </label>
                      <input
                        value={wifiSsid}
                        onChange={(e) => setWifiSsid(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Password
                        </label>
                        <input
                          value={wifiPass}
                          onChange={(e) => setWifiPass(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          Security
                        </label>
                        <select
                          value={wifiEnc}
                          onChange={(e) =>
                            setWifiEnc(e.target.value as "WPA" | "WEP" | "nopass")
                          }
                          className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white"
                        >
                          <option value="WPA">WPA / WPA2 / WPA3</option>
                          <option value="WEP">WEP</option>
                          <option value="nopass">Open (No Password)</option>
                        </select>
                      </div>
                    </div>
                  </>
                )}

                {qrTab === "TEXT" && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Website URL or Text Content
                    </label>
                    <textarea
                      rows={3}
                      value={qrText}
                      onChange={(e) => setQrText(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
                    />
                  </div>
                )}
              </div>

              <div className="md:col-span-5 bg-slate-50 border border-slate-200 rounded-2xl p-5 flex flex-col items-center">
                <div
                  ref={qrWrapRef}
                  className="p-3 bg-white rounded-2xl border border-slate-200 shadow-xs"
                >
                  <QRCodeCanvas
                    value={qrPayload}
                    size={180}
                    level="H"
                    marginSize={2}
                  />
                </div>
                <button
                  type="button"
                  onClick={handleDownloadQrPng}
                  className="mt-4 inline-flex items-center justify-center gap-1.5 w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download QR PNG</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function DailyToolsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-xs text-slate-500">
          Loading Utility Tools...
        </div>
      }
    >
      <DailyToolsContent />
    </Suspense>
  );
}
