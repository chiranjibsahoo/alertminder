import { NextRequest, NextResponse } from "next/server";
import {
  getAuthenticatedSession,
  getDownloadSettings,
  getEmailSettingsMasked,
  getEmailTemplates,
  getSecuritySettings,
  saveDownloadSettings,
  saveEmailSettings,
  saveEmailTemplates,
  saveSecuritySettings,
} from "@/lib/db";
import { sendTransactionalEmail } from "@/lib/mailer";
import { validateSmtpConfigForm } from "@/lib/validation";

export async function GET(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const [email, templates, downloads, security] = await Promise.all([
    getEmailSettingsMasked(),
    getEmailTemplates(),
    getDownloadSettings(),
    getSecuritySettings(),
  ]);

  return NextResponse.json({ email, templates, downloads, security });
}

export async function PUT(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const body = await req.json();
  const section = String(body.section || "");

  if (section === "email") {
    const err = validateSmtpConfigForm(body.settings || {});
    if (err) {
      return NextResponse.json({ error: err }, { status: 400 });
    }
    const updated = await saveEmailSettings(body.settings || {});
    return NextResponse.json({ ok: true, email: updated });
  }

  if (section === "templates") {
    const updated = await saveEmailTemplates(body.settings || {});
    return NextResponse.json({ ok: true, templates: updated });
  }

  if (section === "downloads") {
    const updated = await saveDownloadSettings(body.settings || {});
    return NextResponse.json({ ok: true, downloads: updated });
  }

  if (section === "security") {
    const updated = await saveSecuritySettings(body.settings || {});
    return NextResponse.json({ ok: true, security: updated });
  }

  return NextResponse.json({ error: "Invalid settings section" }, { status: 400 });
}

export async function POST(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const body = await req.json();
  const testEmail = String(body.to_email || user.email).trim();
  const customSubject =
    body.subject || "AlertMinder — Live SMTP & Template Configuration Test";
  const customHtml =
    body.html_preview ||
    `
      <p>Your <strong>AlertMinder</strong> email engine and custom templates are working properly.</p>
      <p>Sent at: <strong>${new Date().toLocaleString("en-IN")}</strong></p>
    `;

  const result = await sendTransactionalEmail({
    toEmail: testEmail,
    toName: user.full_name,
    subject: customSubject,
    htmlBody: customHtml,
  });

  if (!result.ok) {
    return NextResponse.json(
      { ok: false, error: result.error || "Failed to send test email" },
      { status: 400 }
    );
  }

  return NextResponse.json({
    ok: true,
    message: `Test email delivered to ${testEmail}`,
  });
}
