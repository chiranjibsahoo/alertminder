import nodemailer from "nodemailer";
import QRCode from "qrcode";
import { decryptSecret } from "@/lib/security";
import {
  getDownloadSettings,
  getEmailSettingsRaw,
  getEmailTemplates,
  getQrSystemSettings,
  getSecuritySettings,
  issueOneTimeQrForUser,
  recordSystemLog,
} from "@/lib/db";
import type { UserProfile } from "@/lib/types";

interface SendMailOptions {
  toEmail: string;
  toName?: string;
  subject: string;
  heading?: string;
  htmlBody: string;
}

function interpolate(text: string, vars: Record<string, string>): string {
  let out = text;
  for (const [k, v] of Object.entries(vars)) {
    out = out.replaceAll(`{{${k}}}`, v);
  }
  return out;
}

function wrapEmailLayout(
  title: string,
  innerHtml: string,
  devName: string,
  devUrl: string
): string {
  return `
  <!DOCTYPE html>
  <html>
  <body style="margin:0;padding:20px;background-color:#F1F5F9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#0F172A;">
    <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border-radius:18px;overflow:hidden;border:1px solid #E2E8F0;box-shadow:0 10px 25px -5px rgba(15,23,42,0.06);">
      <div style="background:linear-gradient(135deg,#1D4ED8 0%,#2563EB 60%,#4F46E5 100%);padding:22px 24px;color:#FFFFFF;">
        <div style="font-size:19px;font-weight:800;letter-spacing:-0.01em;">AlertMinder</div>
        <div style="font-size:12px;opacity:0.9;margin-top:2px;">Smart Alerts. Daily Tools.</div>
      </div>
      <div style="padding:26px 24px;">
        <h2 style="margin:0 0 14px;font-size:18px;color:#0F172A;">${title}</h2>
        <div style="font-size:14px;line-height:1.65;color:#334155;">
          ${innerHtml}
        </div>
      </div>
      <div style="padding:16px 24px;background:#F8FAFC;border-top:1px solid #E2E8F0;font-size:12px;color:#64748B;text-align:center;">
        &copy; 2026 AlertMinder. All Rights Reserved. |
        Developed by <a href="${devUrl}" style="color:#2563EB;text-decoration:none;font-weight:600;">${devName}</a>
      </div>
    </div>
  </body>
  </html>`;
}

export async function sendTransactionalEmail(
  opts: SendMailOptions
): Promise<{ ok: boolean; error?: string; simulated?: boolean }> {
  const cfg = await getEmailSettingsRaw();
  const sec = await getSecuritySettings();
  const fullHtml = wrapEmailLayout(
    opts.heading || opts.subject,
    opts.htmlBody,
    sec.developer_credit_name,
    sec.developer_credit_url
  );

  const smtpPass =
    decryptSecret(cfg.smtp_pass_encrypted) || process.env.SMTP_PASS || "";
  const relayKey =
    decryptSecret(cfg.brevo_api_key_encrypted) ||
    process.env.BREVO_API_KEY ||
    "";

  try {
    if (cfg.provider === "smtp") {
      if (!cfg.smtp_host || !cfg.smtp_user || !smtpPass) {
        await recordSystemLog(
          "warn",
          "MailerSMTP",
          `SMTP credentials not set yet; queued email "${opts.subject}" for ${opts.toEmail}`,
          { to: opts.toEmail, subject: opts.subject }
        );
        return {
          ok: false,
          simulated: true,
          error:
            "SMTP username/password not configured yet in Admin -> Email Settings.",
        };
      }

      const transporter = nodemailer.createTransport({
        host: cfg.smtp_host,
        port: Number(cfg.smtp_port || 587),
        secure: Boolean(cfg.smtp_secure),
        auth: {
          user: cfg.smtp_user,
          pass: smtpPass,
        },
      });

      await transporter.sendMail({
        from: `"${cfg.sender_name}" <${cfg.sender_email || cfg.smtp_user}>`,
        replyTo: cfg.reply_to_email || cfg.sender_email,
        to: opts.toName ? `"${opts.toName}" <${opts.toEmail}>` : opts.toEmail,
        subject: opts.subject,
        html: fullHtml,
      });

      await recordSystemLog(
        "info",
        "MailerSMTP",
        `Email delivered via SMTP to ${opts.toEmail}: ${opts.subject}`
      );
      return { ok: true };
    }

    // HTTP Transactional Relay API
    if (!relayKey || relayKey.includes("your-brevo-api-key")) {
      await recordSystemLog(
        "warn",
        "MailerAPI",
        `API Relay key not configured; logged email "${opts.subject}" for ${opts.toEmail}`,
        { to: opts.toEmail }
      );
      return {
        ok: false,
        simulated: true,
        error: "Transactional Email API key not configured in Admin -> Email Settings.",
      };
    }

    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        "api-key": relayKey,
      },
      body: JSON.stringify({
        sender: { name: cfg.sender_name, email: cfg.sender_email },
        to: [{ email: opts.toEmail, name: opts.toName || opts.toEmail }],
        replyTo: cfg.reply_to_email ? { email: cfg.reply_to_email } : undefined,
        subject: opts.subject,
        htmlContent: fullHtml,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      await recordSystemLog(
        "error",
        "MailerAPI",
        `HTTP ${res.status}: ${errText}`,
        { to: opts.toEmail, subject: opts.subject }
      );
      return { ok: false, error: `Email API error (${res.status}): ${errText}` };
    }

    await recordSystemLog(
      "info",
      "MailerAPI",
      `Email delivered via API to ${opts.toEmail}: ${opts.subject}`
    );
    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown mail error";
    await recordSystemLog(
      "error",
      "Mailer",
      `Email failed to ${opts.toEmail}: ${msg}`,
      { subject: opts.subject }
    );
    return { ok: false, error: msg };
  }
}

