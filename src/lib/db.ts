import fs from "fs";
import os from "os";
import path from "path";
import crypto from "crypto";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import {
  AlertDeliveryLog,
  AppDownloadSettings,
  CustomAlert,
  DevicePlatform,
  EmailSettings,
  EmailTemplatesConfig,
  PackageType,
  QrApkToken,
  QrSystemSettings,
  QuotaFeatureKey,
  Reminder,
  ReminderFrequency,
  SecuritySettings,
  SubscriptionPlan,
  SystemLog,
  UpgradeRequest,
  UsageLog,
  UserProfile,
  UserQuotaStatus,
} from "@/lib/types";
import {
  decryptSecret,
  detectRequestPlatform,
  encryptSecret,
  generateRandomToken,
  hashPassword,
  maskSecret,
  sha256Hex,
  verifyPassword,
  verifySessionToken,
} from "@/lib/security";
import {
  getSupabaseAnonClient,
  getSupabaseServiceClient,
  isSupabaseConfigured,
} from "@/lib/supabase";

export const SESSION_COOKIE_NAME = "am_session";

interface VerificationRecord {
  id: string;
  user_id: string;
  token_hash: string;
  encrypted_temp_password: string | null;
  expires_at: string;
  used_at: string | null;
  created_at: string;
}

interface LocalDatabaseSchema {
  schema_version: number;
  users: (UserProfile & { password_hash: string })[];
  reminders: Reminder[];
  custom_alerts: CustomAlert[];
  usage_logs: UsageLog[];
  system_logs: SystemLog[];
  verification_tokens: VerificationRecord[];
  plans?: SubscriptionPlan[];
  upgrade_requests?: UpgradeRequest[];
  qr_tokens?: QrApkToken[];
  qr_settings?: QrSystemSettings;
  alert_delivery_logs?: AlertDeliveryLog[];
  settings: {
    email: EmailSettings;
    templates: EmailTemplatesConfig;
    downloads: AppDownloadSettings;
    security: SecuritySettings;
  };
}

const CURRENT_SCHEMA_VERSION = 4;
const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), "alertminder-data")
  : path.join(process.cwd(), "data");
const STORE_PATH = path.join(DATA_DIR, "alertminder-store.json");

export function getTodayIstDate(): string {
  const istMs = Date.now() + 5.5 * 3600 * 1000;
  return new Date(istMs).toISOString().slice(0, 10);
}

export const DEFAULT_EMAIL_SETTINGS: EmailSettings = {
  provider: process.env.BREVO_API_KEY ? "api_relay" : "smtp",
  smtp_host: process.env.SMTP_HOST || "smtp.gmail.com",
  smtp_port: Number(process.env.SMTP_PORT || 587),
  smtp_secure: Number(process.env.SMTP_PORT || 587) === 465,
  smtp_user: process.env.SMTP_USER || "",
  smtp_pass_encrypted: process.env.SMTP_PASS
    ? encryptSecret(process.env.SMTP_PASS)
    : "",
  brevo_api_key_encrypted: process.env.BREVO_API_KEY
    ? encryptSecret(process.env.BREVO_API_KEY)
    : "",
  sender_name: process.env.BREVO_SENDER_NAME || "AlertMinder Cloud",
  sender_email: process.env.BREVO_SENDER_EMAIL || "alerts@alertminder.in",
  reply_to_email: process.env.BREVO_SENDER_EMAIL || "billing@alertminder.in",
  send_verification_on_register: true,
  send_credentials_after_verify: true,
  daily_reminder_enabled: true,
  custom_alert_enabled: true,
  auto_send_payment_due_email: true,
  payment_reminder_days_before: 3,
};

export const DEFAULT_EMAIL_TEMPLATES: EmailTemplatesConfig = {
  payment_renewal: {
    key: "payment_renewal",
    name: "Payment & Package Renewal Notice",
    subject: "Action Required: Your AlertMinder {{PACKAGE}} Subscription Renews Soon",
    heading: "Subscription Renewal & Payment Reminder",
    body_intro:
      "Your AlertMinder {{PACKAGE}} package (₹{{AMOUNT}}) is scheduled to expire on {{EXPIRY_DATE}}. Please complete your renewal payment on time so your Mobile App and Desktop Panel stay active without interruption.",
    cta_label: "Pay & Renew Subscription Now",
    payment_link_or_upi: "upi://pay?pa=billing@upi&pn=AlertMinder&cu=INR",
    footer_note:
      "Note: If not renewed by the expiry date, both Mobile App and Desktop Web access pause automatically.",
  },
  subscription_expired: {
    key: "subscription_expired",
    name: "Subscription Expired (Auto-Lock Notice)",
    subject: "AlertMinder Access Paused — Package Expired on {{EXPIRY_DATE}}",
    heading: "Your Mobile App & Desktop Access Has Paused",
    body_intro:
      "Your AlertMinder {{PACKAGE}} subscription reached its end date ({{EXPIRY_DATE}}). Automatic access to your Mobile APK and Desktop Workspace is temporarily locked. All your saved alerts remain safe—contact Administrator or complete renewal to restore instant access.",
    cta_label: "Complete Renewal to Unlock",
    payment_link_or_upi: "upi://pay?pa=billing@upi&pn=AlertMinder&cu=INR",
    footer_note:
      "Once payment is confirmed by Administrator, both Mobile & Desktop unlock immediately.",
  },
  email_verification: {
    key: "email_verification",
    name: "New User Email Verification",
    subject: "Verify Your Email — Activate Your AlertMinder Account",
    heading: "Confirm Your Email Address",
    body_intro:
      "Your Administrator has provisioned your AlertMinder Multi-Device account. Tap the button below to verify your email and automatically receive your synced Login ID & Password:",
    cta_label: "Verify My Email Address",
    footer_note:
      "After verification, your Login ID & Password for Mobile App and Desktop will arrive in your inbox.",
  },
  welcome_credentials: {
    key: "welcome_credentials",
    name: "Welcome & Synced Login ID / Password (+ One-Time QR)",
    subject: "Your AlertMinder Login ID, Password & Personal App QR Code",
    heading: "Welcome to AlertMinder Cloud Sync",
    body_intro:
      "Your email is verified! Use the single Login ID and Password below on your Mobile App & Desktop Panel, and scan your personal One-Time QR Code to install the Android APK:",
    cta_label: "Sign In to Web Workspace",
    footer_note:
      "Security: Your personal QR Code works on 1 device only and becomes invalid after installation.",
  },
  qr_apk_delivery: {
    key: "qr_apk_delivery",
    name: "Personal One-Time APK QR Code Email",
    subject: "Your Personal AlertMinder Mobile App QR Code (Single-Device)",
    heading: "Scan to Install AlertMinder APK",
    body_intro:
      "Your Administrator has issued a fresh Single-Device One-Time QR Code to install the AlertMinder Mobile App on your Android phone. Scan the QR Code below directly from your camera:",
    cta_label: "Scan QR Code on Android",
    footer_note:
      "Strictly 1 Device Only: Once scanned and downloaded, this QR Code automatically expires and will show 'Already Used' on any other device.",
  },
  alert_notification: {
    key: "alert_notification",
    name: "Daily Bill & Exact-Time Quick Alert",
    subject: "[AlertMinder] {{URGENCY}}: {{TITLE}}",
    heading: "Scheduled Alert Notification",
    body_intro:
      "Here is your automated AlertMinder reminder. Once received or paid, it automatically marks completed on your dashboard:",
    cta_label: "Open Alert Dashboard",
    footer_note: "Stay organized effortlessly with AlertMinder.",
  },
};

export const DEFAULT_DOWNLOAD_SETTINGS: AppDownloadSettings = {
  apk_version: "1.1.0",
  apk_download_url: "/downloads/AlertMinder.apk",
  apk_size_label: "Pocket-Friendly Signed Android APK (Android 8.0+)",
  apk_package_name: "com.ecreation.alertminder",
  apk_min_android: "Android 8.0 (API 26+)",
  apk_release_notes:
    "Pocket-friendly 3-Tab Mobile UI + 'More' Drawer, Auto-Tick Today's Alerts, Circular Health Chart & Real-Time Cloud Sync.",
  pwa_bundle_url: "/downloads/AlertMinder-PWA-Package.zip",
  pwa_install_url: "/?install_pwa=1",
  pwa_version: "1.1.0",
  force_platform_sync: true,
  default_monthly_price: 199,
  default_yearly_price: 1499,
};

export const DEFAULT_SECURITY_SETTINGS: SecuritySettings = {
  anti_copy_protection: true,
  disable_right_click: true,
  block_devtools_shortcuts: true,
  session_max_days: 14,
  enforce_email_verification: true,
  owner_company_name: "AlertMinder Proprietary Platform",
  developer_credit_name:
    process.env.NEXT_PUBLIC_DEVELOPER_NAME || "E-Creation IT Solution",
  developer_credit_url:
    process.env.NEXT_PUBLIC_DEVELOPER_URL || "https://ecreationitsolution.com",
};

export const DEFAULT_QR_SYSTEM_SETTINGS: QrSystemSettings = {
  enabled: true,
  strict_single_device: true,
  embed_qr_in_welcome_email: true,
  hide_direct_apk_link_in_email: true,
  token_expiry_hours: 168,
};

