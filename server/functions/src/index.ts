import { initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore, Timestamp } from "firebase-admin/firestore";
import { logger } from "firebase-functions";
import { onRequest, Request } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";
import type { Response } from "express";
import { decide, HOUR, PersonState, phoneContext, Stage } from "./ladder";
import * as msg from "./messages";
import { deleteConfirmPage, deleteRequestPage, donePage, invitePage, keeperStatusPage, privacyPage, respondPage } from "./pages";
import { push, randomToken, safeEqual, sendEmail, sha256 } from "./services";

initializeApp();
const db = getFirestore();
const SECRETS = ["RESEND_API_KEY"];

// ---------- data shapes ----------

interface UserDoc {
  name: string;
  email: string;
  tz: string;
  windowHours: number;
  sleepStart: string | null;
  sleepEnd: string | null;
  awayUntil: number | null;
  faith: boolean;
  tokenHash: string;
  fcmToken: string | null;
  lastHumanAt: number;
  lastDeviceAt: number | null;
  battery: number | null;
  charging: boolean | null;
  lastPulseAt: number | null;
  lastHardDayAt: number | null;
  stage: Stage;
  incidentStartedAt: number | null;
  okLink: string; // token for the one-tap "I'm OK" link in emails
  lastDeleteMailAt?: number;
  createdAt: Timestamp;
}

interface ContactDoc {
  name: string;
  email: string;
  status: "invited" | "accepted" | "declined";
  link: string;
  createdAt: Timestamp;
}

const users = () => db.collection("users");
const contactsOf = (uid: string) => users().doc(uid).collection("contacts");
const links = () => db.collection("links"); // links/{token} -> { uid, cid?, kind, exp? }

interface LinkDoc {
  uid: string;
  cid?: string;
  kind: "ok" | "contact" | "delete";
  exp?: number;
}

const PRIVACY_UPDATED = "18 December 2026";

function baseUrl(): string {
  return (process.env.PUBLIC_BASE_URL ?? "http://localhost:5001/YOUR-PROJECT/us-central1/api").replace(/\/$/, "");
}

const stopUrl = (c: ContactDoc) => `${baseUrl()}/k/${c.link}?a=stop`;

function supportEmail(): string {
  const from = process.env.SUPPORT_EMAIL ?? process.env.MAIL_FROM ?? "";
  return /<([^>]+)>/.exec(from)?.[1] ?? from;
}

function lastSeenText(ms: number, tz: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", hour: "numeric", minute: "2-digit" }).format(new Date(ms));
}

function personState(u: UserDoc): PersonState {
  return {
    windowHours: u.windowHours,
    tz: u.tz,
    sleep: u.sleepStart && u.sleepEnd ? { start: u.sleepStart, end: u.sleepEnd } : null,
    awayUntil: u.awayUntil,
    lastHumanAt: u.lastHumanAt,
    stage: u.stage,
  };
}

async function keepers(uid: string): Promise<{ id: string; c: ContactDoc }[]> {
  const snap = await contactsOf(uid).where("status", "in", ["invited", "accepted"]).get();
  return snap.docs.map((d) => ({ id: d.id, c: d.data() as ContactDoc }));
}

// ---------- ladder actions ----------

async function fireStage(uid: string, u: UserDoc, stage: Stage, quietMs: number, now: number, lead?: string) {
  if (stage === Stage.Nudge) {
    await push(u.fcmToken, "nudge", { hours: String(Math.round(quietMs / HOUR)) });
  } else if (stage === Stage.LoudCheck) {
    await push(u.fcmToken, "loud", { hours: String(Math.round(quietMs / HOUR)) });
    await sendEmail(u.email, msg.personCheck({ personName: u.name, okUrl: `${baseUrl()}/ok/${u.okLink}`, faith: u.faith }));
  } else if (stage === Stage.SoftAsk || stage === Stage.Urgent) {
    const ks = await keepers(uid);
    const ctx = phoneContext(u.lastDeviceAt, u.battery, u.charging, now);
    for (const { c } of ks) {
      await sendEmail(
        c.email,
        msg.keeperAsk({
          personName: u.name,
          keeperName: c.name,
          quietMs,
          ctx,
          lastSeenText: lastSeenText(u.lastHumanAt, u.tz),
          respondUrl: `${baseUrl()}/r/${c.link}`,
          urgent: stage === Stage.Urgent,
          otherKeepers: ks.filter((k) => k.c.link !== c.link).map((k) => k.c.name),
          faith: u.faith,
          lead,
          stopUrl: stopUrl(c),
        }),
      );
    }
  }
}

