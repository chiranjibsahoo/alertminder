import { NextRequest, NextResponse } from "next/server";
import {
  getAuthenticatedSession,
  getTodayIstDate,
  isUserSubscriptionExpired,
  listAllUsageLogs,
  listAllUsers,
  listCustomAlertsForUser,
  listRemindersForUser,
  listSubscriptionPlans,
  listSystemLogs,
  listUpgradeRequests,
  resolvePlanForUser,
} from "@/lib/db";

function diffDays(targetDate: string | null, todayStr: string): number | null {
  if (!targetDate) return null;
  const a = new Date(targetDate + "T00:00:00Z").getTime();
  const b = new Date(todayStr + "T00:00:00Z").getTime();
  return Math.round((a - b) / 86400000);
}

export async function GET(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const todayStr = getTodayIstDate();
  const [users, reminders, customAlerts, usageLogs, systemLogs, plans, upgradeRequests] =
    await Promise.all([
      listAllUsers(),
      listRemindersForUser(),
      listCustomAlertsForUser(),
      listAllUsageLogs(),
      listSystemLogs(),
      listSubscriptionPlans(),
      listUpgradeRequests(),
    ]);

  const rawRows = users.map((u) => {
    const uRems = reminders.filter((r) => r.user_id === u.id);
    const uActiveRems = uRems.filter((r) => r.status === "active");
    const uCompletedRems = uRems.filter((r) => r.status === "completed");
    const totalBillAmount = uActiveRems.reduce(
      (sum, r) => sum + Number(r.amount || 0),
      0
    );
    const uAlerts = customAlerts.filter((a) => a.user_id === u.id);
    const uPendingAlerts = uAlerts.filter((a) => a.status === "pending");
    const uTools = usageLogs.filter((l) => l.user_id === u.id);
    const uDocUploads = uRems.filter((r) => Boolean(r.attachment_name)).length;
    const uPlan = resolvePlanForUser(u, plans);
    const uInquiries = upgradeRequests.filter((req) => req.user_id === u.id);
    const latestInquiry = uInquiries[0] || null;
    const toolUsageBreakdown: Record<string, number> = {};
    for (const t of uTools) {
      toolUsageBreakdown[t.tool_name] =
        (toolUsageBreakdown[t.tool_name] || 0) + 1;
    }

    // Compute per-user server/sync load units (reminders + alerts*2 + tool_runs + api_requests)
    const loadUnits =
      uRems.length * 3 +
      uAlerts.length * 4 +
      uTools.length * 2 +
      Number(u.request_load_count || 0);
    const estimatedStorageKb = Math.max(
      2,
      Math.round((uRems.length * 0.8 + uAlerts.length * 0.6 + uTools.length * 0.3) * 10) / 10
    );
    const daysLeft = diffDays(u.subscription_end_date, todayStr);
    const expired = isUserSubscriptionExpired(u);
    const limRem = u.custom_max_reminders ?? uPlan.max_reminders;
    const limAlert = u.custom_max_alerts ?? uPlan.max_custom_alerts;
    const limUp = u.custom_max_uploads ?? uPlan.max_doc_uploads;
    const limTool = u.custom_max_tools ?? uPlan.max_tool_uses;

    const freeLimitHit =
      u.role !== "admin" &&
      uPlan.is_free &&
      ((limRem >= 0 && uRems.length >= limRem) ||
        (limAlert >= 0 && uAlerts.length >= limAlert) ||
        (limUp >= 0 && uDocUploads >= limUp) ||
        (limTool >= 0 && uTools.length >= limTool));

    const isLockedNow = u.role !== "admin" && (expired || freeLimitHit);
    const isRenewedActive =
      u.role !== "admin" && !uPlan.is_free && !expired && u.is_active;

    return {
      user: u,
      active_reminders: uActiveRems.length,
      completed_reminders: uCompletedRems.length,
      total_reminders: uRems.length,
      total_bill_amount: totalBillAmount,
      pending_alerts: uPendingAlerts.length,
      total_alerts: uAlerts.length,
      doc_uploads_count: uDocUploads,
      tools_used_count: uTools.length,
      tools_used_breakdown: Object.entries(toolUsageBreakdown).map(
        ([name, count]) => ({ name, count })
      ),
      plan_name: uPlan.name,
      is_free_plan: uPlan.is_free,
      is_locked_now: isLockedNow,
      lock_reason_short: expired
        ? "Renewal Expired"
        : freeLimitHit
        ? "Free Limit Reached"
        : null,
      is_renewed_active: isRenewedActive,
      limits: {
        reminders: limRem,
        alerts: limAlert,
        uploads: limUp,
        tools: limTool,
      },
      latest_inquiry: latestInquiry,
      pending_inquiry_count: uInquiries.filter((i) => i.status === "pending")
        .length,
      load_units: loadUnits,
      storage_kb: estimatedStorageKb,
      days_until_expiry: daysLeft,
      is_expired: expired,
      categories_registered: Array.from(
        new Set(uRems.map((r) => r.category))
      ),
    };
  });

  const totalPlatformLoad = Math.max(
    1,
    rawRows.reduce((s, r) => s + r.load_units, 0)
  );

  const userReports = rawRows.map((r) => ({
    ...r,
    load_percent: Math.min(
      100,
      Math.max(4, Math.round((r.load_units / totalPlatformLoad) * 100))
    ),
  }));

  const toolMap: Record<string, number> = {};
  for (const log of usageLogs) {
    toolMap[log.tool_name] = (toolMap[log.tool_name] || 0) + 1;
  }
  const mostUsedTools = Object.entries(toolMap)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);

  const categoryMap: Record<string, { count: number; amount: number }> = {};
  for (const rem of reminders.filter((r) => r.status === "active")) {
    if (!categoryMap[rem.category]) {
      categoryMap[rem.category] = { count: 0, amount: 0 };
    }
    categoryMap[rem.category].count += 1;
    categoryMap[rem.category].amount += Number(rem.amount || 0);
  }

  const mrrEstimate = users
    .filter((u) => u.role !== "admin" && u.is_active)
    .reduce(
      (sum, u) =>
        sum +
        (u.package_type === "yearly"
          ? Math.round(Number(u.package_price || 0) / 12)
          : Number(u.package_price || 0)),
      0
    );

  return NextResponse.json({
    stats: {
      total_users: users.length,
      active_users: users.filter((u) => u.is_active && !isUserSubscriptionExpired(u))
        .length,
      verified_users: users.filter((u) => u.email_verified).length,
      expired_users: rawRows.filter((r) => r.is_expired).length,
      expiring_soon_users: rawRows.filter(
        (r) =>
          !r.is_expired &&
          r.days_until_expiry !== null &&
          r.days_until_expiry >= 0 &&
          r.days_until_expiry <= 5
      ).length,
      monthly_recurring_revenue: mrrEstimate,
      total_load_units: totalPlatformLoad,
      desktop_enabled_users: users.filter((u) => u.allow_desktop).length,
      mobile_enabled_users: users.filter((u) => u.allow_mobile).length,
      pro_users: users.filter((u) => u.plan_status === "pro").length,
      active_reminders: reminders.filter((r) => r.status === "active").length,
      pending_custom_alerts: customAlerts.filter((a) => a.status === "pending")
        .length,
      total_tool_runs: usageLogs.length,
      unresolved_errors: systemLogs.filter(
        (s) => s.level === "error" && !s.resolved
      ).length,
    },
    mostUsedTools,
    categoryBreakdown: Object.entries(categoryMap).map(([category, v]) => ({
      category,
      ...v,
    })),
    userReports,
    recentSystemLogs: systemLogs.slice(0, 25),
    recentUsageLogs: usageLogs.slice(0, 25),
  });
}