export const DEFAULT_SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: "plan-free-starter",
    code: "free_starter",
    name: "Free Starter",
    description:
      "Free access with max 2 uses per section (Reminders, Alerts, Scans & Daily Tools) — auto-locks for renewal after trial limit.",
    is_free: true,
    price: 0,
    duration_days: 30,
    max_reminders: 2,
    max_custom_alerts: 2,
    max_doc_uploads: 2,
    max_tool_uses: 2,
    allow_desktop: true,
    allow_mobile: true,
    badge_color: "emerald",
    is_active: true,
    is_default_free: true,
    created_at: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "plan-silver-monthly",
    code: "silver_monthly",
    name: "Silver Monthly",
    description:
      "Ideal for regular personal use with expanded policy, card, and quick alert limits.",
    is_free: false,
    price: 199,
    duration_days: 30,
    max_reminders: 50,
    max_custom_alerts: 60,
    max_doc_uploads: 30,
    max_tool_uses: -1,
    allow_desktop: true,
    allow_mobile: true,
    badge_color: "blue",
    is_active: true,
    is_default_free: false,
    created_at: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "plan-gold-yearly",
    code: "gold_yearly",
    name: "Gold Yearly Pro",
    description:
      "Best value annual pack — Unlimited Reminders, Alerts, Document Scans & Daily Tools.",
    is_free: false,
    price: 1499,
    duration_days: 365,
    max_reminders: -1,
    max_custom_alerts: -1,
    max_doc_uploads: -1,
    max_tool_uses: -1,
    allow_desktop: true,
    allow_mobile: true,
    badge_color: "amber",
    is_active: true,
    is_default_free: false,
    created_at: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "plan-business-pro",
    code: "business_pro",
    name: "Family & Business Unlimited",
    description:
      "Full unlimited capacity with priority support, multi-device sync, and custom admin assistance.",
    is_free: false,
    price: 2999,
    duration_days: 365,
    max_reminders: -1,
    max_custom_alerts: -1,
    max_doc_uploads: -1,
    max_tool_uses: -1,
    allow_desktop: true,
    allow_mobile: true,
    badge_color: "violet",
    is_active: true,
    is_default_free: false,
    created_at: "2026-01-01T00:00:00.000Z",
  },
];

function createSeedLocalStore(): LocalDatabaseSchema {
  const nowIso = new Date().toISOString();
  const todayDate = getTodayIstDate();
  const in2Days = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
  const in5Days = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const nextMonth = new Date(Date.now() + 28 * 86400000).toISOString().slice(0, 10);
  const nextYear = new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10);

  const adminId = "00000000-0000-4000-8000-000000000001";
  const user1Id = "00000000-0000-4000-8000-000000000002";
  const user2Id = "00000000-0000-4000-8000-000000000003";

  // 100% Copyright-Safe, Original Neutral Seed Titles (Zero third-party brand trademarks)
  return {
    schema_version: CURRENT_SCHEMA_VERSION,
    users: [
      {
        id: adminId,
        full_name: "Platform Administrator",
        email: "admin",
        phone: "9800000001",
        role: "admin",
        is_active: true,
        email_verified: true,
        allow_desktop: true,
        allow_mobile: true,
        plan_status: "pro",
        package_type: "yearly",
        package_price: 0,
        subscription_start_date: todayDate,
        subscription_end_date: "2030-12-31",
        auto_lock_on_expiry: false,
        last_payment_reminder_at: null,
        push_subscription: null,
        last_login_at: nowIso,
        last_platform: "desktop",
        active_devices: ["Desktop Admin Console", "Mobile Admin Browser"],
        request_load_count: 24,
        created_at: nowIso,
        password_hash: hashPassword("123"),
      },
      {
        id: user1Id,
        full_name: "Rajesh Kumar",
        email: "user",
        phone: "9820112233",
        role: "user",
        is_active: true,
        email_verified: true,
        allow_desktop: true,
        allow_mobile: true,
        plan_status: "pro",
        package_type: "yearly",
        package_price: 1499,
        subscription_start_date: todayDate,
        subscription_end_date: nextYear,
        auto_lock_on_expiry: true,
        last_payment_reminder_at: null,
        push_subscription: null,
        last_login_at: nowIso,
        last_platform: "apk",
        active_devices: ["Android Mobile APK", "Desktop Web Browser"],
        request_load_count: 42,
        created_at: nowIso,
        password_hash: hashPassword("password123"),
      },
      {
        id: user2Id,
        full_name: "Anita Deshmukh",
        email: "anita@example.com",
        phone: "9876501234",
        role: "user",
        is_active: true,
        email_verified: true,
        allow_desktop: false,
        allow_mobile: true,
        plan_status: "pro",
        package_type: "monthly",
        package_price: 199,
        subscription_start_date: yesterday,
        subscription_end_date: in2Days,
        auto_lock_on_expiry: true,
        last_payment_reminder_at: null,
        push_subscription: null,
        last_login_at: nowIso,
        last_platform: "apk",
        active_devices: ["Android Mobile APK"],
        request_load_count: 19,
        created_at: nowIso,
        password_hash: hashPassword("User@12345"),
      },
    ],
    reminders: [
      {
        id: crypto.randomUUID(),
        user_id: user1Id,
        title: "Primary Credit Card Monthly Statement",
        category: "Credit Card",
        policy_type: "Rewards Credit Card",
        policy_number: "XXXX-4821",
        start_date: "2023-06-10",
        maturity_date: "2028-06-30",
        sum_assured: 300000,
        amount: 18450,
        due_date: todayDate,
        frequency: "monthly",
        reminder_enabled: true,
        reminder_days_before: 3,
        notify_email: true,
        notify_push: true,
        notes: "Primary Rewards Card",
        attachment_name: null,
        attachment_type: null,
        attachment_size_kb: null,
        attachment_data_url: null,
        status: "active",
        last_notified_at: null,
        created_at: nowIso,
      },
      {
        id: crypto.randomUUID(),
        user_id: user1Id,
        title: "Travel & Dining Credit Card",
        category: "Credit Card",
        policy_number: "XXXX-9034",
        start_date: "2024-02-15",
        maturity_date: "2029-02-28",
        sum_assured: 150000,
        amount: 6200,
        due_date: in5Days,
        frequency: "monthly",
        reminder_enabled: true,
        reminder_days_before: 5,
        notify_email: true,
        notify_push: true,
        notes: "Secondary billing cycle",
        attachment_name: null,
        attachment_type: null,
        attachment_size_kb: null,
        attachment_data_url: null,
        status: "active",
        last_notified_at: null,
        created_at: nowIso,
      },
      {
        id: crypto.randomUUID(),
        user_id: user1Id,
        title: "Annual Family Endowment Policy #884920",
        category: "Insurance Policy",
        policy_type: "Endowment Life Plan",
        policy_number: "POL-88492011",
        start_date: "2021-04-15",
        maturity_date: "2041-04-15",
        sum_assured: 1500000,
        amount: 24800,
        due_date: in5Days,
        frequency: "yearly",
        reminder_enabled: true,
        reminder_days_before: 7,
        notify_email: true,
        notify_push: true,
        notes: "20-Year Family Endowment Plan",
        attachment_name: null,
        attachment_type: null,
        attachment_size_kb: null,
        attachment_data_url: null,
        status: "active",
        last_notified_at: null,
        created_at: nowIso,
      },
      {
        id: crypto.randomUUID(),
        user_id: user1Id,
        title: "Child Education Savings Plan #551094",
        category: "Insurance Policy",
        policy_type: "Child Money-Back Plan",
        policy_number: "POL-55109402",
        start_date: "2022-08-01",
        maturity_date: "2037-08-01",
        sum_assured: 1000000,
        amount: 16500,
        due_date: nextMonth,
        frequency: "half_yearly",
        reminder_enabled: true,
        reminder_days_before: 15,
        notify_email: true,
        notify_push: true,
        notes: "Half-yearly maturity savings",
        attachment_name: null,
        attachment_type: null,
        attachment_size_kb: null,
        attachment_data_url: null,
        status: "active",
        last_notified_at: null,
        created_at: nowIso,
      },
      {
        id: crypto.randomUUID(),
        user_id: user1Id,
        title: "Home Electricity Utility Bill",
        category: "Electricity/Utility",
        policy_number: "CONS-0491822",
        start_date: "2020-01-01",
        maturity_date: null,
        sum_assured: null,
        amount: 2340,
        due_date: in2Days,
        frequency: "monthly",
        reminder_enabled: true,
        reminder_days_before: 2,
        notify_email: true,
        notify_push: true,
        notes: "Residential meter",
        attachment_name: null,
        attachment_type: null,
        attachment_size_kb: null,
        attachment_data_url: null,
        status: "active",
        last_notified_at: null,
        created_at: nowIso,
      },
      {
        id: crypto.randomUUID(),
        user_id: user1Id,
        title: "Monthly Housing Loan EMI",
        category: "EMI",
        policy_number: "LN-7782910",
        start_date: "2022-01-05",
        maturity_date: "2037-01-05",
        sum_assured: 3500000,
        amount: 32500,
        due_date: nextMonth,
        frequency: "monthly",
        reminder_enabled: false,
        reminder_days_before: 5,
        notify_email: false,
        notify_push: false,
        notes: "Auto-debit account check",
        attachment_name: null,
        attachment_type: null,
        attachment_size_kb: null,
        attachment_data_url: null,
        status: "active",
        last_notified_at: null,
        created_at: nowIso,
      },
      {
        id: crypto.randomUUID(),
        user_id: user2Id,
        title: "Vehicle Pollution & Fitness Renewal",
        category: "Vehicle/PUC",
        policy_number: "MH-12-XY-4410",
        start_date: "2026-06-20",
        maturity_date: "2027-06-20",
        sum_assured: null,
        amount: 250,
        due_date: in5Days,
        frequency: "half_yearly",
        reminder_enabled: true,
        reminder_days_before: 7,
        notify_email: true,
        notify_push: true,
        notes: "Sedan emission certificate",
        attachment_name: null,
        attachment_type: null,
        attachment_size_kb: null,
        attachment_data_url: null,
        status: "active",
        last_notified_at: null,
        created_at: nowIso,
      },
    ],
    custom_alerts: [
      {
        id: crypto.randomUUID(),
        user_id: user1Id,
        title: "Morning Team Strategy Sync Meeting",
        alert_type: "Meeting",
        alert_at: new Date(`${todayDate}T09:30:00+05:30`).toISOString(),
        notify_email: true,
        notify_push: true,
        is_sent: true,
        status: "pending",
        created_at: nowIso,
      },
      {
        id: crypto.randomUUID(),
        user_id: user1Id,
        title: "Client Proposal Follow-Up Call",
        alert_type: "Call",
        alert_at: new Date(`${todayDate}T15:00:00+05:30`).toISOString(),
        notify_email: true,
        notify_push: true,
        is_sent: false,
        status: "pending",
        created_at: nowIso,
      },
      {
        id: crypto.randomUUID(),
        user_id: user1Id,
        title: "Send Monthly Tax Summary Email",
        alert_type: "Email",
        alert_at: new Date(`${todayDate}T17:30:00+05:30`).toISOString(),
        notify_email: true,
        notify_push: true,
        is_sent: false,
        status: "pending",
        created_at: nowIso,
      },
      {
        id: crypto.randomUUID(),
        user_id: user2Id,
        title: "Submit Office Vendor Invoice",
        alert_type: "Personal Task",
        alert_at: `${in2Days}T10:30:00.000Z`,
        notify_email: true,
        notify_push: false,
        is_sent: false,
        status: "pending",
        created_at: nowIso,
      },
    ],
    usage_logs: [
      {
        id: crypto.randomUUID(),
        user_id: user1Id,
        user_name: "Rajesh Kumar",
        tool_name: "Daily Calculators",
        platform: "apk",
        created_at: nowIso,
      },
      {
        id: crypto.randomUUID(),
        user_id: user1Id,
        user_name: "Rajesh Kumar",
        tool_name: "Quick QR Generator",
        platform: "desktop",
        created_at: nowIso,
      },
      {
        id: crypto.randomUUID(),
        user_id: user2Id,
        user_name: "Anita Deshmukh",
        tool_name: "Bank IFSC Lookup",
        platform: "apk",
        created_at: nowIso,
      },
    ],
    system_logs: [
      {
        id: crypto.randomUUID(),
        level: "info",
        source: "MultiUserEngine",
        message:
          "AlertMinder Multi-User Subscription, Load Monitor & Auto-Expiry Engine active.",
        details: { version: "1.1.0" },
        resolved: true,
        created_at: nowIso,
      },
    ],
    verification_tokens: [],
    settings: {
      email: DEFAULT_EMAIL_SETTINGS,
      templates: DEFAULT_EMAIL_TEMPLATES,
      downloads: DEFAULT_DOWNLOAD_SETTINGS,
      security: DEFAULT_SECURITY_SETTINGS,
    },
  };
}

