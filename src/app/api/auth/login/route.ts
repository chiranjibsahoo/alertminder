import { NextRequest, NextResponse } from "next/server";
import {
  authenticateCredentials,
  getSecuritySettings,
  SESSION_COOKIE_NAME,
} from "@/lib/db";
import {
  checkRateLimit,
  detectRequestPlatform,
  signSessionToken,
} from "@/lib/security";
import type { DevicePlatform } from "@/lib/types";

export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for") || "local";
  if (!checkRateLimit(`login:${ip}`, 15, 60_000)) {
    return NextResponse.json(
      { error: "Too many login attempts. Please wait 1 minute." },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const email = String(body.email || "").trim();
    const password = String(body.password || "");
    const portal = String(body.portal || "user"); // 'user' | 'admin'
    const clientHint = body.platform as DevicePlatform | undefined;

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email ID and Password are required." },
        { status: 400 }
      );
    }

    const detectedPlatform = detectRequestPlatform(
      req.headers.get("user-agent"),
      clientHint || req.headers.get("x-client-platform")
    );

    const { user, error } = await authenticateCredentials(
      email,
      password,
      detectedPlatform
    );

    if (error || !user) {
      return NextResponse.json(
        { error: error || "Authentication failed." },
        { status: 401 }
      );
    }

    if (portal === "admin" && user.role !== "admin") {
      return NextResponse.json(
        { error: "Access denied. Administrator privileges required." },
        { status: 403 }
      );
    }

    const sec = await getSecuritySettings();
    const maxAgeSec = Math.max(1, sec.session_max_days || 14) * 86400;
    const token = signSessionToken({
      uid: user.id,
      role: user.role,
      platform: detectedPlatform,
      exp: Date.now() + maxAgeSec * 1000,
    });

    const res = NextResponse.json({
      ok: true,
      user,
      platform: detectedPlatform,
    });

    const isHttps =
      req.nextUrl.protocol === "https:" ||
      req.headers.get("x-forwarded-proto") === "https";

    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      maxAge: maxAgeSec,
    });

    return res;
  } catch {
    return NextResponse.json(
      { error: "Unexpected error during login." },
      { status: 500 }
    );
  }
}
