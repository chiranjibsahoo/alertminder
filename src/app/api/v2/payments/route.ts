import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedSession } from "@/lib/db";
import { listV2Payments, recordV2Payment } from "@/lib/v2/store";

export async function GET(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const month = req.nextUrl.searchParams.get("month") || undefined;
  const result = await listV2Payments(user.id, month);
  return NextResponse.json(result);
}

export async function POST(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await req.json();
  const title = String(body.title || "").trim();
  const category = String(body.category || "Other").trim();
  const amount = Number(body.amount || 0);
  const dueDate = String(body.due_date || "").trim();
  if (!title || !dueDate) {
    return NextResponse.json(
      { error: "Missing title or due_date" },
      { status: 400 }
    );
  }
  const billingMonth = dueDate.slice(0, 7);
  const created = await recordV2Payment({
    user_id: user.id,
    reminder_id: body.reminder_id ? String(body.reminder_id) : null,
    title,
    category,
    amount: Number.isFinite(amount) ? amount : 0,
    due_date: dueDate,
    billing_month: billingMonth,
  });
  return NextResponse.json({ payment: created });
}