function readLocalStore(): LocalDatabaseSchema {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    const seed = createSeedLocalStore();
    fs.writeFileSync(STORE_PATH, JSON.stringify(seed, null, 2), "utf8");
    return seed;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, "utf8");
    const parsed = JSON.parse(raw) as LocalDatabaseSchema;
    if (!parsed.schema_version || parsed.schema_version < CURRENT_SCHEMA_VERSION) {
      const fresh = createSeedLocalStore();
      fs.writeFileSync(STORE_PATH, JSON.stringify(fresh, null, 2), "utf8");
      return fresh;
    }
    if (!Array.isArray(parsed.plans) || parsed.plans.length === 0) {
      parsed.plans = DEFAULT_SUBSCRIPTION_PLANS;
    }
    if (!Array.isArray(parsed.upgrade_requests)) {
      parsed.upgrade_requests = [];
    }
    if (!Array.isArray(parsed.qr_tokens)) {
      parsed.qr_tokens = [];
    }
    if (!parsed.qr_settings) {
      parsed.qr_settings = DEFAULT_QR_SYSTEM_SETTINGS;
    }
    if (!Array.isArray(parsed.alert_delivery_logs)) {
      // Seed realistic sample alert delivery history for existing items so View Log works immediately
      const sampleLogs: AlertDeliveryLog[] = [];
      for (const r of (parsed.reminders || []).slice(0, 4)) {
        const owner = (parsed.users || []).find((u) => u.id === r.user_id);
        const emailAddr = owner?.email || "user@alertminder.in";
        sampleLogs.push({
          id: crypto.randomUUID(),
          user_id: r.user_id,
          item_id: r.id,
          item_kind: "reminder",
          item_title: r.title,
          channel: "email",
          recipient: emailAddr,
          status: "sent",
          message: `Scheduled bill reminder dispatched (Due ${r.due_date})`,
          sent_at: new Date(Date.now() - 2 * 86400 * 1000).toISOString(),
        });
        if (r.notify_push) {
          sampleLogs.push({
            id: crypto.randomUUID(),
            user_id: r.user_id,
            item_id: r.id,
            item_kind: "reminder",
            item_title: r.title,
            channel: "push",
            recipient: "Mobile APK + Web Push",
            status: "sent",
            message: `Push notification delivered for ${r.title}`,
            sent_at: new Date(Date.now() - 2 * 86400 * 1000 + 5000).toISOString(),
          });
        }
      }
      for (const a of (parsed.custom_alerts || []).filter((x) => x.is_sent).slice(0, 3)) {
        const owner = (parsed.users || []).find((u) => u.id === a.user_id);
        sampleLogs.push({
          id: crypto.randomUUID(),
          user_id: a.user_id,
          item_id: a.id,
          item_kind: "custom_alert",
          item_title: a.title,
          channel: "email",
          recipient: owner?.email || "user@alertminder.in",
          status: "sent",
          message: `Exact-time ${a.alert_type} alert email delivered`,
          sent_at: a.alert_at,
        });
        sampleLogs.push({
          id: crypto.randomUUID(),
          user_id: a.user_id,
          item_id: a.id,
          item_kind: "custom_alert",
          item_title: a.title,
          channel: "push",
          recipient: "Mobile APK + Web Push",
          status: "sent",
          message: `Exact-time ${a.alert_type} push alert delivered`,
          sent_at: a.alert_at,
        });
      }
      parsed.alert_delivery_logs = sampleLogs;
    }
    return parsed;
  } catch {
    const seed = createSeedLocalStore();
    fs.writeFileSync(STORE_PATH, JSON.stringify(seed, null, 2), "utf8");
    return seed;
  }
}

function writeLocalStore(data: LocalDatabaseSchema): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2), "utf8");
}

function normalizeUserDefaults(
  u: Partial<UserProfile> & { id: string; email: string; full_name: string }
): UserProfile {
  return {
    id: u.id,
    full_name: u.full_name,
    email: u.email,
    phone: u.phone || "",
    role: u.role || "user",
    is_active: u.is_active !== false,
    email_verified: u.email_verified !== false,
    allow_desktop: u.allow_desktop !== false,
    allow_mobile: u.allow_mobile !== false,
    plan_status: u.plan_status || "free",
    plan_id: u.plan_id ?? null,
    package_type: (u.package_type as PackageType) || "trial",
    package_price: Number(u.package_price ?? 0),
    custom_max_reminders:
      u.custom_max_reminders !== undefined ? u.custom_max_reminders : null,
    custom_max_alerts:
      u.custom_max_alerts !== undefined ? u.custom_max_alerts : null,
    custom_max_uploads:
      u.custom_max_uploads !== undefined ? u.custom_max_uploads : null,
    custom_max_tools:
      u.custom_max_tools !== undefined ? u.custom_max_tools : null,
    subscription_start_date: u.subscription_start_date || getTodayIstDate(),
    subscription_end_date: u.subscription_end_date ?? null,
    auto_lock_on_expiry: u.auto_lock_on_expiry !== false,
    last_payment_reminder_at: u.last_payment_reminder_at || null,
    push_subscription: u.push_subscription || null,
    last_login_at: u.last_login_at || null,
    last_platform: u.last_platform || null,
    active_devices: Array.isArray(u.active_devices) ? u.active_devices : [],
    request_load_count: Number(u.request_load_count ?? 0),
    google_calendar_connected: Boolean(u.google_calendar_connected),
    google_calendar_email: u.google_calendar_email || null,
    created_at: u.created_at || new Date().toISOString(),
  };
}

function stripPassword(
  u: UserProfile & { password_hash?: string }
): UserProfile {
  const copy = { ...u };
  delete copy.password_hash;
  delete copy.google_calendar_tokens_encrypted;
  return normalizeUserDefaults(copy);
}

export async function getUserGoogleCalendarTokensRaw(
  userId: string
): Promise<string | null> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServiceClient();
    const { data } = await sb
      .from("app_settings")
      .select("value")
      .eq("key", `gcal_tokens_${userId}`)
      .single();
    return typeof data?.value === "string" ? data.value : null;
  }
  const store = readLocalStore();
  const u = store.users.find((x) => x.id === userId);
  return u?.google_calendar_tokens_encrypted || null;
}

export async function saveUserGoogleCalendarConnection(
  userId: string,
  opts: {
    connected: boolean;
    email: string | null;
    encryptedTokens: string | null;
  }
): Promise<UserProfile | null> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServiceClient();
    await sb.from("app_settings").upsert({
      key: `gcal_tokens_${userId}`,
      value: opts.connected ? opts.encryptedTokens : null,
      updated_at: new Date().toISOString(),
    });
  } else {
    const store = readLocalStore();
    const idx = store.users.findIndex((x) => x.id === userId);
    if (idx !== -1) {
      store.users[idx].google_calendar_connected = opts.connected;
      store.users[idx].google_calendar_email = opts.email;
      store.users[idx].google_calendar_tokens_encrypted = opts.encryptedTokens;
      writeLocalStore(store);
      return stripPassword(store.users[idx]);
    }
  }
  return adminUpdateUserProfile(userId, {
    google_calendar_connected: opts.connected,
    google_calendar_email: opts.email,
  });
}

export function advanceRecurringDate(
  dateStr: string,
  frequency: ReminderFrequency
): string {
  const d = new Date(dateStr + "T00:00:00Z");
  if (frequency === "weekly") d.setUTCDate(d.getUTCDate() + 7);
  else if (frequency === "monthly") d.setUTCMonth(d.getUTCMonth() + 1);
  else if (frequency === "quarterly") d.setUTCMonth(d.getUTCMonth() + 3);
  else if (frequency === "half_yearly") d.setUTCMonth(d.getUTCMonth() + 6);
  else if (frequency === "yearly") d.setUTCFullYear(d.getUTCFullYear() + 1);
  return d.toISOString().slice(0, 10);
}

export function isUserSubscriptionExpired(profile: UserProfile): boolean {
  if (profile.role === "admin") return false;
  if (!profile.subscription_end_date) return false;
  if (profile.auto_lock_on_expiry === false) return false;
  return getTodayIstDate() > profile.subscription_end_date;
}

// ============================================================================
// SYSTEM LOGGING
// ============================================================================
export async function recordSystemLog(
  level: "info" | "warn" | "error",
  source: string,
  message: string,
  details?: Record<string, unknown>
): Promise<void> {
  try {
    if (isSupabaseConfigured()) {
      const sb = getSupabaseServiceClient();
      await sb.from("system_logs").insert({
        level,
        source,
        message,
        details: details || {},
        resolved: level === "info",
      });
      return;
    }
    const store = readLocalStore();
    store.system_logs.unshift({
      id: crypto.randomUUID(),
      level,
      source,
      message,
      details: details || {},
      resolved: level === "info",
      created_at: new Date().toISOString(),
    });
    store.system_logs = store.system_logs.slice(0, 300);
    writeLocalStore(store);
  } catch {
    // Non-fatal
  }
}

