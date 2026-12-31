import { NextRequest, NextResponse } from "next/server";
import {
  getEmailSettingsRaw,
  listAllUsers,
  listCustomAlertsForUser,
  recordAlertDeliveryLog,
  recordSystemLog,
  updateCustomAlertById,
} from "@/lib/db";
import { verifyCronSecret } from "@/lib/security";
import { sendTransactionalEmail } from "@/lib/mailer";
import { sendWebPushNotification } from "@/lib/push";

export async function GET(req: NextRequest) {
  const authorized = verifyCronSecret(
    req.headers.get("authorization"),
    req.nextUrl.searchParams.get("secret")
  );
  if (!authorized) {
    return NextResponse.json({ error: "Unauthorized cron trigger" }, { status: 401 });
  }

  const emailCfg = await getEmailSettingsRaw();
  if (!emailCfg.custom_alert_enabled) {
    return NextResponse.json({ ok: true, skipped: "Custom alerts disabled in settings" });
  }

  const nowMs = Date.now();
  const [allAlerts, allUsers] = await Promise.all([
    listCustomAlertsForUser(),
    listAllUsers(),
  ]);

  const userMap = new Map(allUsers.map((u) => [u.id, u]));
  const dueAlerts = allAlerts.filter(
    (a) =>
      !a.is_sent &&
      a.status === "pending" &&
      new Date(a.alert_at).getTime() <= nowMs
  );

  let emailsSent = 0;
  let pushesSent = 0;

  for (const alert of dueAlerts) {
    const owner = userMap.get(alert.user_id);
    if (!owner || !owner.is_active) continue;

    const timeFormatted = new Date(alert.alert_at).toLocaleString("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Kolkata",
    });

    if (alert.notify_email) {
      const mailRes = await sendTransactionalEmail({
        toEmail: owner.email,
        toName: owner.full_name,
        subject: `⚡ [${alert.alert_type}] ${alert.title} — AlertMinder Quick Alert`,
        htmlBody: `
          <p>Hello <strong>${owner.full_name}</strong>,</p>
          <p>Your exact-time custom alert has triggered:</p>
          <div style="background:#FFFBEB;border-left:4px solid #F59E0B;padding:14px 16px;border-radius:8px;margin:16px 0;">
            <div style="font-size:16px;font-weight:700;color:#0F172A;">${alert.title}</div>
            <div style="margin-top:6px;"><strong>Type:</strong> ${alert.alert_type}</div>
            <div><strong>Scheduled Time:</strong> ${timeFormatted} (IST)</div>
          </div>
          <p>Open AlertMinder on Web or Mobile App to mark this alert Done.</p>
        `,
      });
      if (mailRes.ok) emailsSent += 1;
      await recordAlertDeliveryLog({
        user_id: owner.id,
        item_id: alert.id,
        item_kind: "custom_alert",
        item_title: alert.title,
        channel: "email",
        recipient: owner.email,
        status: mailRes.ok ? "sent" : "failed",
        message: `Exact-time ${alert.alert_type} email alert (${timeFormatted})`,
      });
    }

    if (alert.notify_push && owner.push_subscription) {
      const pushed = await sendWebPushNotification(owner.push_subscription, {
        title: `⚡ ${alert.alert_type}: ${alert.title}`,
        body: `Scheduled for ${timeFormatted}`,
        url: "/alerts",
      });
      if (pushed) pushesSent += 1;
      await recordAlertDeliveryLog({
        user_id: owner.id,
        item_id: alert.id,
        item_kind: "custom_alert",
        item_title: alert.title,
        channel: "push",
        recipient: "Mobile APK + Web Push",
        status: pushed ? "sent" : "failed",
        message: `Exact-time ${alert.alert_type} push notification (${timeFormatted})`,
      });
    }

    await updateCustomAlertById(alert.id, { is_sent: true });
  }

  if (dueAlerts.length > 0) {
    await recordSystemLog(
      "info",
      "CronCustomAlerts",
      `Dispatched ${dueAlerts.length} exact-time alerts (Emails: ${emailsSent}, Push: ${pushesSent})`
    );
  }

  return NextResponse.json({
    ok: true,
    dispatched: dueAlerts.length,
    emailsSent,
    pushesSent,
  });
}

export async function POST(req: NextRequest) {
  return GET(req);
}
