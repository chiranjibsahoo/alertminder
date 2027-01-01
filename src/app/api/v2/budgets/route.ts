import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedSession } from "@/lib/db";
import {
  deleteV2Budget,
  listV2Budgets,
  upsertV2Budget,
} from "@/lib/v2/store";

export async function GET(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const budgets = await listV2Budgets(user.id);
  return NextResponse.json({ budgets });
}

export async function POST(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await req.json();
  const category = String(body.category || "").trim();
  const monthlyLimit = Number(body.monthly_limit);
  if (!category || Number.isNaN(monthlyLimit) || monthlyLimit < 0) {
    return NextResponse.json(
      { error: "Valid category and monthly_limit are required." },
      { status: 400 }
    );
  }
  if (monthlyLimit === 0) {
    await deleteV2Budget(user.id, category);
    return NextResponse.json({ ok: true, deleted: true });
  }
  const budget = await upsertV2Budget(user.id, category, monthlyLimit);
  return NextResponse.json({ budget });
}

export async function DELETE(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const category = req.nextUrl.searchParams.get("category") || "";
  if (!category) {
    return NextResponse.json({ error: "Missing category" }, { status: 400 });
  }
  await deleteV2Budget(user.id, category);
  return NextResponse.json({ ok: true });
}
