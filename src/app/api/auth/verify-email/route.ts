import { NextRequest, NextResponse } from "next/server";
import {
  consumeVerificationToken,
  getEmailSettingsRaw,
  recordSystemLog,
} from "@/lib/db";
import { sendVerifiedLoginCredentialsEmail } from "@/lib/mailer";

export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token") || "";
  const appBaseUrl =
    process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin;

  if (!token) {
    return NextResponse.redirect(
      new URL("/login?verify_error=missing_token", req.url)
    );
  }

  const { user, decryptedPassword, error } =
    await consumeVerificationToken(token);

  if (error || !user) {
    return NextResponse.redirect(
      new URL(
        `/login?verify_error=${encodeURIComponent(error || "Verification failed")}`,
        req.url
      )
    );
  }

  const emailCfg = await getEmailSettingsRaw();
  if (emailCfg.send_credentials_after_verify && decryptedPassword) {
    await sendVerifiedLoginCredentialsEmail({
      userId: user.id,
      toEmail: user.email,
      fullName: user.full_name,
      plainPassword: decryptedPassword,
      appBaseUrl,
      allowDesktop: user.allow_desktop,
      allowMobile: user.allow_mobile,
    });
  }

  await recordSystemLog(
    "info",
    "EmailVerification",
    `Email verified for ${user.email}. Synced credentials activated.`,
    { userId: user.id }
  );

  return NextResponse.redirect(
    new URL(
      `/login?verified=1&email=${encodeURIComponent(user.email)}`,
      req.url
    )
  );
}
