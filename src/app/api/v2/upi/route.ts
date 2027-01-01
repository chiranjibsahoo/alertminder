import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedSession } from "@/lib/db";
import { isValidUpiId } from "@/lib/v2/phase4-helpers";
import {
  deleteV2UpiLink,
  listV2UpiLinks,
  upsertV2UpiLink,
} from "@/lib/v2/store";

export async function GET(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const upiLinks = await listV2UpiLinks(user.id);
  return NextResponse.json({ upiLinks });
}

export async function POST(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await req.json();
  const reminderId = String(body.reminder_id || "").trim();
  const upiId = String(body.upi_id || "").trim();
  const payeeName = String(body.payee_name || "").trim();

  if (!reminderId || !isValidUpiId(upiId)) {
    return NextResponse.json(
      { error: "Please enter a valid UPI ID (e.g. name@bank)." },
      { status: 400 }
    );
  }
  const upiLink = await upsertV2UpiLink({
    user_id: user.id,
    reminder_id: reminderId,
    upi_id: upiId,
    payee_name: payeeName || upiId.split("@")[0],
  });
  return NextResponse.json({ upiLink });
}

export async function DELETE(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const reminderId = req.nextUrl.searchParams.get("reminder_id") || "";
  if (!reminderId) {
    return NextResponse.json({ error: "Missing reminder_id" }, { status: 400 });
  }
  await deleteV2UpiLink(user.id, reminderId);
  return NextResponse.json({ ok: true });
}