export async function sendAccountVerificationEmail(params: {
  toEmail: string;
  fullName: string;
  verifyUrl: string;
}) {
  const tpls = await getEmailTemplates();
  const tpl = tpls.email_verification;

  return sendTransactionalEmail({
    toEmail: params.toEmail,
    toName: params.fullName,
    subject: tpl.subject,
    heading: tpl.heading,
    htmlBody: `
      <p>Hello <strong>${params.fullName}</strong>,</p>
      <p>${tpl.body_intro}</p>
      <div style="margin:22px 0;text-align:center;">
        <a href="${params.verifyUrl}" style="display:inline-block;padding:12px 24px;background:#2563EB;color:#FFFFFF;font-weight:700;border-radius:10px;text-decoration:none;">
          ✓ ${tpl.cta_label}
        </a>
      </div>
      <p style="font-size:12px;color:#64748B;">Direct link:<br/><a href="${params.verifyUrl}" style="color:#2563EB;word-break:break-all;">${params.verifyUrl}</a></p>
      <p style="font-size:12px;color:#64748B;">${tpl.footer_note}</p>
    `,
  });
}

export async function sendVerifiedLoginCredentialsEmail(params: {
  userId?: string;
  toEmail: string;
  fullName: string;
  plainPassword: string;
  appBaseUrl: string;
  allowDesktop: boolean;
  allowMobile: boolean;
}) {
  const [dl, tpls, qrCfg] = await Promise.all([
    getDownloadSettings(),
    getEmailTemplates(),
    getQrSystemSettings(),
  ]);
  const tpl = tpls.welcome_credentials;
  const apkFullUrl = dl.apk_download_url.startsWith("http")
    ? dl.apk_download_url
    : `${params.appBaseUrl}${dl.apk_download_url}`;

  const accessSummary =
    params.allowDesktop && params.allowMobile
      ? "Desktop Web + Android Mobile App (Synced)"
      : params.allowMobile
      ? "Android Mobile App Only"
      : "Desktop Web Panel Only";

  let qrHtmlBlock = "";
  const useOneTimeQr =
    qrCfg.enabled && qrCfg.embed_qr_in_welcome_email && params.allowMobile;

  if (useOneTimeQr) {
    const qrToken = await issueOneTimeQrForUser({
      id: params.userId || params.toEmail,
      full_name: params.fullName,
      email: params.toEmail,
    });
    const scanUrl = `${params.appBaseUrl}/apk-qr/${qrToken.token}`;
    const qrDataUrl = await QRCode.toDataURL(scanUrl, {
      width: 240,
      margin: 2,
      color: { dark: "#0F172A", light: "#FFFFFF" },
    });

    qrHtmlBlock = `
      <div style="margin:22px 0;padding:18px;border:2px dashed #2563EB;border-radius:16px;background:#EFF6FF;text-align:center;">
        <div style="font-size:14px;font-weight:800;color:#1E3A8A;margin-bottom:6px;">
          📱 Your Personal One-Time Mobile App QR Code
        </div>
        <p style="font-size:12px;color:#334155;margin:0 0 14px;">
          Scan this QR Code using your Android phone camera to download your AlertMinder APK directly.
        </p>
        <img src="${qrDataUrl}" alt="Personal AlertMinder APK QR Code" width="210" height="210" style="display:inline-block;border-radius:12px;border:4px solid #FFFFFF;box-shadow:0 4px 12px rgba(37,99,235,0.18);" />
        <p style="font-size:11px;color:#B45309;font-weight:700;margin:12px 0 0;">
          🔒 Single-Device Security: This QR Code works ONLY ONCE on your device and automatically becomes INVALID if scanned on any other phone.
        </p>
      </div>
    `;
  }

  const showDirectApkFallback =
    params.allowMobile && (!useOneTimeQr || !qrCfg.hide_direct_apk_link_in_email);

  return sendTransactionalEmail({
    toEmail: params.toEmail,
    toName: params.fullName,
    subject: tpl.subject,
    heading: tpl.heading,
    htmlBody: `
      <p>Hello <strong>${params.fullName}</strong>,</p>
      <p>${tpl.body_intro}</p>
      <div style="background:#F8FAFC;border:1px solid #CBD5E1;border-radius:12px;padding:16px;margin:18px 0;">
        <div style="margin-bottom:8px;"><strong>Login Email ID:</strong> <code style="background:#E2E8F0;padding:2px 6px;border-radius:4px;">${params.toEmail}</code></div>
        <div style="margin-bottom:8px;"><strong>Password:</strong> <code style="background:#FEF3C7;color:#92400E;padding:3px 8px;border-radius:4px;font-weight:700;">${params.plainPassword}</code></div>
        <div><strong>Permitted Devices:</strong> ${accessSummary}</div>
      </div>
      ${qrHtmlBlock}
      <div style="margin:18px 0;">
        ${
          params.allowDesktop
            ? `<a href="${params.appBaseUrl}/login" style="display:inline-block;padding:11px 20px;background:#2563EB;color:#FFFFFF;font-weight:700;border-radius:10px;text-decoration:none;margin-right:10px;">${tpl.cta_label}</a>`
            : ""
        }
        ${
          showDirectApkFallback
            ? `<a href="${apkFullUrl}" style="display:inline-block;padding:11px 20px;background:#F59E0B;color:#0F172A;font-weight:700;border-radius:10px;text-decoration:none;">⬇ Download Mobile APK</a>`
            : ""
        }
      </div>
      <p style="font-size:12px;color:#64748B;">${tpl.footer_note}</p>
    `,
  });
}

