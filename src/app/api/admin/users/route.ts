import { NextRequest, NextResponse } from "next/server";
import {
  adminCreateUserAccount,
  adminDeleteUser,
  adminUpdateUserProfile,
  createNewVerificationTokenForUser,
  getAuthenticatedSession,
  getDownloadSettings,
  getEmailSettingsRaw,
  getProfileById,
  getTodayIstDate,
  isUserSubscriptionExpired,
  listAllUsers,
  recordSystemLog,
} from "@/lib/db";
import { generateReadablePassword } from "@/lib/security";
import { validateAdminUserForm } from "@/lib/validation";
import {
  sendAccountVerificationEmail,
  sendSubscriptionPaymentDueEmail,
  sendVerifiedLoginCredentialsEmail,
} from "@/lib/mailer";
import type { PackageType } from "@/lib/types";

function computeExpiryDate(pkg: PackageType): string {
  const days = pkg === "yearly" ? 365 : pkg === "monthly" ? 30 : 7;
  return new Date(Date.now() + days * 86400 * 1000).toISOString().slice(0, 10);
}

export async function GET(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }
  const users = await listAllUsers();
  return NextResponse.json({ users });
}

export async function POST(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const dl = await getDownloadSettings();
    const fullName = String(body.full_name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const phone = String(body.phone || "").trim();
    const plainPassword =
      String(body.password || "").trim() || generateReadablePassword();
    const role = body.role === "admin" ? "admin" : "user";
    const packageType: PackageType =
      body.package_type === "yearly"
        ? "yearly"
        : body.package_type === "trial"
        ? "trial"
        : "monthly";
    const defaultPrice =
      packageType === "yearly"
        ? dl.default_yearly_price
        : packageType === "monthly"
        ? dl.default_monthly_price
        : 0;
    const packagePrice =
      body.package_price !== undefined
        ? Number(body.package_price)
        : defaultPrice;
    const planStatus = packageType === "trial" ? "free" : "pro";
    const subEndDate =
      body.subscription_end_date || computeExpiryDate(packageType);
    const allowDesktop = body.allow_desktop !== false;
    const allowMobile = body.allow_mobile !== false;
    const requireVerification = body.require_verification !== false;
    const autoLockOnExpiry = body.auto_lock_on_expiry !== false;

    const validationErr = validateAdminUserForm({
      full_name: fullName,
      email,
      phone,
      password: String(body.password || ""),
      package_price: packagePrice,
      subscription_end_date: subEndDate,
    });
    if (validationErr) {
      return NextResponse.json({ error: validationErr }, { status: 400 });
    }

    const created = await adminCreateUserAccount({
      full_name: fullName,
      email,
      phone,
      password: plainPassword,
      role,
      plan_status: planStatus,
      package_type: packageType,
      package_price: packagePrice,
      subscription_end_date: subEndDate,
      auto_lock_on_expiry: autoLockOnExpiry,
      allow_desktop: allowDesktop,
      allow_mobile: allowMobile,
      require_verification: requireVerification,
    });

    if (created.error || !created.user) {
      return NextResponse.json(
        { error: created.error || "Failed to register user" },
        { status: 400 }
      );
    }

    const appBaseUrl =
      process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin;
    let verificationUrl: string | null = null;
    let emailResult: { ok: boolean; error?: string; simulated?: boolean } = {
      ok: true,
    };

    const emailCfg = await getEmailSettingsRaw();
    if (requireVerification && created.verificationToken) {
      verificationUrl = `${appBaseUrl}/api/auth/verify-email?token=${created.verificationToken}`;
      if (emailCfg.send_verification_on_register) {
        emailResult = await sendAccountVerificationEmail({
          toEmail: email,
          fullName,
          verifyUrl: verificationUrl,
        });
      }
    } else {
      emailResult = await sendVerifiedLoginCredentialsEmail({
        userId: created.user.id,
        toEmail: email,
        fullName,
        plainPassword,
        appBaseUrl,
        allowDesktop,
        allowMobile,
      });
    }

    await recordSystemLog(
      "info",
      "AdminUserCreate",
      `Registered ${email} (${packageType.toUpperCase()} ₹${packagePrice}, Expires ${subEndDate})`,
      { verificationUrl }
    );

    return NextResponse.json({
      user: created.user,
      assignedPassword: plainPassword,
      verificationUrl,
      emailDispatched: emailResult.ok,
      emailNote: emailResult.error || null,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to register user" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const { user: adminUser } = await getAuthenticatedSession(req);
  if (!adminUser || adminUser.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const body = await req.json();

  // Batch auto-lock all expired users immediately (Desktop + Mobile APK locked)
  if (body.action === "sweep_expired") {
    const all = await listAllUsers();
    let lockedCount = 0;
    for (const u of all) {
      if (isUserSubscriptionExpired(u) && u.is_active) {
        await adminUpdateUserProfile(u.id, { is_active: false });
        await sendSubscriptionPaymentDueEmail(u, "expired_locked");
        lockedCount += 1;
      }
    }
    await recordSystemLog(
      "info",
      "SubscriptionAutoLock",
      `Admin expiry sweep locked ${lockedCount} expired user accounts (Desktop + Mobile paused).`
    );
    return NextResponse.json({ ok: true, lockedCount });
  }

  const targetId = String(body.id || "");
  if (!targetId) {
    return NextResponse.json({ error: "Missing user ID" }, { status: 400 });
  }

  const appBaseUrl =
    process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin;

  // 1-Click Package Renewal (+1 Month or +1 Year) — unlocks Mobile APK + Desktop immediately
  if (body.action === "renew_package") {
    const target = await getProfileById(targetId);
    if (!target) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
    const dl = await getDownloadSettings();
    const pkg: PackageType =
      body.package_type === "yearly" ? "yearly" : "monthly";
    const addDays = pkg === "yearly" ? 365 : 30;
    const today = getTodayIstDate();
    const baseStr =
      target.subscription_end_date && target.subscription_end_date > today
        ? target.subscription_end_date
        : today;
    const baseMs = new Date(baseStr + "T00:00:00Z").getTime();
    const nextEnd = new Date(baseMs + addDays * 86400 * 1000)
      .toISOString()
      .slice(0, 10);

    const updated = await adminUpdateUserProfile(targetId, {
      is_active: true,
      plan_status: "pro",
      package_type: pkg,
      package_price:
        pkg === "yearly" ? dl.default_yearly_price : dl.default_monthly_price,
      subscription_end_date: nextEnd,
    });

    await recordSystemLog(
      "info",
      "SubscriptionRenewal",
      `Renewed ${target.email} on ${pkg.toUpperCase()} package until ${nextEnd}`
    );

    return NextResponse.json({
      ok: true,
      user: updated,
      message: `Package renewed until ${nextEnd} (Mobile + Desktop unlocked)!`,
    });
  }

  // 1-Click Send Payment Due / Renewal Email Template
  if (body.action === "send_payment_email") {
    const target = await getProfileById(targetId);
    if (!target) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
    const expired = isUserSubscriptionExpired(target);
    const mailRes = await sendSubscriptionPaymentDueEmail(
      target,
      expired ? "expired_locked" : "renewal_due"
    );
    await adminUpdateUserProfile(targetId, {
      last_payment_reminder_at: new Date().toISOString(),
    });
    return NextResponse.json({
      ok: true,
      emailDispatched: mailRes.ok,
      emailNote: mailRes.error || null,
    });
  }

  // Resend verification email
  if (body.action === "resend_verification") {
    const newPass = body.reset_password
      ? generateReadablePassword()
      : undefined;
    const { token, user: target, error } =
      await createNewVerificationTokenForUser(targetId, newPass);
    if (error || !token || !target) {
      return NextResponse.json(
        { error: error || "Could not create verification token" },
        { status: 400 }
      );
    }
    const verifyUrl = `${appBaseUrl}/api/auth/verify-email?token=${token}`;
    const mailRes = await sendAccountVerificationEmail({
      toEmail: target.email,
      fullName: target.full_name,
      verifyUrl,
    });
    return NextResponse.json({
      ok: true,
      verificationUrl: verifyUrl,
      emailDispatched: mailRes.ok,
      emailNote: mailRes.error || null,
    });
  }

  // Direct reset & email credentials
  if (body.action === "send_credentials") {
    const target = await getProfileById(targetId);
    if (!target) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
    const newPassword =
      String(body.new_password || "").trim() || generateReadablePassword();
    const updated = await adminUpdateUserProfile(targetId, {
      email_verified: true,
      new_password: newPassword,
    });
    const mailRes = await sendVerifiedLoginCredentialsEmail({
      userId: target.id,
      toEmail: target.email,
      fullName: target.full_name,
      plainPassword: newPassword,
      appBaseUrl,
      allowDesktop: target.allow_desktop,
      allowMobile: target.allow_mobile,
    });
    return NextResponse.json({
      ok: true,
      user: updated,
      assignedPassword: newPassword,
      emailDispatched: mailRes.ok,
      emailNote: mailRes.error || null,
    });
  }

  const patch: Record<string, unknown> = {};
  if (body.full_name !== undefined)
    patch.full_name = String(body.full_name).trim();
  if (body.phone !== undefined) patch.phone = String(body.phone).trim();
  if (body.role !== undefined) patch.role = body.role;
  if (body.is_active !== undefined) patch.is_active = Boolean(body.is_active);
  if (body.email_verified !== undefined)
    patch.email_verified = Boolean(body.email_verified);
  if (body.allow_desktop !== undefined)
    patch.allow_desktop = Boolean(body.allow_desktop);
  if (body.allow_mobile !== undefined)
    patch.allow_mobile = Boolean(body.allow_mobile);
  if (body.plan_status !== undefined) patch.plan_status = body.plan_status;
  if (body.package_type !== undefined) patch.package_type = body.package_type;
  if (body.package_price !== undefined)
    patch.package_price = Number(body.package_price);
  if (body.auto_lock_on_expiry !== undefined)
    patch.auto_lock_on_expiry = Boolean(body.auto_lock_on_expiry);
  if (body.subscription_end_date !== undefined)
    patch.subscription_end_date = body.subscription_end_date || null;
  if (body.new_password) patch.new_password = String(body.new_password);

  const updated = await adminUpdateUserProfile(targetId, patch);
  return NextResponse.json({ user: updated });
}

export async function DELETE(req: NextRequest) {
  const { user: adminUser } = await getAuthenticatedSession(req);
  if (!adminUser || adminUser.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }
  const targetId = req.nextUrl.searchParams.get("id") || "";
  if (!targetId || targetId === adminUser.id) {
    return NextResponse.json(
      { error: "Cannot delete your own active admin account." },
      { status: 400 }
    );
  }
  await adminDeleteUser(targetId);
  return NextResponse.json({ ok: true });
}
