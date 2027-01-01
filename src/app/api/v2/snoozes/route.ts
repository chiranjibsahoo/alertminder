import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedSession } from "@/lib/db";
import {
  deleteV2Snooze,
  listActiveV2Snoozes,
  upsertV2Snooze,
} from "@/lib/v2/store";

export async function GET(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const snoozes = await listActiveV2Snoozes(user.id);
  return NextResponse.json({ snoozes });
}

export async function POST(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await req.json();
  const itemKind = body.item_kind === "alert" ? "alert" : "bill";
  const itemId = String(body.item_id || "").trim();
  const snoozeUntil = String(body.snooze_until || "").trim();
  if (!itemId || !snoozeUntil || Number.isNaN(new Date(snoozeUntil).getTime())) {
    return NextResponse.json(
      { error: "Valid item_id and snooze_until are required." },
      { status: 400 }
    );
  }
  const snooze = await upsertV2Snooze({
    user_id: user.id,
    item_kind: itemKind,
    item_id: itemId,
    snooze_until: new Date(snoozeUntil).toISOString(),
  });
  return NextResponse.json({ snooze });
}

export async function DELETE(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const itemKind =
    req.nextUrl.searchParams.get("item_kind") === "alert" ? "alert" : "bill";
  const itemId = req.nextUrl.searchParams.get("item_id") || "";
  if (!itemId) {
    return NextResponse.json({ error: "Missing item_id" }, { status: 400 });
  }
  await deleteV2Snooze(user.id, itemKind, itemId);
  return NextResponse.json({ ok: true });
}
