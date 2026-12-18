// Keeper server on Cloudflare Workers (free plan): the HTTP API for the app, the pages keepers open
// from their email, and the 5-minute clock that climbs the alert ladder. Data lives in D1 (SQLite).
import { decide, HOUR, PersonState, phoneContext, Stage } from "./ladder";
import * as msg from "./messages";
import { deleteConfirmPage, deleteRequestPage, donePage, invitePage, keeperStatusPage, privacyPage, respondPage } from "./pages";
import { Env, push, randomToken, safeEqual, sendEmail, sha256 } from "./services";

// ---------- data shapes (one row each in D1) ----------

interface UserRow {
  id: string;
  name: string;
  email: string;
  tz: string;
  windowHours: number;
  sleepStart: string | null;
  sleepEnd: string | null;
  awayUntil: number | null;
  faith: number; // 0 or 1
  tokenHash: string;
  fcmToken: string | null;
  lastHumanAt: number;
  lastDeviceAt: number | null;
  battery: number | null;
  charging: number | null; // 0, 1 or null
  lastPulseAt: number | null;
  lastHardDayAt: number | null;
  stage: Stage;
  incidentStartedAt: number | null;
  okLink: string;
  lastDeleteMailAt: number | null;
  createdAt: number;
}

interface ContactRow {
  id: string;
  uid: string;
  name: string;
  email: string;
  status: "invited" | "accepted" | "declined";
  link: string;
  createdAt: number;
}

interface LinkRow {
  token: string;
  uid: string;
  cid: string | null;
  kind: "ok" | "contact" | "delete";
  exp: number | null;
}

const PRIVACY_UPDATED = "18 December 2026";

// ---------- small helpers ----------

class Ctx {
  constructor(
    readonly env: Env,
    readonly base: string,
  ) {}
  get db() {
    return this.env.DB;
  }
  user(id: string) {
    return this.db.prepare("SELECT * FROM users WHERE id = ?").bind(id).first<UserRow>();
  }
  async update(table: "users" | "contacts", id: string, fields: Record<string, unknown>) {
    const keys = Object.keys(fields);
    if (!keys.length) return;
    await this.db
      .prepare(`UPDATE ${table} SET ${keys.map((k) => `${k} = ?`).join(", ")} WHERE id = ?`)
      .bind(...keys.map((k) => fields[k] ?? null), id)
      .run();
  }
  async keepers(uid: string): Promise<ContactRow[]> {
    const r = await this.db.prepare("SELECT * FROM contacts WHERE uid = ? AND status IN ('invited','accepted')").bind(uid).all<ContactRow>();
    return r.results;
  }
  stopUrl(c: ContactRow) {
    return `${this.base}/k/${c.link}?a=stop`;
  }
  email(to: string, e: msg.Email) {
    return sendEmail(this.env, to, e);
  }
}

function supportEmail(env: Env): string {
  const from = env.SUPPORT_EMAIL ?? env.MAIL_FROM ?? "";
  return /<([^>]+)>/.exec(from)?.[1] ?? from;
}

function lastSeenText(ms: number, tz: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", hour: "numeric", minute: "2-digit" }).format(new Date(ms));
}

function personState(u: UserRow): PersonState {
  return {
    windowHours: u.windowHours,
    tz: u.tz,
    sleep: u.sleepStart && u.sleepEnd ? { start: u.sleepStart, end: u.sleepEnd } : null,
    awayUntil: u.awayUntil,
    lastHumanAt: u.lastHumanAt,
    stage: u.stage,
  };
}

const ctxOf = (u: UserRow, now: number) => phoneContext(u.lastDeviceAt, u.battery, u.charging === null ? null : !!u.charging, now);

const json = (body: unknown, status = 200) => Response.json(body, { status });
const html = (body: string, status = 200) => new Response(body, { status, headers: { "Content-Type": "text/html; charset=utf-8" } });

// ---------- ladder actions ----------

