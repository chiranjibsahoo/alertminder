import { NextResponse, type NextRequest } from "next/server";
import { UI_COOKIE } from "@/lib/v2/flags";

// Note: Next.js 16 cacheComponents is enabled in next.config.ts, so
// `export const dynamic = "force-dynamic"` is omitted (Route Handlers
// reading request/params are dynamic by default under cacheComponents).
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ mode: string }> }
) {
  const { mode } = await params;
  if (mode !== "classic" && mode !== "v2") {
    return new NextResponse("Not found", { status: 404 });
  }
  const isHttps =
    request.nextUrl.protocol === "https:" ||
    request.headers.get("x-forwarded-proto") === "https";

  const response = NextResponse.redirect(new URL("/", request.url));
  response.headers.set("Cache-Control", "no-store");
  response.cookies.set(UI_COOKIE, mode, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
    httpOnly: true,
    secure: isHttps,
  });
  return response;
}
