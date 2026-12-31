import { NextRequest, NextResponse } from "next/server";
import {
  createUpgradeRequest,
  getAuthenticatedSession,
  listSubscriptionPlans,
} from "@/lib/db";

export async function POST(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await req.json();
  const fullName = String(body.full_name || user.full_name || "").trim();
  const rawPhone = String(body.phone || user.phone || "").replace(/\D/g, "");
  const planId = String(body.plan_id || "");
  const note = String(body.note || "").trim();

  if (fullName.length < 2) {
    return NextResponse.json(
      { error: "Please enter your valid Full Name (at least 2 characters)." },
      { status: 400 }
    );
  }
  if (!/^\d{10}$/.test(rawPhone)) {
    return NextResponse.json(
      { error: "Please enter a valid 10-digit Mobile Number." },
      { status: 400 }
    );
  }

  const plans = await listSubscriptionPlans();
  const plan =
    plans.find((p) => p.id === planId && p.is_active) ||
    plans.find((p) => !p.is_free && p.is_active) ||
    plans[0];

  if (!plan) {
    return NextResponse.json(
      { error: "No active package found." },
      { status: 404 }
    );
  }

  const request = await createUpgradeRequest(user, plan, note, {
    name: fullName,
    phone: rawPhone,
  });

  return NextResponse.json({
    ok: true,
    request,
    message: `Renewal Inquiry submitted for "${plan.name}"! Administrator will contact you on ${rawPhone} to unlock your package.`,
  });
}