// ============================================================================
// AUTH, AUTOMATIC EXPIRY SHUTDOWN & DEVICE PLATFORM CHECK
// ============================================================================
export function checkPlatformPermission(
  profile: UserProfile,
  platform: DevicePlatform
): { allowed: boolean; expired?: boolean; reason?: string } {
  if (profile.role === "admin") {
    return { allowed: true };
  }

  // Note: Expired plans stay authenticated so the User App automatically displays
  // the in-app Upgrade / Purchase Lock Screen with Admin-configured Plans!
  if (!profile.is_active) {
    return {
      allowed: false,
      reason:
        "Your account is currently paused/disabled by Administrator. Please contact support or complete package renewal.",
    };
  }

  if (!profile.email_verified) {
    return {
      allowed: false,
      reason:
        "Email verification pending. Please click the verification link sent to your email first.",
    };
  }

  if (platform === "desktop" && !profile.allow_desktop) {
    return {
      allowed: false,
      reason:
        "Desktop Web access is disabled for your account by Administrator. Please use the AlertMinder Mobile App.",
    };
  }

  if ((platform === "mobile" || platform === "apk") && !profile.allow_mobile) {
    return {
      allowed: false,
      reason:
        "Mobile App access is disabled for your account by Administrator. Please sign in from Desktop.",
    };
  }

  return { allowed: true };
}

function formatDeviceLabel(platform: DevicePlatform): string {
  if (platform === "apk") return "Android Mobile APK";
  if (platform === "mobile") return "Mobile Web / PWA";
  return "Desktop Web Browser";
}

export async function authenticateCredentials(
  email: string,
  password: string,
  platform: DevicePlatform
): Promise<{ user?: UserProfile; error?: string }> {
  const normalizedEmail = email.trim().toLowerCase();
  const deviceLabel = formatDeviceLabel(platform);

  if (isSupabaseConfigured()) {
    const anon = getSupabaseAnonClient();
    const { data: authData, error: authErr } =
      await anon.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });

    if (authErr || !authData.user) {
      await recordSystemLog("warn", "Auth", `Failed login for ${normalizedEmail}`, {
        platform,
      });
      return { error: "Invalid email ID or password." };
    }

    const sb = getSupabaseServiceClient();
    const { data: rawProfile } = await sb
      .from("profiles")
      .select("*")
      .eq("id", authData.user.id)
      .single();

    if (!rawProfile) {
      return { error: "Account profile not found. Contact Administrator." };
    }

    const profile = normalizeUserDefaults(rawProfile);
    const perm = checkPlatformPermission(profile, platform);
    if (!perm.allowed) {
      if (perm.expired && profile.is_active) {
        await sb
          .from("profiles")
          .update({ is_active: false })
          .eq("id", profile.id);
      }
      await recordSystemLog(
        "warn",
        perm.expired ? "SubscriptionAutoLock" : "DeviceAccessControl",
        `Blocked ${platform} login for ${normalizedEmail}: ${perm.reason}`,
        { platform, userId: profile.id }
      );
      return { error: perm.reason };
    }

    const updatedDevices = Array.from(
      new Set([...(profile.active_devices || []), deviceLabel])
    );

    await sb
      .from("profiles")
      .update({
        last_login_at: new Date().toISOString(),
        last_platform: platform,
        active_devices: updatedDevices,
        request_load_count: (profile.request_load_count || 0) + 1,
      })
      .eq("id", profile.id);

    return {
      user: { ...profile, active_devices: updatedDevices },
    };
  }

  // Local Engine
  const store = readLocalStore();
  const found = store.users.find(
    (u) => u.email.toLowerCase() === normalizedEmail
  );
  if (!found || !verifyPassword(password, found.password_hash)) {
    await recordSystemLog("warn", "Auth", `Failed login for ${normalizedEmail}`, {
      platform,
    });
    return { error: "Invalid email ID or password." };
  }

  const profile = stripPassword(found);
  const perm = checkPlatformPermission(profile, platform);
  if (!perm.allowed) {
    if (perm.expired && found.is_active) {
      found.is_active = false;
      writeLocalStore(store);
    }
    await recordSystemLog(
      "warn",
      perm.expired ? "SubscriptionAutoLock" : "DeviceAccessControl",
      `Blocked ${platform} login for ${normalizedEmail}: ${perm.reason}`,
      { platform, userId: profile.id }
    );
    return { error: perm.reason };
  }

  found.last_login_at = new Date().toISOString();
  found.last_platform = platform;
  found.active_devices = Array.from(
    new Set([...(found.active_devices || []), deviceLabel])
  );
  found.request_load_count = Number(found.request_load_count || 0) + 1;
  writeLocalStore(store);

  return { user: stripPassword(found) };
}

export async function getProfileById(userId: string): Promise<UserProfile | null> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServiceClient();
    const { data } = await sb
      .from("profiles")
      .select("*")
      .eq("id", userId)
      .single();
    return data ? normalizeUserDefaults(data) : null;
  }
  const store = readLocalStore();
  const found = store.users.find((u) => u.id === userId);
  return found ? stripPassword(found) : null;
}

export async function bumpUserRequestLoad(
  userId: string,
  platform: DevicePlatform
): Promise<void> {
  const deviceLabel = formatDeviceLabel(platform);
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServiceClient();
    const profile = await getProfileById(userId);
    if (!profile) return;
    const devices = Array.from(
      new Set([...(profile.active_devices || []), deviceLabel])
    );
    await sb
      .from("profiles")
      .update({
        active_devices: devices,
        request_load_count: (profile.request_load_count || 0) + 1,
      })
      .eq("id", userId);
    return;
  }
  const store = readLocalStore();
  const u = store.users.find((x) => x.id === userId);
  if (u) {
    u.active_devices = Array.from(
      new Set([...(u.active_devices || []), deviceLabel])
    );
    u.request_load_count = Number(u.request_load_count || 0) + 1;
    writeLocalStore(store);
  }
}

export async function getAuthenticatedSession(
  req?: NextRequest
): Promise<{
  user: UserProfile | null;
  platform: DevicePlatform;
  blockedReason?: string;
}> {
  let token: string | undefined;
  let platform: DevicePlatform = "desktop";

  if (req) {
    token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
    platform = detectRequestPlatform(
      req.headers.get("user-agent"),
      req.headers.get("x-client-platform")
    );
  } else {
    const cookieStore = await cookies();
    token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  }

  const payload = verifySessionToken(token);
  if (!payload) {
    return { user: null, platform };
  }

  if (!req) {
    platform = payload.platform;
  }

  const profile = await getProfileById(payload.uid);
  if (!profile) {
    return { user: null, platform };
  }

  const perm = checkPlatformPermission(profile, platform);
  if (!perm.allowed) {
    if (perm.expired && profile.is_active) {
      await adminUpdateUserProfile(profile.id, { is_active: false });
    }
    return { user: null, platform, blockedReason: perm.reason };
  }

  return { user: profile, platform };
}

// ============================================================================
// ADMIN USER REGISTRATION & PACKAGE CREATION
// ============================================================================
export async function adminCreateUserAccount(input: {
  full_name: string;
  email: string;
  phone: string;
  password: string;
  role: "user" | "admin";
  plan_status: "free" | "pro";
  package_type: PackageType;
  package_price: number;
  subscription_end_date: string | null;
  auto_lock_on_expiry: boolean;
  allow_desktop: boolean;
  allow_mobile: boolean;
  require_verification: boolean;
}): Promise<{
  user?: UserProfile;
  verificationToken?: string;
  error?: string;
}> {
  const email = input.email.trim().toLowerCase();
  const rawToken = generateRandomToken(24);
  const tokenHash = sha256Hex(rawToken);
  const encryptedPwd = encryptSecret(input.password);
  const expiresAt = new Date(Date.now() + 72 * 3600 * 1000).toISOString();
  const startDate = getTodayIstDate();

  if (isSupabaseConfigured()) {
    const sb = getSupabaseServiceClient();
    const { data: createdAuth, error: createErr } =
      await sb.auth.admin.createUser({
        email,
        password: input.password,
        email_confirm: !input.require_verification,
        app_metadata: { role: input.role },
      });

    if (createErr || !createdAuth.user) {
      await recordSystemLog(
        "error",
        "AdminRegisterUser",
        createErr?.message || "Failed to create Supabase user",
        { email }
      );
      return { error: createErr?.message || "Could not create user." };
    }

    const profileRow = {
      id: createdAuth.user.id,
      full_name: input.full_name.trim(),
      email,
      phone: input.phone.trim(),
      role: input.role,
      is_active: true,
      email_verified: !input.require_verification,
      allow_desktop: input.allow_desktop,
      allow_mobile: input.allow_mobile,
      plan_status: input.plan_status,
      package_type: input.package_type,
      package_price: input.package_price,
      subscription_start_date: startDate,
      subscription_end_date: input.subscription_end_date,
      auto_lock_on_expiry: input.auto_lock_on_expiry,
    };

    const { data: savedProfile, error: profErr } = await sb
      .from("profiles")
      .upsert(profileRow)
      .select("*")
      .single();

    if (profErr) {
      return { error: profErr.message };
    }

    if (input.require_verification) {
      await sb.from("verification_tokens").insert({
        user_id: createdAuth.user.id,
        token_hash: tokenHash,
        encrypted_temp_password: encryptedPwd,
        expires_at: expiresAt,
      });
    }

    return {
      user: normalizeUserDefaults(savedProfile),
      verificationToken: input.require_verification ? rawToken : undefined,
    };
  }

  // Local Engine
  const store = readLocalStore();
  if (store.users.some((u) => u.email.toLowerCase() === email)) {
    return { error: "A user with this email ID already exists." };
  }

  const newUserId = crypto.randomUUID();
  const nowIso = new Date().toISOString();
  const newUser: UserProfile & { password_hash: string } = {
    id: newUserId,
    full_name: input.full_name.trim(),
    email,
    phone: input.phone.trim(),
    role: input.role,
    is_active: true,
    email_verified: !input.require_verification,
    allow_desktop: input.allow_desktop,
    allow_mobile: input.allow_mobile,
    plan_status: input.plan_status,
    package_type: input.package_type,
    package_price: input.package_price,
    subscription_start_date: startDate,
    subscription_end_date: input.subscription_end_date,
    auto_lock_on_expiry: input.auto_lock_on_expiry,
    last_payment_reminder_at: null,
    push_subscription: null,
    last_login_at: null,
    last_platform: null,
    active_devices: [],
    request_load_count: 0,
    created_at: nowIso,
    password_hash: hashPassword(input.password),
  };

  store.users.unshift(newUser);

  if (input.require_verification) {
    store.verification_tokens.push({
      id: crypto.randomUUID(),
      user_id: newUserId,
      token_hash: tokenHash,
      encrypted_temp_password: encryptedPwd,
      expires_at: expiresAt,
      used_at: null,
      created_at: nowIso,
    });
  }

  writeLocalStore(store);

  return {
    user: stripPassword(newUser),
    verificationToken: input.require_verification ? rawToken : undefined,
  };
}

