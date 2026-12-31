import { NextRequest, NextResponse } from "next/server";
import {
  adminUpdateUserProfile,
  getAuthenticatedSession,
  getDownloadSettings,
  getSecuritySettings,
  getUserQuotaStatus,
  SESSION_COOKIE_NAME,
} from "@/lib/db";
import { isSupabaseConfigured } from "@/lib/supabase";

export async function GET(req: NextRequest) {
  const { user, platform, blockedReason } = await getAuthenticatedSession(req);
  const [security, downloads] = await Promise.all([
    getSecuritySettings(),
    getDownloadSettings(),
  ]);

  if (!user) {
    const res = NextResponse.json(
      {
        authenticated: false,
        blockedReason: blockedReason || null,
        isLocalEngine: !isSupabaseConfigured(),
        security,
        downloads,
      },
      { status: 401 }
    );
    if (blockedReason) {
      res.cookies.set(SESSION_COOKIE_NAME, "", { path: "/", maxAge: 0 });
    }
    return res;
  }

  const quota = await getUserQuotaStatus(user);

  return NextResponse.json({
    authenticated: true,
    user,
    quota,
    platform,
    isLocalEngine: !isSupabaseConfigured(),
    security,
    downloads,
  });
}

export async function PATCH(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await req.json();
  if (body.push_subscription !== undefined) {
    const updated = await adminUpdateUserProfile(user.id, {
      push_subscription: body.push_subscription,
    });
    return NextResponse.json({ ok: true, user: updated });
  }
  return NextResponse.json({ ok: true, user });
}
