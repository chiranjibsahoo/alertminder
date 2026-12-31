import { NextRequest, NextResponse } from "next/server";
import {
  adminUpdateUserProfile,
  getEmailSettingsRaw,
  getTodayIstDate,
  isUserSubscriptionExpired,
  listAllUsers,
  listRemindersForUser,
  recordAlertDeliveryLog,
  recordSystemLog,
  updateReminderById,
} from "@/lib/db";
import { verifyCronSecret } from "@/lib/security";
import {
  sendSubscriptionPaymentDueEmail,
  sendTransactionalEmail,
} from "@/lib/mailer";
import { sendWebPushNotification } from "@/lib/push";

function getIstDateOffset(offsetDays = 0): string {
  const istMs = Date.now() + 5.5 * 3600 * 1000 + offsetDays * 86400 * 1000;
  return new Date(istMs).toISOString().slice(0, 10);
}

export async function GET(req: NextRequest) {
  const authorized = verifyCronSecret(
    req.headers.get("authorization"),
    req.nextUrl.searchParams.get("secret")
  );
  if (!authorized) {
    return NextResponse.json({ error: "Unauthorized cron trigger" }, { status: 401 });
  }

  const emailCfg = await getEmailSettingsRaw();
  const today = getTodayIstDate();
  const in2Days = getIstDateOffset(2);
  const in7Days = getIstDateOffset(7);
  const targetDates = new Set([today, in2Days, in7Days]);

  const [allReminders, allUsers] = await Promise.all([
    listRemindersForUser(),
    listAllUsers(),
  ]);

  let autoLockedAccounts = 0;
  let paymentEmailsSent = 0;

  // 1. Multi-User Subscription Expiry Auto-Lock & Renewal Payment Reminder Sweep
  const warnBeforeDays = Math.max(1, emailCfg.payment_reminder_days_before || 3);
  for (const u of allUsers) {
    if (u.role === "admin" || !u.subscription_end_date) continue;

    if (isUserSubscriptionExpired(u)) {
      if (u.is_active) {
        await adminUpdateUserProfile(u.id, {
          is_active: false,
          last_payment_reminder_at: new Date().toISOString(),
        });
        await sendSubscriptionPaymentDueEmail(u, "expired_locked");
        autoLockedAccounts += 1;
      }
      continue;
    }

    if (emailCfg.auto_send_payment_due_email && u.is_active) {
      const endMs = new Date(u.subscription_end_date + "T00:00:00Z").getTime();
      const todayMs = new Date(today + "T00:00:00Z").getTime();
      const daysLeft = Math.round((endMs - todayMs) / 86400000);
      const alreadyRemindedToday =
        u.last_payment_reminder_at?.slice(0, 10) === today;

      if (daysLeft >= 0 && daysLeft <= warnBeforeDays && !alreadyRemindedToday) {
        const res = await sendSubscriptionPaymentDueEmail(u, "renewal_due");
        if (res.ok) paymentEmailsSent += 1;
        await adminUpdateUserProfile(u.id, {
          last_payment_reminder_at: new Date().toISOString(),
        });
      }
    }
  }

  if (!emailCfg.daily_reminder_enabled) {
    return NextResponse.json({
      ok: true,
      autoLockedAccounts,
      paymentEmailsSent,
      skipped: "Daily bill reminders disabled",
    });
  }

  // 2. Daily Smart Bill & Policy Reminders (7d, 2d, Today)
  const userMap = new Map(allUsers.map((u) => [u.id, u]));
  const matching = allReminders.filter(
    (r) => r.status === "active" && targetDates.has(r.due_date)
  );

  let emailsSent = 0;
  let pushesSent = 0;

  for (const rem of matching) {
    const owner = userMap.get(rem.user_id);
    if (!owner || !owner.is_active || isUserSubscriptionExpired(owner)) continue;

    if (rem.last_notified_at && rem.last_notified_at.slice(0, 10) === today) {
      continue;
    }

    const urgencyLabel =
      rem.due_date === today
        ? "DUE TODAY"
        : rem.due_date === in2Days
        ? "Due in 2 Days"
        : "Upcoming in 7 Days";

    const amountStr = rem.amount
      ? `₹${Number(rem.amount).toLocaleString("en-IN")}`
      : "Scheduled Renewal";

    if (rem.notify_email) {
      const mailRes = await sendTransactionalEmail({
        toEmail: owner.email,
        toName: owner.full_name,
        subject: `[${urgencyLabel}] ${rem.title} — AlertMinder`,
        htmlBody: `
          <p>Hello <strong>${owner.full_name}</strong>,</p>
          <p>This is your scheduled bill &amp; renewal alert:</p>
          <div style="background:#F8FAFC;border-left:4px solid #2563EB;padding:14px 16px;border-radius:8px;margin:16px 0;">
            <div style="font-size:16px;font-weight:700;color:#0F172A;">${rem.title}</div>
            <div style="margin-top:6px;"><strong>Category:</strong> ${rem.category}</div>
            <div><strong>Due Date:</strong> ${rem.due_date} (${urgencyLabel})</div>
            <div><strong>Amount:</strong> ${amountStr}</div>
            ${rem.notes ? `<div><strong>Notes:</strong> ${rem.notes}</div>` : ""}
          </div>
          <p>Open AlertMinder on your Mobile App or Desktop to mark this completed.</p>
        `,
      });
      if (mailRes.ok) emailsSent += 1;
      await recordAlertDeliveryLog({
        user_id: owner.id,
        item_id: rem.id,
        item_kind: "reminder",
        item_title: rem.title,
        channel: "email",
        recipient: owner.email,
        status: mailRes.ok ? "sent" : "failed",
        message: `${urgencyLabel}: ${rem.category} • ${amountStr} (Due ${rem.due_date})`,
      });
    }

    if (rem.notify_push && owner.push_subscription) {
      const pushed = await sendWebPushNotification(owner.push_subscription, {
        title: `${urgencyLabel}: ${rem.title}`,
        body: `${rem.category} • ${amountStr} (Due ${rem.due_date})`,
        url: "/",
      });
      if (pushed) pushesSent += 1;
      await recordAlertDeliveryLog({
        user_id: owner.id,
        item_id: rem.id,
        item_kind: "reminder",
        item_title: rem.title,
        channel: "push",
        recipient: "Mobile APK + Web Push",
        status: pushed ? "sent" : "failed",
        message: `${urgencyLabel} push notification (${rem.category} • ${amountStr})`,
      });
    }

    await updateReminderById(rem.id, {
      last_notified_at: new Date().toISOString(),
    });
  }

  await recordSystemLog(
    "info",
    "CronDailySweep",
    `Bills: ${matching.length} (Emails: ${emailsSent}, Push: ${pushesSent}) | Auto-Locked Expired: ${autoLockedAccounts} | Renewal Notices: ${paymentEmailsSent}`
  );

  return NextResponse.json({
    ok: true,
    checked: matching.length,
    emailsSent,
    pushesSent,
    autoLockedAccounts,
    paymentEmailsSent,
  });
}

export async function POST(req: NextRequest) {
  return GET(req);
}