/** Ends an incident. Keepers who were asked get an all-clear. */
async function resolve(uid: string, u: UserDoc, by: string, byKeeper: boolean) {
  if (u.stage >= Stage.SoftAsk) {
    for (const { c } of await keepers(uid)) {
      await sendEmail(c.email, msg.allClear({ personName: u.name, keeperName: c.name, by, faith: u.faith, stopUrl: stopUrl(c) }));
    }
  }
  if (byKeeper) await push(u.fcmToken, "resolved", { by });
  await users().doc(uid).update({ stage: Stage.None, incidentStartedAt: null });
}

async function humanSignal(uid: string, u: UserDoc, at: number) {
  if (at <= u.lastHumanAt) return;
  await users().doc(uid).update({ lastHumanAt: at });
  if (u.stage > Stage.None) await resolve(uid, u, `${u.name} checked in`, false);
}

/** Removes a person, their keepers, and every link that points at them. */
async function deleteUser(uid: string, u: UserDoc) {
  const cs = await contactsOf(uid).get();
  const pending = await links().where("uid", "==", uid).get();
  const batch = db.batch();
  cs.docs.forEach((d) => {
    batch.delete(links().doc(d.get("link")));
    batch.delete(d.ref);
  });
  pending.docs.forEach((d) => batch.delete(d.ref));
  batch.delete(links().doc(u.okLink));
  batch.delete(users().doc(uid));
  await batch.commit();
}

// ---------- auth ----------

async function authed(req: Request): Promise<{ uid: string; u: UserDoc } | null> {
  const m = /^Bearer ([^.]+)\.(.+)$/.exec(req.get("authorization") ?? "");
  if (!m) return null;
  const snap = await users().doc(m[1]).get();
  if (!snap.exists) return null;
  const u = snap.data() as UserDoc;
  return safeEqual(u.tokenHash, sha256(m[2])) ? { uid: m[1], u } : null;
}

// ---------- HTTP API ----------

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

async function addContact(uid: string, u: UserDoc, name: string, email: string) {
  const link = randomToken();
  const ref = contactsOf(uid).doc();
  await ref.set({ name: name.trim(), email: email.toLowerCase(), status: "invited", link, createdAt: Timestamp.now() } as ContactDoc);
  await links().doc(link).set({ uid, cid: ref.id, kind: "contact" });
  await sendEmail(email, msg.invite({ personName: u.name, keeperName: name.trim(), acceptUrl: `${baseUrl()}/k/${link}`, faith: u.faith }));
  return ref.id;
}

