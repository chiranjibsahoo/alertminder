import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  getAuthenticatedSession,
  recordSystemLog,
  saveUserGoogleCalendarConnection,
} from "@/lib/db";
import {
  buildGoogleOAuthUrl,
  encryptCalendarTokens,
  isGoogleOAuthConfigured,
} from "@/lib/google-calendar";

function isValidEmail(val: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val.trim());
}

export async function GET(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user) {
    return NextResponse.redirect(new URL("/login", req.url));
  }

  const returnTo = req.nextUrl.searchParams.get("returnTo") || "/";
  const gmailHint = req.nextUrl.searchParams.get("gmail") || "";
  const origin = process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin;

  // Real Google OAuth 2.0 flow (uses browser's active Google session / account picker)
  if (isGoogleOAuthConfigured()) {
    const state = Buffer.from(
      JSON.stringify({
        uid: user.id,
        returnTo,
        nonce: crypto.randomBytes(8).toString("hex"),
      })
    ).toString("base64url");

    const hint = isValidEmail(gmailHint)
      ? gmailHint
      : isValidEmail(user.email)
      ? user.email
      : undefined;

    const authUrl = buildGoogleOAuthUrl(origin, state, hint);
    const res = NextResponse.redirect(authUrl);
    res.cookies.set("am_gcal_state", state, {
      httpOnly: true,
      sameSite: "lax",
      maxAge: 600,
      path: "/",
    });
    return res;
  }

  // Never auto-connect blindly in local mode — redirect back to open the Gmail picker modal
  const dest = new URL(returnTo, req.url);
  dest.searchParams.set("gcal", "pick");
  return NextResponse.redirect(dest);
}

export async function POST(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const gmailEmail = String(body.gmail_email || "").trim().toLowerCase();
  const returnTo = String(body.returnTo || "/");

  if (!isValidEmail(gmailEmail)) {
    return NextResponse.json(
      { error: "Please enter a valid Gmail / Google email address (e.g. yourname@gmail.com)." },
      { status: 400 }
    );
  }

  const origin = process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin;

  // If Real Google OAuth 2.0 is configured, return the Google consent URL pre-hinted with user's Gmail
  if (isGoogleOAuthConfigured()) {
    const state = Buffer.from(
      JSON.stringify({
        uid: user.id,
        returnTo,
        nonce: crypto.randomBytes(8).toString("hex"),
      })
    ).toString("base64url");

    const authUrl = buildGoogleOAuthUrl(origin, state, gmailEmail);
    const res = NextResponse.json({
      ok: true,
      mode: "oauth",
      oauthUrl: authUrl,
    });
    res.cookies.set("am_gcal_state", state, {
      httpOnly: true,
      sameSite: "lax",
      maxAge: 600,
      path: "/",
    });
    return res;
  }

  // Local Sync Mode: link ONLY the exact Gmail ID the user entered!
  const localTokens = encryptCalendarTokens({
    access_token: "local-calendar-sync",
    expires_at: Date.now() + 365 * 86400 * 1000,
    email: gmailEmail,
    mode: "local_sync",
  });

  await saveUserGoogleCalendarConnection(user.id, {
    connected: true,
    email: gmailEmail,
    encryptedTokens: localTokens,
  });

  await recordSystemLog(
    "info",
    "GoogleCalendar",
    `${user.email} linked personal Google Calendar (${gmailEmail}).`
  );

  return NextResponse.json({
    ok: true,
    mode: "local_sync",
    email: gmailEmail,
    message: `Google Calendar synced with ${gmailEmail}!`,
  });
}
