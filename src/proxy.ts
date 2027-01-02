import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { verifySessionToken } from "@/lib/security";

const SESSION_COOKIE_NAME = "am_session";

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Allow public static assets, PWA files, downloads, legal disclaimer, verification, and API routes
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api") ||
    pathname.startsWith("/downloads") ||
    pathname.startsWith("/icons") ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/sw.js" ||
    pathname === "/logo.svg" ||
    pathname === "/favicon.ico" ||
    pathname === "/legal" ||
    // UI-V2 START
    pathname.startsWith("/ui/") ||
    // UI-V2 END
    pathname.startsWith("/apk-qr/") ||
    pathname.startsWith("/auth/")
  ) {
    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = verifySessionToken(token);

  // Admin Login page
  if (pathname === "/admin/login") {
    if (session && session.role === "admin") {
      return NextResponse.redirect(new URL("/admin", request.url));
    }
    return NextResponse.next();
  }

  // User Login page
  if (pathname === "/login") {
    if (session) {
      return NextResponse.redirect(
        new URL(session.role === "admin" ? "/admin" : "/", request.url)
      );
    }
    return NextResponse.next();
  }

  // Protect Admin Panel (/admin and all subpages) — strictly separate from User Panel
  if (pathname.startsWith("/admin")) {
    if (!session) {
      return NextResponse.redirect(new URL("/admin/login", request.url));
    }
    if (session.role !== "admin") {
      return NextResponse.redirect(new URL("/", request.url));
    }
    return NextResponse.next();
  }

  // Protect User Panel (/, /alerts, /tools) — clear login first
  if (!session) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|logo.svg|sw.js|manifest.webmanifest|downloads|icons).*)",
  ],
};
