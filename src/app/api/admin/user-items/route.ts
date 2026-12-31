import { NextRequest, NextResponse } from "next/server";
import {
  createCustomAlert,
  createReminder,
  deleteCustomAlertById,
  deleteReminderById,
  getAuthenticatedSession,
  listCustomAlertsForUser,
  listRemindersForUser,
  updateCustomAlertById,
  updateReminderById,
} from "@/lib/db";

export async function GET(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }
  const userId = req.nextUrl.searchParams.get("user_id") || undefined;
  const [reminders, customAlerts] = await Promise.all([
    listRemindersForUser(userId),
    listCustomAlertsForUser(userId),
  ]);
  return NextResponse.json({ reminders, customAlerts });
}

export async function POST(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }
  const body = await req.json();
  if (body.kind === "reminder") {
    const created = await createReminder({
      user_id: body.user_id,
      title: body.title,
      category: body.category || "Other",
      policy_number: body.policy_number || "",
      start_date: body.start_date || null,
      maturity_date: body.maturity_date || null,
      sum_assured: body.sum_assured ? Number(body.sum_assured) : null,
      amount: body.amount ? Number(body.amount) : null,
      due_date: body.due_date,
      frequency: body.frequency || "monthly",
      reminder_enabled: body.reminder_enabled !== false,
      reminder_days_before: Number(body.reminder_days_before ?? 7),
      notify_email: body.notify_email !== false,
      notify_push: body.notify_push !== false,
      notes: body.notes || "",
      status: "active",
    });
    return NextResponse.json({ reminder: created });
  }
  const createdAlert = await createCustomAlert({
    user_id: body.user_id,
    title: body.title,
    alert_type: body.alert_type || "Personal Task",
    alert_at: new Date(body.alert_at).toISOString(),
    notify_email: body.notify_email !== false,
    notify_push: body.notify_push !== false,
  });
  return NextResponse.json({ alert: createdAlert });
}

export async function PATCH(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }
  const body = await req.json();
  if (body.kind === "reminder") {
    const updated = await updateReminderById(body.id, body.patch);
    return NextResponse.json({ reminder: updated });
  }
  const updatedAlert = await updateCustomAlertById(body.id, body.patch);
  return NextResponse.json({ alert: updatedAlert });
}

export async function DELETE(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }
  const kind = req.nextUrl.searchParams.get("kind");
  const id = req.nextUrl.searchParams.get("id") || "";
  if (kind === "reminder") {
    await deleteReminderById(id);
  } else {
    await deleteCustomAlertById(id);
  }
  return NextResponse.json({ ok: true });
}
