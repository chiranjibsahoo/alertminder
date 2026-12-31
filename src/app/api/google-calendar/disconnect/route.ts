import { NextRequest, NextResponse } from "next/server";
import {
  getAuthenticatedSession,
  recordSystemLog,
  saveUserGoogleCalendarConnection,
} from "@/lib/db";

export async function POST(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await saveUserGoogleCalendarConnection(user.id, {
    connected: false,
    email: null,
    encryptedTokens: null,
  });
  await recordSystemLog(
    "info",
    "GoogleCalendar",
    `${user.email} disconnected Google Calendar.`
  );
  return NextResponse.json({ ok: true });
}