async function fireStage(c: Ctx, u: UserRow, stage: Stage, quietMs: number, now: number, lead?: string) {
  const faith = !!u.faith;
  if (stage === Stage.Nudge) {
    await push(c.env, u.fcmToken, "nudge", { hours: String(Math.round(quietMs / HOUR)) });
  } else if (stage === Stage.LoudCheck) {
    await push(c.env, u.fcmToken, "loud", { hours: String(Math.round(quietMs / HOUR)) });
    await c.email(u.email, msg.personCheck({ personName: u.name, okUrl: `${c.base}/ok/${u.okLink}`, faith }));
  } else if (stage === Stage.SoftAsk || stage === Stage.Urgent) {
    const ks = await c.keepers(u.id);
    const ctx = ctxOf(u, now);
    for (const k of ks) {
      await c.email(
        k.email,
        msg.keeperAsk({
          personName: u.name,
          keeperName: k.name,
          quietMs,
          ctx,
          lastSeenText: lastSeenText(u.lastHumanAt, u.tz),
          respondUrl: `${c.base}/r/${k.link}`,
          urgent: stage === Stage.Urgent,
          otherKeepers: ks.filter((o) => o.link !== k.link).map((o) => o.name),
          faith,
          lead,
          stopUrl: c.stopUrl(k),
        }),
      );
    }
  }
}

/** Ends an incident. Keepers who were asked get an all-clear. */
async function resolve(c: Ctx, u: UserRow, by: string, byKeeper: boolean) {
  if (u.stage >= Stage.SoftAsk) {
    for (const k of await c.keepers(u.id)) {
      await c.email(k.email, msg.allClear({ personName: u.name, keeperName: k.name, by, faith: !!u.faith, stopUrl: c.stopUrl(k) }));
    }
  }
  if (byKeeper) await push(c.env, u.fcmToken, "resolved", { by });
  await c.update("users", u.id, { stage: Stage.None, incidentStartedAt: null });
}

async function humanSignal(c: Ctx, u: UserRow, at: number) {
  if (at <= u.lastHumanAt) return;
  await c.update("users", u.id, { lastHumanAt: at });
  if (u.stage > Stage.None) await resolve(c, u, `${u.name} checked in`, false);
}

/** Removes a person, their keepers, and every link that points at them. */
async function deleteUser(c: Ctx, uid: string) {
  await c.db.batch([
    c.db.prepare("DELETE FROM links WHERE uid = ?").bind(uid),
    c.db.prepare("DELETE FROM contacts WHERE uid = ?").bind(uid),
    c.db.prepare("DELETE FROM users WHERE id = ?").bind(uid),
  ]);
}

// ---------- auth and validation ----------

async function authed(c: Ctx, req: Request): Promise<UserRow | null> {
  const m = /^Bearer ([^.]+)\.(.+)$/.exec(req.headers.get("authorization") ?? "");
  if (!m) return null;
  const u = await c.user(m[1]);
  if (!u) return null;
  return safeEqual(u.tokenHash, await sha256(m[2])) ? u : null;
}

const isEmail = (s: unknown): s is string => typeof s === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) && s.length < 200;
const isName = (s: unknown): s is string => typeof s === "string" && s.trim().length > 0 && s.length <= 60;
const isHHMM = (s: unknown): s is string => typeof s === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const isTz = (s: unknown): s is string => {
  try {
    return typeof s === "string" && !!new Intl.DateTimeFormat("en-US", { timeZone: s });
  } catch {
    return false;
  }
};

