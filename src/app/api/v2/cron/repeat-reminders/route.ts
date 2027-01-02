import { NextRequest, NextResponse } from "next/server";
import {
  getTodayIstDate,
  listAllUsers,
  listRemindersForUser,
  recordAlertDeliveryLog,
} from "@/lib/db";
import { verifyCronSecret } from "@/lib/security";
import { sendTransactionalEmail } from "@/lib/mailer";
import { sendWebPushNotification } from "@/lib/push";
import {
  hasV2RepeatDispatched,
  listActiveV2Snoozes,
  listV2ReminderRules,
  markV2RepeatDispatched,
} from "@/lib/v2/store";

function computeDayDiff(todayYmd: string, dueYmd: string): number {
  const t = new Date(`${todayYmd}T00:00:00Z`).getTime();
  const d = new Date(`${dueYmd}T00:00:00Z`).getTime();
  return Math.round((d - t) / 86400000);
}

/**
 * V2 Repeat Reminders ("Remind until paid") endpoint.
 * - Controlled by server flag V2_REPEAT_REMINDERS (off by default).
 * - Classic /api/cron/daily-reminders stays 100% untouched.
 * - Supports ?dry_run=1 to preview exact dispatches without sending any email/push.
 * - Deduplicates via unique key `${reminder.id}:${reminder.due_date}:${stage}`.
 */
export async function GET(req: NextRequest) {
  const authorized = verifyCronSecret(
    req.headers.get("authorization"),
    req.nextUrl.searchParams.get("secret")
  );
  if (!authorized) {
    return NextResponse.json(
      { error: "Unauthorized cron trigger" },
      { status: 401 }
    );
  }

  const dryRun = req.nextUrl.searchParams.get("dry_run") === "1";
  const serverEnabled = process.env.V2_REPEAT_REMINDERS === "true";

  if (!serverEnabled && !dryRun) {
    return NextResponse.json({
      ok: true,
      enabled: false,
      sent: 0,
      message:
        "V2_REPEAT_REMINDERS is not enabled. Existing Classic reminder sender remains unchanged.",
    });
  }

  const today = getTodayIstDate();
  const [allReminders, allUsers, allRules] = await Promise.all([
    listRemindersForUser(),
    listAllUsers(),
    listV2ReminderRules(),
  ]);

  const userMap = new Map(allUsers.map((u) => [u.id, u]));
  const ruleMap = new Map(allRules.map((r) => [r.reminder_id, r]));

  const wouldSend: {
    dispatch_key: string;
    reminder_id: string;
    title: string;
    user_email: string;
    due_date: string;
    stage: string;
    channels: string[];
  }[] = [];

  let sentCount = 0;

  for (const rem of allReminders) {
    if (rem.status !== "active" || rem.reminder_enabled === false) continue;
    const rule = ruleMap.get(rem.id);
    if (!rule) continue;

    const owner = userMap.get(rem.user_id);
    if (!owner || !owner.is_active) continue;

    // Respect active snooze if present
    const snoozes = await listActiveV2Snoozes(owner.id);
    if (snoozes.some((s) => s.item_kind === "bill" && s.item_id === rem.id)) {
      continue;
    }

    const diff = computeDayDiff(today, rem.due_date);
    let stage: string | null = null;
    if (diff === 7 && rule.remind_7d) stage = "7d_before";
    else if (diff === 3 && rule.remind_3d) stage = "3d_before";
    else if (diff === 1 && rule.remind_1d) stage = "1d_before";
    else if (diff === 0 && rule.remind_due) stage = "due_today";
    else if (diff < 0 && diff >= -7 && rule.remind_daily_late) {
      stage = `late_day_${Math.abs(diff)}`;
    }

    if (!stage) continue;

    const dispatchKey = `${rem.id}:${rem.due_date}:${stage}`;
    const alreadySent = await hasV2RepeatDispatched(dispatchKey);
    if (alreadySent) continue;

    const channels: string[] = [];
    if (rem.notify_email) channels.push("email");
    if (rem.notify_push && owner.push_subscription) channels.push("push");

    wouldSend.push({
      dispatch_key: dispatchKey,
      reminder_id: rem.id,
      title: rem.title,
      user_email: owner.email,
      due_date: rem.due_date,
      stage,
      channels,
    });

    if (dryRun) continue;

    const urgency =
      diff < 0
        ? `${Math.abs(diff)} days late`
        : diff === 0
        ? "Due today"
        : `Due in ${diff} days`;

    if (rem.notify_email && owner.email.includes("@")) {
      const mailRes = await sendTransactionalEmail({
        toEmail: owner.email,
        toName: owner.full_name,
        subject: `[AlertMinder] ${urgency}: ${rem.title}`,
        heading: "Scheduled Reminder",
        htmlBody: `<p>Hi ${owner.full_name},</p><p>Reminder for <strong>${rem.title}</strong> (${urgency}, due ${rem.due_date}). Mark it paid in AlertMinder to stop follow-up reminders.</p>`,
      });
      await recordAlertDeliveryLog({
        user_id: owner.id,
        item_id: rem.id,
        item_kind: "reminder",
        item_title: rem.title,
        channel: "email",
        recipient: owner.email,
        status: mailRes.ok ? "sent" : "failed",
        message: `V2 repeat reminder (${stage})`,
      });
    }

    if (rem.notify_push && owner.push_subscription) {
      await sendWebPushNotification(owner.push_subscription, {
        title: `${urgency}: ${rem.title}`,
        body: `Due ${rem.due_date}. Open AlertMinder to mark paid.`,
        url: "/",
      });
    }

    await markV2RepeatDispatched(owner.id, rem.id, dispatchKey);
    sentCount += 1;
  }

  return NextResponse.json({
    ok: true,
    enabled: serverEnabled,
    dry_run: dryRun,
    today,
    would_send_count: wouldSend.length,
    would_send: wouldSend,
    sent: dryRun ? 0 : sentCount,
  });
}
