import { NextRequest, NextResponse } from "next/server";
import {
  getAuthenticatedSession,
  getProfileById,
  getQrSystemSettings,
  issueOneTimeQrForUser,
  listAllUsers,
  listQrApkTokens,
  revokeQrApkToken,
  saveQrSystemSettings,
} from "@/lib/db";
import { sendPersonalApkQrEmail } from "@/lib/mailer";

export async function GET(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }
  const [settings, tokens, users] = await Promise.all([
    getQrSystemSettings(),
    listQrApkTokens(),
    listAllUsers(),
  ]);
  return NextResponse.json({
    settings,
    tokens,
    users: users.filter((u) => u.role !== "admin"),
  });
}

export async function POST(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }
  const body = await req.json();
  const targetUserId = String(body.user_id || "");
  const sendEmail = body.send_email !== false;
  const target = await getProfileById(targetUserId);
  if (!target) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const qrRecord = await issueOneTimeQrForUser({
    id: target.id,
    full_name: target.full_name,
    email: target.email,
  });

  const appBaseUrl = process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin;
  let emailDispatched = false;
  let emailNote: string | null = null;

  if (sendEmail) {
    const mailRes = await sendPersonalApkQrEmail({
      user: target,
      token: qrRecord.token,
      appBaseUrl,
    });
    emailDispatched = mailRes.ok;
    emailNote = mailRes.error || null;
  }

  return NextResponse.json({
    ok: true,
    tokenRecord: qrRecord,
    scanUrl: `${appBaseUrl}/apk-qr/${qrRecord.token}`,
    emailDispatched,
    emailNote,
  });
}

export async function PATCH(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }
  const body = await req.json();

  if (body.action === "revoke" && body.token_id) {
    await revokeQrApkToken(String(body.token_id));
    const tokens = await listQrApkTokens();
    return NextResponse.json({ ok: true, tokens });
  }

  const updated = await saveQrSystemSettings({
    enabled: body.enabled,
    strict_single_device: body.strict_single_device,
    embed_qr_in_welcome_email: body.embed_qr_in_welcome_email,
    hide_direct_apk_link_in_email: body.hide_direct_apk_link_in_email,
    token_expiry_hours:
      body.token_expiry_hours !== undefined
        ? Math.max(0, Number(body.token_expiry_hours))
        : undefined,
  });

  return NextResponse.json({ ok: true, settings: updated });
}
