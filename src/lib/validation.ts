// Shared Client & Server Validation Utilities (Zero extra dependencies, low bundle size)

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^[0-9+\-\s]{7,15}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function validateEmailAddress(email: string): string | null {
  const clean = email.trim();
  if (!clean) return "Email address is required.";
  if (clean.length > 120) return "Email address is too long.";
  if (!EMAIL_RE.test(clean)) return "Please enter a valid email address.";
  return null;
}

export function validatePhoneOptional(phone: string): string | null {
  const clean = phone.trim();
  if (!clean) return null;
  if (!PHONE_RE.test(clean)) {
    return "Phone number must be 7–15 digits (numbers only).";
  }
  return null;
}

export function validatePasswordStrength(
  password: string,
  required = true
): string | null {
  const clean = password.trim();
  if (!clean) return required ? "Password is required." : null;
  if (clean.length < 6) return "Password must be at least 6 characters.";
  if (clean.length > 72) return "Password must be under 72 characters.";
  return null;
}

export function validateReminderForm(input: {
  title: string;
  due_date: string;
  amount?: string | number | null;
  notes?: string;
}): string | null {
  const title = (input.title || "").trim();
  if (title.length < 2) return "Reminder title must be at least 2 characters.";
  if (title.length > 120) return "Reminder title must be under 120 characters.";
  if (!DATE_RE.test(input.due_date || "")) {
    return "Please select a valid due date (YYYY-MM-DD).";
  }
  if (
    input.amount !== undefined &&
    input.amount !== null &&
    String(input.amount).trim() !== ""
  ) {
    const num = Number(input.amount);
    if (Number.isNaN(num) || num < 0 || num > 100_000_000) {
      return "Amount must be a valid positive number.";
    }
  }
  if (input.notes && input.notes.length > 300) {
    return "Notes must be under 300 characters.";
  }
  return null;
}

export function validateCustomAlertForm(input: {
  title: string;
  alert_at: string;
}): string | null {
  const title = (input.title || "").trim();
  if (title.length < 2) return "Alert title must be at least 2 characters.";
  if (title.length > 140) return "Alert title must be under 140 characters.";
  if (!input.alert_at) return "Please select an exact date and time.";
  const parsed = new Date(input.alert_at);
  if (Number.isNaN(parsed.getTime())) {
    return "Invalid date and time format.";
  }
  return null;
}

export function validateAdminUserForm(input: {
  full_name: string;
  email: string;
  phone?: string;
  password?: string;
  package_price?: number;
  subscription_end_date?: string | null;
}): string | null {
  if ((input.full_name || "").trim().length < 2) {
    return "Full name must be at least 2 characters.";
  }
  const emailErr = validateEmailAddress(input.email || "");
  if (emailErr) return emailErr;
  const phoneErr = validatePhoneOptional(input.phone || "");
  if (phoneErr) return phoneErr;
  const pwdErr = validatePasswordStrength(input.password || "", false);
  if (pwdErr) return pwdErr;
  if (
    input.package_price !== undefined &&
    (Number.isNaN(Number(input.package_price)) || Number(input.package_price) < 0)
  ) {
    return "Package price must be 0 or greater.";
  }
  if (
    input.subscription_end_date &&
    !DATE_RE.test(input.subscription_end_date)
  ) {
    return "Subscription expiry date must be YYYY-MM-DD.";
  }
  return null;
}

export function validateSmtpConfigForm(input: {
  provider: string;
  smtp_host?: string;
  smtp_port?: number;
  sender_email?: string;
  reply_to_email?: string;
}): string | null {
  if (input.provider === "smtp") {
    if (!input.smtp_host || input.smtp_host.trim().length < 3) {
      return "Valid SMTP Host is required (e.g., smtp.gmail.com).";
    }
    const port = Number(input.smtp_port);
    if (Number.isNaN(port) || port < 1 || port > 65535) {
      return "SMTP Port must be between 1 and 65535 (e.g., 587 or 465).";
    }
  }
  if (input.sender_email) {
    const eErr = validateEmailAddress(input.sender_email);
    if (eErr) return "Sender Email: " + eErr;
  }
  if (input.reply_to_email) {
    const rErr = validateEmailAddress(input.reply_to_email);
    if (rErr) return "Reply-To Email: " + rErr;
  }
  return null;
}
