import { NextRequest, NextResponse } from "next/server";
import {
  checkQuotaForFeature,
  createCustomAlert,
  deleteCustomAlertById,
  getAuthenticatedSession,
  getUserGoogleCalendarTokensRaw,
  listCustomAlertsForUser,
  saveUserGoogleCalendarConnection,
  updateCustomAlertById,
} from "@/lib/db";
import { syncEventToUserGoogleCalendar } from "@/lib/google-calendar";
import { validateCustomAlertForm } from "@/lib/validation";
import type { CustomAlertType } from "@/lib/types";

export async function GET(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const alerts = await listCustomAlertsForUser(user.id);
  return NextResponse.json({ alerts });
}

export async function POST(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const quotaCheck = await checkQuotaForFeature(user, "alerts");
  if (!quotaCheck.allowed) {
    return NextResponse.json(
      {
        error: quotaCheck.reason,
        quota_exceeded: true,
        limit_type: "alerts",
        quota: quotaCheck.quota,
      },
      { status: 402 }
    );
  }
  const body = await req.json();
  const title = String(body.title || "").trim();
  const alertAtRaw = String(body.alert_at || "").trim();
  const validationErr = validateCustomAlertForm({
    title,
    alert_at: alertAtRaw,
  });
  if (validationErr) {
    return NextResponse.json({ error: validationErr }, { status: 400 });
  }
  const parsedDate = new Date(alertAtRaw);
  const syncGcal = body.sync_google_calendar !== false;
  let gcalEventId: string | null = null;
  let gcalEventUrl: string | null = null;

  if (syncGcal && user.google_calendar_connected) {
    const encTokens = await getUserGoogleCalendarTokensRaw(user.id);
    const syncRes = await syncEventToUserGoogleCalendar({
      user,
      encryptedTokens: encTokens,
      title: `⚡ [${body.alert_type || "Alert"}] ${title}`,
      description: `AlertMinder Exact-Time ${body.alert_type || "Personal Task"}`,
      startIsoOrYmd: parsedDate.toISOString(),
      allDay: false,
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

  const created = await createCustomAlert({
    user_id: user.id,
    title,
    alert_type: (body.alert_type || "Personal Task") as CustomAlertType,
    alert_at: parsedDate.toISOString(),
    notify_email: body.notify_email !== false,
    notify_push: body.notify_push !== false,
    sync_google_calendar: syncGcal,
    google_calendar_event_id: gcalEventId,
    google_calendar_event_url: gcalEventUrl,
  });

  return NextResponse.json({ alert: created });
}

export async function PATCH(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await req.json();
  const id = String(body.id || "");
  if (!id) {
    return NextResponse.json({ error: "Missing alert ID" }, { status: 400 });
  }
  const patch: Record<string, unknown> = {};
  if (body.status !== undefined) patch.status = body.status;
  if (body.title !== undefined) patch.title = String(body.title).trim();
  if (body.alert_type !== undefined) patch.alert_type = body.alert_type;
  if (body.alert_at !== undefined)
    patch.alert_at = new Date(body.alert_at).toISOString();

  const updated = await updateCustomAlertById(id, patch, user.id);
  return NextResponse.json({ alert: updated });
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
  await deleteCustomAlertById(id, user.id);
  return NextResponse.json({ ok: true });
}