async function handleApi(req: Request, res: Response): Promise<void> {
  const path = req.path.replace(/\/+$/, "");
  // Android's HttpURLConnection cannot send PATCH, so the app sends POST + X-HTTP-Method-Override.
  const method = (req.get("x-http-method-override") ?? req.method).toUpperCase();
  const now = Date.now();
  const b = (req.body ?? {}) as Record<string, unknown>;

  // Registration: no password. The device keeps a random secret.
  if (method === "POST" && path === "/v1/register") {
    if (!isName(b.name) || !isEmail(b.email) || !isTz(b.tz)) {
      res.status(400).json({ error: "name, email and tz are required" });
      return;
    }
    const token = randomToken(32);
    const ref = users().doc();
    const u: UserDoc = {
      name: b.name.trim(),
      email: b.email.toLowerCase(),
      tz: b.tz,
      windowHours: [12, 24, 48].includes(Number(b.windowHours)) ? Number(b.windowHours) : 24,
      sleepStart: isHHMM(b.sleepStart) ? b.sleepStart : "23:00",
      sleepEnd: isHHMM(b.sleepEnd) ? b.sleepEnd : "07:00",
      awayUntil: null,
      faith: b.faith !== false,
      tokenHash: sha256(token),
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
      createdAt: Timestamp.now(),
    };
    await ref.set(u);
    await links().doc(u.okLink).set({ uid: ref.id, kind: "ok" });
    const contacts = Array.isArray(b.contacts) ? b.contacts.slice(0, 5) : [];
    for (const c of contacts as Record<string, unknown>[]) {
      if (isName(c.name) && isEmail(c.email)) await addContact(ref.id, u, c.name, c.email);
    }
    res.json({ uid: ref.id, token });
    return;
  }

  const a = await authed(req);
  if (!a) {
    res.status(401).json({ error: "unauthorized" });
    return;
  }
  const { uid, u } = a;

  if (method === "POST" && path === "/v1/heartbeat") {
    const update: Record<string, unknown> = { lastDeviceAt: now };
    if (typeof b.battery === "number") update.battery = Math.max(0, Math.min(100, Math.round(b.battery)));
    if (typeof b.charging === "boolean") update.charging = b.charging;
    if (typeof b.fcmToken === "string") update.fcmToken = b.fcmToken;
    await users().doc(uid).update(update);
    const human = Number(b.lastHumanAt);
    if (Number.isFinite(human)) await humanSignal(uid, u, Math.min(human, now));
    res.json({ ok: true, stage: u.stage });
    return;
  }

  if (method === "POST" && path === "/v1/checkin") {
    const kind = String(b.kind ?? "ok");
    if (kind === "help") {
      await users().doc(uid).update({ lastHumanAt: now, stage: Stage.Urgent, incidentStartedAt: now });
      await fireStage(uid, u, Stage.Urgent, 0, now, `${u.name} pressed "Need help" in Keeper. Please call them now.`);
    } else {
      await humanSignal(uid, u, now);
      if (kind === "hard" && (!u.lastHardDayAt || now - u.lastHardDayAt > 20 * HOUR)) {
        await users().doc(uid).update({ lastHardDayAt: now });
        for (const { c } of await keepers(uid)) await sendEmail(c.email, msg.hardDay({ personName: u.name, keeperName: c.name, faith: u.faith, stopUrl: stopUrl(c) }));
      }
    }
    res.json({ ok: true });
    return;
  }

  if (method === "GET" && path === "/v1/me") {
    const cs = await contactsOf(uid).get();
    // People who chose this user as a keeper (matched by email, accepted only).
    const watching = await db.collectionGroup("contacts").where("email", "==", u.email).get();
    const watched = [];
    for (const d of watching.docs) {
      const c = d.data() as ContactDoc;
      if (c.status !== "accepted") continue;
      const personRef = d.ref.parent.parent!;
      const p = (await personRef.get()).data() as UserDoc | undefined;
      if (!p) continue;
      watched.push({ uid: personRef.id, name: p.name, lastHumanAt: p.lastHumanAt, windowHours: p.windowHours, stage: p.stage });
    }
    res.json({
      name: u.name,
      email: u.email,
      windowHours: u.windowHours,
      sleepStart: u.sleepStart,
      sleepEnd: u.sleepEnd,
      awayUntil: u.awayUntil,
      faith: u.faith,
      lastHumanAt: u.lastHumanAt,
      lastDeviceAt: u.lastDeviceAt,
      stage: u.stage,
      contacts: cs.docs.map((d) => ({ id: d.id, name: d.get("name"), email: d.get("email"), status: d.get("status") })),
      watching: watched,
    });
    return;
  }

  if (method === "PATCH" && path === "/v1/settings") {
    const update: Record<string, unknown> = {};
    if ([12, 24, 48].includes(Number(b.windowHours))) update.windowHours = Number(b.windowHours);
    if (isHHMM(b.sleepStart) && isHHMM(b.sleepEnd)) Object.assign(update, { sleepStart: b.sleepStart, sleepEnd: b.sleepEnd });
    if (b.sleepStart === null) Object.assign(update, { sleepStart: null, sleepEnd: null });
    if (isTz(b.tz)) update.tz = b.tz;
    if (b.awayUntil === null || (typeof b.awayUntil === "number" && b.awayUntil > now)) update.awayUntil = b.awayUntil;
    if (typeof b.faith === "boolean") update.faith = b.faith;
    if (typeof b.fcmToken === "string") update.fcmToken = b.fcmToken;
    if (isName(b.name)) update.name = b.name.trim();
    await users().doc(uid).update(update);
    res.json({ ok: true });
    return;
  }

  if (method === "POST" && path === "/v1/contacts") {
    if (!isName(b.name) || !isEmail(b.email)) {
      res.status(400).json({ error: "name and email are required" });
      return;
    }
    if ((await contactsOf(uid).count().get()).data().count >= 5) {
      res.status(400).json({ error: "up to 5 keepers" });
      return;
    }
    res.json({ id: await addContact(uid, u, b.name, b.email) });
    return;
  }

  const del = /^\/v1\/contacts\/([\w-]+)$/.exec(path);
  if (method === "DELETE" && del) {
    const ref = contactsOf(uid).doc(del[1]);
    const c = (await ref.get()).data() as ContactDoc | undefined;
    if (c) await links().doc(c.link).delete();
    await ref.delete();
    res.json({ ok: true });
    return;
  }

  if (method === "POST" && path === "/v1/pray") {
    const target = typeof b.personUid === "string" ? b.personUid : "";
    const rel = await contactsOf(target).where("email", "==", u.email).where("status", "==", "accepted").limit(1).get();
    if (rel.empty) {
      res.status(403).json({ error: "you are not their keeper" });
      return;
    }
    const p = (await users().doc(target).get()).data() as UserDoc;
    await push(p.fcmToken, "prayed", { by: u.name });
    res.json({ ok: true });
    return;
  }

  if (method === "DELETE" && path === "/v1/me") {
    await deleteUser(uid, u);
    res.json({ ok: true });
    return;
  }

  res.status(404).json({ error: "not found" });
}

