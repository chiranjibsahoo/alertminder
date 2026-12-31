import * as webpush from "web-push";
import { recordSystemLog } from "@/lib/db";

export async function sendWebPushNotification(
  subscription: Record<string, unknown> | null,
  payload: { title: string; body: string; url?: string }
): Promise<boolean> {
  if (!subscription) return false;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;

  if (
    !publicKey ||
    !privateKey ||
    publicKey.includes("your-vapid-public-key")
  ) {
    return false;
  }

  try {
    webpush.setVapidDetails(
      `mailto:${process.env.BREVO_SENDER_EMAIL || "alerts@alertminder.in"}`,
      publicKey,
      privateKey
    );
    await webpush.sendNotification(
      subscription as unknown as webpush.PushSubscription,
      JSON.stringify({
        title: payload.title,
        body: payload.body,
        url: payload.url || "/",
      })
    );
    return true;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Push send failed";
    await recordSystemLog("warn", "WebPush", msg);
    return false;
  }
}
