// Crypto, email and push for Cloudflare Workers. Web APIs only (no Node built-ins).
import { Email } from "./messages";

export interface Env {
  DB: D1Database;
  PUBLIC_BASE_URL?: string;
  MAIL_FROM?: string; // "Keeper <you@example.com>"; for Brevo it must be a verified sender
  SUPPORT_EMAIL?: string;
  BREVO_API_KEY?: string; // secret
  RESEND_API_KEY?: string; // secret, used instead of Brevo when set
  FCM_SERVICE_ACCOUNT?: string; // secret: the Firebase service account JSON, for push
  DEBUG?: string; // "1" only in local .dev.vars
}

function b64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function randomToken(bytes = 24): string {
  return b64url(crypto.getRandomValues(new Uint8Array(bytes)));
}

export async function sha256(s: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  return [...d].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function parseFrom(from: string): { name: string; email: string } {
  const m = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(from);
  return m ? { name: m[1] || "Keeper", email: m[2] } : { name: "Keeper", email: from.trim() };
}

/**
 * Sends one email. Brevo (free: 300 a day, sender verified by email, no domain needed) is the default;
 * Resend is used when RESEND_API_KEY is set. With neither key, emails are only logged (local testing).
 */
export async function sendEmail(env: Env, to: string, email: Email): Promise<void> {
  const from = env.MAIL_FROM ?? "Keeper <onboarding@resend.dev>";
  if (env.RESEND_API_KEY) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [to], subject: email.subject, html: email.html, text: email.text }),
    });
    if (!res.ok) console.error(`Resend ${res.status}: ${await res.text()}`);
    return;
  }
  if (env.BREVO_API_KEY) {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": env.BREVO_API_KEY, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ sender: parseFrom(from), to: [{ email: to }], subject: email.subject, htmlContent: email.html, textContent: email.text }),
    });
    if (!res.ok) console.error(`Brevo ${res.status}: ${await res.text()}`);
    return;
  }
  console.log("Email (not sent: no email key)", JSON.stringify({ to, subject: email.subject }));
}

export type PushKind = "pulse" | "nudge" | "loud" | "prayed" | "resolved";

interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

let cachedToken: { token: string; exp: number } | null = null;

function pemToDer(pem: string): ArrayBuffer {
  const b64 = pem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

/** Signed JWT for Google's OAuth token endpoint (exported for tests). */
export async function serviceAccountJwt(sa: ServiceAccount, nowSec: number): Promise<string> {
  const enc = (o: unknown) => b64url(new TextEncoder().encode(JSON.stringify(o)));
  const unsigned = `${enc({ alg: "RS256", typ: "JWT" })}.${enc({
    iss: sa.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: nowSec,
    exp: nowSec + 3600,
  })}`;
  const key = await crypto.subtle.importKey("pkcs8", pemToDer(sa.private_key), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned)));
  return `${unsigned}.${b64url(sig)}`;
}

async function accessToken(sa: ServiceAccount): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cachedToken && cachedToken.exp - 60 > now) return cachedToken.token;
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${await serviceAccountJwt(sa, now)}`,
  });
  if (!res.ok) throw new Error(`token ${res.status}: ${await res.text()}`);
  const j = (await res.json()) as { access_token: string; expires_in: number };
  cachedToken = { token: j.access_token, exp: now + j.expires_in };
  return j.access_token;
}

/**
 * Data-only FCM message (Firebase Cloud Messaging is free). "pulse" is normal priority, the rest high.
 * Off until the FCM_SERVICE_ACCOUNT secret is set; the app still works without it.
 */
export async function push(env: Env, token: string | null | undefined, kind: PushKind, data: Record<string, string> = {}): Promise<void> {
  if (!token || !env.FCM_SERVICE_ACCOUNT) return;
  try {
    const sa = JSON.parse(env.FCM_SERVICE_ACCOUNT) as ServiceAccount;
    const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
      method: "POST",
      headers: { Authorization: `Bearer ${await accessToken(sa)}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        message: {
          token,
          data: { kind, ...data },
          android: { priority: kind === "pulse" ? "NORMAL" : "HIGH", ttl: kind === "pulse" ? "3600s" : "21600s" },
        },
      }),
    });
    if (!res.ok) console.warn(`push ${kind} failed ${res.status}: ${await res.text()}`);
  } catch (e) {
    console.warn("push failed", kind, String(e));
  }
}