// ---------- pages opened from emails ----------

/** Public pages that Google Play asks for: the privacy policy and a web way to delete an account. */
async function handlePublicPages(req: Request, res: Response): Promise<boolean> {
  const path = req.path.replace(/\/+$/, "");
  if (req.method === "GET" && path === "/privacy") {
    res.send(privacyPage(supportEmail(), PRIVACY_UPDATED));
    return true;
  }
  if (path === "/delete") {
    const self = `${baseUrl()}/delete`;
    if (req.method !== "POST") {
      res.send(deleteRequestPage(self, false));
      return true;
    }
    const email = String((req.body as Record<string, unknown> | undefined)?.email ?? "").trim().toLowerCase();
    if (isEmail(email)) {
      const now = Date.now();
      const found = await users().where("email", "==", email).limit(5).get();
      for (const d of found.docs) {
        const u = d.data() as UserDoc;
        // One email an hour per account, so the form can't be used to flood someone's inbox.
        if (u.lastDeleteMailAt && now - u.lastDeleteMailAt < HOUR) continue;
        const token = randomToken();
        await links().doc(token).set({ uid: d.id, kind: "delete", exp: now + 24 * HOUR } as LinkDoc);
        await d.ref.update({ lastDeleteMailAt: now });
        await sendEmail(u.email, msg.deleteRequest({ personName: u.name, confirmUrl: `${baseUrl()}/x/${token}` }));
      }
    }
    // Same answer either way, so the page doesn't reveal who has an account.
    res.send(deleteRequestPage(self, true));
    return true;
  }
  return false;
}

