"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Copy,
  KeyRound,
  Laptop,
  MailCheck,
  Plus,
  RefreshCw,
  Smartphone,
  Trash2,
  UserPlus,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { validateAdminUserForm } from "@/lib/validation";
import type {
  CustomAlert,
  CustomAlertType,
  PackageType,
  Reminder,
  ReminderCategory,
  UserProfile,
} from "@/lib/types";

export default function AdminUsersManagementPage() {
  const { notify } = useAuth();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);

  // Registration Modal
  const [regOpen, setRegOpen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"user" | "admin">("user");
  const [packageType, setPackageType] = useState<PackageType>("monthly");
  const [packagePrice, setPackagePrice] = useState(199);
  const [subEnd, setSubEnd] = useState("2027-01-26");
  const [autoLockOnExpiry, setAutoLockOnExpiry] = useState(true);
  const [allowDesktop, setAllowDesktop] = useState(true);
  const [allowMobile, setAllowMobile] = useState(true);
  const [requireVerify, setRequireVerify] = useState(true);

  // Last created user verification result banner
  const [createdBanner, setCreatedBanner] = useState<{
    email: string;
    assignedPassword: string;
    verificationUrl: string | null;
    emailDispatched: boolean;
    emailNote: string | null;
  } | null>(null);

  // Direct User Alerts Inspector
  const [inspectedUser, setInspectedUser] = useState<UserProfile | null>(null);
  const [userReminders, setUserReminders] = useState<Reminder[]>([]);
  const [userAlerts, setUserAlerts] = useState<CustomAlert[]>([]);

  // Admin quick add inside inspector
  const [newRemTitle, setNewRemTitle] = useState("");
  const [newRemCat, setNewRemCat] = useState<ReminderCategory>("LIC/Insurance");
  const [newRemDate, setNewRemDate] = useState("2027-01-10");
  const [newRemAmt, setNewRemAmt] = useState("");

  const [newAlertTitle, setNewAlertTitle] = useState("");
  const [newAlertType, setNewAlertType] = useState<CustomAlertType>("Meeting");
  const [newAlertTime, setNewAlertTime] = useState("2026-12-27T10:00");

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/users", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setUsers(data.users || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/users", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) setUsers(data.users || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const loadInspectedItems = async (u: UserProfile) => {
    setInspectedUser(u);
    const res = await fetch(
      `/api/admin/user-items?user_id=${encodeURIComponent(u.id)}`,
      { cache: "no-store" }
    );
    if (res.ok) {
      const data = await res.json();
      setUserReminders(data.reminders || []);
      setUserAlerts(data.customAlerts || []);
    }
  };

  const handleRegisterUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErr = validateAdminUserForm({
      full_name: fullName,
      email,
      phone,
      password,
      package_price: packagePrice,
      subscription_end_date: subEnd,
    });
    if (validationErr) {
      notify(validationErr, "error");
      return;
    }
    const res = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        full_name: fullName,
        email,
        phone,
        password,
        role,
        package_type: packageType,
        package_price: packagePrice,
        subscription_end_date: subEnd,
        auto_lock_on_expiry: autoLockOnExpiry,
        allow_desktop: allowDesktop,
        allow_mobile: allowMobile,
        require_verification: requireVerify,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      notify(data.error || "Failed to register user", "error");
      return;
    }

    setCreatedBanner({
      email: data.user.email,
      assignedPassword: data.assignedPassword,
      verificationUrl: data.verificationUrl,
      emailDispatched: data.emailDispatched,
      emailNote: data.emailNote,
    });

    setFullName("");
    setEmail("");
    setPhone("");
    setPassword("");
    setRegOpen(false);
    notify(
      requireVerify
        ? "User registered! Verification step initiated."
        : "User registered & credentials activated!"
    );
    loadUsers();
  };

  const patchUser = async (id: string, patch: Record<string, unknown>, msg?: string) => {
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...patch }),
    });
    const data = await res.json();
    if (res.ok) {
      if (data.verificationUrl) {
        setCreatedBanner({
          email: users.find((u) => u.id === id)?.email || "",
          assignedPassword: data.assignedPassword || "(Existing / Hidden)",
          verificationUrl: data.verificationUrl,
          emailDispatched: Boolean(data.emailDispatched),
          emailNote: data.emailNote || null,
        });
      } else if (data.assignedPassword) {
        setCreatedBanner({
          email: users.find((u) => u.id === id)?.email || "",
          assignedPassword: data.assignedPassword,
          verificationUrl: null,
          emailDispatched: Boolean(data.emailDispatched),
          emailNote: data.emailNote || null,
        });
      }
      notify(msg || "User settings updated!");
      loadUsers();
    } else {
      notify(data.error || "Update failed", "error");
    }
  };

  const handleDeleteUser = async (id: string) => {
    const res = await fetch(`/api/admin/users?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      notify("User deleted.");
      if (inspectedUser?.id === id) setInspectedUser(null);
      loadUsers();
    } else {
      const d = await res.json();
      notify(d.error || "Cannot delete user", "error");
    }
  };

  const handleAdminAddReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectedUser || !newRemTitle.trim()) return;
    const res = await fetch("/api/admin/user-items", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "reminder",
        user_id: inspectedUser.id,
        title: newRemTitle.trim(),
        category: newRemCat,
        due_date: newRemDate,
        amount: newRemAmt ? Number(newRemAmt) : null,
      }),
    });
    if (res.ok) {
      setNewRemTitle("");
      setNewRemAmt("");
      notify("Added reminder to user's synced account!");
      loadInspectedItems(inspectedUser);
    }
  };

  const handleAdminAddAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectedUser || !newAlertTitle.trim()) return;
    const res = await fetch("/api/admin/user-items", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "alert",
        user_id: inspectedUser.id,
        title: newAlertTitle.trim(),
        alert_type: newAlertType,
        alert_at: new Date(newAlertTime).toISOString(),
      }),
    });
    if (res.ok) {
      setNewAlertTitle("");
      notify("Added custom alert to user's synced account!");
      loadInspectedItems(inspectedUser);
    }
  };

  const handleAdminDeleteItem = async (kind: "reminder" | "alert", id: string) => {
    if (!inspectedUser) return;
    await fetch(
      `/api/admin/user-items?kind=${kind}&id=${encodeURIComponent(id)}`,
      { method: "DELETE" }
    );
    notify("Removed item from user account.");
    loadInspectedItems(inspectedUser);
  };

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="rounded-2xl p-5 bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-600 text-white shadow-lg shadow-teal-600/20 flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-block px-2.5 py-0.5 rounded-full bg-white/20 text-white text-[10px] font-extrabold uppercase tracking-wider mb-1">
            User Accounts &amp; Sync Control
          </span>
          <h1 className="text-2xl font-extrabold text-white">
            User Management &amp; Device Platform Access
          </h1>
          <p className="text-xs sm:text-sm text-emerald-50 mt-0.5">
            Manually register users, dispatch verification &amp; login emails, and control Desktop vs Mobile APK access.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={loadUsers}
            className="p-2.5 rounded-xl bg-white/20 hover:bg-white/30 border border-white/30 text-white cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
          <button
            onClick={() => setRegOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-400 hover:from-amber-300 hover:to-orange-300 text-slate-950 text-xs sm:text-sm font-extrabold shadow-md cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>Manual User Registration</span>
          </button>
        </div>
      </div>

      {/* Created / Verification Action Result Card */}
      {createdBanner && (
        <div
          data-allow-copy="true"
          className="bg-emerald-50 border-2 border-emerald-300 rounded-2xl p-4 sm:p-5 text-xs space-y-2"
        >
          <div className="flex items-center justify-between">
            <div className="font-extrabold text-emerald-950 text-sm flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>Account Provisioning Action Completed ({createdBanner.email})</span>
            </div>
            <button
              onClick={() => setCreatedBanner(null)}
              className="text-slate-500 hover:text-slate-800 font-bold cursor-pointer"
            >
              Dismiss &times;
            </button>
          </div>

          <div className="text-slate-700">
            <strong>Synced Login Password (Web + APK):</strong>{" "}
            <code className="px-2 py-0.5 rounded bg-white border border-emerald-200 font-bold text-slate-900">
              {createdBanner.assignedPassword}
            </code>
          </div>

          {createdBanner.verificationUrl && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="font-semibold text-slate-700">
                Verification Link:
              </span>
              <code className="px-2 py-1 rounded bg-white border border-emerald-200 text-[11px] break-all">
                {createdBanner.verificationUrl}
              </code>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(createdBanner.verificationUrl!);
                  notify("Verification link copied!");
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-700 text-white font-bold cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                <span>Copy Link</span>
              </button>
              <a
                href={createdBanner.verificationUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1 rounded-lg bg-[#2563EB] text-white font-bold"
              >
                Simulate User Verify Click &rarr;
              </a>
            </div>
          )}

          {createdBanner.emailNote && (
            <div className="text-amber-800 font-medium">
              SMTP Note: {createdBanner.emailNote} (Configure live SMTP in Settings &rarr; Email Settings)
            </div>
          )}
        </div>
      )}

      {/* Users Table */}
      <div className="premium-card rounded-2xl overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="p-3.5">User</th>
              <th className="p-3.5">Status &amp; Verification</th>
              <th className="p-3.5">Device Access Control</th>
              <th className="p-3.5">Plan &amp; Expiry</th>
              <th className="p-3.5 text-right">Admin Controls</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {users.map((u) => (
              <tr key={u.id} className="hover:bg-slate-50/70">
                <td className="p-3.5">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900">
                      {u.full_name}
                    </span>
                    {u.role === "admin" && (
                      <span className="px-1.5 py-0.5 rounded bg-slate-900 text-amber-400 text-[10px] font-bold uppercase">
                        Admin
                      </span>
                    )}
                  </div>
                  <div className="text-slate-500">
                    {u.email} {u.phone ? `• ${u.phone}` : ""}
                  </div>
                </td>

                {/* Active & Email Verified */}
                <td className="p-3.5 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      onClick={() =>
                        patchUser(
                          u.id,
                          { is_active: !u.is_active },
                          `${u.full_name} ${!u.is_active ? "activated" : "disabled"}`
                        )
                      }
                      className={`px-2.5 py-1 rounded-full font-bold border cursor-pointer ${
                        u.is_active
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                          : "bg-rose-50 text-rose-700 border-rose-200"
                      }`}
                    >
                      {u.is_active ? "● Active" : "○ Suspended"}
                    </button>

                    <span
                      className={`px-2 py-1 rounded-full font-bold ${
                        u.email_verified
                          ? "bg-blue-50 text-[#2563EB]"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {u.email_verified ? "✓ Verified" : "⏳ Unverified"}
                    </span>
                  </div>
                </td>

                {/* Desktop vs Mobile APK Access Toggles */}
                <td className="p-3.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      onClick={() =>
                        patchUser(
                          u.id,
                          { allow_desktop: !u.allow_desktop },
                          `Desktop access ${!u.allow_desktop ? "granted" : "revoked"} for ${u.full_name}`
                        )
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold border cursor-pointer transition ${
                        u.allow_desktop
                          ? "bg-blue-50 text-[#2563EB] border-blue-200"
                          : "bg-slate-100 text-slate-400 border-slate-200 line-through"
                      }`}
                      title="Toggle Desktop Web Access"
                    >
                      <Laptop className="w-3.5 h-3.5" />
                      <span>Desktop</span>
                    </button>

                    <button
                      onClick={() =>
                        patchUser(
                          u.id,
                          { allow_mobile: !u.allow_mobile },
                          `Mobile APK access ${!u.allow_mobile ? "granted" : "revoked"} for ${u.full_name}`
                        )
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold border cursor-pointer transition ${
                        u.allow_mobile
                          ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                          : "bg-slate-100 text-slate-400 border-slate-200 line-through"
                      }`}
                      title="Toggle Mobile APK / Mobile PWA Access"
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                      <span>Mobile APK</span>
                    </button>
                  </div>
                </td>

                {/* Plan & Subscription End Date */}
                <td className="p-3.5">
                  <div className="flex items-center gap-1.5">
                    <select
                      value={u.plan_status}
                      onChange={(e) =>
                        patchUser(u.id, {
                          plan_status: e.target.value,
                          subscription_end_date:
                            e.target.value === "pro" ? "2027-12-31" : null,
                        })
                      }
                      className="px-2 py-1 rounded-lg border border-slate-200 bg-white font-bold uppercase"
                    >
                      <option value="free">FREE</option>
                      <option value="pro">PRO</option>
                    </select>
                    {u.plan_status === "pro" && (
                      <input
                        type="date"
                        value={u.subscription_end_date || "2027-12-31"}
                        onChange={(e) =>
                          patchUser(u.id, {
                            subscription_end_date: e.target.value,
                          })
                        }
                        className="px-2 py-1 rounded-lg border border-slate-200 text-[11px]"
                      />
                    )}
                  </div>
                </td>

                {/* Actions */}
                <td className="p-3.5 text-right">
                  <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                    {!u.email_verified && (
                      <button
                        onClick={() =>
                          patchUser(
                            u.id,
                            { action: "resend_verification" },
                            "Verification email dispatched!"
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 font-bold cursor-pointer"
                        title="Resend Verification Link"
                      >
                        <MailCheck className="w-3.5 h-3.5" />
                        <span>Verify Link</span>
                      </button>
                    )}

                    <button
                      onClick={() =>
                        patchUser(
                          u.id,
                          { action: "send_credentials" },
                          "New synced Login ID & Password generated and emailed!"
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold cursor-pointer"
                      title="Verify & Send New Login ID + Password Email"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>Send Login</span>
                    </button>

                    <button
                      onClick={() => loadInspectedItems(u)}
                      className="px-2.5 py-1.5 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white font-bold cursor-pointer"
                    >
                      Manage Alerts
                    </button>

                    {u.role !== "admin" && (
                      <button
                        onClick={() => handleDeleteUser(u.id)}
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-400 hover:text-rose-600 cursor-pointer"
                        title="Delete User"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Direct User Alerts & Reminders Inspector / Editor */}
      {inspectedUser && (
        <div className="premium-card rounded-2xl p-5 sm:p-6 border-2 border-blue-300 space-y-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Synced Workspace Inspector: {inspectedUser.full_name}
              </h2>
              <p className="text-xs text-slate-500">
                {inspectedUser.email} — Changes reflect live on user&apos;s Desktop &amp; Mobile APK
              </p>
            </div>
            <button
              onClick={() => setInspectedUser(null)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Close Inspector
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
            {/* User's Bill Reminders */}
            <div className="space-y-3">
              <h3 className="font-bold text-slate-900 text-sm">
                Bill &amp; Renewal Reminders ({userReminders.length})
              </h3>
              <form onSubmit={handleAdminAddReminder} className="grid grid-cols-12 gap-2">
                <input
                  value={newRemTitle}
                  onChange={(e) => setNewRemTitle(e.target.value)}
                  required
                  placeholder="Add bill title..."
                  className="col-span-5 px-2.5 py-2 rounded-lg border border-slate-200"
                />
                <select
                  value={newRemCat}
                  onChange={(e) =>
                    setNewRemCat(e.target.value as ReminderCategory)
                  }
                  className="col-span-3 px-2 py-2 rounded-lg border border-slate-200 bg-white"
                >
                  <option>LIC/Insurance</option>
                  <option>Credit Card</option>
                  <option>Electricity/Utility</option>
                  <option>EMI</option>
                  <option>Vehicle/PUC</option>
                  <option>Renewal</option>
                  <option>Other</option>
                </select>
                <input
                  type="date"
                  value={newRemDate}
                  onChange={(e) => setNewRemDate(e.target.value)}
                  className="col-span-3 px-2 py-2 rounded-lg border border-slate-200"
                />
                <button
                  type="submit"
                  className="col-span-1 rounded-lg bg-[#2563EB] text-white flex items-center justify-center cursor-pointer"
                  title="Add"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </form>

              <div className="space-y-2 max-h-64 overflow-y-auto">
                {userReminders.length === 0 ? (
                  <p className="text-slate-400 py-3">No reminders registered.</p>
                ) : (
                  userReminders.map((r) => (
                    <div
                      key={r.id}
                      className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between"
                    >
                      <div>
                        <div className="font-bold text-slate-900">{r.title}</div>
                        <div className="text-slate-500">
                          {r.category} &bull; Due {r.due_date} &bull; {r.status}
                          {r.amount ? ` • ₹${r.amount}` : ""}
                        </div>
                      </div>
                      <button
                        onClick={() => handleAdminDeleteItem("reminder", r.id)}
                        className="text-rose-600 font-bold hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* User's Quick Custom Alerts */}
            <div className="space-y-3">
              <h3 className="font-bold text-slate-900 text-sm">
                Quick Custom Time Alerts ({userAlerts.length})
              </h3>
              <form onSubmit={handleAdminAddAlert} className="grid grid-cols-12 gap-2">
                <input
                  value={newAlertTitle}
                  onChange={(e) => setNewAlertTitle(e.target.value)}
                  required
                  placeholder="Add quick alert..."
                  className="col-span-5 px-2.5 py-2 rounded-lg border border-slate-200"
                />
                <select
                  value={newAlertType}
                  onChange={(e) =>
                    setNewAlertType(e.target.value as CustomAlertType)
                  }
                  className="col-span-3 px-2 py-2 rounded-lg border border-slate-200 bg-white"
                >
                  <option>Meeting</option>
                  <option>Call</option>
                  <option>Email</option>
                  <option>Personal Task</option>
                </select>
                <input
                  type="datetime-local"
                  value={newAlertTime}
                  onChange={(e) => setNewAlertTime(e.target.value)}
                  className="col-span-3 px-2 py-2 rounded-lg border border-slate-200"
                />
                <button
                  type="submit"
                  className="col-span-1 rounded-lg bg-amber-500 text-slate-950 flex items-center justify-center cursor-pointer"
                  title="Add"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </form>

              <div className="space-y-2 max-h-64 overflow-y-auto">
                {userAlerts.length === 0 ? (
                  <p className="text-slate-400 py-3">No custom alerts registered.</p>
                ) : (
                  userAlerts.map((a) => (
                    <div
                      key={a.id}
                      className="p-3 rounded-xl bg-amber-50/50 border border-amber-200 flex items-center justify-between"
                    >
                      <div>
                        <div className="font-bold text-slate-900">{a.title}</div>
                        <div className="text-slate-500">
                          {a.alert_type} &bull;{" "}
                          {new Date(a.alert_at).toLocaleString("en-IN")} &bull;{" "}
                          {a.status}
                        </div>
                      </div>
                      <button
                        onClick={() => handleAdminDeleteItem("alert", a.id)}
                        className="text-rose-600 font-bold hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Manual User Registration Modal */}
      {regOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 shadow-2xl animate-fade-up">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-extrabold text-slate-900 text-base">
                  Manual User Registration (Web + Mobile APK)
                </h3>
                <p className="text-xs text-slate-500">
                  Sends Email Verification first &rarr; Then emails Login ID &amp; Password
                </p>
              </div>
              <button
                onClick={() => setRegOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-xl leading-none cursor-pointer"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleRegisterUser} className="mt-4 space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Full Name *
                  </label>
                  <input
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                    placeholder="e.g., Priya Sharma"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Phone Number
                  </label>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="9876543210"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    User Email ID *
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    placeholder="priya@example.com"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Synced Password (leave blank to auto-generate)
                  </label>
                  <input
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Auto-generated strong password"
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Role
                  </label>
                  <select
                    value={role}
                    onChange={(e) =>
                      setRole(e.target.value as "user" | "admin")
                    }
                    className="w-full px-2.5 py-2.5 rounded-xl border border-slate-200 bg-white"
                  >
                    <option value="user">User</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Package
                  </label>
                  <select
                    value={packageType}
                    onChange={(e) => {
                      const next = e.target.value as PackageType;
                      setPackageType(next);
                      setPackagePrice(
                        next === "yearly" ? 1499 : next === "monthly" ? 199 : 0
                      );
                    }}
                    className="w-full px-2.5 py-2.5 rounded-xl border border-slate-200 bg-white"
                  >
                    <option value="monthly">Monthly</option>
                    <option value="yearly">Yearly</option>
                    <option value="trial">Trial</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Price (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={packagePrice}
                    onChange={(e) => setPackagePrice(Number(e.target.value))}
                    className="w-full px-2.5 py-2.5 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Expiry Date
                  </label>
                  <input
                    type="date"
                    value={subEnd}
                    onChange={(e) => setSubEnd(e.target.value)}
                    className="w-full px-2 py-2.5 rounded-xl border border-slate-200"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer font-semibold text-rose-700">
                <input
                  type="checkbox"
                  checked={autoLockOnExpiry}
                  onChange={(e) => setAutoLockOnExpiry(e.target.checked)}
                  className="accent-rose-600"
                />
                <span>
                  Auto-lock both Mobile APK &amp; Desktop automatically after Expiry Date
                </span>
              </label>

              {/* Device Platform Access Control */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="font-bold text-slate-800">
                  Allowed Device Access (Same Login ID &amp; Password):
                </div>
                <div className="flex flex-wrap gap-5">
                  <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={allowDesktop}
                      onChange={(e) => setAllowDesktop(e.target.checked)}
                      className="accent-[#2563EB]"
                    />
                    <span>Allow Desktop Web Panel</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={allowMobile}
                      onChange={(e) => setAllowMobile(e.target.checked)}
                      className="accent-[#2563EB]"
                    />
                    <span>Allow Mobile APK &amp; Mobile PWA</span>
                  </label>
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700 pt-1">
                <input
                  type="checkbox"
                  checked={requireVerify}
                  onChange={(e) => setRequireVerify(e.target.checked)}
                  className="accent-[#2563EB]"
                />
                <span>
                  Send Verification Email first (User receives Login ID &amp; Password after clicking Verify)
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setRegOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white font-bold cursor-pointer"
                >
                  Register User &amp; Send Email
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