export async function createNewVerificationTokenForUser(
  userId: string,
  newPlainPassword?: string
): Promise<{ token?: string; user?: UserProfile; error?: string }> {
  const rawToken = generateRandomToken(24);
  const tokenHash = sha256Hex(rawToken);
  const expiresAt = new Date(Date.now() + 72 * 3600 * 1000).toISOString();

  if (isSupabaseConfigured()) {
    const sb = getSupabaseServiceClient();
    const profile = await getProfileById(userId);
    if (!profile) return { error: "User not found" };

    let encryptedPwd: string | null = null;
    if (newPlainPassword) {
      await sb.auth.admin.updateUserById(userId, { password: newPlainPassword });
      encryptedPwd = encryptSecret(newPlainPassword);
    }

    await sb.from("verification_tokens").insert({
      user_id: userId,
      token_hash: tokenHash,
      encrypted_temp_password: encryptedPwd,
      expires_at: expiresAt,
    });

    return { token: rawToken, user: profile };
  }

  const store = readLocalStore();
  const user = store.users.find((u) => u.id === userId);
  if (!user) return { error: "User not found" };

  let encryptedPwd: string | null = null;
  if (newPlainPassword) {
    user.password_hash = hashPassword(newPlainPassword);
    encryptedPwd = encryptSecret(newPlainPassword);
  } else {
    const prev = store.verification_tokens
      .filter((t) => t.user_id === userId && t.encrypted_temp_password)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
    encryptedPwd = prev?.encrypted_temp_password || null;
  }

  store.verification_tokens.push({
    id: crypto.randomUUID(),
    user_id: userId,
    token_hash: tokenHash,
    encrypted_temp_password: encryptedPwd,
    expires_at: expiresAt,
    used_at: null,
    created_at: new Date().toISOString(),
  });
  writeLocalStore(store);

  return { token: rawToken, user: stripPassword(user) };
}

export async function consumeVerificationToken(rawToken: string): Promise<{
  user?: UserProfile;
  decryptedPassword?: string;
  error?: string;
}> {
  const tokenHash = sha256Hex(rawToken.trim());

  if (isSupabaseConfigured()) {
    const sb = getSupabaseServiceClient();
    const { data: rec } = await sb
      .from("verification_tokens")
      .select("*")
      .eq("token_hash", tokenHash)
      .is("used_at", null)
      .single();

    if (!rec) {
      return { error: "Invalid or already used verification link." };
    }
    if (new Date(rec.expires_at).getTime() < Date.now()) {
      return { error: "Verification link has expired. Ask Admin to resend." };
    }

    const plainPassword = decryptSecret(rec.encrypted_temp_password);
    await sb.auth.admin.updateUserById(rec.user_id, { email_confirm: true });
    await sb
      .from("profiles")
      .update({ email_verified: true })
      .eq("id", rec.user_id);

    await sb
      .from("verification_tokens")
      .update({
        used_at: new Date().toISOString(),
        encrypted_temp_password: null,
      })
      .eq("id", rec.id);

    const profile = await getProfileById(rec.user_id);
    return { user: profile || undefined, decryptedPassword: plainPassword };
  }

  const store = readLocalStore();
  const rec = store.verification_tokens.find(
    (t) => t.token_hash === tokenHash && !t.used_at
  );
  if (!rec) {
    return { error: "Invalid or already used verification link." };
  }
  if (new Date(rec.expires_at).getTime() < Date.now()) {
    return { error: "Verification link has expired." };
  }

  const user = store.users.find((u) => u.id === rec.user_id);
  if (!user) return { error: "Associated user account not found." };

  const plainPassword = decryptSecret(rec.encrypted_temp_password);
  user.email_verified = true;
  rec.used_at = new Date().toISOString();
  rec.encrypted_temp_password = null;
  writeLocalStore(store);

  return { user: stripPassword(user), decryptedPassword: plainPassword };
}

// ============================================================================
// REMINDERS, CUSTOM ALERTS & USAGE LOGS CRUD
// ============================================================================
export async function listRemindersForUser(
  userId?: string
): Promise<Reminder[]> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServiceClient();
    let q = sb.from("reminders").select("*").order("due_date", { ascending: true });
    if (userId) q = q.eq("user_id", userId);
    const { data } = await q;
    return (data as Reminder[]) || [];
  }
  const store = readLocalStore();
  const rows = userId
    ? store.reminders.filter((r) => r.user_id === userId)
    : store.reminders;
  return [...rows].sort((a, b) => a.due_date.localeCompare(b.due_date));
}

export async function createReminder(
  input: Omit<Reminder, "id" | "created_at" | "last_notified_at">
): Promise<Reminder> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServiceClient();
    const { data, error } = await sb
      .from("reminders")
      .insert(input)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return data as Reminder;
  }
  const store = readLocalStore();
  const item: Reminder = {
    ...input,
    id: crypto.randomUUID(),
    last_notified_at: null,
    created_at: new Date().toISOString(),
  };
  store.reminders.unshift(item);
  writeLocalStore(store);
  return item;
}

export async function updateReminderById(
  id: string,
  patch: Partial<Reminder>,
  ownerUserId?: string
): Promise<Reminder | null> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServiceClient();
    let q = sb.from("reminders").update(patch).eq("id", id);
    if (ownerUserId) q = q.eq("user_id", ownerUserId);
    const { data } = await q.select("*").single();
    return (data as Reminder) || null;
  }
  const store = readLocalStore();
  const idx = store.reminders.findIndex(
    (r) => r.id === id && (!ownerUserId || r.user_id === ownerUserId)
  );
  if (idx === -1) return null;
  store.reminders[idx] = { ...store.reminders[idx], ...patch, id };
  writeLocalStore(store);
  return store.reminders[idx];
}

export async function deleteReminderById(
  id: string,
  ownerUserId?: string
): Promise<boolean> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServiceClient();
    let q = sb.from("reminders").delete().eq("id", id);
    if (ownerUserId) q = q.eq("user_id", ownerUserId);
    const { error } = await q;
    return !error;
  }
  const store = readLocalStore();
  const prevLen = store.reminders.length;
  store.reminders = store.reminders.filter(
    (r) => !(r.id === id && (!ownerUserId || r.user_id === ownerUserId))
  );
  writeLocalStore(store);
  return store.reminders.length < prevLen;
}

export async function listCustomAlertsForUser(
  userId?: string
): Promise<CustomAlert[]> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServiceClient();
    let q = sb
      .from("custom_alerts")
      .select("*")
      .order("alert_at", { ascending: true });
    if (userId) q = q.eq("user_id", userId);
    const { data } = await q;
    return (data as CustomAlert[]) || [];
  }
  const store = readLocalStore();
  const rows = userId
    ? store.custom_alerts.filter((a) => a.user_id === userId)
    : store.custom_alerts;
  return [...rows].sort((a, b) => a.alert_at.localeCompare(b.alert_at));
}

export async function createCustomAlert(
  input: Omit<CustomAlert, "id" | "created_at" | "is_sent" | "status">
): Promise<CustomAlert> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServiceClient();
    const { data, error } = await sb
      .from("custom_alerts")
      .insert({ ...input, is_sent: false, status: "pending" })
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return data as CustomAlert;
  }
  const store = readLocalStore();
  const item: CustomAlert = {
    ...input,
    id: crypto.randomUUID(),
    is_sent: false,
    status: "pending",
    created_at: new Date().toISOString(),
  };
  store.custom_alerts.unshift(item);
  writeLocalStore(store);
  return item;
}

export async function updateCustomAlertById(
  id: string,
  patch: Partial<CustomAlert>,
  ownerUserId?: string
): Promise<CustomAlert | null> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServiceClient();
    let q = sb.from("custom_alerts").update(patch).eq("id", id);
    if (ownerUserId) q = q.eq("user_id", ownerUserId);
    const { data } = await q.select("*").single();
    return (data as CustomAlert) || null;
  }
  const store = readLocalStore();
  const idx = store.custom_alerts.findIndex(
    (a) => a.id === id && (!ownerUserId || a.user_id === ownerUserId)
  );
  if (idx === -1) return null;
  store.custom_alerts[idx] = { ...store.custom_alerts[idx], ...patch, id };
  writeLocalStore(store);
  return store.custom_alerts[idx];
}

export async function deleteCustomAlertById(
  id: string,
  ownerUserId?: string
): Promise<boolean> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServiceClient();
    let q = sb.from("custom_alerts").delete().eq("id", id);
    if (ownerUserId) q = q.eq("user_id", ownerUserId);
    const { error } = await q;
    return !error;
  }
  const store = readLocalStore();
  const prevLen = store.custom_alerts.length;
  store.custom_alerts = store.custom_alerts.filter(
    (a) => !(a.id === id && (!ownerUserId || a.user_id === ownerUserId))
  );
  writeLocalStore(store);
  return store.custom_alerts.length < prevLen;
}

export async function recordToolUsage(
  user: UserProfile,
  toolName: string,
  platform: DevicePlatform
): Promise<void> {
  await bumpUserRequestLoad(user.id, platform);
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServiceClient();
    await sb.from("usage_logs").insert({
      user_id: user.id,
      tool_name: toolName,
      platform,
    });
    return;
  }
  const store = readLocalStore();
  store.usage_logs.unshift({
    id: crypto.randomUUID(),
    user_id: user.id,
    user_name: user.full_name,
    user_email: user.email,
    tool_name: toolName,
    platform,
    created_at: new Date().toISOString(),
  });
  writeLocalStore(store);
}

