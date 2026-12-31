import { NextRequest, NextResponse } from "next/server";
import {
  getAuthenticatedSession,
  listAlertDeliveryLogsForUser,
} from "@/lib/db";

export async function GET(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const itemId = req.nextUrl.searchParams.get("item_id") || undefined;
  const logs = await listAlertDeliveryLogsForUser(user.id, itemId);
  return NextResponse.json({ logs });
}
