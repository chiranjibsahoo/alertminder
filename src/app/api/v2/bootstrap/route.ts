import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  getProfileById,
  listCustomAlertsForUser,
  listRemindersForUser,
} from "@/lib/db";
import { verifySessionToken } from "@/lib/security";
import {
  getV2Preferences,
  listActiveV2Snoozes,
  listV2Budgets,
  listV2Notes,
  listV2Payments,
} from "@/lib/v2/store";

/**
 * Single combined V2 bootstrap endpoint.
 * Fetches profile + reminders + alerts + snoozes + preferences + notes + payments + budgets
 * in ONE parallel round-trip using payload.uid from the verified session cookie,
 * eliminating the 6-8 separate sequential requests that slowed down navigation.
 */
export async function GET(req: NextRequest) {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const payload = verifySessionToken(token);
  if (!payload) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const uid = payload.uid;

  try {
    const [
      user,
      reminders,
      alerts,
      snoozes,
      preferences,
      notes,
      paymentsResult,
      budgets,
    ] = await Promise.all([
      getProfileById(uid),
      listRemindersForUser(uid),
      listCustomAlertsForUser(uid),
      listActiveV2Snoozes(uid),
      getV2Preferences(uid),
      listV2Notes(uid),
      listV2Payments(uid),
      listV2Budgets(uid),
    ]);

    if (!user || !user.is_active) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    return NextResponse.json(
      {
        user,
        reminders,
        alerts,
        snoozes,
        preferences,
        notes,
        payments: paymentsResult.payments,
        historyStartDate: paymentsResult.historyStartDate,
        budgets,
        fetchedAt: Date.now(),
      },
      {
        headers: {
          "Cache-Control": "private, no-store",
        },
      }
    );
  } catch {
    return NextResponse.json(
      { error: "Could not load your alerts" },
      { status: 500 }
    );
  }
}