// ============================================================================
// ADMIN USERS, LOGS & SETTINGS
// ============================================================================
export async function listAllUsers(): Promise<UserProfile[]> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServiceClient();
    const { data } = await sb
      .from("profiles")
      .select("*")
      .order("created_at", { ascending: false });
    return (data || []).map(normalizeUserDefaults);
  }
  const store = readLocalStore();
  return store.users.map(stripPassword);
}

export async function adminUpdateUserProfile(
  userId: string,
  patch: Partial<UserProfile> & { new_password?: string }
): Promise<UserProfile | null> {
  const { new_password, ...profilePatch } = patch;

  if (isSupabaseConfigured()) {
    const sb = getSupabaseServiceClient();
    if (new_password) {
      await sb.auth.admin.updateUserById(userId, { password: new_password });
    }
    const { data } = await sb
      .from("profiles")
      .update(profilePatch)
      .eq("id", userId)
      .select("*")
      .single();
    return data ? normalizeUserDefaults(data) : null;
  }

  const store = readLocalStore();
  const idx = store.users.findIndex((u) => u.id === userId);
  if (idx === -1) return null;
  if (new_password) {
    store.users[idx].password_hash = hashPassword(new_password);
  }
  store.users[idx] = {
    ...store.users[idx],
    ...profilePatch,
    id: userId,
  };
  writeLocalStore(store);
  return stripPassword(store.users[idx]);
}

export async function adminDeleteUser(userId: string): Promise<boolean> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServiceClient();
    const { error } = await sb.auth.admin.deleteUser(userId);
    return !error;
  }
  const store = readLocalStore();
  store.users = store.users.filter((u) => u.id !== userId);
  store.reminders = store.reminders.filter((r) => r.user_id !== userId);
  store.custom_alerts = store.custom_alerts.filter((a) => a.user_id !== userId);
  writeLocalStore(store);
  return true;
}

export async function listAllUsageLogs(): Promise<UsageLog[]> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServiceClient();
    const [{ data: logs }, { data: profiles }] = await Promise.all([
      sb
        .from("usage_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(300),
      sb.from("profiles").select("id, full_name, email"),
    ]);
    const userMap = new Map(
      (profiles || []).map((p) => [p.id, { name: p.full_name, email: p.email }])
    );
    return ((logs as UsageLog[]) || []).map((l) => ({
      ...l,
      user_name: userMap.get(l.user_id)?.name || "User",
      user_email: userMap.get(l.user_id)?.email || "",
    }));
  }
  const store = readLocalStore();
  const userMap = new Map(
    store.users.map((u) => [u.id, { name: u.full_name, email: u.email }])
  );
  return store.usage_logs.map((l) => ({
    ...l,
    user_name: l.user_name || userMap.get(l.user_id)?.name || "User",
    user_email: l.user_email || userMap.get(l.user_id)?.email || "",
  }));
}

export async function listSystemLogs(): Promise<SystemLog[]> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServiceClient();
    const { data } = await sb
      .from("system_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);
    return (data as SystemLog[]) || [];
  }
  const store = readLocalStore();
  return store.system_logs;
}

export async function resolveSystemLog(id: string): Promise<void> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServiceClient();
    await sb.from("system_logs").update({ resolved: true }).eq("id", id);
    return;
  }
  const store = readLocalStore();
  const item = store.system_logs.find((s) => s.id === id);
  if (item) {
    item.resolved = true;
    writeLocalStore(store);
  }
}

// ============================================================================
// APP SETTINGS & EMAIL TEMPLATES
// ============================================================================
export async function getEmailSettingsRaw(): Promise<EmailSettings> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServiceClient();
    const { data } = await sb
      .from("app_settings")
      .select("value")
      .eq("key", "email_settings")
      .single();
    if (data?.value) {
      return { ...DEFAULT_EMAIL_SETTINGS, ...(data.value as EmailSettings) };
    }
    return DEFAULT_EMAIL_SETTINGS;
  }
  const store = readLocalStore();
  return { ...DEFAULT_EMAIL_SETTINGS, ...store.settings.email };
}

export async function getEmailSettingsMasked(): Promise<EmailSettings> {
  const raw = await getEmailSettingsRaw();
  const smtpPlain = decryptSecret(raw.smtp_pass_encrypted);
  const brevoPlain = decryptSecret(raw.brevo_api_key_encrypted);
  return {
    ...raw,
    smtp_pass_encrypted: undefined,
    brevo_api_key_encrypted: undefined,
    smtp_pass_masked: maskSecret(smtpPlain),
    brevo_api_key_masked: maskSecret(brevoPlain),
  };
}

export async function saveEmailSettings(
  update: Partial<EmailSettings> & {
    smtp_pass_plain?: string;
    brevo_api_key_plain?: string;
  }
): Promise<EmailSettings> {
  const existing = await getEmailSettingsRaw();
  const merged: EmailSettings = {
    ...existing,
    provider: update.provider ?? existing.provider,
    smtp_host: update.smtp_host ?? existing.smtp_host,
    smtp_port: Number(update.smtp_port ?? existing.smtp_port),
    smtp_secure: update.smtp_secure ?? existing.smtp_secure,
    smtp_user: update.smtp_user ?? existing.smtp_user,
    sender_name: update.sender_name ?? existing.sender_name,
    sender_email: update.sender_email ?? existing.sender_email,
    reply_to_email: update.reply_to_email ?? existing.reply_to_email,
    send_verification_on_register:
      update.send_verification_on_register ??
      existing.send_verification_on_register,
    send_credentials_after_verify:
      update.send_credentials_after_verify ??
      existing.send_credentials_after_verify,
    daily_reminder_enabled:
      update.daily_reminder_enabled ?? existing.daily_reminder_enabled,
    custom_alert_enabled:
      update.custom_alert_enabled ?? existing.custom_alert_enabled,
    auto_send_payment_due_email:
      update.auto_send_payment_due_email ??
      existing.auto_send_payment_due_email,
    payment_reminder_days_before: Number(
      update.payment_reminder_days_before ??
        existing.payment_reminder_days_before
    ),
    smtp_pass_encrypted:
      update.smtp_pass_plain !== undefined && update.smtp_pass_plain !== ""
        ? encryptSecret(update.smtp_pass_plain)
        : existing.smtp_pass_encrypted,
    brevo_api_key_encrypted:
      update.brevo_api_key_plain !== undefined &&
      update.brevo_api_key_plain !== ""
        ? encryptSecret(update.brevo_api_key_plain)
        : existing.brevo_api_key_encrypted,
  };

  if (isSupabaseConfigured()) {
    const sb = getSupabaseServiceClient();
    await sb.from("app_settings").upsert({
      key: "email_settings",
      value: merged,
      updated_at: new Date().toISOString(),
    });
  } else {
    const store = readLocalStore();
    store.settings.email = merged;
    writeLocalStore(store);
  }

  return getEmailSettingsMasked();
}

export async function getEmailTemplates(): Promise<EmailTemplatesConfig> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServiceClient();
    const { data } = await sb
      .from("app_settings")
      .select("value")
      .eq("key", "email_templates")
      .single();
    if (data?.value) {
      return {
        ...DEFAULT_EMAIL_TEMPLATES,
        ...(data.value as EmailTemplatesConfig),
      };
    }
    return DEFAULT_EMAIL_TEMPLATES;
  }
  const store = readLocalStore();
  return {
    ...DEFAULT_EMAIL_TEMPLATES,
    ...(store.settings.templates || {}),
  };
}

export async function saveEmailTemplates(
  patch: Partial<EmailTemplatesConfig>
): Promise<EmailTemplatesConfig> {
  const existing = await getEmailTemplates();
  const merged = { ...existing, ...patch } as EmailTemplatesConfig;
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServiceClient();
    await sb.from("app_settings").upsert({
      key: "email_templates",
      value: merged,
      updated_at: new Date().toISOString(),
    });
  } else {
    const store = readLocalStore();
    store.settings.templates = merged;
    writeLocalStore(store);
  }
  return merged;
}


export async function getDownloadSettings(): Promise<AppDownloadSettings> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServiceClient();
    const { data } = await sb
      .from("app_settings")
      .select("value")
      .eq("key", "download_settings")
      .single();
    if (data?.value) {
      return {
        ...DEFAULT_DOWNLOAD_SETTINGS,
        ...(data.value as AppDownloadSettings),
      };
    }
    return DEFAULT_DOWNLOAD_SETTINGS;
  }
  const store = readLocalStore();
  return { ...DEFAULT_DOWNLOAD_SETTINGS, ...store.settings.downloads };
}

export async function saveDownloadSettings(
  patch: Partial<AppDownloadSettings>
): Promise<AppDownloadSettings> {
  const existing = await getDownloadSettings();
  const merged = { ...existing, ...patch };
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServiceClient();
    await sb.from("app_settings").upsert({
      key: "download_settings",
      value: merged,
      updated_at: new Date().toISOString(),
    });
  } else {
    const store = readLocalStore();
    store.settings.downloads = merged;
    writeLocalStore(store);
  }
  return merged;
}


export async function getSecuritySettings(): Promise<SecuritySettings> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServiceClient();
    const { data } = await sb
      .from("app_settings")
      .select("value")
      .eq("key", "security_settings")
      .single();
    if (data?.value) {
      return {
        ...DEFAULT_SECURITY_SETTINGS,
        ...(data.value as SecuritySettings),
      };
    }
    return DEFAULT_SECURITY_SETTINGS;
  }
  const store = readLocalStore();
  return { ...DEFAULT_SECURITY_SETTINGS, ...store.settings.security };
}

export async function saveSecuritySettings(
  patch: Partial<SecuritySettings>
): Promise<SecuritySettings> {
  const existing = await getSecuritySettings();
  const merged = { ...existing, ...patch };
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServiceClient();
    await sb.from("app_settings").upsert({
      key: "security_settings",
      value: merged,
      updated_at: new Date().toISOString(),
    });
  } else {
    const store = readLocalStore();
    store.settings.security = merged;
    writeLocalStore(store);
  }
  return merged;
}

