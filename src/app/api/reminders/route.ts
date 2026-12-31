import { NextRequest, NextResponse } from "next/server";
import {
  advanceRecurringDate,
  checkQuotaForFeature,
  createReminder,
  deleteReminderById,
  getAuthenticatedSession,
  getUserGoogleCalendarTokensRaw,
  listRemindersForUser,
  saveUserGoogleCalendarConnection,
  updateReminderById,
} from "@/lib/db";
import { syncEventToUserGoogleCalendar } from "@/lib/google-calendar";
import { validateReminderForm } from "@/lib/validation";
import type { ReminderCategory, ReminderFrequency } from "@/lib/types";

export async function GET(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const items = await listRemindersForUser(user.id);
  return NextResponse.json({ reminders: items });
}

export async function POST(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const quotaCheck = await checkQuotaForFeature(user, "reminders");
  if (!quotaCheck.allowed) {
    return NextResponse.json(
      {
        error: quotaCheck.reason,
        quota_exceeded: true,
        limit_type: "reminders",
        quota: quotaCheck.quota,
      },
      { status: 402 }
    );
  }
  try {
    const body = await req.json();
    const title = String(body.title || "").trim();
    const dueDate = String(body.due_date || "").trim();
    const validationErr = validateReminderForm({
      title,
      due_date: dueDate,
      amount: body.amount,
      notes: body.notes,
    });
    if (validationErr) {
      return NextResponse.json({ error: validationErr }, { status: 400 });
    }

    const reminderEnabled = body.reminder_enabled !== false;
    const attachmentDataUrl =
      typeof body.attachment_data_url === "string" &&
      body.attachment_data_url.length <= 450_000
        ? body.attachment_data_url
        : null;

    const syncGcal = body.sync_google_calendar !== false;
    let gcalEventId: string | null = null;
    let gcalEventUrl: string | null = null;

    if (syncGcal && user.google_calendar_connected) {
      const encTokens = await getUserGoogleCalendarTokensRaw(user.id);
      const syncRes = await syncEventToUserGoogleCalendar({
        user,
        encryptedTokens: encTokens,
        title: `🔔 ${title}`,
        description: `Category: ${body.category || "Other"}${
          body.policy_number ? ` | Ref: ${body.policy_number}` : ""
        }${body.amount ? ` | Amount: ₹${body.amount}` : ""}${
          body.notes ? ` | ${body.notes}` : ""
        }`,
        startIsoOrYmd: dueDate,
        allDay: true,
      });
      gcalEventId = syncRes.eventId;
      gcalEventUrl = syncRes.eventUrl;
      if (syncRes.refreshedEncryptedTokens) {
        await saveUserGoogleCalendarConnection(user.id, {
          connected: true,
          email: user.google_calendar_email || user.email,
          encryptedTokens: syncRes.refreshedEncryptedTokens,
        });
      }
    }

    const created = await createReminder({
      user_id: user.id,
      title,
      category: (body.category || "Other") as ReminderCategory,
      policy_type: String(body.policy_type || "").trim(),
      policy_number: String(body.policy_number || "").trim(),
      start_date: body.start_date ? String(body.start_date).trim() : null,
      maturity_date: body.maturity_date ? String(body.maturity_date).trim() : null,
      sum_assured:
        body.sum_assured !== undefined &&
        body.sum_assured !== "" &&
        body.sum_assured !== null
          ? Number(body.sum_assured)
          : null,
      amount:
        body.amount !== undefined && body.amount !== "" && body.amount !== null
          ? Number(body.amount)
          : null,
      due_date: dueDate,
      frequency: (body.frequency || "monthly") as ReminderFrequency,
      reminder_enabled: reminderEnabled,
      reminder_days_before: Math.max(
        0,
        Math.min(90, Number(body.reminder_days_before ?? 7))
      ),
      notify_email: reminderEnabled && body.notify_email !== false,
      notify_push: reminderEnabled && body.notify_push !== false,
      sync_google_calendar: syncGcal,
      google_calendar_event_id: gcalEventId,
      google_calendar_event_url: gcalEventUrl,
      notes: String(body.notes || "").trim(),
      attachment_name: body.attachment_name
        ? String(body.attachment_name).slice(0, 120)
        : null,
      attachment_type: body.attachment_type
        ? String(body.attachment_type).slice(0, 60)
        : null,
      attachment_size_kb: body.attachment_size_kb
        ? Number(body.attachment_size_kb)
        : null,
      attachment_data_url: attachmentDataUrl,
      status: "active",
    });

    return NextResponse.json({ reminder: created });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save reminder" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await req.json();
  const id = String(body.id || "");
  if (!id) {
    return NextResponse.json({ error: "Missing reminder ID" }, { status: 400 });
  }

  // Handle 1-click "Mark Paid / Done" with automatic recurring date advancement
  if (body.action === "mark_paid") {
    const userReminders = await listRemindersForUser(user.id);
    const current = userReminders.find((r) => r.id === id);
    if (!current) {
      return NextResponse.json({ error: "Reminder not found" }, { status: 404 });
    }

    if (current.frequency === "one_time") {
      const updated = await updateReminderById(
        id,
        { status: "completed" },
        user.id
      );
      return NextResponse.json({
        reminder: updated,
        message: "One-time reminder marked completed!",
      });
    }

    const nextDue = advanceRecurringDate(current.due_date, current.frequency);
    const updated = await updateReminderById(
      id,
      { due_date: nextDue, status: "active" },
      user.id
    );
    return NextResponse.json({
      reminder: updated,
      message: `Marked Paid! Next ${current.frequency.replace("_", "-")} due date advanced to ${nextDue}.`,
    });
  }

  const patch: Record<string, unknown> = {};
  if (body.title !== undefined) patch.title = String(body.title).trim();
  if (body.category !== undefined) patch.category = body.category;
  if (body.policy_type !== undefined)
    patch.policy_type = String(body.policy_type).trim();
  if (body.policy_number !== undefined)
    patch.policy_number = String(body.policy_number).trim();
  if (body.start_date !== undefined)
    patch.start_date = body.start_date || null;
  if (body.maturity_date !== undefined)
    patch.maturity_date = body.maturity_date || null;
  if (body.sum_assured !== undefined)
    patch.sum_assured =
      body.sum_assured === "" || body.sum_assured === null
        ? null
        : Number(body.sum_assured);
  if (body.amount !== undefined)
    patch.amount =
      body.amount === "" || body.amount === null ? null : Number(body.amount);
  if (body.due_date !== undefined) patch.due_date = body.due_date;
  if (body.frequency !== undefined) patch.frequency = body.frequency;
  if (body.reminder_enabled !== undefined) {
    patch.reminder_enabled = Boolean(body.reminder_enabled);
    if (body.notify_email === undefined)
      patch.notify_email = Boolean(body.reminder_enabled);
    if (body.notify_push === undefined)
      patch.notify_push = Boolean(body.reminder_enabled);
  }
  if (body.reminder_days_before !== undefined)
    patch.reminder_days_before = Math.max(
      0,
      Math.min(90, Number(body.reminder_days_before))
    );
  if (body.notify_email !== undefined)
    patch.notify_email = Boolean(body.notify_email);
  if (body.notify_push !== undefined)
    patch.notify_push = Boolean(body.notify_push);
  if (body.notes !== undefined) patch.notes = String(body.notes);
  if (body.attachment_name !== undefined)
    patch.attachment_name = body.attachment_name;
  if (body.attachment_type !== undefined)
    patch.attachment_type = body.attachment_type;
  if (body.attachment_size_kb !== undefined)
    patch.attachment_size_kb = body.attachment_size_kb;
  if (
    body.attachment_data_url !== undefined &&
    (body.attachment_data_url === null ||
      String(body.attachment_data_url).length <= 450_000)
  ) {
    patch.attachment_data_url = body.attachment_data_url;
  }
  if (body.status !== undefined) patch.status = body.status;

  const updated = await updateReminderById(id, patch, user.id);
  return NextResponse.json({ reminder: updated });
}

export async function DELETE(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const id = req.nextUrl.searchParams.get("id") || "";
  if (!id) {
    return NextResponse.json({ error: "Missing ID" }, { status: 400 });
  }
  await deleteReminderById(id, user.id);
  return NextResponse.json({ ok: true });
}
