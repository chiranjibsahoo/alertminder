import { decryptSecret, encryptSecret } from "@/lib/security";
import type { UserProfile } from "@/lib/types";

export interface GoogleCalendarTokens {
  access_token: string;
  refresh_token?: string;
  expires_at: number; // epoch ms
  email?: string;
  mode: "oauth" | "local_sync";
}

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
  );
}

export function getGoogleRedirectUri(origin: string): string {
  const base = (process.env.NEXT_PUBLIC_APP_URL || origin).replace(/\/$/, "");
  return `${base}/api/google-calendar/callback`;
}

export function buildGoogleOAuthUrl(
  origin: string,
  state: string,
  loginHint?: string
): string {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID || "",
    redirect_uri: getGoogleRedirectUri(origin),
    response_type: "code",
    scope:
      "https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/userinfo.email",
    access_type: "offline",
    prompt: "select_account consent",
    state,
  });
  if (loginHint && loginHint.includes("@")) {
    params.set("login_hint", loginHint.trim());
  }
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function exchangeGoogleAuthCode(
  code: string,
  origin: string
): Promise<{ tokens?: GoogleCalendarTokens; error?: string }> {
  try {
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID || "",
        client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
        redirect_uri: getGoogleRedirectUri(origin),
        grant_type: "authorization_code",
      }),
    });

    const data = await res.json();
    if (!res.ok || !data.access_token) {
      return {
        error: data.error_description || data.error || "Google token exchange failed",
      };
    }

    let email = "";
    try {
      const uRes = await fetch(
        "https://www.googleapis.com/oauth2/v2/userinfo",
        {
          headers: { Authorization: `Bearer ${data.access_token}` },
        }
      );
      if (uRes.ok) {
        const uJson = await uRes.json();
        email = uJson.email || "";
      }
    } catch {
      // Optional
    }

    return {
      tokens: {
        access_token: data.access_token,
        refresh_token: data.refresh_token,
        expires_at: Date.now() + Number(data.expires_in || 3600) * 1000,
        email,
        mode: "oauth",
      },
    };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "OAuth network error",
    };
  }
}

export function encryptCalendarTokens(tokens: GoogleCalendarTokens): string {
  return encryptSecret(JSON.stringify(tokens));
}

export function decryptCalendarTokens(
  encrypted?: string | null
): GoogleCalendarTokens | null {
  if (!encrypted) return null;
  try {
    const raw = decryptSecret(encrypted);
    if (!raw) return null;
    return JSON.parse(raw) as GoogleCalendarTokens;
  } catch {
    return null;
  }
}

async function getValidAccessToken(
  tokens: GoogleCalendarTokens
): Promise<GoogleCalendarTokens | null> {
  if (tokens.mode !== "oauth") return tokens;
  if (tokens.expires_at > Date.now() + 60_000) return tokens;
  if (!tokens.refresh_token || !isGoogleOAuthConfigured()) return null;

  try {
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID || "",
        client_secret: process.env.GOOGLE_CLIENT_SECRET || "",
        refresh_token: tokens.refresh_token,
        grant_type: "refresh_token",
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.access_token) return null;
    return {
      ...tokens,
      access_token: data.access_token,
      expires_at: Date.now() + Number(data.expires_in || 3600) * 1000,
    };
  } catch {
    return null;
  }
}

function formatGoogleTemplateDate(isoOrYmd: string, allDay: boolean): string {
  if (allDay) {
    const clean = isoOrYmd.slice(0, 10).replace(/-/g, "");
    const nextDay = new Date(isoOrYmd.slice(0, 10) + "T00:00:00Z");
    nextDay.setUTCDate(nextDay.getUTCDate() + 1);
    const cleanEnd = nextDay.toISOString().slice(0, 10).replace(/-/g, "");
    return `${clean}/${cleanEnd}`;
  }
  const start = new Date(isoOrYmd);
  const end = new Date(start.getTime() + 30 * 60 * 1000);
  const fmt = (d: Date) =>
    d
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}Z$/, "Z");
  return `${fmt(start)}/${fmt(end)}`;
}

export function buildGoogleCalendarQuickAddUrl(params: {
  title: string;
  description: string;
  startIsoOrYmd: string;
  allDay: boolean;
}): string {
  const q = new URLSearchParams({
    action: "TEMPLATE",
    text: params.title,
    details: params.description,
    dates: formatGoogleTemplateDate(params.startIsoOrYmd, params.allDay),
  });
  return `https://calendar.google.com/calendar/render?${q.toString()}`;
}

export async function syncEventToUserGoogleCalendar(params: {
  user: UserProfile;
  encryptedTokens?: string | null;
  title: string;
  description: string;
  startIsoOrYmd: string;
  allDay: boolean;
}): Promise<{
  synced: boolean;
  eventId: string | null;
  eventUrl: string | null;
  refreshedEncryptedTokens?: string;
}> {
  if (!params.user.google_calendar_connected) {
    return { synced: false, eventId: null, eventUrl: null };
  }

  const fallbackUrl = buildGoogleCalendarQuickAddUrl({
    title: params.title,
    description: params.description,
    startIsoOrYmd: params.startIsoOrYmd,
    allDay: params.allDay,
  });

  const parsed = decryptCalendarTokens(params.encryptedTokens);
  if (!parsed || parsed.mode !== "oauth") {
    return {
      synced: true,
      eventId: `local-gcal-${Date.now()}`,
      eventUrl: fallbackUrl,
    };
  }

  const valid = await getValidAccessToken(parsed);
  if (!valid) {
    return {
      synced: false,
      eventId: null,
      eventUrl: fallbackUrl,
    };
  }

  try {
    const startObj = params.allDay
      ? { date: params.startIsoOrYmd.slice(0, 10) }
      : { dateTime: new Date(params.startIsoOrYmd).toISOString(), timeZone: "Asia/Kolkata" };

    const endObj = params.allDay
      ? (() => {
          const d = new Date(params.startIsoOrYmd.slice(0, 10) + "T00:00:00Z");
          d.setUTCDate(d.getUTCDate() + 1);
          return { date: d.toISOString().slice(0, 10) };
        })()
      : {
          dateTime: new Date(
            new Date(params.startIsoOrYmd).getTime() + 30 * 60 * 1000
          ).toISOString(),
          timeZone: "Asia/Kolkata",
        };

    const res = await fetch(
      "https://www.googleapis.com/calendar/v3/calendars/primary/events",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${valid.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          summary: params.title,
          description: `${params.description}\n\nSynced via AlertMinder`,
          start: startObj,
          end: endObj,
          reminders: {
            useDefault: false,
            overrides: [
              { method: "popup", minutes: 30 },
              { method: "email", minutes: 60 },
            ],
          },
        }),
      }
    );

    if (!res.ok) {
      return { synced: false, eventId: null, eventUrl: fallbackUrl };
    }

    const created = await res.json();
    return {
      synced: true,
      eventId: created.id || null,
      eventUrl: created.htmlLink || fallbackUrl,
      refreshedEncryptedTokens:
        valid.access_token !== parsed.access_token
          ? encryptCalendarTokens(valid)
          : undefined,
    };
  } catch {
    return { synced: false, eventId: null, eventUrl: fallbackUrl };
  }
}
