export type UserRole = "user" | "admin";
export type PlanStatus = "free" | "pro";
export type PackageType = "trial" | "monthly" | "yearly";
export type DevicePlatform = "desktop" | "mobile" | "apk";

export type ReminderCategory =
  | "Insurance Policy"
  | "LIC/Insurance"
  | "Credit Card"
  | "Electricity/Utility"
  | "EMI"
  | "Vehicle/PUC"
  | "Renewal"
  | "Other";

export type ReminderFrequency =
  | "one_time"
  | "weekly"
  | "monthly"
  | "quarterly"
  | "half_yearly"
  | "yearly";

export type CustomAlertType = "Meeting" | "Call" | "Email" | "Personal Task";

export interface UserProfile {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  role: UserRole;
  is_active: boolean;
  email_verified: boolean;
  allow_desktop: boolean;
  allow_mobile: boolean;
  plan_status: PlanStatus;
  plan_id?: string | null;
  package_type: PackageType;
  package_price: number;
  custom_max_reminders?: number | null;
  custom_max_alerts?: number | null;
  custom_max_uploads?: number | null;
  custom_max_tools?: number | null;
  subscription_start_date: string | null;
  subscription_end_date: string | null;
  auto_lock_on_expiry: boolean;
  last_payment_reminder_at: string | null;
  push_subscription: Record<string, unknown> | null;
  last_login_at: string | null;
  last_platform: string | null;
  active_devices: string[];
  request_load_count: number;
  google_calendar_connected?: boolean;
  google_calendar_email?: string | null;
  google_calendar_tokens_encrypted?: string | null;
  created_at: string;
}

export interface Reminder {
  id: string;
  user_id: string;
  title: string;
  category: ReminderCategory;
  policy_type?: string;
  policy_number?: string;
  start_date?: string | null;
  maturity_date?: string | null;
  sum_assured?: number | null;
  amount: number | null;
  due_date: string;
  frequency: ReminderFrequency;
  reminder_enabled: boolean;
  reminder_days_before: number;
  notify_email: boolean;
  notify_push: boolean;
  sync_google_calendar?: boolean;
  google_calendar_event_id?: string | null;
  google_calendar_event_url?: string | null;
  notes: string;
  attachment_name?: string | null;
  attachment_type?: string | null;
  attachment_size_kb?: number | null;
  attachment_data_url?: string | null;
  status: "active" | "completed";
  last_notified_at: string | null;
  created_at: string;
}

export interface CustomAlert {
  id: string;
  user_id: string;
  title: string;
  alert_type: CustomAlertType;
  alert_at: string;
  notify_email: boolean;
  notify_push: boolean;
  sync_google_calendar?: boolean;
  google_calendar_event_id?: string | null;
  google_calendar_event_url?: string | null;
  is_sent: boolean;
  status: "pending" | "completed";
  created_at: string;
}

export interface UsageLog {
  id: string;
  user_id: string;
  user_name?: string;
  user_email?: string;
  tool_name: string;
  platform: string;
  created_at: string;
}

export interface SystemLog {
  id: string;
  level: "info" | "warn" | "error";
  source: string;
  message: string;
  details?: Record<string, unknown> | null;
  resolved: boolean;
  created_at: string;
}

export interface EmailSettings {
  provider: "smtp" | "api_relay";
  smtp_host: string;
  smtp_port: number;
  smtp_secure: boolean;
  smtp_user: string;
  smtp_pass_encrypted?: string;
  smtp_pass_masked?: string;
  brevo_api_key_encrypted?: string;
  brevo_api_key_masked?: string;
  sender_name: string;
  sender_email: string;
  reply_to_email: string;
  send_verification_on_register: boolean;
  send_credentials_after_verify: boolean;
  daily_reminder_enabled: boolean;
  custom_alert_enabled: boolean;
  auto_send_payment_due_email: boolean;
  payment_reminder_days_before: number;
}

export type EmailTemplateKey =
  | "payment_renewal"
  | "subscription_expired"
  | "email_verification"
  | "welcome_credentials"
  | "qr_apk_delivery"
  | "alert_notification";

export interface EmailTemplateItem {
  key: EmailTemplateKey;
  name: string;
  subject: string;
  heading: string;
  body_intro: string;
  cta_label: string;
  payment_link_or_upi?: string;
  footer_note: string;
}

export type EmailTemplatesConfig = Record<EmailTemplateKey, EmailTemplateItem>;

export interface AppDownloadSettings {
  apk_version: string;
  apk_download_url: string;
  apk_size_label: string;
  apk_package_name: string;
  apk_min_android: string;
  apk_release_notes: string;
  pwa_bundle_url: string;
  pwa_install_url: string;
  pwa_version: string;
  force_platform_sync: boolean;
  default_monthly_price: number;
  default_yearly_price: number;
}

export interface SecuritySettings {
  anti_copy_protection: boolean;
  disable_right_click: boolean;
  block_devtools_shortcuts: boolean;
  session_max_days: number;
  enforce_email_verification: boolean;
  owner_company_name: string;
  developer_credit_name: string;
  developer_credit_url: string;
}

export interface SubscriptionPlan {
  id: string;
  code: string;
  name: string;
  description: string;
  is_free: boolean;
  price: number;
  duration_days: number; // 0 = no time limit
  max_reminders: number; // -1 = unlimited
  max_custom_alerts: number; // -1 = unlimited
  max_doc_uploads: number; // -1 = unlimited
  max_tool_uses: number; // -1 = unlimited
  allow_desktop: boolean;
  allow_mobile: boolean;
  badge_color: "blue" | "emerald" | "amber" | "violet" | "rose";
  is_active: boolean;
  is_default_free: boolean;
  created_at: string;
}

export interface UpgradeRequest {
  id: string;
  user_id: string;
  user_name: string;
  user_email: string;
  user_phone: string;
  requested_plan_id: string;
  requested_plan_name: string;
  requested_price: number;
  note: string;
  status: "pending" | "approved" | "dismissed";
  created_at: string;
}

export type QuotaFeatureKey = "reminders" | "alerts" | "uploads" | "tools";

export interface UserQuotaStatus {
  plan_id: string;
  plan_name: string;
  plan_code: string;
  is_free: boolean;
  price: number;
  duration_days: number;
  expires_at: string | null;
  days_remaining: number | null;
  is_expired: boolean;
  reminders_used: number;
  reminders_limit: number;
  alerts_used: number;
  alerts_limit: number;
  uploads_used: number;
  uploads_limit: number;
  tools_used: number;
  tools_limit: number;
  is_hard_locked: boolean;
  lock_reason: string | null;
  exhausted_features: QuotaFeatureKey[];
  available_plans: SubscriptionPlan[];
}

export interface QrApkToken {
  id: string;
  token: string;
  user_id: string;
  user_name: string;
  user_email: string;
  status: "active" | "used" | "revoked" | "expired";
  device_cookie_id: string | null;
  used_at: string | null;
  used_device: string | null;
  used_ip: string | null;
  expires_at: string | null;
  created_at: string;
}

export interface QrSystemSettings {
  enabled: boolean;
  strict_single_device: boolean;
  embed_qr_in_welcome_email: boolean;
  hide_direct_apk_link_in_email: boolean;
  token_expiry_hours: number; // 0 = no time expiry (until first scan)
}

export interface AlertDeliveryLog {
  id: string;
  user_id: string;
  item_id: string;
  item_kind: "reminder" | "custom_alert";
  item_title: string;
  channel: "email" | "push";
  recipient: string;
  status: "sent" | "failed";
  message: string;
  sent_at: string;
}