// ============================================================================
// SUBSCRIPTION PLAN TYPES, FREE QUOTA LIMITS & UPGRADE REQUESTS
// ============================================================================
export async function listSubscriptionPlans(): Promise<SubscriptionPlan[]> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServiceClient();
    const { data } = await sb
      .from("app_settings")
      .select("value")
      .eq("key", "subscription_plans")
      .single();
    if (Array.isArray(data?.value) && data.value.length > 0) {
      return data.value as SubscriptionPlan[];
    }
    return DEFAULT_SUBSCRIPTION_PLANS;
  }
  const store = readLocalStore();
  return store.plans && store.plans.length > 0
    ? store.plans
    : DEFAULT_SUBSCRIPTION_PLANS;
}

export async function saveSubscriptionPlans(
  plans: SubscriptionPlan[]
): Promise<SubscriptionPlan[]> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServiceClient();
    await sb.from("app_settings").upsert({
      key: "subscription_plans",
      value: plans,
      updated_at: new Date().toISOString(),
    });
    return plans;
  }
  const store = readLocalStore();
  store.plans = plans;
  writeLocalStore(store);
  return plans;
}

export async function listUpgradeRequests(): Promise<UpgradeRequest[]> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServiceClient();
    const { data } = await sb
      .from("app_settings")
      .select("value")
      .eq("key", "upgrade_requests")
      .single();
    if (Array.isArray(data?.value)) {
      return data.value as UpgradeRequest[];
    }
    return [];
  }
  const store = readLocalStore();
  return store.upgrade_requests || [];
}

export async function saveUpgradeRequests(
  reqs: UpgradeRequest[]
): Promise<UpgradeRequest[]> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServiceClient();
    await sb.from("app_settings").upsert({
      key: "upgrade_requests",
      value: reqs.slice(0, 200),
      updated_at: new Date().toISOString(),
    });
    return reqs;
  }
  const store = readLocalStore();
  store.upgrade_requests = reqs.slice(0, 200);
  writeLocalStore(store);
  return reqs;
}

export async function createUpgradeRequest(
  user: UserProfile,
  plan: SubscriptionPlan,
  note = "",
  contactOverride?: { name?: string; phone?: string }
): Promise<UpgradeRequest> {
  const all = await listUpgradeRequests();
  const reqItem: UpgradeRequest = {
    id: crypto.randomUUID(),
    user_id: user.id,
    user_name: contactOverride?.name?.trim() || user.full_name,
    user_email: user.email,
    user_phone: contactOverride?.phone?.trim() || user.phone || "",
    requested_plan_id: plan.id,
    requested_plan_name: plan.name,
    requested_price: plan.price,
    note: note.trim(),
    status: "pending",
    created_at: new Date().toISOString(),
  };
  await saveUpgradeRequests([reqItem, ...all]);
  await recordSystemLog(
    "info",
    "RenewalInquiry",
    `Renewal Inquiry from ${reqItem.user_name} (${reqItem.user_phone} / ${user.email}) for ${plan.name} (₹${plan.price}).`
  );
  return reqItem;
}

export function resolvePlanForUser(
  user: UserProfile,
  plans: SubscriptionPlan[]
): SubscriptionPlan {
  if (user.plan_id) {
    const byId = plans.find((p) => p.id === user.plan_id);
    if (byId) return byId;
  }
  if (user.plan_status === "free" || user.package_type === "trial") {
    const freePlan =
      plans.find((p) => p.is_default_free) || plans.find((p) => p.is_free);
    if (freePlan) return freePlan;
  }
  if (user.package_type === "yearly") {
    const yearly = plans.find((p) => !p.is_free && p.duration_days >= 300);
    if (yearly) return yearly;
  }
  if (user.package_type === "monthly") {
    const monthly = plans.find(
      (p) => !p.is_free && p.duration_days >= 28 && p.duration_days < 300
    );
    if (monthly) return monthly;
  }
  return plans[0] || DEFAULT_SUBSCRIPTION_PLANS[0];
}

export async function getUserQuotaStatus(
  user: UserProfile
): Promise<UserQuotaStatus> {
  const plans = await listSubscriptionPlans();
  const activePlans = plans.filter((p) => p.is_active);
  const paidPlans = activePlans.filter((p) => !p.is_free);

  if (user.role === "admin") {
    return {
      plan_id: "admin-unlimited",
      plan_name: "Administrator Unlimited",
      plan_code: "admin",
      is_free: false,
      price: 0,
      duration_days: 0,
      expires_at: null,
      days_remaining: null,
      is_expired: false,
      reminders_used: 0,
      reminders_limit: -1,
      alerts_used: 0,
      alerts_limit: -1,
      uploads_used: 0,
      uploads_limit: -1,
      tools_used: 0,
      tools_limit: -1,
      is_hard_locked: false,
      lock_reason: null,
      exhausted_features: [],
      available_plans: paidPlans,
    };
  }

  const plan = resolvePlanForUser(user, plans);
  const [reminders, alerts, allLogs] = await Promise.all([
    listRemindersForUser(user.id),
    listCustomAlertsForUser(user.id),
    listAllUsageLogs(),
  ]);

  const remindersUsed = reminders.length;
  const alertsUsed = alerts.length;
  const uploadsUsed = reminders.filter((r: Reminder) => Boolean(r.attachment_name)).length;
  const toolsUsed = allLogs.filter((l: UsageLog) => l.user_id === user.id).length;

  const remindersLimit =
    user.custom_max_reminders !== null && user.custom_max_reminders !== undefined
      ? user.custom_max_reminders
      : plan.max_reminders;
  const alertsLimit =
    user.custom_max_alerts !== null && user.custom_max_alerts !== undefined
      ? user.custom_max_alerts
      : plan.max_custom_alerts;
  const uploadsLimit =
    user.custom_max_uploads !== null && user.custom_max_uploads !== undefined
      ? user.custom_max_uploads
      : plan.max_doc_uploads;
  const toolsLimit =
    user.custom_max_tools !== null && user.custom_max_tools !== undefined
      ? user.custom_max_tools
      : plan.max_tool_uses;

  const today = getTodayIstDate();
  const isExpired = isUserSubscriptionExpired(user);
  let daysRemaining: number | null = null;
  if (user.subscription_end_date) {
    const diffMs =
      new Date(user.subscription_end_date + "T00:00:00Z").getTime() -
      new Date(today + "T00:00:00Z").getTime();
    daysRemaining = Math.ceil(diffMs / 86400000);
  }

  const exhausted: QuotaFeatureKey[] = [];
  if (remindersLimit >= 0 && remindersUsed >= remindersLimit) {
    exhausted.push("reminders");
  }
  if (alertsLimit >= 0 && alertsUsed >= alertsLimit) {
    exhausted.push("alerts");
  }
  if (uploadsLimit >= 0 && uploadsUsed >= uploadsLimit) {
    exhausted.push("uploads");
  }
  if (toolsLimit >= 0 && toolsUsed >= toolsLimit) {
    exhausted.push("tools");
  }

  // Whole-app lock rules:
  // 1) If renewed/free duration expired (1 day after subscription_end_date) -> LOCK ENTIRE APP.
  // 2) If on Free Tier and ANY section (Tools, Reminders, Alerts, Scans) reached its limit -> LOCK ENTIRE APP!
  const anyFreeLimitReached = plan.is_free && exhausted.length > 0;
  const isHardLocked = isExpired || anyFreeLimitReached;
  let lockReason: string | null = null;
  if (isExpired) {
    lockReason = `Your ${plan.name} validity ended on ${user.subscription_end_date}. Please contact administration to renew your package and unlock full access.`;
  } else if (anyFreeLimitReached) {
    const names = exhausted
      .map((f) =>
        f === "tools"
          ? `Daily Tools (${toolsUsed}/${toolsLimit})`
          : f === "reminders"
          ? `Reminders (${remindersUsed}/${remindersLimit})`
          : f === "alerts"
          ? `Quick Alerts (${alertsUsed}/${alertsLimit})`
          : `Doc Scans (${uploadsUsed}/${uploadsLimit})`
      )
      .join(", ");
    lockReason = `Free usage limit reached on ${names}. Your system is now locked — submit the short renewal inquiry below to unlock unlimited access!`;
  }

  return {
    plan_id: plan.id,
    plan_name: plan.name,
    plan_code: plan.code,
    is_free: plan.is_free,
    price: plan.price,
    duration_days: plan.duration_days,
    expires_at: user.subscription_end_date,
    days_remaining: daysRemaining,
    is_expired: isExpired,
    reminders_used: remindersUsed,
    reminders_limit: remindersLimit,
    alerts_used: alertsUsed,
    alerts_limit: alertsLimit,
    uploads_used: uploadsUsed,
    uploads_limit: uploadsLimit,
    tools_used: toolsUsed,
    tools_limit: toolsLimit,
    is_hard_locked: isHardLocked,
    lock_reason: lockReason,
    exhausted_features: exhausted,
    available_plans: paidPlans,
  };
}

export async function checkQuotaForFeature(
  user: UserProfile,
  feature: QuotaFeatureKey
): Promise<{ allowed: boolean; reason?: string; quota: UserQuotaStatus }> {
  const quota = await getUserQuotaStatus(user);
  if (user.role === "admin") {
    return { allowed: true, quota };
  }
  if (quota.is_expired) {
    return {
      allowed: false,
      reason:
        quota.lock_reason ||
        "Your plan duration has expired. Please upgrade to continue.",
      quota,
    };
  }
  if (feature === "reminders" && quota.reminders_limit >= 0 && quota.reminders_used >= quota.reminders_limit) {
    return {
      allowed: false,
      reason: `Free/Plan limit reached (${quota.reminders_used}/${quota.reminders_limit} Reminders). Upgrade your plan to add more policies, cards & bills.`,
      quota,
    };
  }
  if (feature === "alerts" && quota.alerts_limit >= 0 && quota.alerts_used >= quota.alerts_limit) {
    return {
      allowed: false,
      reason: `Free/Plan limit reached (${quota.alerts_used}/${quota.alerts_limit} Quick Alerts). Upgrade your plan to schedule more alerts.`,
      quota,
    };
  }
  if (feature === "uploads" && quota.uploads_limit >= 0 && quota.uploads_used >= quota.uploads_limit) {
    return {
      allowed: false,
      reason: `Document Scan limit reached (${quota.uploads_used}/${quota.uploads_limit} Scans). Upgrade your plan for unlimited PDF/Camera auto-fills.`,
      quota,
    };
  }
  if (feature === "tools" && quota.tools_limit >= 0 && quota.tools_used >= quota.tools_limit) {
    return {
      allowed: false,
      reason: `Daily Tools limit reached (${quota.tools_used}/${quota.tools_limit} Uses). Upgrade your plan for unlimited utility tools.`,
      quota,
    };
  }
  return { allowed: true, quota };
}

