import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  adminUpdateUserProfile,
  getAuthenticatedSession,
  getTodayIstDate,
  listSubscriptionPlans,
  listUpgradeRequests,
  recordSystemLog,
  saveSubscriptionPlans,
  saveUpgradeRequests,
} from "@/lib/db";
import type { PackageType, SubscriptionPlan } from "@/lib/types";

function computeEndDate(durationDays: number): string | null {
  if (!durationDays || durationDays <= 0) return null;
  const today = new Date(getTodayIstDate() + "T00:00:00Z");
  today.setUTCDate(today.getUTCDate() + durationDays);
  return today.toISOString().slice(0, 10);
}

function inferPackageType(plan: SubscriptionPlan): PackageType {
  if (plan.is_free) return "trial";
  if (plan.duration_days >= 300) return "yearly";
  return "monthly";
}

export async function GET(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }
  const [plans, upgradeRequests] = await Promise.all([
    listSubscriptionPlans(),
    listUpgradeRequests(),
  ]);
  return NextResponse.json({ plans, upgradeRequests });
}

export async function POST(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }
  const body = await req.json();
  const name = String(body.name || "").trim();
  if (name.length < 2) {
    return NextResponse.json({ error: "Plan name is required" }, { status: 400 });
  }

  const plans = await listSubscriptionPlans();
  const isFree = Boolean(body.is_free);
  const newPlan: SubscriptionPlan = {
    id: `plan-${crypto.randomUUID().slice(0, 8)}`,
    code:
      String(body.code || name)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_|_$/g, "") || "custom_plan",
    name,
    description: String(body.description || "").trim(),
    is_free: isFree,
    price: isFree ? 0 : Math.max(0, Number(body.price || 0)),
    duration_days: Math.max(0, Number(body.duration_days ?? 30)),
    max_reminders: Number(body.max_reminders ?? 10),
    max_custom_alerts: Number(body.max_custom_alerts ?? 10),
    max_doc_uploads: Number(body.max_doc_uploads ?? 5),
    max_tool_uses: Number(body.max_tool_uses ?? 25),
    allow_desktop: body.allow_desktop !== false,
    allow_mobile: body.allow_mobile !== false,
    badge_color: body.badge_color || (isFree ? "emerald" : "blue"),
    is_active: body.is_active !== false,
    is_default_free: Boolean(body.is_default_free && isFree),
    created_at: new Date().toISOString(),
  };

  const nextPlans = newPlan.is_default_free
    ? [...plans.map((p) => ({ ...p, is_default_free: false })), newPlan]
    : [...plans, newPlan];

  await saveSubscriptionPlans(nextPlans);
  await recordSystemLog(
    "info",
    "AdminPlans",
    `Created plan "${newPlan.name}" (₹${newPlan.price}, ${newPlan.duration_days}d).`
  );
  return NextResponse.json({ ok: true, plan: newPlan, plans: nextPlans });
}

