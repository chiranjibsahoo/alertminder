import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedSession } from "@/lib/db";
import { listV2ReminderRules, upsertV2ReminderRule } from "@/lib/v2/store";

export async function GET(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const rules = await listV2ReminderRules(user.id);
  return NextResponse.json({ rules });
}

export async function POST(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await req.json();
  const reminderId = String(body.reminder_id || "").trim();
  if (!reminderId) {
    return NextResponse.json(
      { error: "Missing reminder_id" },
      { status: 400 }
    );
  }
  const rule = await upsertV2ReminderRule({
    user_id: user.id,
    reminder_id: reminderId,
    remind_7d: Boolean(body.remind_7d),
    remind_3d: Boolean(body.remind_3d),
    remind_1d: Boolean(body.remind_1d),
    remind_due: Boolean(body.remind_due),
    remind_daily_late: Boolean(body.remind_daily_late),
  });
  return NextResponse.json({ rule });
}