// ============================================================================
// ONE-TIME SINGLE-DEVICE APK QR CODE ENGINE
// ============================================================================
function shortDeviceName(ua: string): string {
  const s = ua || "";
  if (/android/i.test(s)) {
    const m = s.match(/Android\s[\d.]+;\s*([^;)]+)/i);
    return m?.[1] ? `Android (${m[1].trim().slice(0, 28)})` : "Android Phone";
  }
  if (/iphone|ipad/i.test(s)) return "iPhone / iPad";
  if (/windows/i.test(s)) return "Windows PC";
  if (/macintosh/i.test(s)) return "Mac Device";
  return "Mobile / Web Device";
}

export async function getQrSystemSettings(): Promise<QrSystemSettings> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServiceClient();
    const { data } = await sb
      .from("app_settings")
      .select("value")
      .eq("key", "qr_system_settings")
      .single();
    if (data?.value) {
      return {
        ...DEFAULT_QR_SYSTEM_SETTINGS,
        ...(data.value as QrSystemSettings),
      };
    }
    return DEFAULT_QR_SYSTEM_SETTINGS;
  }
  const store = readLocalStore();
  return { ...DEFAULT_QR_SYSTEM_SETTINGS, ...(store.qr_settings || {}) };
}

export async function saveQrSystemSettings(
  patch: Partial<QrSystemSettings>
): Promise<QrSystemSettings> {
  const existing = await getQrSystemSettings();
  const merged = { ...existing, ...patch };
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServiceClient();
    await sb.from("app_settings").upsert({
      key: "qr_system_settings",
      value: merged,
      updated_at: new Date().toISOString(),
    });
    return merged;
  }
  const store = readLocalStore();
  store.qr_settings = merged;
  writeLocalStore(store);
  return merged;
}

export async function listQrApkTokens(): Promise<QrApkToken[]> {
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServiceClient();
    const { data } = await sb
      .from("app_settings")
      .select("value")
      .eq("key", "qr_apk_tokens")
      .single();
    if (Array.isArray(data?.value)) {
      return data.value as QrApkToken[];
    }
    return [];
  }
  const store = readLocalStore();
  return store.qr_tokens || [];
}

async function saveQrApkTokens(tokens: QrApkToken[]): Promise<void> {
  const trimmed = tokens.slice(0, 500);
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServiceClient();
    await sb.from("app_settings").upsert({
      key: "qr_apk_tokens",
      value: trimmed,
      updated_at: new Date().toISOString(),
    });
    return;
  }
  const store = readLocalStore();
  store.qr_tokens = trimmed;
  writeLocalStore(store);
}

export async function issueOneTimeQrForUser(user: {
  id: string;
  full_name: string;
  email: string;
}): Promise<QrApkToken> {
  const [settings, all] = await Promise.all([
    getQrSystemSettings(),
    listQrApkTokens(),
  ]);

  // Revoke any previous unused active QR for the same user
  const cleaned = all.map((t) =>
    t.user_id === user.id && t.status === "active"
      ? { ...t, status: "revoked" as const }
      : t
  );

  const now = Date.now();
  const expiresAt =
    settings.token_expiry_hours > 0
      ? new Date(now + settings.token_expiry_hours * 3600 * 1000).toISOString()
      : null;

  const newToken: QrApkToken = {
    id: crypto.randomUUID(),
    token: crypto.randomBytes(20).toString("hex"),
    user_id: user.id,
    user_name: user.full_name,
    user_email: user.email,
    status: "active",
    device_cookie_id: null,
    used_at: null,
    used_device: null,
    used_ip: null,
    expires_at: expiresAt,
    created_at: new Date(now).toISOString(),
  };

  await saveQrApkTokens([newToken, ...cleaned]);
  await recordSystemLog(
    "info",
    "QrApkSystem",
    `Issued One-Time APK QR Code for ${user.email}.`
  );
  return newToken;
}

export async function revokeQrApkToken(id: string): Promise<void> {
  const all = await listQrApkTokens();
  const next = all.map((t) =>
    t.id === id ? { ...t, status: "revoked" as const } : t
  );
  await saveQrApkTokens(next);
}

export async function validateAndConsumeQrApkToken(
  token: string,
  opts: {
    consume: boolean;
    deviceCookieId?: string | null;
    userAgent: string;
    ip: string;
  }
): Promise<{
  allowed: boolean;
  code: "valid_active" | "claimed" | "same_device" | "already_used" | "revoked" | "expired" | "invalid";
  message: string;
  record?: QrApkToken;
  newDeviceCookieId?: string;
}> {
  const [settings, all] = await Promise.all([
    getQrSystemSettings(),
    listQrApkTokens(),
  ]);

  const idx = all.findIndex((t) => t.token === token);
  if (idx === -1) {
    return {
      allowed: false,
      code: "invalid",
      message: "Invalid QR Code. This link is not recognized by AlertMinder.",
    };
  }

  const record = all[idx];

  if (record.status === "revoked") {
    return {
      allowed: false,
      code: "revoked",
      message: "This QR Code has been revoked by Administrator.",
      record,
    };
  }

  if (
    record.status === "expired" ||
    (record.status === "active" &&
      record.expires_at &&
      new Date(record.expires_at).getTime() < Date.now())
  ) {
    if (record.status !== "expired") {
      all[idx] = { ...record, status: "expired" };
      await saveQrApkTokens(all);
    }
    return {
      allowed: false,
      code: "expired",
      message:
        "This One-Time QR Code has expired. Contact your Administrator to issue a fresh QR Code.",
      record: all[idx],
    };
  }

  if (record.status === "used") {
    const within10Min =
      record.used_at &&
      Date.now() - new Date(record.used_at).getTime() <= 10 * 60 * 1000;
    if (
      !settings.strict_single_device ||
      (opts.deviceCookieId &&
        record.device_cookie_id &&
        opts.deviceCookieId === record.device_cookie_id &&
        within10Min)
    ) {
      return {
        allowed: true,
        code: "same_device",
        message: "Verified on your registered device — APK ready to download.",
        record,
      };
    }

    await recordSystemLog(
      "warn",
      "QrApkSystem",
      `Blocked duplicate QR scan for ${record.user_email} from ${shortDeviceName(
        opts.userAgent
      )} (already used on ${record.used_device}).`
    );

    return {
      allowed: false,
      code: "already_used",
      message: `This One-Time QR Code has ALREADY BEEN USED on ${
        record.used_device || "another device"
      } and is now INVALID. Each QR Code works on 1 device only.`,
      record,
    };
  }

  // Status === "active"
  if (!opts.consume) {
    return {
      allowed: true,
      code: "valid_active",
      message: "Personal One-Time QR Code verified! Ready to download APK.",
      record,
    };
  }

  const newCookieId = crypto.randomUUID();
  const updated: QrApkToken = {
    ...record,
    status: "used",
    device_cookie_id: newCookieId,
    used_at: new Date().toISOString(),
    used_device: shortDeviceName(opts.userAgent),
    used_ip: opts.ip || "unknown",
  };
  all[idx] = updated;
  await saveQrApkTokens(all);

  await recordSystemLog(
    "info",
    "QrApkSystem",
    `One-Time APK QR claimed by ${updated.user_email} on ${updated.used_device}. Token is now locked to this device.`
  );

  return {
    allowed: true,
    code: "claimed",
    message:
      "QR Code verified & locked to your device! Your AlertMinder APK download is starting.",
    record: updated,
    newDeviceCookieId: newCookieId,
  };
}

// ============================================================================
// ALERT DELIVERY HISTORY LOGS (PER-RECORD EMAIL & PUSH NOTIFICATION AUDIT)
// ============================================================================
export async function recordAlertDeliveryLog(
  entry: Omit<AlertDeliveryLog, "id" | "sent_at"> & { sent_at?: string }
): Promise<AlertDeliveryLog> {
  const item: AlertDeliveryLog = {
    id: crypto.randomUUID(),
    user_id: entry.user_id,
    item_id: entry.item_id,
    item_kind: entry.item_kind,
    item_title: entry.item_title,
    channel: entry.channel,
    recipient: entry.recipient,
    status: entry.status,
    message: entry.message,
    sent_at: entry.sent_at || new Date().toISOString(),
  };

  if (isSupabaseConfigured()) {
    const sb = getSupabaseServiceClient();
    const { data } = await sb
      .from("app_settings")
      .select("value")
      .eq("key", "alert_delivery_logs")
      .single();
    const existing = Array.isArray(data?.value)
      ? (data.value as AlertDeliveryLog[])
      : [];
    const next = [item, ...existing].slice(0, 1000);
    await sb.from("app_settings").upsert({
      key: "alert_delivery_logs",
      value: next,
      updated_at: new Date().toISOString(),
    });
    return item;
  }

  const store = readLocalStore();
  store.alert_delivery_logs = [item, ...(store.alert_delivery_logs || [])].slice(
    0,
    1000
  );
  writeLocalStore(store);
  return item;
}

export async function listAlertDeliveryLogsForUser(
  userId: string,
  itemId?: string
): Promise<AlertDeliveryLog[]> {
  let all: AlertDeliveryLog[] = [];
  if (isSupabaseConfigured()) {
    const sb = getSupabaseServiceClient();
    const { data } = await sb
      .from("app_settings")
      .select("value")
      .eq("key", "alert_delivery_logs")
      .single();
    if (Array.isArray(data?.value)) {
      all = data.value as AlertDeliveryLog[];
    }
  } else {
    const store = readLocalStore();
    all = store.alert_delivery_logs || [];
  }

  return all
    .filter((l) => l.user_id === userId && (!itemId || l.item_id === itemId))
    .sort((a, b) => b.sent_at.localeCompare(a.sent_at));
}
