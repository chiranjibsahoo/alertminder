import { NextRequest, NextResponse } from "next/server";
import {
  getAuthenticatedSession,
  listAllUsageLogs,
  listSystemLogs,
  resolveSystemLog,
} from "@/lib/db";

export async function GET(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const [usageLogs, systemLogs] = await Promise.all([
    listAllUsageLogs(),
    listSystemLogs(),
  ]);

  return NextResponse.json({ usageLogs, systemLogs });
}

export async function PATCH(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const body = await req.json();
  if (body.id) {
    await resolveSystemLog(String(body.id));
  }
  return NextResponse.json({ ok: true });
}
