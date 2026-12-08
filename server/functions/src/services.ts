import * as crypto from "crypto";
import { getMessaging } from "firebase-admin/messaging";
import { logger } from "firebase-functions";
import { Email } from "./messages";

export function randomToken(bytes = 24): string {
  return crypto.randomBytes(bytes).toString("base64url");
}

export function sha256(s: string): string {
  return crypto.createHash("sha256").update(s).digest("hex");
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

/**
 * Sends email through Resend (https://resend.com). Set the RESEND_API_KEY secret and
 * MAIL_FROM (e.g. "Keeper <alerts@yourdomain.com>"). Without a key, emails are only logged,
 * which is handy in the emulator.
 */
export async function sendEmail(to: string, email: Email): Promise<void> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_FROM ?? "Keeper <onboarding@resend.dev>";
  if (!key) {
    logger.info("Email (not sent: no RESEND_API_KEY)", { to, subject: email.subject });
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject: email.subject, html: email.html, text: email.text }),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`);
}

export type PushKind = "pulse" | "nudge" | "loud" | "prayed" | "resolved";

/**
 * Data-only FCM message. "pulse" is normal priority (a quiet wake-up so the app can check
 * the screen); the rest are high priority and always show a notification on the phone,
 * which keeps FCM from deprioritising the app.
 */
export async function push(token: string | null | undefined, kind: PushKind, data: Record<string, string> = {}): Promise<void> {
  if (!token) return;
  try {
    await getMessaging().send({
      token,
      data: { kind, ...data },
      android: { priority: kind === "pulse" ? "normal" : "high", ttl: kind === "pulse" ? 3600_000 : 6 * 3600_000 },
    });
  } catch (e) {
    logger.warn("push failed", { kind, error: String(e) });
  }
}
