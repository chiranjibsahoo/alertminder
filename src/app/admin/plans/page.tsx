"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Crown,
  Edit3,
  Gift,
  Lock,
  Plus,
  RefreshCw,
  Sliders,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import type {
  SubscriptionPlan,
  UpgradeRequest,
  UserProfile,
} from "@/lib/types";

function formatLimit(n: number): string {
  return n < 0 ? "Unlimited" : String(n);
}

function cardGrad(color: SubscriptionPlan["badge_color"]): string {
  switch (color) {
    case "emerald":
      return "from-emerald-600 to-teal-600";
    case "amber":
      return "from-amber-500 to-orange-500";
    case "violet":
      return "from-violet-600 to-fuchsia-600";
    case "rose":
      return "from-rose-600 to-pink-600";
    default:
      return "from-[#2563EB] to-indigo-600";
  }
}

export default function AdminPlansAndQuotasPage() {
  const { notify } = useAuth();
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [requests, setRequests] = useState<UpgradeRequest[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);

  // Create / Edit Plan Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<SubscriptionPlan | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isFree, setIsFree] = useState(false);
  const [isDefaultFree, setIsDefaultFree] = useState(false);
  const [price, setPrice] = useState(199);
  const [durationDays, setDurationDays] = useState(30);
  const [maxReminders, setMaxReminders] = useState(10);
  const [maxAlerts, setMaxAlerts] = useState(10);
  const [maxUploads, setMaxUploads] = useState(5);
  const [maxTools, setMaxTools] = useState(25);
  const [allowDesktop, setAllowDesktop] = useState(true);
  const [allowMobile, setAllowMobile] = useState(true);
  const [badgeColor, setBadgeColor] =
    useState<SubscriptionPlan["badge_color"]>("blue");
  const [isActive, setIsActive] = useState(true);

  // Per-User Plan Assignment State
  const [assignModalUser, setAssignModalUser] = useState<UserProfile | null>(
    null
  );
  const [assignPlanId, setAssignPlanId] = useState("");
  const [assignDurationDays, setAssignDurationDays] = useState("");
  const [assignCustomRem, setAssignCustomRem] = useState("");
  const [assignCustomAlerts, setAssignCustomAlerts] = useState("");
  const [assignCustomUploads, setAssignCustomUploads] = useState("");
  const [assignCustomTools, setAssignCustomTools] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [pRes, uRes] = await Promise.all([
        fetch("/api/admin/plans", { cache: "no-store" }),
        fetch("/api/admin/users", { cache: "no-store" }),
      ]);
      if (pRes.ok) {
        const pd = await pRes.json();
        setPlans(pd.plans || []);
        setRequests(pd.upgradeRequests || []);
      }
      if (uRes.ok) {
        const ud = await uRes.json();
        setUsers((ud.users || []).filter((u: UserProfile) => u.role !== "admin"));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/admin/plans", { cache: "no-store" }),
      fetch("/api/admin/users", { cache: "no-store" }),
    ])
      .then(async ([pRes, uRes]) => {
        if (!active) return;
        if (pRes.ok) {
          const pd = await pRes.json();
          setPlans(pd.plans || []);
          setRequests(pd.upgradeRequests || []);
        }
        if (uRes.ok) {
          const ud = await uRes.json();
          setUsers(
            (ud.users || []).filter((u: UserProfile) => u.role !== "admin")
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const openCreatePlan = () => {
    setEditingPlan(null);
    setName("");
    setDescription("");
    setIsFree(false);
    setIsDefaultFree(false);
    setPrice(299);
    setDurationDays(30);
    setMaxReminders(25);
    setMaxAlerts(25);
    setMaxUploads(15);
    setMaxTools(-1);
    setAllowDesktop(true);
    setAllowMobile(true);
    setBadgeColor("violet");
    setIsActive(true);
    setModalOpen(true);
  };

  const openEditPlan = (p: SubscriptionPlan) => {
    setEditingPlan(p);
    setName(p.name);
    setDescription(p.description);
    setIsFree(p.is_free);
    setIsDefaultFree(p.is_default_free);
    setPrice(p.price);
    setDurationDays(p.duration_days);
    setMaxReminders(p.max_reminders);
    setMaxAlerts(p.max_custom_alerts);
    setMaxUploads(p.max_doc_uploads);
    setMaxTools(p.max_tool_uses);
    setAllowDesktop(p.allow_desktop);
    setAllowMobile(p.allow_mobile);
    setBadgeColor(p.badge_color);
    setIsActive(p.is_active);
    setModalOpen(true);
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      id: editingPlan?.id,
      name,
      description,
      is_free: isFree,
      is_default_free: isDefaultFree,
      price: isFree ? 0 : price,
      duration_days: durationDays,
      max_reminders: maxReminders,
      max_custom_alerts: maxAlerts,
      max_doc_uploads: maxUploads,
      max_tool_uses: maxTools,
      allow_desktop: allowDesktop,
      allow_mobile: allowMobile,
      badge_color: badgeColor,
      is_active: isActive,
    };
    const res = await fetch("/api/admin/plans", {
      method: editingPlan ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (res.ok) {
      notify(editingPlan ? "Plan updated!" : "New Plan Type created!");
      setModalOpen(false);
      loadAll();
    } else {
      notify(data.error || "Could not save plan", "error");
    }
  };

  const handleDeletePlan = async (id: string) => {
    const res = await fetch(`/api/admin/plans?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (res.ok) {
      notify("Plan deleted.");
      loadAll();
    } else {
      notify(data.error || "Cannot delete plan", "error");
    }
  };

  const openAssignUserModal = (u: UserProfile) => {
    setAssignModalUser(u);
    const defaultPlan =
      plans.find((p) => p.id === u.plan_id) ||
      plans.find((p) => p.is_default_free) ||
      plans[0];
    setAssignPlanId(defaultPlan?.id || "");
    setAssignDurationDays(
      defaultPlan ? String(defaultPlan.duration_days) : "30"
    );
    setAssignCustomRem(
      u.custom_max_reminders !== null && u.custom_max_reminders !== undefined
        ? String(u.custom_max_reminders)
        : ""
    );
    setAssignCustomAlerts(
      u.custom_max_alerts !== null && u.custom_max_alerts !== undefined
        ? String(u.custom_max_alerts)
        : ""
    );
    setAssignCustomUploads(
      u.custom_max_uploads !== null && u.custom_max_uploads !== undefined
        ? String(u.custom_max_uploads)
        : ""
    );
    setAssignCustomTools(
      u.custom_max_tools !== null && u.custom_max_tools !== undefined
        ? String(u.custom_max_tools)
        : ""
    );
  };

  const handleAssignUserPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignModalUser || !assignPlanId) return;
    const res = await fetch("/api/admin/plans", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "assign_user_plan",
        user_id: assignModalUser.id,
        plan_id: assignPlanId,
        duration_days: assignDurationDays !== "" ? Number(assignDurationDays) : undefined,
        custom_max_reminders: assignCustomRem !== "" ? Number(assignCustomRem) : "",
        custom_max_alerts: assignCustomAlerts !== "" ? Number(assignCustomAlerts) : "",
        custom_max_uploads: assignCustomUploads !== "" ? Number(assignCustomUploads) : "",
        custom_max_tools: assignCustomTools !== "" ? Number(assignCustomTools) : "",
      }),
    });
    if (res.ok) {
      notify(`Updated plan & limits for ${assignModalUser.full_name}!`);
      setAssignModalUser(null);
      loadAll();
    } else {
      notify("Failed to assign plan", "error");
    }
  };

  const handleResolveRequest = async (
    requestId: string,
    action: "approve_request" | "dismiss_request"
  ) => {
    const res = await fetch("/api/admin/plans", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, request_id: requestId }),
    });
    if (res.ok) {
      notify(
        action === "approve_request"
          ? "✅ Upgrade approved! User's app is now unlocked."
          : "Request dismissed."
      );
      loadAll();
    }
  };

  const pendingRequests = requests.filter((r) => r.status === "pending");

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Vibrant Header Banner */}
      <div className="rounded-2xl p-5 bg-gradient-to-r from-violet-600 via-indigo-600 to-blue-600 text-white shadow-xl flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-extrabold uppercase tracking-wider mb-1.5">
            <Sparkles className="w-3 h-3" />
            Freemium Quota &amp; Plan Engine
          </span>
          <h1 className="text-2xl font-extrabold text-white">
            Plan Types, Free Points &amp; Auto-Lock Settings
          </h1>
          <p className="text-xs sm:text-sm text-indigo-100 mt-0.5">
            Set Free Starter limits (e.g., 10 Reminders, 10 Alerts, 30 Days), create Paid Plans, and auto-lock user displays when limits expire.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={loadAll}
            className="p-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button
            onClick={openCreatePlan}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 text-xs sm:text-sm font-extrabold shadow-md cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create New Plan Type</span>
          </button>
        </div>
      </div>

      {/* 1. PENDING USER UPGRADE / PURCHASE REQUESTS */}
      {pendingRequests.length > 0 && (
        <div className="premium-card rounded-2xl overflow-hidden border-2 border-amber-300">
          <div className="px-5 py-3.5 bg-gradient-to-r from-amber-500 to-orange-500 text-white flex items-center justify-between">
            <div className="font-extrabold text-sm flex items-center gap-2">
              <Crown className="w-4 h-4" />
              <span>
                Pending User Upgrade / Purchase Requests ({pendingRequests.length})
              </span>
            </div>
            <span className="text-[11px] font-bold bg-white/20 px-2.5 py-0.5 rounded-full">
              1-Click Unlock
            </span>
          </div>
          <div className="divide-y divide-amber-100">
            {pendingRequests.map((req) => (
              <div
                key={req.id}
                className="p-4 flex flex-wrap items-center justify-between gap-3 bg-amber-50/40 text-xs"
              >
                <div>
                  <div className="font-extrabold text-slate-900 text-sm">
                    {req.user_name}{" "}
                    <span className="font-normal text-slate-500">
                      ({req.user_email} {req.user_phone ? `• ${req.user_phone}` : ""})
                    </span>
                  </div>
                  <div className="mt-0.5 text-amber-900 font-bold">
                    Requested: {req.requested_plan_name} — ₹
                    {req.requested_price.toLocaleString("en-IN")}
                  </div>
                  {req.note && (
                    <div className="text-slate-600 mt-0.5">
                      Note / Ref: <strong>{req.note}</strong>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleResolveRequest(req.id, "approve_request")}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer shadow-xs"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Approve &amp; Unlock</span>
                  </button>
                  <button
                    onClick={() => handleResolveRequest(req.id, "dismiss_request")}
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 font-bold cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 2. CONFIGURED PLAN TYPES GRID */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <Sliders className="w-4 h-4 text-[#2563EB]" />
            <span>Configured Plan Types (Shown on User Lock / Upgrade Screen)</span>
          </h2>
          <span className="text-xs text-slate-500 font-semibold">
            Tip: Use <code>-1</code> for Unlimited points, <code>0</code> days for No Expiry
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {plans.map((p) => (
            <div
              key={p.id}
              className={`rounded-2xl bg-white border-2 border-slate-400 shadow-md overflow-hidden flex flex-col justify-between transition hover:border-blue-600 hover:shadow-lg ${
                !p.is_active ? "opacity-60" : ""
              }`}
            >
              <div>
                <div
                  className={`p-4 text-white bg-gradient-to-r ${cardGrad(
                    p.badge_color
                  )}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="px-2 py-0.5 rounded-full bg-white/20 text-[10px] font-extrabold uppercase">
                      {p.is_default_free
                        ? "Default Free"
                        : p.is_free
                        ? "Free Tier"
                        : "Paid Plan"}
                    </span>
                    <span className="text-[11px] font-bold">
                      {p.duration_days > 0
                        ? `${p.duration_days} Days`
                        : "No Expiry"}
                    </span>
                  </div>
                  <div className="text-lg font-extrabold mt-2">{p.name}</div>
                  <div className="text-2xl font-black mt-0.5">
                    {p.is_free ? "FREE (₹0)" : `₹${p.price.toLocaleString("en-IN")}`}
                  </div>
                </div>

                <div className="p-4 space-y-2 text-xs">
                  {p.description && (
                    <p className="text-[11px] text-slate-500 pb-1">
                      {p.description}
                    </p>
                  )}
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-600">Reminders Limit</span>
                    <strong className="text-slate-900">
                      {formatLimit(p.max_reminders)}
                    </strong>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-600">Quick Alerts</span>
                    <strong className="text-slate-900">
                      {formatLimit(p.max_custom_alerts)}
                    </strong>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-600">Doc / Camera Scans</span>
                    <strong className="text-slate-900">
                      {formatLimit(p.max_doc_uploads)}
                    </strong>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-600">7 Daily Tools</span>
                    <strong className="text-slate-900">
                      {formatLimit(p.max_tool_uses)}
                    </strong>
                  </div>
                </div>
              </div>

              <div className="p-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                <button
                  onClick={() => openEditPlan(p)}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-white border border-slate-200 hover:border-blue-400 text-slate-800 font-bold cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5 text-[#2563EB]" />
                  <span>Edit Limits</span>
                </button>
                {!p.is_default_free && (
                  <button
                    onClick={() => handleDeletePlan(p.id)}
                    className="p-2 rounded-xl bg-rose-50 text-rose-600 hover:bg-rose-600 hover:text-white cursor-pointer"
                    title="Delete Plan"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 3. ASSIGN FREE / PAID PLAN & CUSTOM LIMITS TO EACH USER */}
      <div className="premium-card rounded-2xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-slate-900 flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-600" />
              <span>Assign Free / Paid Plan &amp; Duration Per User</span>
            </h2>
            <p className="text-xs text-slate-500">
              Choose who gets Free Access, for how many days, and set custom reminder/alert point limits.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="p-3.5">User</th>
                <th className="p-3.5">Assigned Plan</th>
                <th className="p-3.5">Valid Until</th>
                <th className="p-3.5">Point Overrides</th>
                <th className="p-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => {
                const matchedPlan =
                  plans.find((p) => p.id === u.plan_id) ||
                  plans.find((p) =>
                    u.plan_status === "free" ? p.is_free : !p.is_free
                  );
                return (
                  <tr key={u.id} className="hover:bg-blue-50/30">
                    <td className="p-3.5">
                      <div className="font-bold text-slate-900">
                        {u.full_name}
                      </div>
                      <div className="text-[11px] text-slate-500">{u.email}</div>
                    </td>
                    <td className="p-3.5">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-extrabold text-[11px] ${
                          u.plan_status === "free"
                            ? "bg-amber-100 text-amber-900"
                            : "bg-emerald-100 text-emerald-800"
                        }`}
                      >
                        {u.plan_status === "free" ? (
                          <Gift className="w-3 h-3" />
                        ) : (
                          <Crown className="w-3 h-3" />
                        )}
                        <span>{matchedPlan?.name || u.package_type}</span>
                      </span>
                    </td>
                    <td className="p-3.5 font-semibold text-slate-700">
                      {u.subscription_end_date || "No Expiry"}
                    </td>
                    <td className="p-3.5 text-[11px] text-slate-600">
                      {u.custom_max_reminders != null ||
                      u.custom_max_alerts != null
                        ? `Rem: ${
                            u.custom_max_reminders ?? "Plan"
                          }, Alerts: ${u.custom_max_alerts ?? "Plan"}`
                        : "Uses Plan Defaults"}
                    </td>
                    <td className="p-3.5 text-right">
                      <button
                        onClick={() => openAssignUserModal(u)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-bold cursor-pointer"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        <span>Set Plan / Limits</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* CREATE / EDIT PLAN MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 my-auto max-h-[92vh] overflow-y-auto animate-fade-up">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-extrabold text-slate-900 text-base">
                {editingPlan ? `Edit Plan: ${editingPlan.name}` : "Create New Plan Type"}
              </h3>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSavePlan} className="mt-4 space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Plan Name *
                  </label>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    placeholder="e.g., Free Starter / Gold Yearly"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Card Color Theme
                  </label>
                  <select
                    value={badgeColor}
                    onChange={(e) =>
                      setBadgeColor(
                        e.target.value as SubscriptionPlan["badge_color"]
                      )
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                  >
                    <option value="emerald">Emerald (Green)</option>
                    <option value="blue">Royal Blue</option>
                    <option value="amber">Amber / Gold</option>
                    <option value="violet">Violet / Purple</option>
                    <option value="rose">Rose / Pink</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Short Plan Description
                </label>
                <input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Shown to users on the Upgrade / Lock Screen"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </div>

              <div className="flex flex-wrap items-center gap-4 p-3 rounded-xl bg-slate-50 border border-slate-200">
                <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isFree}
                    onChange={(e) => setIsFree(e.target.checked)}
                    className="accent-emerald-600"
                  />
                  <span>This is a Free Tier Plan (₹0)</span>
                </label>
                {isFree && (
                  <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isDefaultFree}
                      onChange={(e) => setIsDefaultFree(e.target.checked)}
                      className="accent-blue-600"
                    />
                    <span>Default Free Plan for New Users</span>
                  </label>
                )}
                <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="accent-blue-600"
                  />
                  <span>Active</span>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Price (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    disabled={isFree}
                    value={isFree ? 0 : price}
                    onChange={(e) => setPrice(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 disabled:bg-slate-100 font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Duration (Days, 0 = Unlimited Time)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={durationDays}
                    onChange={(e) => setDurationDays(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold"
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 space-y-2.5">
                <div className="font-extrabold text-blue-950">
                  Quota Points &amp; Limitations (-1 = Unlimited)
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Max Reminders (Policies/Bills)
                    </label>
                    <input
                      type="number"
                      min={-1}
                      value={maxReminders}
                      onChange={(e) => setMaxReminders(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl border border-blue-200 bg-white font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Max Quick Alerts
                    </label>
                    <input
                      type="number"
                      min={-1}
                      value={maxAlerts}
                      onChange={(e) => setMaxAlerts(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl border border-blue-200 bg-white font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Max PDF / Camera Auto-Scans
                    </label>
                    <input
                      type="number"
                      min={-1}
                      value={maxUploads}
                      onChange={(e) => setMaxUploads(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl border border-blue-200 bg-white font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Max Daily Tool Uses
                    </label>
                    <input
                      type="number"
                      min={-1}
                      value={maxTools}
                      onChange={(e) => setMaxTools(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl border border-blue-200 bg-white font-bold"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-extrabold cursor-pointer"
                >
                  {editingPlan ? "Save Plan Changes" : "Create Plan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ASSIGN PLAN TO USER MODAL */}
      {assignModalUser && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 animate-fade-up">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-extrabold text-slate-900 text-base">
                  Set Plan &amp; Free Limits — {assignModalUser.full_name}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {assignModalUser.email}
                </p>
              </div>
              <button
                onClick={() => setAssignModalUser(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleAssignUserPlan}
              className="mt-4 space-y-3.5 text-xs"
            >
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Select Plan Type *
                </label>
                <select
                  value={assignPlanId}
                  onChange={(e) => {
                    setAssignPlanId(e.target.value);
                    const p = plans.find((x) => x.id === e.target.value);
                    if (p) setAssignDurationDays(String(p.duration_days));
                  }}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white font-bold"
                >
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {p.is_free ? "FREE" : `₹${p.price}`} (
                      {p.duration_days > 0 ? `${p.duration_days}d` : "Unlimited"})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Duration from Today (Days, 0 = Never Expires)
                </label>
                <input
                  type="number"
                  min={0}
                  value={assignDurationDays}
                  onChange={(e) => setAssignDurationDays(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold"
                />
              </div>

              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
                <div className="font-extrabold text-amber-950">
                  Optional Custom Limit Overrides (Leave blank to use Plan Defaults)
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="number"
                    min={-1}
                    value={assignCustomRem}
                    onChange={(e) => setAssignCustomRem(e.target.value)}
                    placeholder="Reminders (e.g., 10)"
                    className="px-3 py-2 rounded-xl border border-amber-200 bg-white"
                  />
                  <input
                    type="number"
                    min={-1}
                    value={assignCustomAlerts}
                    onChange={(e) => setAssignCustomAlerts(e.target.value)}
                    placeholder="Alerts (e.g., 10)"
                    className="px-3 py-2 rounded-xl border border-amber-200 bg-white"
                  />
                  <input
                    type="number"
                    min={-1}
                    value={assignCustomUploads}
                    onChange={(e) => setAssignCustomUploads(e.target.value)}
                    placeholder="Doc Scans (e.g., 5)"
                    className="px-3 py-2 rounded-xl border border-amber-200 bg-white"
                  />
                  <input
                    type="number"
                    min={-1}
                    value={assignCustomTools}
                    onChange={(e) => setAssignCustomTools(e.target.value)}
                    placeholder="Tools (e.g., 25)"
                    className="px-3 py-2 rounded-xl border border-amber-200 bg-white"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setAssignModalUser(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold cursor-pointer"
                >
                  Apply Plan &amp; Limits
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
