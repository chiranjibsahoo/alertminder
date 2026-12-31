<div align="center">

# 🔔 AlertMinder — Smart Alerts. Daily Tools.

**Full-Stack Personal Alert, Smart Document Record Book, 7 Daily Utility Tools, PWA & Signed Android APK with Enterprise Admin ERP**

[![Next.js](https://img.shields.io/badge/Next.js-16.5-black?style=for-the-badge&logo=next.js)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL_+_RLS-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com/)
[![Vercel](https://img.shields.io/badge/Vercel-Deploy_+_Cron-000000?style=for-the-badge&logo=vercel)](https://vercel.com/)
[![Android APK](https://img.shields.io/badge/Android-Signed_APK_+_PWA-3DDC84?style=for-the-badge&logo=android&logoColor=white)](./android-app)

*Developed by [E-Creation IT Solution](https://ecreationitsolution.com)*

</div>

---

## ✨ Overview

**AlertMinder** is a production-ready, mobile-first full-stack **Progressive Web App (PWA)** and **Signed Android APK** ecosystem paired with a dedicated **Admin ERP Control Center**. Users sign in with a single synced Login ID & Password across Desktop Web, PWA, and Mobile APK to manage recurring bills/policies, exact-minute alerts, Google Calendar events, and 7 zero-cost daily Indian utility tools.

---

## 🚀 Key Features

### 📱 User App & Pocket Mobile APK / PWA
- **Today's Live Dashboard (`/`):** Top visual analytics (Circular Alert Health Ring, 6-Month Schedule Chart, Smart Sync Flow Diagram) + focused **"On Queue for Today"** alerts with auto-tick completion & 1-line Quick Alert setter.
- **Digital Record Book & Smart Receipt Auto-Fill (`/records`):**
  - Category-segregated master portfolio for **Insurance Policies, Credit Cards, Electricity/Utility, EMI, Vehicle/PUC, Renewals & Bills**.
  - **Camera Scan + PDF/JPG Upload Auto-Fill:** Compresses images client-side (`browser-image-compression`), extracts full CMap PDF text server-side (`unpdf`) and runs client-side OCR (`tesseract.js`) for photos—auto-filling Policy No, Premium, Sum Assured, D.O.C., Maturity Date, Next Due Date, and Cycle (`HLY`/`QLY`/`YLY`/`MLY`), with green **Auto-filled** vs amber **Not detected** highlights.
  - **Full Digital Passbook Pop-Up** & **Per-Record Alert Delivery History Log Pop-Up** (exact Date, Time, Email vs Push status).
- **Exact-Minute Custom Alerts (`/alerts`):** Schedule time-specific Meetings, Calls, Emails, and Tasks with Email + Push delivery.
- **1-Click Google Calendar Sync:** Users connect their own Gmail via Google OAuth 2.0; every Reminder and Quick Alert includes a default-checked **Sync to Google Calendar** toggle (with per-item exclusion).
- **7 Free Daily Utility Tools (`/tools`):**
  1. **Pincode Directory** (Post Office, District & State lookup)
  2. **Bank IFSC Check** (Bank, Branch, Address, MICR & UPI/NEFT/RTGS/IMPS)
  3. **Direct Chat Link** (Message Indian numbers without saving contacts)
  4. **Photo KB Resizer** (Client-side compression to 50KB / 100KB / 200KB)
  5. **Images to PDF** (Multi-photo A4 PDF export via `jsPDF`)
  6. **Daily Calculators** (EMI, SIP, GST & Exact Age)
  7. **Quick QR Maker** (UPI Payment, Wi-Fi & Text/URL with PNG download)

### 🛡️ Enterprise Admin ERP Control Center (`/admin`)
- **Clean 4-Menu Collapsible ERP Sidebar** (mobile & desktop responsive).
- **Executive Command Dashboard (`/admin`):** Live user/subscription KPIs, Most Used Tools graph, Bill Category volume chart, and live System/Error diagnostics.
- **Freemium Plans, Free Limits & Auto-Lock Engine (`/admin/plans`):**
  - Create & edit Free and Paid Plan Types with custom duration and point limits (default Free Starter: max 2 uses per section across Reminders, Alerts, Doc Scans & 7 Tools).
  - Whole-app auto-lock screen with a validated **Short Renewal Inquiry Form (Full Name + 10-Digit Mobile)**.
- **Unified User Activity, Lock Status & Renewal Hub (`/admin/reports`):**
  - Track Locked Users, Tool Searches, Renewal Inquiries, and **1-Click "Renewal Done (Custom Days)"** (unlocks for exact N days and automatically re-locks 1 day after expiry) + CSV export.
- **Single-Device One-Time APK QR Code System (`/admin/settings/qr-access`):**
  - Verified users receive a personal One-Time QR Code in their welcome email (no shareable APK link). Scanning downloads `AlertMinder.apk` on 1 device only and invalidates the QR for all other devices.
- **Email & Templates Studio (`/admin/settings/email`, `/admin/settings/email-templates`):**
  - Custom SMTP & Brevo API relay configuration + all 6 editable system email templates with a real-time **Live User Inbox Preview**.
- **APK + PWA Distribution & Security (`/admin/settings/app-downloads`, `/admin/settings/security`):**
  - Hosted Signed Android APK (`AlertMinder.apk`), PWA Bundle ZIP, CSP/HSTS headers, and configurable anti-copy protection.

---

## 🛠️ Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Framework** | Next.js 16 (App Router, Turbopack, TypeScript) |
| **Styling** | Tailwind CSS v4, Lucide Icons |
| **Database & Auth** | Supabase (PostgreSQL, Auth, Row Level Security) + Local Persistent Engine fallback |
| **Email & Push** | Custom SMTP (`nodemailer`), Brevo Transactional API, Web Push (`web-push`) |
| **Document AI / OCR** | `unpdf` (Server PDF CMap extractor), `tesseract.js` (Client OCR), `browser-image-compression`, `jsPDF` |
| **Calendar & QR** | Google Calendar API v3 (OAuth 2.0), `qrcode`, `qrcode.react` |
| **Mobile App** | Installable PWA (`manifest.webmanifest` + `sw.js`) + Native Android WebView Signed APK |
| **Hosting & Cron** | Vercel + Vercel Cron (Daily 8:00 AM IST) + `cron-job.org` (5-min exact-time alerts) |

---

## 📂 Project Structure

```text
├── android-app/              # Native Android WebView wrapper & signed APK build script
├── public/
│   ├── downloads/            # Signed AlertMinder.apk & AlertMinder-PWA-Package.zip
│   ├── icons/                # 192x192 & 512x512 PWA app icons
│   ├── manifest.webmanifest  # PWA manifest
│   └── sw.js                 # Service worker (offline + push notifications)
├── supabase/
│   └── schema.sql            # Full PostgreSQL schema + RLS policies
├── src/
│   ├── app/                  # User App (/, /records, /alerts, /tools), Admin ERP (/admin/*), APIs (/api/*)
│   ├── components/           # AppShell, AdminShell, AuthProvider, PlanLockOverlay, Modals
│   ├── lib/                  # DB engine, Security, Mailer, Document Parser, Google Calendar, Validation
│   └── proxy.ts              # Next.js 16 route & role protection proxy
├── .env.local.example        # Environment variable template
├── vercel.json               # Daily cron job configuration
└── SETUP.md                  # Quick setup reference
```

---

## ⚙️ Local Setup & Run

```bash
# 1. Install dependencies
npm install

# 2. Copy environment template (optional — works locally with zero config too)
cp .env.local.example .env.local

# 3. Start development server
npm run dev

# Or build & start production server
npm run build
npm run start
```

Open **http://localhost:3000** in your browser.

---

## ☁️ Production Deployment (Supabase + Vercel)

1. **Supabase Setup:**
   - Create a Supabase project → open **SQL Editor** → run [`supabase/schema.sql`](./supabase/schema.sql).
   - Create your first Admin user in **Authentication → Users** and promote them to `role = 'admin'` in `public.profiles`.
   - Copy **Project URL**, **Publishable / Anon Key**, and **Secret / Service Role Key**.
2. **Deploy on Vercel:**
   - Import this GitHub repository into **[Vercel](https://vercel.com/new)**.
   - Add the environment variables listed in [`.env.local.example`](./.env.local.example).
   - Click **Deploy** (Vercel automatically activates the daily cron in [`vercel.json`](./vercel.json)).
3. **Exact-Time Alerts (Free Tier):**
   - Point **[cron-job.org](https://cron-job.org)** every 5 minutes to:
     `https://<your-vercel-domain>/api/cron/custom-alerts?secret=<YOUR_CRON_SECRET>`

---

## 📄 License & Attribution

© 2026 **AlertMinder**. All Rights Reserved.  
Developed by **[E-Creation IT Solution](https://ecreationitsolution.com)**.
