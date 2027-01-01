import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedSession } from "@/lib/db";
import {
  getV2Preferences,
  upsertV2Preferences,
  type V2Language,
  type V2ThemeMode,
  type V2WidgetId,
} from "@/lib/v2/store";

export async function GET(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const preferences = await getV2Preferences(user.id);
  return NextResponse.json({ preferences });
}

export async function PATCH(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await req.json();
  const patch: {
    theme_mode?: V2ThemeMode;
    language?: V2Language;
    widget_order?: V2WidgetId[];
    hidden_widgets?: V2WidgetId[];
    dismissed_review_month?: string | null;
  } = {};

  if (
    body.theme_mode === "light" ||
    body.theme_mode === "dark" ||
    body.theme_mode === "clock"
  ) {
    patch.theme_mode = body.theme_mode;
  }
  if (body.language === "en" || body.language === "hi") {
    patch.language = body.language;
  }
  if (Array.isArray(body.widget_order)) {
    patch.widget_order = body.widget_order;
  }
  if (Array.isArray(body.hidden_widgets)) {
    patch.hidden_widgets = body.hidden_widgets;
  }
  if (
    typeof body.dismissed_review_month === "string" ||
    body.dismissed_review_month === null
  ) {
    patch.dismissed_review_month = body.dismissed_review_month;
  }

  const preferences = await upsertV2Preferences(user.id, patch);
  return NextResponse.json({ preferences });
}