async function readBody(req: Request): Promise<Record<string, unknown>> {
  if (req.method === "GET" || req.method === "HEAD") return {};
  const type = req.headers.get("content-type") ?? "";
  try {
    if (type.includes("application/x-www-form-urlencoded")) return Object.fromEntries(new URLSearchParams(await req.text()));
    const t = await req.text();
    return t ? (JSON.parse(t) as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

async function addContact(c: Ctx, u: UserRow, name: string, email: string): Promise<string> {
  const id = randomToken(12);
  const link = randomToken();
  await c.db.batch([
    c.db
      .prepare("INSERT INTO contacts (id, uid, name, email, status, link, createdAt) VALUES (?, ?, ?, ?, 'invited', ?, ?)")
      .bind(id, u.id, name.trim(), email.toLowerCase(), link, Date.now()),
    c.db.prepare("INSERT INTO links (token, uid, cid, kind) VALUES (?, ?, ?, 'contact')").bind(link, u.id, id),
  ]);
  await c.email(email, msg.invite({ personName: u.name, keeperName: name.trim(), acceptUrl: `${c.base}/k/${link}`, faith: !!u.faith }));
  return id;
}

// ---------- HTTP API for the app ----------

async function handleApi(c: Ctx, req: Request, path: string, b: Record<string, unknown>): Promise<Response> {
  // Android's HttpURLConnection cannot send PATCH, so the app sends POST + X-HTTP-Method-Override.
  const method = (req.headers.get("x-http-method-override") ?? req.method).toUpperCase();
  const now = Date.now();

  // Registration: no password. The device keeps a random secret.
  if (method === "POST" && path === "/v1/register") {
    if (!isName(b.name) || !isEmail(b.email) || !isTz(b.tz)) return json({ error: "name, email and tz are required" }, 400);
    const token = randomToken(32);
    const u: UserRow = {
      id: randomToken(12),
      name: b.name.trim(),
      email: b.email.toLowerCase(),
      tz: b.tz,
      windowHours: [12, 24, 48].includes(Number(b.windowHours)) ? Number(b.windowHours) : 24,
      sleepStart: isHHMM(b.sleepStart) ? b.sleepStart : "23:00",
      sleepEnd: isHHMM(b.sleepEnd) ? b.sleepEnd : "07:00",
      awayUntil: null,
      faith: b.faith === false ? 0 : 1,
      tokenHash: await sha256(token),
      fcmToken: typeof b.fcmToken === "string" ? b.fcmToken : null,
      lastHumanAt: now,
      lastDeviceAt: now,
      battery: null,
      charging: null,
      lastPulseAt: null,
      lastHardDayAt: null,
      stage: Stage.None,
      incidentStartedAt: null,
      okLink: randomToken(),
      lastDeleteMailAt: null,
      createdAt: now,
    };
    const keys = Object.keys(u) as (keyof UserRow)[];
    await c.db.batch([
      c.db.prepare(`INSERT INTO users (${keys.join(", ")}) VALUES (${keys.map(() => "?").join(", ")})`).bind(...keys.map((k) => u[k])),
      c.db.prepare("INSERT INTO links (token, uid, kind) VALUES (?, ?, 'ok')").bind(u.okLink, u.id),
    ]);
    const contacts = Array.isArray(b.contacts) ? b.contacts.slice(0, 5) : [];
    for (const k of contacts as Record<string, unknown>[]) {
      if (isName(k.name) && isEmail(k.email)) await addContact(c, u, k.name, k.email);
    }
    return json({ uid: u.id, token });
  }

  const u = await authed(c, req);
  if (!u) return json({ error: "unauthorized" }, 401);
  const uid = u.id;

  if (method === "POST" && path === "/v1/heartbeat") {
    const update: Record<string, unknown> = { lastDeviceAt: now };
    if (typeof b.battery === "number") update.battery = Math.max(0, Math.min(100, Math.round(b.battery)));
    if (typeof b.charging === "boolean") update.charging = b.charging ? 1 : 0;
    if (typeof b.fcmToken === "string") update.fcmToken = b.fcmToken;
    await c.update("users", uid, update);
    const human = Number(b.lastHumanAt);
    if (b.lastHumanAt != null && Number.isFinite(human)) await humanSignal(c, u, Math.min(human, now));
    return json({ ok: true, stage: u.stage });
  }

  if (method === "POST" && path === "/v1/checkin") {
    const kind = String(b.kind ?? "ok");
    if (kind === "help") {
      await c.update("users", uid, { lastHumanAt: now, stage: Stage.Urgent, incidentStartedAt: now });
      await fireStage(c, u, Stage.Urgent, 0, now, `${u.name} pressed "Need help" in Keeper. Please call them now.`);
    } else {
      await humanSignal(c, u, now);
      if (kind === "hard" && (!u.lastHardDayAt || now - u.lastHardDayAt > 20 * HOUR)) {
        await c.update("users", uid, { lastHardDayAt: now });
        for (const k of await c.keepers(uid)) {
          await c.email(k.email, msg.hardDay({ personName: u.name, keeperName: k.name, faith: !!u.faith, stopUrl: c.stopUrl(k) }));
        }
      }
    }
    return json({ ok: true });
  }

  if (method === "GET" && path === "/v1/me") {
    const cs = await c.db.prepare("SELECT id, name, email, status FROM contacts WHERE uid = ? ORDER BY createdAt").bind(uid).all<ContactRow>();
    // People who chose this user as a keeper (matched by email, accepted only).
    const watching = await c.db
      .prepare(
        `SELECT u.id AS uid, u.name, u.lastHumanAt, u.windowHours, u.stage FROM contacts c JOIN users u ON u.id = c.uid
         WHERE c.email = ? AND c.status = 'accepted'`,
      )
      .bind(u.email)
      .all();
    return json({
      name: u.name,
      email: u.email,
      windowHours: u.windowHours,
      sleepStart: u.sleepStart,
      sleepEnd: u.sleepEnd,
      awayUntil: u.awayUntil,
      faith: !!u.faith,
      lastHumanAt: u.lastHumanAt,
      lastDeviceAt: u.lastDeviceAt,
      stage: u.stage,
      contacts: cs.results.map((k) => ({ id: k.id, name: k.name, email: k.email, status: k.status })),
      watching: watching.results,
    });
  }

  if (method === "PATCH" && path === "/v1/settings") {
    const update: Record<string, unknown> = {};
    if ([12, 24, 48].includes(Number(b.windowHours))) update.windowHours = Number(b.windowHours);
    if (isHHMM(b.sleepStart) && isHHMM(b.sleepEnd)) Object.assign(update, { sleepStart: b.sleepStart, sleepEnd: b.sleepEnd });
    if (b.sleepStart === null) Object.assign(update, { sleepStart: null, sleepEnd: null });
    if (isTz(b.tz)) update.tz = b.tz;
    if (b.awayUntil === null || (typeof b.awayUntil === "number" && b.awayUntil > now)) update.awayUntil = b.awayUntil;
    if (typeof b.faith === "boolean") update.faith = b.faith ? 1 : 0;
    if (typeof b.fcmToken === "string") update.fcmToken = b.fcmToken;
    if (isName(b.name)) update.name = b.name.trim();
    await c.update("users", uid, update);
    return json({ ok: true });
  }

  if (method === "POST" && path === "/v1/contacts") {
    if (!isName(b.name) || !isEmail(b.email)) return json({ error: "name and email are required" }, 400);
    const n = await c.db.prepare("SELECT COUNT(*) AS n FROM contacts WHERE uid = ?").bind(uid).first<number>("n");
    if ((n ?? 0) >= 5) return json({ error: "up to 5 keepers" }, 400);
    return json({ id: await addContact(c, u, b.name, b.email) });
  }

  const del = /^\/v1\/contacts\/([\w-]+)$/.exec(path);
  if (method === "DELETE" && del) {
    await c.db.batch([
      c.db.prepare("DELETE FROM links WHERE cid = ? AND uid = ?").bind(del[1], uid),
      c.db.prepare("DELETE FROM contacts WHERE id = ? AND uid = ?").bind(del[1], uid),
    ]);
    return json({ ok: true });
  }

  if (method === "POST" && path === "/v1/pray") {
    const target = typeof b.personUid === "string" ? b.personUid : "";
    const rel = await c.db
      .prepare("SELECT id FROM contacts WHERE uid = ? AND email = ? AND status = 'accepted' LIMIT 1")
      .bind(target, u.email)
      .first();
    if (!rel) return json({ error: "you are not their keeper" }, 403);
    const p = await c.user(target);
    if (p) await push(c.env, p.fcmToken, "prayed", { by: u.name });
    return json({ ok: true });
  }

  if (method === "DELETE" && path === "/v1/me") {
    await deleteUser(c, uid);
    return json({ ok: true });
  }

  return json({ error: "not found" }, 404);
}

// ---------- public pages: privacy policy and web deletion (Google Play asks for both) ----------

async function handlePublicPages(c: Ctx, req: Request, path: string, b: Record<string, unknown>): Promise<Response | null> {
  if (req.method === "GET" && (path === "/privacy" || path === "")) {
    return html(privacyPage(supportEmail(c.env), PRIVACY_UPDATED));
  }
  if (path === "/delete") {
    const self = `${c.base}/delete`;
    if (req.method !== "POST") return html(deleteRequestPage(self, false));
    const email = String(b.email ?? "").trim().toLowerCase();
    if (isEmail(email)) {
      const now = Date.now();
      const found = await c.db.prepare("SELECT * FROM users WHERE email = ? LIMIT 5").bind(email).all<UserRow>();
      for (const u of found.results) {
        // One email an hour per account, so the form can't be used to flood someone's inbox.
        if (u.lastDeleteMailAt && now - u.lastDeleteMailAt < HOUR) continue;
        const token = randomToken();
        await c.db.batch([
          c.db.prepare("INSERT INTO links (token, uid, kind, exp) VALUES (?, ?, 'delete', ?)").bind(token, u.id, now + 24 * HOUR),
          c.db.prepare("UPDATE users SET lastDeleteMailAt = ? WHERE id = ?").bind(now, u.id),
        ]);
        await c.email(u.email, msg.deleteRequest({ personName: u.name, confirmUrl: `${c.base}/x/${token}` }));
      }
    }
    // Same answer either way, so the page doesn't reveal who has an account.
    return html(deleteRequestPage(self, true));
  }
  return null;
}

// ---------- pages opened from emails ----------

async function handleLinkPages(c: Ctx, req: Request, url: URL, b: Record<string, unknown>): Promise<Response | null> {
  const m = /^\/(k|r|ok|x)\/([\w-]+)$/.exec(url.pathname.replace(/\/+$/, ""));
  if (!m) return null;
  const [, kind, token] = m;
  const link = await c.db.prepare("SELECT * FROM links WHERE token = ?").bind(token).first<LinkRow>();
  const u = link ? await c.user(link.uid) : null;
  if (!link || !u || (link.exp && link.exp < Date.now())) return html(donePage("Link expired", "This link is no longer active."), 404);
  const action = String(b.a ?? "");
  const self = `${c.base}${url.pathname}`;
  const post = req.method === "POST";

  if (kind === "ok" && link.kind === "ok") {
    if (post) {
      await humanSignal(c, u, Date.now());
      return html(donePage("Thanks, you're checked in", "Your lantern is lit again. Your circle knows you're OK."));
    }
    return html(donePage("You good?", "").replace("</p>", `</p><form method="post" action="${msg.esc(self)}"><button class="btn go">I'm OK</button></form>`));
  }
  if (kind === "x" && link.kind === "delete") {
    if (post) {
      await deleteUser(c, u.id);
      return html(donePage("Account deleted", "Your Keeper account, your keepers and all check-ins are gone from our server. Go gently."));
    }
    return html(deleteConfirmPage(u.name, self));
  }
  if (!link.cid || link.kind !== "contact") return null;
  const k = await c.db.prepare("SELECT * FROM contacts WHERE id = ?").bind(link.cid).first<ContactRow>();
  if (!k) return null;

  if (kind === "k") {
    if (post) {
      const leaving = action === "decline" || action === "stop";
      await c.update("contacts", k.id, { status: leaving ? "declined" : "accepted" });
      return html(
        leaving
          ? donePage(action === "stop" ? "You've stepped back" : "No problem", `We won't contact you about ${u.name} again.`)
          : donePage("Thank you", `You're now one of ${u.name}'s keepers. We'll only email you if they go quiet.`),
      );
    }
    if (k.status === "declined") {
      return html(donePage("You're not on the list", `We won't contact you about ${u.name}. If they add you again, you'll get a new invitation.`));
    }
    if (k.status === "accepted" || url.searchParams.get("a") === "stop") return html(keeperStatusPage(u.name, self));
    return html(invitePage(u.name, self));
  }

  if (kind === "r") {
    const open = u.stage >= Stage.SoftAsk;
    const ctxLine = msg.contextLine(u.name, ctxOf(u, Date.now()), lastSeenText(u.lastHumanAt, u.tz));
    if (post && open) {
      if (action === "resolved") {
        await resolve(c, u, `${k.name} reached ${u.name}`, true);
        return html(donePage("Thank you", `We've let everyone know ${u.name} is OK.`));
      }
      console.log("keeper could not reach person", u.id);
      return html(respondPage(u.name, self, ctxLine, true, "unreachable"));
    }
    return html(respondPage(u.name, self, ctxLine, open, url.searchParams.get("a") ?? ""));
  }
  return null;
}

// ---------- the clock: every 5 minutes ----------

export async function runTick(env: Env, now: number): Promise<void> {
  const c = new Ctx(env, baseUrl(env, null));
  // Nobody can be past a stage before 75% of the shortest window (12 h).
  const quiet = await c.db.prepare("SELECT * FROM users WHERE lastHumanAt < ? LIMIT 500").bind(now - 9 * HOUR).all<UserRow>();
  for (const u of quiet.results) {
    const dec = decide(personState(u), now);
    if (!dec.fire.length) continue;
    await c.update("users", u.id, { stage: dec.next, incidentStartedAt: u.incidentStartedAt ?? now });
    for (const s of dec.fire) await fireStage(c, { ...u, stage: dec.next }, s, dec.quietMs, now);
  }
  // Brevo retires API keys after 90 days without use, and alerts can be rarer than that,
  // so touch the key once a day (the 12:00 UTC tick).
  const d = new Date(now);
  if (env.BREVO_API_KEY && d.getUTCHours() === 12 && d.getUTCMinutes() < 5) {
    const r = await fetch("https://api.brevo.com/v3/account", { headers: { "api-key": env.BREVO_API_KEY, Accept: "application/json" } });
    if (!r.ok) console.error(`Brevo key check failed: ${r.status}`);
  }
  // Quiet wake-ups for phones that have not reported in a while, so the app can look at the screen.
  if (!env.FCM_SERVICE_ACCOUNT) return;
  const stale = await c.db
    .prepare("SELECT id, fcmToken FROM users WHERE lastDeviceAt < ? AND fcmToken IS NOT NULL AND (lastPulseAt IS NULL OR lastPulseAt < ?) LIMIT 40")
    .bind(now - 2 * HOUR, now - 2 * HOUR)
    .all<UserRow>();
  for (const u of stale.results) {
    await push(env, u.fcmToken, "pulse");
    await c.update("users", u.id, { lastPulseAt: now });
  }
}

function baseUrl(env: Env, url: URL | null): string {
  return (env.PUBLIC_BASE_URL || (url ? url.origin : "http://localhost:8787")).replace(/\/$/, "");
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const c = new Ctx(env, baseUrl(env, url));
    const path = url.pathname.replace(/\/+$/, "");
    try {
      const b = await readBody(req);
      // Local testing only: run the clock on demand.
      if (env.DEBUG === "1" && ["localhost", "127.0.0.1"].includes(url.hostname)) {
        if (path === "/debug/tick") {
          await runTick(env, Date.now());
          return json({ ok: true });
        }
        if (path === "/debug/sql" && req.method === "POST") {
          const r = await env.DB.prepare(String(b.sql)).bind(...((b.params as unknown[]) ?? [])).all();
          return json(r.results);
        }
      }
      return (await handlePublicPages(c, req, path, b)) ?? (await handleLinkPages(c, req, url, b)) ?? (await handleApi(c, req, path, b));
    } catch (e) {
      console.error("api error", e instanceof Error ? e.stack : String(e));
      return json({ error: "server error" }, 500);
    }
  },

  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(runTick(env, Date.now()));
  },
} satisfies ExportedHandler<Env>;
