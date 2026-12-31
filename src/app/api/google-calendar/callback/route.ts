import { NextRequest, NextResponse } from "next/server";
import {
  getAuthenticatedSession,
  recordSystemLog,
  saveUserGoogleCalendarConnection,
} from "@/lib/db";
import {
  encryptCalendarTokens,
  exchangeGoogleAuthCode,
} from "@/lib/google-calendar";

export async function GET(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  const code = req.nextUrl.searchParams.get("code");
  const error = req.nextUrl.searchParams.get("error");
  const stateParam = req.nextUrl.searchParams.get("state") || "";
  const stateCookie = req.cookies.get("am_gcal_state")?.value || "";

  let returnTo = "/";
  try {
    if (stateParam) {
      const parsed = JSON.parse(
        Buffer.from(stateParam, "base64url").toString("utf8")
      );
      if (typeof parsed.returnTo === "string" && parsed.returnTo.startsWith("/")) {
        returnTo = parsed.returnTo;
      }
    }
  } catch {
    // ignore
  }

  const dest = new URL(returnTo, req.url);

  if (error || !code || !user || (stateCookie && stateCookie !== stateParam)) {
    dest.searchParams.set("gcal", "error");
    return NextResponse.redirect(dest);
  }

  const origin = process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin;
  const exchanged = await exchangeGoogleAuthCode(code, origin);
  if (exchanged.error || !exchanged.tokens) {
    await recordSystemLog(
      "error",
      "GoogleCalendarOAuth",
      `OAuth failed for ${user.email}: ${exchanged.error || "Unknown"}`
    );
    dest.searchParams.set("gcal", "error");
    return NextResponse.redirect(dest);
  }

  await saveUserGoogleCalendarConnection(user.id, {
    connected: true,
    email: exchanged.tokens.email || user.email,
    encryptedTokens: encryptCalendarTokens(exchanged.tokens),
  });

  await recordSystemLog(
    "info",
    "GoogleCalendarOAuth",
    `${user.email} linked Google Calendar (${exchanged.tokens.email || "primary"}).`
  );

  dest.searchParams.set("gcal", "connected");
  const res = NextResponse.redirect(dest);
  res.cookies.set("am_gcal_state", "", { maxAge: 0, path: "/" });
  return res;
}
