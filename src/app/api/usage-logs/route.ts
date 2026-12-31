import { NextRequest, NextResponse } from "next/server";
import {
  checkQuotaForFeature,
  getAuthenticatedSession,
  recordToolUsage,
} from "@/lib/db";

export async function POST(req: NextRequest) {
  const { user, platform } = await getAuthenticatedSession(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const quotaCheck = await checkQuotaForFeature(user, "tools");
  if (!quotaCheck.allowed) {
    return NextResponse.json(
      {
        error: quotaCheck.reason,
        quota_exceeded: true,
        limit_type: "tools",
        quota: quotaCheck.quota,
      },
      { status: 402 }
    );
  }
  const body = await req.json();
  const toolName = String(body.tool_name || "").trim();
  if (toolName) {
    await recordToolUsage(user, toolName, platform);
  }
  return NextResponse.json({ ok: true });
}