async function handlePages(req: Request, res: Response): Promise<boolean> {
  if (await handlePublicPages(req, res)) return true;
  const m = /^\/(k|r|ok|x)\/([\w-]+)$/.exec(req.path);
  if (!m) return false;
  const [, kind, token] = m;
  const link = (await links().doc(token).get()).data() as LinkDoc | undefined;
  const userSnap = link ? await users().doc(link.uid).get() : null;
  if (!link || !userSnap?.exists || (link.exp && link.exp < Date.now())) {
    res.status(404).send(donePage("Link expired", "This link is no longer active."));
    return true;
  }
  const u = userSnap.data() as UserDoc;
  const action = String((req.body as Record<string, unknown> | undefined)?.a ?? "");
  const self = `${baseUrl()}${req.path}`;

  if (kind === "ok" && link.kind === "ok") {
    if (req.method === "POST") {
      await humanSignal(link.uid, u, Date.now());
      res.send(donePage("Thanks, you're checked in", "Your lantern is lit again. Your circle knows you're OK."));
    } else {
      res.send(donePage("You good?", "").replace("</p>", `</p><form method="post" action="${msg.esc(self)}"><button class="btn go">I'm OK</button></form>`));
    }
    return true;
  }
  if (kind === "x" && link.kind === "delete") {
    if (req.method === "POST") {
      await deleteUser(link.uid, u);
      res.send(donePage("Account deleted", "Your Keeper account, your keepers and all check-ins are gone from our server. Go gently."));
    } else {
      res.send(deleteConfirmPage(u.name, self));
    }
    return true;
  }
  if (!link.cid) return false;
  const cref = contactsOf(link.uid).doc(link.cid);
  const c = (await cref.get()).data() as ContactDoc | undefined;
  if (!c) return false;

  if (kind === "k") {
    if (req.method === "POST") {
      const leaving = action === "decline" || action === "stop";
      await cref.update({ status: leaving ? "declined" : "accepted" });
      res.send(
        leaving
          ? donePage(action === "stop" ? "You've stepped back" : "No problem", `We won't contact you about ${u.name} again.`)
          : donePage("Thank you", `You're now one of ${u.name}'s keepers. We'll only email you if they go quiet.`),
      );
    } else if (c.status === "declined") {
      res.send(donePage("You're not on the list", `We won't contact you about ${u.name}. If they add you again, you'll get a new invitation.`));
    } else if (c.status === "accepted" || req.query.a === "stop") {
      res.send(keeperStatusPage(u.name, self));
    } else {
      res.send(invitePage(u.name, self));
    }
    return true;
  }

  if (kind === "r") {
    const open = u.stage >= Stage.SoftAsk;
    if (req.method === "POST" && open) {
      if (action === "resolved") {
        await resolve(link.uid, u, `${c.name} reached ${u.name}`, true);
        res.send(donePage("Thank you", `We've let everyone know ${u.name} is OK.`));
      } else {
        logger.info("keeper could not reach person", { uid: link.uid });
        res.send(respondPage(u.name, self, msg.contextLine(u.name, phoneContext(u.lastDeviceAt, u.battery, u.charging, Date.now()), lastSeenText(u.lastHumanAt, u.tz)), true, "unreachable"));
      }
    } else {
      const ctx = msg.contextLine(u.name, phoneContext(u.lastDeviceAt, u.battery, u.charging, Date.now()), lastSeenText(u.lastHumanAt, u.tz));
      res.send(respondPage(u.name, self, ctx, open, String(req.query.a ?? "")));
    }
    return true;
  }
  return false;
}

export const api = onRequest({ secrets: SECRETS, cors: false }, async (req, res) => {
  try {
    // Local emulator only: run the clock on demand for tests.
    if (process.env.FUNCTIONS_EMULATOR === "true" && req.path === "/debug/tick") {
      await runTick(Date.now());
      res.json({ ok: true });
      return;
    }
    if (await handlePages(req, res)) return;
    await handleApi(req, res);
  } catch (e) {
    logger.error("api error", e);
    res.status(500).json({ error: "server error" });
  }
});

// ---------- the clock: every 5 minutes ----------

export const tick = onSchedule({ schedule: "every 5 minutes", secrets: SECRETS, timeoutSeconds: 240 }, () => runTick(Date.now()));

async function runTick(now: number): Promise<void> {
  // Nobody can be past a stage before 75% of the shortest window (12 h).
  const quiet = await users().where("lastHumanAt", "<", now - 9 * HOUR).limit(500).get();
  for (const d of quiet.docs) {
    const u = d.data() as UserDoc;
    const dec = decide(personState(u), now);
    if (!dec.fire.length) continue;
    await d.ref.update({ stage: dec.next, incidentStartedAt: u.incidentStartedAt ?? now });
    for (const s of dec.fire) await fireStage(d.id, { ...u, stage: dec.next }, s, dec.quietMs, now);
  }
  // Quiet wake-ups for phones that have not reported in a while, so the app can look at the screen.
  const stale = await users().where("lastDeviceAt", "<", now - 2 * HOUR).limit(500).get();
  for (const d of stale.docs) {
    const u = d.data() as UserDoc;
    if (u.lastPulseAt && now - u.lastPulseAt < 2 * HOUR) continue;
    await push(u.fcmToken, "pulse");
    await d.ref.update({ lastPulseAt: now, pulses: FieldValue.increment(1) });
  }
}
