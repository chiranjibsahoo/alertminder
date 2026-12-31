import crypto from "crypto";
import type { DevicePlatform } from "@/lib/types";

function getSecretKey(): Buffer {
  const raw =
    process.env.APP_ENCRYPTION_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.CRON_SECRET ||
    "alertminder-ecreation-secure-master-key-2026";
  return crypto.createHash("sha256").update(raw).digest();
}

export function encryptSecret(plainText: string): string {
  if (!plainText) return "";
  const iv = crypto.randomBytes(12);
  const key = getSecretKey();
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plainText, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptSecret(cipherPayload?: string | null): string {
  if (!cipherPayload) return "";
  try {
    const [ivHex, tagHex, encHex] = cipherPayload.split(":");
    if (!ivHex || !tagHex || !encHex) return "";
    const key = getSecretKey();
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      key,
      Buffer.from(ivHex, "hex")
    );
    decipher.setAuthTag(Buffer.from(tagHex, "hex"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(encHex, "hex")),
      decipher.final(),
    ]);
    return decrypted.toString("utf8");
  } catch {
    return "";
  }
}

export function hashPassword(password: string, salt?: string): string {
  const actualSalt = salt || crypto.randomBytes(16).toString("hex");
  const derived = crypto
    .pbkdf2Sync(password, actualSalt, 100_000, 32, "sha256")
    .toString("hex");
  return `${actualSalt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, original] = storedHash.split(":");
  if (!salt || !original) return false;
  const candidate = hashPassword(password, salt).split(":")[1];
  if (!candidate || candidate.length !== original.length) return false;
  return crypto.timingSafeEqual(
    Buffer.from(candidate, "hex"),
    Buffer.from(original, "hex")
  );
}

export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export function generateRandomToken(bytes = 24): string {
  return crypto.randomBytes(bytes).toString("hex");
}

export function generateReadablePassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const specials = "@#$!";
  let out = "";
  for (let i = 0; i < 8; i++) {
    out += chars[crypto.randomInt(0, chars.length)];
  }
  out += specials[crypto.randomInt(0, specials.length)];
  out += crypto.randomInt(10, 99).toString();
  return out;
}

export interface SessionPayload {
  uid: string;
  role: "user" | "admin";
  platform: DevicePlatform;
  exp: number;
}

export function signSessionToken(payload: SessionPayload): string {
  const data = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSecretKey())
    .update(data)
    .digest("base64url");
  return `${data}.${sig}`;
}

export function verifySessionToken(token?: string | null): SessionPayload | null {
  if (!token || !token.includes(".")) return null;
  const [data, sig] = token.split(".");
  if (!data || !sig) return null;
  const expected = crypto
    .createHmac("sha256", getSecretKey())
    .update(data)
    .digest("base64url");
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    return null;
  }
  try {
    const parsed = JSON.parse(
      Buffer.from(data, "base64url").toString("utf8")
    ) as SessionPayload;
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function verifyCronSecret(authHeader: string | null, querySecret: string | null): boolean {
  const configured = process.env.CRON_SECRET;
  if (!configured) {
    // Allow local dev testing when CRON_SECRET is unset outside production
    return process.env.NODE_ENV !== "production";
  }
  const bearer = authHeader?.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";
  const candidate = bearer || querySecret || "";
  if (!candidate) return false;
  const a = Buffer.from(candidate);
  const b = Buffer.from(configured);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function detectRequestPlatform(
  userAgent: string | null,
  explicitHeader?: string | null
): DevicePlatform {
  const h = (explicitHeader || "").toLowerCase().trim();
  if (h === "apk" || h === "mobile" || h === "desktop") {
    return h;
  }
  const ua = (userAgent || "").toLowerCase();
  if (ua.includes("alertminderapk") || ua.includes("; wv)")) {
    return "apk";
  }
  if (/android|iphone|ipad|ipod|mobile/.test(ua)) {
    return "mobile";
  }
  return "desktop";
}

// Simple in-memory sliding-window rate limiter per IP + route
const rateMap = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(
  key: string,
  maxRequests = 30,
  windowMs = 60_000
): boolean {
  const now = Date.now();
  const entry = rateMap.get(key);
  if (!entry || now > entry.resetAt) {
    rateMap.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxRequests) {
    return false;
  }
  entry.count += 1;
  return true;
}

export function maskSecret(value?: string): string {
  if (!value) return "";
  if (value.length <= 4) return "••••";
  return "••••••••" + value.slice(-4);
}