export async function sendPersonalApkQrEmail(params: {
  user: Pick<UserProfile, "id" | "full_name" | "email">;
  token: string;
  appBaseUrl: string;
}) {
  const tpls = await getEmailTemplates();
  const tpl = tpls.qr_apk_delivery;
  const scanUrl = `${params.appBaseUrl}/apk-qr/${params.token}`;
  const qrDataUrl = await QRCode.toDataURL(scanUrl, {
    width: 240,
    margin: 2,
    color: { dark: "#0F172A", light: "#FFFFFF" },
  });

  return sendTransactionalEmail({
    toEmail: params.user.email,
    toName: params.user.full_name,
    subject: tpl.subject,
    heading: tpl.heading,
    htmlBody: `
      <p>Hello <strong>${params.user.full_name}</strong>,</p>
      <p>${tpl.body_intro}</p>
      <div style="margin:22px 0;padding:18px;border:2px dashed #2563EB;border-radius:16px;background:#EFF6FF;text-align:center;">
        <img src="${qrDataUrl}" alt="Personal AlertMinder APK QR Code" width="220" height="220" style="display:inline-block;border-radius:12px;border:4px solid #FFFFFF;" />
        <p style="font-size:11px;color:#B45309;font-weight:700;margin:12px 0 0;">
          🔒 ${tpl.footer_note}
        </p>
      </div>
      <p style="font-size:12px;color:#64748B;">After installing the APK, sign in using your AlertMinder Login ID &amp; Password.</p>
    `,
  });
}

export async function sendSubscriptionPaymentDueEmail(
  user: UserProfile,
  mode: "renewal_due" | "expired_locked"
) {
  const tpls = await getEmailTemplates();
  const tpl =
    mode === "expired_locked"
      ? tpls.subscription_expired
      : tpls.payment_renewal;

  const vars = {
    NAME: user.full_name,
    PACKAGE: user.package_type.toUpperCase(),
    AMOUNT: String(user.package_price || 199),
    EXPIRY_DATE: user.subscription_end_date || "Today",
  };

  const payHref = tpl.payment_link_or_upi || "#";

  return sendTransactionalEmail({
    toEmail: user.email,
    toName: user.full_name,
    subject: interpolate(tpl.subject, vars),
    heading: interpolate(tpl.heading, vars),
    htmlBody: `
      <p>Hello <strong>${user.full_name}</strong>,</p>
      <p>${interpolate(tpl.body_intro, vars)}</p>
      <div style="background:${
        mode === "expired_locked" ? "#FFF1F2" : "#FFFBEB"
      };border:1px solid ${
      mode === "expired_locked" ? "#FECDD3" : "#FDE68A"
    };border-radius:12px;padding:16px;margin:18px 0;">
        <div><strong>Package Type:</strong> ${user.package_type.toUpperCase()} Plan</div>
        <div><strong>Renewal Amount:</strong> ₹${Number(
          user.package_price || 0
        ).toLocaleString("en-IN")}</div>
        <div><strong>Expiry Date:</strong> ${
          user.subscription_end_date || "N/A"
        }</div>
      </div>
      ${
        payHref && payHref !== "#"
          ? `<div style="margin:20px 0;text-align:center;">
              <a href="${payHref}" style="display:inline-block;padding:12px 24px;background:${
              mode === "expired_locked" ? "#E11D48" : "#F59E0B"
            };color:${
              mode === "expired_locked" ? "#FFFFFF" : "#0F172A"
            };font-weight:800;border-radius:10px;text-decoration:none;">
                ${tpl.cta_label}
              </a>
            </div>`
          : ""
      }
      <p style="font-size:12px;color:#64748B;">${interpolate(
        tpl.footer_note,
        vars
      )}</p>
    `,
  });
}