export async function PATCH(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }
  const body = await req.json();

  // 1. Approve or Dismiss an Upgrade Request
  if (body.action === "approve_request" || body.action === "dismiss_request") {
    const reqId = String(body.request_id || "");
    const [reqs, plans] = await Promise.all([
      listUpgradeRequests(),
      listSubscriptionPlans(),
    ]);
    const target = reqs.find((r) => r.id === reqId);
    if (!target) {
      return NextResponse.json({ error: "Request not found" }, { status: 404 });
    }
    const nextStatus =
      body.action === "approve_request" ? "approved" : "dismissed";

    if (nextStatus === "approved") {
      const plan = plans.find((p) => p.id === target.requested_plan_id);
      if (plan) {
        await adminUpdateUserProfile(target.user_id, {
          plan_id: plan.id,
          plan_status: plan.is_free ? "free" : "pro",
          package_type: inferPackageType(plan),
          package_price: plan.price,
          subscription_start_date: getTodayIstDate(),
          subscription_end_date: computeEndDate(plan.duration_days),
          allow_desktop: plan.allow_desktop,
          allow_mobile: plan.allow_mobile,
          is_active: true,
          auto_lock_on_expiry: plan.duration_days > 0,
        });
      }
    }

    const updatedReqs = reqs.map((r) =>
      r.id === reqId ? { ...r, status: nextStatus as "approved" | "dismissed" } : r
    );
    await saveUpgradeRequests(updatedReqs);
    return NextResponse.json({ ok: true, upgradeRequests: updatedReqs });
  }

  // 1b. Admin 1-Click "Mark Renewal Done" for exact N days (unlocks user completely until end date, then auto-locks 1 day after!)
  if (body.action === "mark_renewal_done") {
    const userId = String(body.user_id || "");
    const days = Math.max(1, Number(body.days || 30));
    if (!userId) {
      return NextResponse.json({ error: "user_id is required" }, { status: 400 });
    }
    const [plans, reqs] = await Promise.all([
      listSubscriptionPlans(),
      listUpgradeRequests(),
    ]);
    const paidPlan =
      plans.find((p) => !p.is_free && (days >= 300 ? p.duration_days >= 300 : p.duration_days < 300)) ||
      plans.find((p) => !p.is_free) ||
      plans[0];

    const endDate = computeEndDate(days);
    const updatedUser = await adminUpdateUserProfile(userId, {
      plan_id: paidPlan?.id || null,
      plan_status: "pro",
      package_type: days >= 300 ? "yearly" : "monthly",
      package_price: paidPlan?.price ?? 199,
      subscription_start_date: getTodayIstDate(),
      subscription_end_date: endDate,
      is_active: true,
      auto_lock_on_expiry: true,
      custom_max_reminders: -1,
      custom_max_alerts: -1,
      custom_max_uploads: -1,
      custom_max_tools: -1,
    });

    // Auto-mark any pending renewal inquiry from this user as approved!
    const nextReqs = reqs.map((r) =>
      r.user_id === userId && r.status === "pending"
        ? { ...r, status: "approved" as const }
        : r
    );
    await saveUpgradeRequests(nextReqs);
    await recordSystemLog(
      "info",
      "ManualRenewalDone",
      `Admin marked Renewal DONE for user ${updatedUser?.email || userId} for ${days} days (Valid till ${endDate}). Auto-locks after expiry.`
    );

    return NextResponse.json({
      ok: true,
      user: updatedUser,
      valid_until: endDate,
      message: `Renewal marked DONE for ${days} days (Valid till ${endDate}). Zero pop-ups until expiry!`,
    });
  }

  // 2. Assign a Plan Type directly to a specific User (with optional custom duration & limits)
  if (body.action === "assign_user_plan") {
    const userId = String(body.user_id || "");
    const planId = String(body.plan_id || "");
    const plans = await listSubscriptionPlans();
    const plan = plans.find((p) => p.id === planId);
    if (!userId || !plan) {
      return NextResponse.json(
        { error: "Valid user_id and plan_id required" },
        { status: 400 }
      );
    }

    const durationDays =
      body.duration_days !== undefined && body.duration_days !== ""
        ? Number(body.duration_days)
        : plan.duration_days;

    const updatedUser = await adminUpdateUserProfile(userId, {
      plan_id: plan.id,
      plan_status: plan.is_free ? "free" : "pro",
      package_type: inferPackageType(plan),
      package_price: plan.price,
      subscription_start_date: getTodayIstDate(),
      subscription_end_date:
        body.subscription_end_date !== undefined
          ? body.subscription_end_date || null
          : computeEndDate(durationDays),
      allow_desktop: plan.allow_desktop,
      allow_mobile: plan.allow_mobile,
      auto_lock_on_expiry: durationDays > 0,
      custom_max_reminders:
        body.custom_max_reminders !== undefined && body.custom_max_reminders !== ""
          ? Number(body.custom_max_reminders)
          : null,
      custom_max_alerts:
        body.custom_max_alerts !== undefined && body.custom_max_alerts !== ""
          ? Number(body.custom_max_alerts)
          : null,
      custom_max_uploads:
        body.custom_max_uploads !== undefined && body.custom_max_uploads !== ""
          ? Number(body.custom_max_uploads)
          : null,
      custom_max_tools:
        body.custom_max_tools !== undefined && body.custom_max_tools !== ""
          ? Number(body.custom_max_tools)
          : null,
    });

    return NextResponse.json({ ok: true, user: updatedUser });
  }

  // 3. Edit an existing Plan Type
  const planId = String(body.id || "");
  if (!planId) {
    return NextResponse.json({ error: "Plan ID required" }, { status: 400 });
  }
  const plans = await listSubscriptionPlans();
  const idx = plans.findIndex((p) => p.id === planId);
  if (idx === -1) {
    return NextResponse.json({ error: "Plan not found" }, { status: 404 });
  }

  const current = plans[idx];
  const isFree =
    body.is_free !== undefined ? Boolean(body.is_free) : current.is_free;
  const updatedPlan: SubscriptionPlan = {
    ...current,
    name: body.name !== undefined ? String(body.name).trim() : current.name,
    description:
      body.description !== undefined
        ? String(body.description).trim()
        : current.description,
    is_free: isFree,
    price: isFree
      ? 0
      : body.price !== undefined
      ? Math.max(0, Number(body.price))
      : current.price,
    duration_days:
      body.duration_days !== undefined
        ? Math.max(0, Number(body.duration_days))
        : current.duration_days,
    max_reminders:
      body.max_reminders !== undefined
        ? Number(body.max_reminders)
        : current.max_reminders,
    max_custom_alerts:
      body.max_custom_alerts !== undefined
        ? Number(body.max_custom_alerts)
        : current.max_custom_alerts,
    max_doc_uploads:
      body.max_doc_uploads !== undefined
        ? Number(body.max_doc_uploads)
        : current.max_doc_uploads,
    max_tool_uses:
      body.max_tool_uses !== undefined
        ? Number(body.max_tool_uses)
        : current.max_tool_uses,
    allow_desktop:
      body.allow_desktop !== undefined
        ? Boolean(body.allow_desktop)
        : current.allow_desktop,
    allow_mobile:
      body.allow_mobile !== undefined
        ? Boolean(body.allow_mobile)
        : current.allow_mobile,
    badge_color: body.badge_color || current.badge_color,
    is_active:
      body.is_active !== undefined ? Boolean(body.is_active) : current.is_active,
    is_default_free:
      body.is_default_free !== undefined
        ? Boolean(body.is_default_free && isFree)
        : current.is_default_free,
  };

  const nextPlans = plans.map((p, i) => {
    if (i === idx) return updatedPlan;
    if (updatedPlan.is_default_free) return { ...p, is_default_free: false };
    return p;
  });

  await saveSubscriptionPlans(nextPlans);
  return NextResponse.json({ ok: true, plan: updatedPlan, plans: nextPlans });
}

export async function DELETE(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }
  const id = req.nextUrl.searchParams.get("id") || "";
  const plans = await listSubscriptionPlans();
  const target = plans.find((p) => p.id === id);
  if (!target) {
    return NextResponse.json({ error: "Plan not found" }, { status: 404 });
  }
  if (target.is_default_free) {
    return NextResponse.json(
      { error: "Cannot delete the active Default Free Plan. Edit it instead." },
      { status: 400 }
    );
  }
  const nextPlans = plans.filter((p) => p.id !== id);
  await saveSubscriptionPlans(nextPlans);
  return NextResponse.json({ ok: true, plans: nextPlans });
}
