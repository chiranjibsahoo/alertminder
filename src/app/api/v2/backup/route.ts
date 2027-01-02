import { NextRequest, NextResponse } from "next/server";
import {
  createCustomAlert,
  createReminder,
  getAuthenticatedSession,
  listCustomAlertsForUser,
  listRemindersForUser,
} from "@/lib/db";
import { buildXlsxBytes } from "@/lib/v2/xlsx-export";
import type {
  CustomAlert,
  CustomAlertType,
  Reminder,
  ReminderCategory,
  ReminderFrequency,
} from "@/lib/types";

function recordFingerprint(r: {
  title: string;
  due_date: string;
  policy_number?: string | null;
}): string {
  return `${r.title.trim().toLowerCase()}|${r.due_date.trim()}|${(
    r.policy_number || ""
  )
    .trim()
    .toLowerCase()}`;
}

function alertFingerprint(a: { title: string; alert_at: string }): string {
  return `${a.title.trim().toLowerCase()}|${new Date(a.alert_at).toISOString().slice(0, 16)}`;
}

/**
 * GET /api/v2/backup?format=json|xlsx
 * Always scoped strictly to the authenticated session user's ID (never accepts another user's ID).
 */
export async function GET(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const format = req.nextUrl.searchParams.get("format") || "json";
  const [records, alerts] = await Promise.all([
    listRemindersForUser(user.id),
    listCustomAlertsForUser(user.id),
  ]);

  const dateStamp = new Date().toISOString().slice(0, 10);

  if (format === "xlsx") {
    const bytes = buildXlsxBytes([
      {
        name: "Records",
        rows: [
          [
            "Title",
            "Category",
            "Type",
            "Policy / Card No.",
            "Amount (INR)",
            "Cover / Limit (INR)",
            "Due Date",
            "Frequency",
            "Start Date",
            "Maturity Date",
            "Status",
            "Notes",
          ],
          ...records.map((r) => [
            r.title,
            r.category,
            r.policy_type || "",
            r.policy_number || "",
            r.amount !== null && r.amount !== undefined ? Number(r.amount) : "",
            r.sum_assured !== null && r.sum_assured !== undefined
              ? Number(r.sum_assured)
              : "",
            r.due_date,
            r.frequency,
            r.start_date || "",
            r.maturity_date || "",
            r.status,
            r.notes || "",
          ]),
        ],
      },
      {
        name: "Alerts",
        rows: [
          ["Title", "Type", "Date & Time (ISO)", "Status", "Sent"],
          ...alerts.map((a) => [
            a.title,
            a.alert_type,
            a.alert_at,
            a.status,
            a.is_sent ? "Yes" : "No",
          ]),
        ],
      },
    ]);

    return new NextResponse(Buffer.from(bytes), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="alertminder-export-${dateStamp}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const payload = {
    app: "AlertMinder",
    backup_version: 1,
    exported_at: new Date().toISOString(),
    records: records.map((r) => ({
      title: r.title,
      category: r.category,
      policy_type: r.policy_type || "",
      policy_number: r.policy_number || "",
      start_date: r.start_date || null,
      maturity_date: r.maturity_date || null,
      sum_assured: r.sum_assured ?? null,
      amount: r.amount ?? null,
      due_date: r.due_date,
      frequency: r.frequency,
      reminder_enabled: r.reminder_enabled !== false,
      reminder_days_before: r.reminder_days_before ?? 7,
      notify_email: r.notify_email,
      notify_push: r.notify_push,
      notes: r.notes || "",
      status: r.status,
    })),
    alerts: alerts.map((a) => ({
      title: a.title,
      alert_type: a.alert_type,
      alert_at: a.alert_at,
      notify_email: a.notify_email,
      notify_push: a.notify_push,
      status: a.status,
    })),
  };

  return new NextResponse(JSON.stringify(payload, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="alertminder-backup-${dateStamp}.json"`,
      "Cache-Control": "no-store",
    },
  });
}

/**
 * POST /api/v2/backup?mode=preview|restore
 * Strictly additive: adds missing items to the authenticated user's account and NEVER overwrites or deletes.
 */
export async function POST(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const mode = req.nextUrl.searchParams.get("mode") || "preview";
  const body = await req.json().catch(() => null);
  if (!body || (!Array.isArray(body.records) && !Array.isArray(body.alerts))) {
    return NextResponse.json(
      { error: "Invalid backup JSON file. Expected records and/or alerts arrays." },
      { status: 400 }
    );
  }

  const incomingRecords = Array.isArray(body.records)
    ? (body.records as Partial<Reminder>[])
    : [];
  const incomingAlerts = Array.isArray(body.alerts)
    ? (body.alerts as Partial<CustomAlert>[])
    : [];

  const [existingRecords, existingAlerts] = await Promise.all([
    listRemindersForUser(user.id),
    listCustomAlertsForUser(user.id),
  ]);

  const existingRecKeys = new Set(existingRecords.map(recordFingerprint));
  const existingAlertKeys = new Set(existingAlerts.map(alertFingerprint));

  const toAddRecords: Partial<Reminder>[] = [];
  let skippedRecords = 0;
  for (const r of incomingRecords) {
    if (!r.title || !r.due_date) {
      skippedRecords += 1;
      continue;
    }
    const fp = recordFingerprint({
      title: String(r.title),
      due_date: String(r.due_date),
      policy_number: r.policy_number || null,
    });
    if (existingRecKeys.has(fp)) {
      skippedRecords += 1;
    } else {
      existingRecKeys.add(fp);
      toAddRecords.push(r);
    }
  }

  const toAddAlerts: Partial<CustomAlert>[] = [];
  let skippedAlerts = 0;
  for (const a of incomingAlerts) {
    if (!a.title || !a.alert_at || Number.isNaN(new Date(String(a.alert_at)).getTime())) {
      skippedAlerts += 1;
      continue;
    }
    const fp = alertFingerprint({
      title: String(a.title),
      alert_at: String(a.alert_at),
    });
    if (existingAlertKeys.has(fp)) {
      skippedAlerts += 1;
    } else {
      existingAlertKeys.add(fp);
      toAddAlerts.push(a);
    }
  }

  if (mode !== "restore") {
    return NextResponse.json({
      preview: true,
      toAddRecords: toAddRecords.map((r) => ({
        title: r.title,
        category: r.category || "Other",
        due_date: r.due_date,
        amount: r.amount ?? null,
      })),
      toAddAlerts: toAddAlerts.map((a) => ({
        title: a.title,
        alert_type: a.alert_type || "Personal Task",
        alert_at: a.alert_at,
      })),
      skippedRecords,
      skippedAlerts,
    });
  }

  let addedRecordsCount = 0;
  for (const r of toAddRecords) {
    await createReminder({
      user_id: user.id,
      title: String(r.title).trim(),
      category: (r.category || "Other") as ReminderCategory,
      policy_type: r.policy_type ? String(r.policy_type) : "",
      policy_number: r.policy_number ? String(r.policy_number) : "",
      start_date: r.start_date || null,
      maturity_date: r.maturity_date || null,
      sum_assured:
        r.sum_assured !== undefined && r.sum_assured !== null
          ? Number(r.sum_assured)
          : null,
      amount:
        r.amount !== undefined && r.amount !== null ? Number(r.amount) : null,
      due_date: String(r.due_date),
      frequency: (r.frequency || "monthly") as ReminderFrequency,
      reminder_enabled: r.reminder_enabled !== false,
      reminder_days_before: Number(r.reminder_days_before ?? 7),
      notify_email: r.notify_email !== false,
      notify_push: r.notify_push !== false,
      sync_google_calendar: false,
      notes: r.notes ? String(r.notes) : "",
      attachment_name: null,
      attachment_type: null,
      attachment_size_kb: null,
      attachment_data_url: null,
      status: r.status === "completed" ? "completed" : "active",
    });
    addedRecordsCount += 1;
  }

  let addedAlertsCount = 0;
  for (const a of toAddAlerts) {
    await createCustomAlert({
      user_id: user.id,
      title: String(a.title).trim(),
      alert_type: (a.alert_type || "Personal Task") as CustomAlertType,
      alert_at: new Date(String(a.alert_at)).toISOString(),
      notify_email: a.notify_email !== false,
      notify_push: a.notify_push !== false,
      sync_google_calendar: false,
    });
    addedAlertsCount += 1;
  }

  return NextResponse.json({
    ok: true,
    addedRecords: addedRecordsCount,
    addedAlerts: addedAlertsCount,
    skippedRecords,
    skippedAlerts,
  });
}
