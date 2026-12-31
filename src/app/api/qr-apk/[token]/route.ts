import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { validateAndConsumeQrApkToken } from "@/lib/db";

const DEVICE_COOKIE_PREFIX = "am_qr_dev_";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const download = req.nextUrl.searchParams.get("download") === "1";
  const cookieName = `${DEVICE_COOKIE_PREFIX}${token.slice(0, 12)}`;
  const deviceCookieId = req.cookies.get(cookieName)?.value || null;
  const userAgent = req.headers.get("user-agent") || "";
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";

  const result = await validateAndConsumeQrApkToken(token, {
    consume: download,
    deviceCookieId,
    userAgent,
    ip,
  });

  if (!download) {
    return NextResponse.json(
      {
        allowed: result.allowed,
        code: result.code,
        message: result.message,
        user_name: result.record?.user_name || null,
        used_device: result.record?.used_device || null,
        used_at: result.record?.used_at || null,
        expires_at: result.record?.expires_at || null,
      },
      { status: result.allowed ? 200 : 410 }
    );
  }

  if (!result.allowed) {
    return NextResponse.json(
      {
        error: result.message,
        code: result.code,
      },
      { status: 410 }
    );
  }

  const apkPath = path.join(
    process.cwd(),
    "public",
    "downloads",
    "AlertMinder.apk"
  );
  if (!fs.existsSync(apkPath)) {
    return NextResponse.json(
      { error: "APK file is not built on server yet." },
      { status: 404 }
    );
  }

  const apkBuffer = fs.readFileSync(apkPath);
  const res = new NextResponse(apkBuffer, {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.android.package-archive",
      "Content-Disposition": 'attachment; filename="AlertMinder.apk"',
      "Cache-Control": "no-store, no-cache, must-revalidate",
    },
  });

  if (result.newDeviceCookieId) {
    res.cookies.set(cookieName, result.newDeviceCookieId, {
      httpOnly: true,
      sameSite: "lax",
      maxAge: 600,
      path: "/",
    });
  }

  return res;
}
