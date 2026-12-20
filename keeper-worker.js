var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/ladder.ts
var HOUR = 60 * 60 * 1e3;
var MINUTE = 60 * 1e3;
function stageThresholds(windowHours) {
  const w = windowHours * HOUR;
  return {
    [1 /* Nudge */]: Math.round(w * 0.75),
    [2 /* LoudCheck */]: w,
    [3 /* SoftAsk */]: w + 1 * HOUR,
    [4 /* Urgent */]: w + 3 * HOUR
  };
}
__name(stageThresholds, "stageThresholds");
function minutesOfDay(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}
__name(minutesOfDay, "minutesOfDay");
var formatterCache = /* @__PURE__ */ new Map();
function localMinuteOfDay(epochMs, tz) {
  let f = formatterCache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    formatterCache.set(tz, f);
  }
  const parts = f.formatToParts(new Date(epochMs));
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return h * 60 + m;
}
__name(localMinuteOfDay, "localMinuteOfDay");
function isAsleep(epochMs, tz, sleep) {
  if (!sleep) return false;
  const now = localMinuteOfDay(epochMs, tz);
  const s = minutesOfDay(sleep.start);
  const e = minutesOfDay(sleep.end);
  return s <= e ? now >= s && now < e : now >= s || now < e;
}
__name(isAsleep, "isAsleep");
function awakeQuietMs(lastHumanAt, now, tz, sleep) {
  if (now <= lastHumanAt) return 0;
  if (!sleep) return now - lastHumanAt;
  const step = 5 * MINUTE;
  let awake = 0;
  for (let t = lastHumanAt; t < now; t += step) {
    const slice = Math.min(step, now - t);
    if (!isAsleep(t, tz, sleep)) awake += slice;
  }
  return awake;
}
__name(awakeQuietMs, "awakeQuietMs");
function decide(p, now) {
  const quietMs = awakeQuietMs(p.lastHumanAt, now, p.tz, p.sleep);
  if (p.awayUntil && p.awayUntil > now) return { quietMs, next: p.stage, fire: [] };
  const t = stageThresholds(p.windowHours);
  let next = 0 /* None */;
  for (const s of [1 /* Nudge */, 2 /* LoudCheck */, 3 /* SoftAsk */, 4 /* Urgent */]) {
    if (quietMs >= t[s]) next = s;
  }
  if (next === 3 /* SoftAsk */ && p.stage < 3 /* SoftAsk */ && isAsleep(now, p.tz, p.sleep)) next = 2 /* LoudCheck */;
  const fire = [];
  for (let s = p.stage + 1; s <= next; s++) fire.push(s);
  return { quietMs, next: Math.max(next, p.stage), fire };
}
__name(decide, "decide");
function phoneContext(lastDeviceAt, battery, charging, now) {
  if (lastDeviceAt == null) return "unknown";
  const online = now - lastDeviceAt < 3 * HOUR;
  if (online) return "untouched-online";
  if (battery != null && battery <= 10 && !charging) return "battery-died";
  return "phone-off";
}
__name(phoneContext, "phoneContext");

// src/messages.ts
function esc(s) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "'" })[c]);
}
__name(esc, "esc");
var FOOTER_VERSE = "\u201CBear one another\u2019s burdens.\u201D Galatians 6:2 (WEB)";
var NOT_EMERGENCY = "Brother's Keeper is not an emergency service. If you think someone is in danger, call 911 or ask local police for a wellness check.";
function layout(title, bodyHtml, faith, stop) {
  const stopLine = stop ? `<br><a href="${esc(stop.url)}" style="color:#5B6475">Stop being ${esc(stop.personName)}'s keeper</a>` : "";
  return `<!doctype html><html><body style="margin:0;background:#FBF7F0;font-family:Inter,Arial,sans-serif;color:#1D2433">
<div style="max-width:520px;margin:0 auto;padding:24px 20px">
<div style="font-weight:700;font-size:16px;margin-bottom:16px">Brother's Keeper</div>
<h1 style="font-size:24px;line-height:1.2;margin:0 0 12px">${esc(title)}</h1>
${bodyHtml}
<p style="font-size:12px;color:#5B6475;border-top:1px solid #E6DED0;padding-top:12px;margin-top:24px">
${faith ? esc(FOOTER_VERSE) + "<br>" : ""}${esc(NOT_EMERGENCY)}${stopLine}</p>
</div></body></html>`;
}
__name(layout, "layout");
function stopText(stopUrl, personName) {
  return `

Stop being ${personName}'s keeper: ${stopUrl}`;
}
__name(stopText, "stopText");
function button(href, label, color = "#1D2433") {
  return `<a href="${esc(href)}" style="display:block;text-align:center;background:${color};color:#fff;text-decoration:none;font-weight:600;padding:14px;border-radius:26px;margin:10px 0">${esc(label)}</a>`;
}
__name(button, "button");
function hoursText(ms) {
  const h = Math.max(1, Math.round(ms / 36e5));
  return h === 1 ? "1 hour" : `${h} hours`;
}
__name(hoursText, "hoursText");
function contextLine(name, ctx, lastSeenText2) {
  switch (ctx) {
    case "untouched-online":
      return `${name}'s phone is on, but nobody has used it since ${lastSeenText2}, and ${name} hasn't answered our check-ins.`;
    case "battery-died":
      return `${name}'s phone went offline with almost no battery, so this may just be a flat battery. Last used ${lastSeenText2}.`;
    case "phone-off":
      return `${name}'s phone went offline with battery left: it may be off, broken or out of signal. Last used ${lastSeenText2}.`;
    default:
      return `${name} was last active ${lastSeenText2}.`;
  }
}
__name(contextLine, "contextLine");
function keeperAsk(opts) {
  const p = opts.personName;
  const subject = opts.urgent ? `Please check on ${p} now` : `Can you check on ${p}?`;
  const lead = opts.lead ?? (opts.urgent ? `${p} still hasn't answered after ${hoursText(opts.quietMs)} of quiet. Please try to reach them now.` : `${p} has been quiet for ${hoursText(opts.quietMs)}. Could you call or text them? It's probably nothing, but you're the person they picked.`);
  const others = opts.otherKeepers.length ? `${opts.otherKeepers.join(" and ")} got this message too; whoever reaches ${p} first closes it for everyone.` : "";
  const ctx = contextLine(p, opts.ctx, opts.lastSeenText);
  const html2 = layout(
    subject,
    `<p style="font-size:15px;line-height:1.5">Hi ${esc(opts.keeperName)},</p>
<p style="font-size:15px;line-height:1.5">${esc(lead)}</p>
<p style="font-size:14px;line-height:1.5;background:#0B1020;color:#F6F1E7;border-radius:14px;padding:14px">${esc(ctx)}</p>
${button(opts.respondUrl, `I reached ${p}, all good`, "#2F7D55")}
${button(opts.respondUrl + "?a=unreachable", "I couldn't reach them")}
<p style="font-size:13px;color:#5B6475">${esc(others)}</p>`,
    opts.faith,
    { url: opts.stopUrl, personName: p }
  );
  const text = `${lead}

${ctx}

I reached them: ${opts.respondUrl}
I couldn't reach them: ${opts.respondUrl}?a=unreachable

${others}

${NOT_EMERGENCY}${stopText(opts.stopUrl, p)}`;
  return { subject, text, html: html2 };
}
__name(keeperAsk, "keeperAsk");
function allClear(opts) {
  const subject = `${opts.personName} is OK`;
  const line = `${opts.by}. Thank you for looking out for them.`;
  return {
    subject,
    text: `Hi ${opts.keeperName},

${line}${stopText(opts.stopUrl, opts.personName)}`,
    html: layout(
      subject,
      `<p style="font-size:15px;line-height:1.5">Hi ${esc(opts.keeperName)},</p><p style="font-size:15px;line-height:1.5">${esc(line)}</p>`,
      opts.faith,
      { url: opts.stopUrl, personName: opts.personName }
    )
  };
}
__name(allClear, "allClear");
function hardDay(opts) {
  const subject = `${opts.personName} is having a hard day`;
  const line = `${opts.personName} checked in as OK, but said it's a hard day. A call, a message or a prayer would mean a lot. No emergency.`;
  return {
    subject,
    text: `Hi ${opts.keeperName},

${line}${stopText(opts.stopUrl, opts.personName)}`,
    html: layout(
      subject,
      `<p style="font-size:15px;line-height:1.5">Hi ${esc(opts.keeperName)},</p><p style="font-size:15px;line-height:1.5">${esc(line)}</p>`,
      opts.faith,
      { url: opts.stopUrl, personName: opts.personName }
    )
  };
}
__name(hardDay, "hardDay");
function invite(opts) {
  const p = opts.personName;
  const subject = `${p} asked you to be their keeper`;
  const body = `${p} lives on their own and chose you as someone to check on them if they ever go quiet. If their phone shows no use for a long time, we'll ask you to call or text them. You'll never see what they do on their phone.`;
  return {
    subject,
    text: `Hi ${opts.keeperName},

${body}

Say yes: ${opts.acceptUrl}`,
    html: layout(
      subject,
      `<p style="font-size:15px;line-height:1.5">Hi ${esc(opts.keeperName)},</p><p style="font-size:15px;line-height:1.5">${esc(body)}</p>${button(opts.acceptUrl, "Yes, I'll look out for " + p, "#C47A12")}`,
      opts.faith
    )
  };
}
__name(invite, "invite");
function personCheck(opts) {
  const subject = `You good, ${opts.personName}?`;
  const line = "We haven't seen you use your phone in a while. One tap lets your circle know you're OK.";
  return {
    subject,
    text: `${line}

I'm OK: ${opts.okUrl}`,
    html: layout(subject, `<p style="font-size:15px;line-height:1.5">${esc(line)}</p>${button(opts.okUrl, "I'm OK", "#C47A12")}`, opts.faith)
  };
}
__name(personCheck, "personCheck");
function deleteRequest(opts) {
  const subject = "Confirm deleting your Brother's Keeper account";
  const line = `Someone asked to delete the Brother's Keeper account for ${opts.personName}. If it was you, open the link below within 24 hours to delete your account, your keepers and all check-ins. If it wasn't you, ignore this email and nothing changes.`;
  return {
    subject,
    text: `${line}

Delete my account: ${opts.confirmUrl}`,
    html: layout(subject, `<p style="font-size:15px;line-height:1.5">${esc(line)}</p>${button(opts.confirmUrl, "Delete my account", "#B4533F")}`, false)
  };
}
__name(deleteRequest, "deleteRequest");

// src/pages.ts
function page(title, body) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<style>
body{margin:0;background:#FBF7F0;color:#1D2433;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
main{max-width:480px;margin:0 auto;padding:28px 20px}
h1{font-size:26px;line-height:1.2;margin:8px 0 12px}
p{font-size:16px;line-height:1.5}
.btn{display:block;width:100%;box-sizing:border-box;text-align:center;border:0;border-radius:26px;padding:15px;font-size:16px;font-weight:600;margin:10px 0;cursor:pointer;text-decoration:none}
.go{background:#2F7D55;color:#fff}.dark{background:#1D2433;color:#fff}.quiet{background:transparent;color:#8A5A12}
small{color:#5B6475;font-size:13px;line-height:1.5;display:block;margin-top:24px}
</style></head><body><main><div style="font-weight:700">Brother's Keeper</div>${body}
<small>Brother's Keeper is not an emergency service. If you think someone is in danger, call 911 or ask local police for a wellness check.</small></main></body></html>`;
}
__name(page, "page");
function invitePage(personName, postUrl) {
  return page(
    `Be ${personName}'s keeper`,
    `<h1>Will you look out for ${esc(personName)}?</h1>
<p>If ${esc(personName)}'s phone shows no use for a long time and they don't answer our check-ins, we'll email you and ask you to call or text them. You'll only ever see whether they're OK, never what they do.</p>
<form method="post" action="${esc(postUrl)}"><button class="btn go" name="a" value="accept">Yes, I'll look out for ${esc(personName)}</button>
<button class="btn quiet" name="a" value="decline">No thanks</button></form>`
  );
}
__name(invitePage, "invitePage");
function respondPage(personName, postUrl, contextLine2, open, preset) {
  if (!open) {
    return page("All settled", `<h1>${esc(personName)} is OK</h1><p>Someone already reached them, or they checked in. Thank you for caring.</p>`);
  }
  const unreachable = preset === "unreachable";
  return page(
    `Check on ${personName}`,
    `<h1>${unreachable ? `Couldn't reach ${esc(personName)}?` : `Could you check on ${esc(personName)}?`}</h1>
<p>${esc(contextLine2)}</p>
<form method="post" action="${esc(postUrl)}">
<button class="btn go" name="a" value="resolved">I reached ${esc(personName)}, all good</button>
<button class="btn ${unreachable ? "dark" : "quiet"}" name="a" value="unreachable">I couldn't reach them</button></form>
${unreachable ? `<p>If you're worried, try another way to reach them, or ask someone nearby to knock on their door. If you think they may be in danger, call 911.</p>` : ""}`
  );
}
__name(respondPage, "respondPage");
function donePage(title, line) {
  return page(title, `<h1>${esc(title)}</h1><p>${esc(line)}</p>`);
}
__name(donePage, "donePage");
function keeperStatusPage(personName, postUrl) {
  return page(
    `${personName}'s keeper`,
    `<h1>You're one of ${esc(personName)}'s keepers</h1>
<p>We only email you if ${esc(personName)} goes quiet for a long time, or tells us it's a hard day. If you'd rather not be asked any more, you can stop here. We'll tell ${esc(personName)} in the app that you stepped back, so they can choose someone else.</p>
<form method="post" action="${esc(postUrl)}"><button class="btn dark" name="a" value="stop">Stop being ${esc(personName)}'s keeper</button></form>`
  );
}
__name(keeperStatusPage, "keeperStatusPage");
function deleteRequestPage(postUrl, sent) {
  if (sent) {
    return page(
      "Check your email",
      `<h1>Check your email</h1><p>If that address has a Brother's Keeper account, we've sent it a link to confirm the deletion. The link works for 24 hours.</p>`
    );
  }
  return page(
    "Delete your Brother's Keeper account",
    `<h1>Delete your Brother's Keeper account</h1>
<p>The quickest way is in the app: Settings, then "Delete my account and data". If you no longer have the app, enter the email you signed up with and we'll send you a link to confirm.</p>
<p>Deleting removes your name, email, settings, your keepers' names and emails, and all check-in times from our server straight away. Nothing is kept.</p>
<form method="post" action="${esc(postUrl)}">
<input name="email" type="email" required autocomplete="email" placeholder="you@example.com" style="width:100%;box-sizing:border-box;padding:14px;border:1px solid #D9CFBE;border-radius:14px;font-size:16px;margin:8px 0">
<button class="btn dark">Email me a confirmation link</button></form>`
  );
}
__name(deleteRequestPage, "deleteRequestPage");
function deleteConfirmPage(personName, postUrl) {
  return page(
    "Delete your Brother's Keeper account",
    `<h1>Delete ${esc(personName)}'s account?</h1>
<p>Your account, your keepers and all check-ins are deleted from our server. This can't be undone. Your keepers will stop getting emails about you.</p>
<form method="post" action="${esc(postUrl)}"><button class="btn" style="background:#B4533F;color:#fff" name="a" value="delete">Delete everything</button></form>`
  );
}
__name(deleteConfirmPage, "deleteConfirmPage");
function privacyPage(contactEmail, updated) {
  const li = /* @__PURE__ */ __name((s) => `<li style="margin:6px 0;line-height:1.5">${s}</li>`, "li");
  return page(
    "Brother's Keeper privacy policy",
    `<h1>Privacy policy</h1>
<p><em>Last updated ${esc(updated)}</em></p>
<p>Brother's Keeper helps people who live alone stay looked after. If your phone goes unused for a long time and you don't answer our check-ins, we email the people you chose (your keepers). We collect as little as we can to do that.</p>
<h2 style="font-size:19px">What we collect</h2>
<ul style="padding-left:20px">
${li('<b>You:</b> your name, your email, your time zone, your sleep hours, any "away" dates and whether Scripture is turned on.')}
${li("<b>Your keepers:</b> the names and emails you enter, and whether they said yes.")}
${li(`<b>Check-ins:</b> the time your phone was last unlocked or you tapped "I'm OK", the time your phone last reached our server, its battery level and whether it was charging, and any "Hard day" or "Need help" taps.`)}
${li("<b>A push token</b> from Google so our server can wake the app.")}
</ul>
<h2 style="font-size:19px">What we never collect</h2>
<p>Your location, contacts, messages, photos, which apps you use or what you do on your phone. Brother's Keeper asks for no special permissions.</p>
<h2 style="font-size:19px">How we use it</h2>
<p>Only to run the check-in: to notice when you've gone quiet, ask you first, email your keepers in stages and tell them when you're OK. Your keepers only ever see that you're OK or how long you've been quiet. We don't sell your data, show ads, or share it with anyone except the services below, which process it for us.</p>
<ul style="padding-left:20px">
${li("Cloudflare (Workers and D1) runs our server and stores your data.")}
${li("Brevo sends our emails.")}
${li("Google Firebase Cloud Messaging delivers the quiet wake-ups and notifications to your phone.")}
</ul>
<h2 style="font-size:19px">Keeping and deleting</h2>
<p>We keep your data while you have an account. Delete it any time in the app (Settings, then "Delete my account and data") or on our <a href="delete">account deletion page</a>. Deletion is immediate and complete. If you're someone's keeper, every email has a link to stop.</p>
<h2 style="font-size:19px">Children</h2>
<p>Brother's Keeper is not meant for children under 13.</p>
<h2 style="font-size:19px">Contact</h2>
<p>Questions: <a href="mailto:${esc(contactEmail)}">${esc(contactEmail)}</a></p>`
  );
}
__name(privacyPage, "privacyPage");

// src/services.ts
function b64url(bytes) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
__name(b64url, "b64url");
function randomToken(bytes = 24) {
  return b64url(crypto.getRandomValues(new Uint8Array(bytes)));
}
__name(randomToken, "randomToken");
async function sha256(s) {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  return [...d].map((b) => b.toString(16).padStart(2, "0")).join("");
}
__name(sha256, "sha256");
function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
__name(safeEqual, "safeEqual");
function parseFrom(from) {
  const m = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(from);
  return m ? { name: m[1] || "Keeper", email: m[2] } : { name: "Keeper", email: from.trim() };
}
__name(parseFrom, "parseFrom");
async function sendEmail(env, to, email) {
  const from = env.MAIL_FROM ?? "Keeper <onboarding@resend.dev>";
  if (env.RESEND_API_KEY) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [to], subject: email.subject, html: email.html, text: email.text })
    });
    if (!res.ok) console.error(`Resend ${res.status}: ${await res.text()}`);
    return;
  }
  if (env.BREVO_API_KEY) {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": env.BREVO_API_KEY, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ sender: parseFrom(from), to: [{ email: to }], subject: email.subject, htmlContent: email.html, textContent: email.text })
    });
    if (!res.ok) console.error(`Brevo ${res.status}: ${await res.text()}`);
    return;
  }
  console.log("Email (not sent: no email key)", JSON.stringify({ to, subject: email.subject }));
}
__name(sendEmail, "sendEmail");
var cachedToken = null;
function pemToDer(pem) {
  const b64 = pem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}
__name(pemToDer, "pemToDer");
async function serviceAccountJwt(sa, nowSec) {
  const enc = /* @__PURE__ */ __name((o) => b64url(new TextEncoder().encode(JSON.stringify(o))), "enc");
  const unsigned = `${enc({ alg: "RS256", typ: "JWT" })}.${enc({
    iss: sa.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: nowSec,
    exp: nowSec + 3600
  })}`;
  const key = await crypto.subtle.importKey("pkcs8", pemToDer(sa.private_key), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned)));
  return `${unsigned}.${b64url(sig)}`;
}
__name(serviceAccountJwt, "serviceAccountJwt");
async function accessToken(sa) {
  const now = Math.floor(Date.now() / 1e3);
  if (cachedToken && cachedToken.exp - 60 > now) return cachedToken.token;
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${await serviceAccountJwt(sa, now)}`
  });
  if (!res.ok) throw new Error(`token ${res.status}: ${await res.text()}`);
  const j = await res.json();
  cachedToken = { token: j.access_token, exp: now + j.expires_in };
  return j.access_token;
}
__name(accessToken, "accessToken");
async function push(env, token, kind, data = {}) {
  if (!token || !env.FCM_SERVICE_ACCOUNT) return;
  try {
    const sa = JSON.parse(env.FCM_SERVICE_ACCOUNT);
    const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
      method: "POST",
      headers: { Authorization: `Bearer ${await accessToken(sa)}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        message: {
          token,
          data: { kind, ...data },
          android: { priority: kind === "pulse" ? "NORMAL" : "HIGH", ttl: kind === "pulse" ? "3600s" : "21600s" }
        }
      })
    });
    if (!res.ok) console.warn(`push ${kind} failed ${res.status}: ${await res.text()}`);
  } catch (e) {
    console.warn("push failed", kind, String(e));
  }
}
__name(push, "push");

// src/index.ts
var PRIVACY_UPDATED = "18 December 2026";
var Ctx = class {
  constructor(env, base) {
    this.env = env;
    this.base = base;
  }
  env;
  base;
  static {
    __name(this, "Ctx");
  }
  get db() {
    return this.env.DB;
  }
  user(id) {
    return this.db.prepare("SELECT * FROM users WHERE id = ?").bind(id).first();
  }
  async update(table, id, fields) {
    const keys = Object.keys(fields);
    if (!keys.length) return;
    await this.db.prepare(`UPDATE ${table} SET ${keys.map((k) => `${k} = ?`).join(", ")} WHERE id = ?`).bind(...keys.map((k) => fields[k] ?? null), id).run();
  }
  async keepers(uid) {
    const r = await this.db.prepare("SELECT * FROM contacts WHERE uid = ? AND status IN ('invited','accepted')").bind(uid).all();
    return r.results;
  }
  stopUrl(c) {
    return `${this.base}/k/${c.link}?a=stop`;
  }
  email(to, e) {
    return sendEmail(this.env, to, e);
  }
};
function supportEmail(env) {
  const from = env.SUPPORT_EMAIL || env.MAIL_FROM || "";
  return /<([^>]+)>/.exec(from)?.[1] ?? from;
}
__name(supportEmail, "supportEmail");
function lastSeenText(ms, tz) {
  return new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", hour: "numeric", minute: "2-digit" }).format(new Date(ms));
}
__name(lastSeenText, "lastSeenText");
function personState(u) {
  return {
    windowHours: u.windowHours,
    tz: u.tz,
    sleep: u.sleepStart && u.sleepEnd ? { start: u.sleepStart, end: u.sleepEnd } : null,
    awayUntil: u.awayUntil,
    lastHumanAt: u.lastHumanAt,
    stage: u.stage
  };
}
__name(personState, "personState");
var ctxOf = /* @__PURE__ */ __name((u, now) => phoneContext(u.lastDeviceAt, u.battery, u.charging === null ? null : !!u.charging, now), "ctxOf");
var json = /* @__PURE__ */ __name((body, status = 200) => Response.json(body, { status }), "json");
var html = /* @__PURE__ */ __name((body, status = 200) => new Response(body, { status, headers: { "Content-Type": "text/html; charset=utf-8" } }), "html");
async function fireStage(c, u, stage, quietMs, now, lead) {
  const faith = !!u.faith;
  if (stage === 1 /* Nudge */) {
    await push(c.env, u.fcmToken, "nudge", { hours: String(Math.round(quietMs / HOUR)) });
  } else if (stage === 2 /* LoudCheck */) {
    await push(c.env, u.fcmToken, "loud", { hours: String(Math.round(quietMs / HOUR)) });
    await c.email(u.email, personCheck({ personName: u.name, okUrl: `${c.base}/ok/${u.okLink}`, faith }));
  } else if (stage === 3 /* SoftAsk */ || stage === 4 /* Urgent */) {
    const ks = await c.keepers(u.id);
    const ctx = ctxOf(u, now);
    for (const k of ks) {
      await c.email(
        k.email,
        keeperAsk({
          personName: u.name,
          keeperName: k.name,
          quietMs,
          ctx,
          lastSeenText: lastSeenText(u.lastHumanAt, u.tz),
          respondUrl: `${c.base}/r/${k.link}`,
          urgent: stage === 4 /* Urgent */,
          otherKeepers: ks.filter((o) => o.link !== k.link).map((o) => o.name),
          faith,
          lead,
          stopUrl: c.stopUrl(k)
        })
      );
    }
  }
}
__name(fireStage, "fireStage");
async function resolve(c, u, by, byKeeper) {
  if (u.stage >= 3 /* SoftAsk */) {
    for (const k of await c.keepers(u.id)) {
      await c.email(k.email, allClear({ personName: u.name, keeperName: k.name, by, faith: !!u.faith, stopUrl: c.stopUrl(k) }));
    }
  }
  if (byKeeper) await push(c.env, u.fcmToken, "resolved", { by });
  await c.update("users", u.id, { stage: 0 /* None */, incidentStartedAt: null });
}
__name(resolve, "resolve");
async function humanSignal(c, u, at) {
  if (at <= u.lastHumanAt) return;
  await c.update("users", u.id, { lastHumanAt: at });
  if (u.stage > 0 /* None */) await resolve(c, u, `${u.name} checked in`, false);
}
__name(humanSignal, "humanSignal");
async function deleteUser(c, uid) {
  await c.db.batch([
    c.db.prepare("DELETE FROM links WHERE uid = ?").bind(uid),
    c.db.prepare("DELETE FROM contacts WHERE uid = ?").bind(uid),
    c.db.prepare("DELETE FROM users WHERE id = ?").bind(uid)
  ]);
}
__name(deleteUser, "deleteUser");
async function authed(c, req) {
  const m = /^Bearer ([^.]+)\.(.+)$/.exec(req.headers.get("authorization") ?? "");
  if (!m) return null;
  const u = await c.user(m[1]);
  if (!u) return null;
  return safeEqual(u.tokenHash, await sha256(m[2])) ? u : null;
}
__name(authed, "authed");
var isEmail = /* @__PURE__ */ __name((s) => typeof s === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) && s.length < 200, "isEmail");
var isName = /* @__PURE__ */ __name((s) => typeof s === "string" && s.trim().length > 0 && s.length <= 60, "isName");
var isHHMM = /* @__PURE__ */ __name((s) => typeof s === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s), "isHHMM");
var isTz = /* @__PURE__ */ __name((s) => {
  try {
    return typeof s === "string" && !!new Intl.DateTimeFormat("en-US", { timeZone: s });
  } catch {
    return false;
  }
}, "isTz");
async function readBody(req) {
  if (req.method === "GET" || req.method === "HEAD") return {};
  const type = req.headers.get("content-type") ?? "";
  try {
    if (type.includes("application/x-www-form-urlencoded")) return Object.fromEntries(new URLSearchParams(await req.text()));
    const t = await req.text();
    return t ? JSON.parse(t) : {};
  } catch {
    return {};
  }
}
__name(readBody, "readBody");
async function addContact(c, u, name, email) {
  const id = randomToken(12);
  const link = randomToken();
  await c.db.batch([
    c.db.prepare("INSERT INTO contacts (id, uid, name, email, status, link, createdAt) VALUES (?, ?, ?, ?, 'invited', ?, ?)").bind(id, u.id, name.trim(), email.toLowerCase(), link, Date.now()),
    c.db.prepare("INSERT INTO links (token, uid, cid, kind) VALUES (?, ?, ?, 'contact')").bind(link, u.id, id)
  ]);
  await c.email(email, invite({ personName: u.name, keeperName: name.trim(), acceptUrl: `${c.base}/k/${link}`, faith: !!u.faith }));
  return id;
}
__name(addContact, "addContact");
async function handleApi(c, req, path, b) {
  const method = (req.headers.get("x-http-method-override") ?? req.method).toUpperCase();
  const now = Date.now();
  if (method === "POST" && path === "/v1/register") {
    if (!isName(b.name) || !isEmail(b.email) || !isTz(b.tz)) return json({ error: "name, email and tz are required" }, 400);
    const token = randomToken(32);
    const u2 = {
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
      stage: 0 /* None */,
      incidentStartedAt: null,
      okLink: randomToken(),
      lastDeleteMailAt: null,
      createdAt: now
    };
    const keys = Object.keys(u2);
    await c.db.batch([
      c.db.prepare(`INSERT INTO users (${keys.join(", ")}) VALUES (${keys.map(() => "?").join(", ")})`).bind(...keys.map((k) => u2[k])),
      c.db.prepare("INSERT INTO links (token, uid, kind) VALUES (?, ?, 'ok')").bind(u2.okLink, u2.id)
    ]);
    const contacts = Array.isArray(b.contacts) ? b.contacts.slice(0, 5) : [];
    for (const k of contacts) {
      if (isName(k.name) && isEmail(k.email)) await addContact(c, u2, k.name, k.email);
    }
    return json({ uid: u2.id, token });
  }
  const u = await authed(c, req);
  if (!u) return json({ error: "unauthorized" }, 401);
  const uid = u.id;
  if (method === "POST" && path === "/v1/heartbeat") {
    const update = { lastDeviceAt: now };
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
      await c.update("users", uid, { lastHumanAt: now, stage: 4 /* Urgent */, incidentStartedAt: now });
      await fireStage(c, u, 4 /* Urgent */, 0, now, `${u.name} pressed "Need help" in Keeper. Please call them now.`);
    } else {
      await humanSignal(c, u, now);
      if (kind === "hard" && (!u.lastHardDayAt || now - u.lastHardDayAt > 20 * HOUR)) {
        await c.update("users", uid, { lastHardDayAt: now });
        for (const k of await c.keepers(uid)) {
          await c.email(k.email, hardDay({ personName: u.name, keeperName: k.name, faith: !!u.faith, stopUrl: c.stopUrl(k) }));
        }
      }
    }
    return json({ ok: true });
  }
  if (method === "GET" && path === "/v1/me") {
    const cs = await c.db.prepare("SELECT id, name, email, status FROM contacts WHERE uid = ? ORDER BY createdAt").bind(uid).all();
    const watching = await c.db.prepare(
      `SELECT u.id AS uid, u.name, u.lastHumanAt, u.windowHours, u.stage FROM contacts c JOIN users u ON u.id = c.uid
         WHERE c.email = ? AND c.status = 'accepted'`
    ).bind(u.email).all();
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
      watching: watching.results
    });
  }
  if (method === "PATCH" && path === "/v1/settings") {
    const update = {};
    if ([12, 24, 48].includes(Number(b.windowHours))) update.windowHours = Number(b.windowHours);
    if (isHHMM(b.sleepStart) && isHHMM(b.sleepEnd)) Object.assign(update, { sleepStart: b.sleepStart, sleepEnd: b.sleepEnd });
    if (b.sleepStart === null) Object.assign(update, { sleepStart: null, sleepEnd: null });
    if (isTz(b.tz)) update.tz = b.tz;
    if (b.awayUntil === null || typeof b.awayUntil === "number" && b.awayUntil > now) update.awayUntil = b.awayUntil;
    if (typeof b.faith === "boolean") update.faith = b.faith ? 1 : 0;
    if (typeof b.fcmToken === "string") update.fcmToken = b.fcmToken;
    if (isName(b.name)) update.name = b.name.trim();
    await c.update("users", uid, update);
    return json({ ok: true });
  }
  if (method === "POST" && path === "/v1/contacts") {
    if (!isName(b.name) || !isEmail(b.email)) return json({ error: "name and email are required" }, 400);
    const n = await c.db.prepare("SELECT COUNT(*) AS n FROM contacts WHERE uid = ?").bind(uid).first("n");
    if ((n ?? 0) >= 5) return json({ error: "up to 5 keepers" }, 400);
    return json({ id: await addContact(c, u, b.name, b.email) });
  }
  const del = /^\/v1\/contacts\/([\w-]+)$/.exec(path);
  if (method === "DELETE" && del) {
    await c.db.batch([
      c.db.prepare("DELETE FROM links WHERE cid = ? AND uid = ?").bind(del[1], uid),
      c.db.prepare("DELETE FROM contacts WHERE id = ? AND uid = ?").bind(del[1], uid)
    ]);
    return json({ ok: true });
  }
  if (method === "POST" && path === "/v1/pray") {
    const target = typeof b.personUid === "string" ? b.personUid : "";
    const rel = await c.db.prepare("SELECT id FROM contacts WHERE uid = ? AND email = ? AND status = 'accepted' LIMIT 1").bind(target, u.email).first();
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
__name(handleApi, "handleApi");
async function handlePublicPages(c, req, path, b) {
  if (req.method === "GET" && (path === "/privacy" || path === "")) {
    return html(privacyPage(supportEmail(c.env), PRIVACY_UPDATED));
  }
  if (path === "/delete") {
    const self = `${c.base}/delete`;
    if (req.method !== "POST") return html(deleteRequestPage(self, false));
    const email = String(b.email ?? "").trim().toLowerCase();
    if (isEmail(email)) {
      const now = Date.now();
      const found = await c.db.prepare("SELECT * FROM users WHERE email = ? LIMIT 5").bind(email).all();
      for (const u of found.results) {
        if (u.lastDeleteMailAt && now - u.lastDeleteMailAt < HOUR) continue;
        const token = randomToken();
        await c.db.batch([
          c.db.prepare("INSERT INTO links (token, uid, kind, exp) VALUES (?, ?, 'delete', ?)").bind(token, u.id, now + 24 * HOUR),
          c.db.prepare("UPDATE users SET lastDeleteMailAt = ? WHERE id = ?").bind(now, u.id)
        ]);
        await c.email(u.email, deleteRequest({ personName: u.name, confirmUrl: `${c.base}/x/${token}` }));
      }
    }
    return html(deleteRequestPage(self, true));
  }
  return null;
}
__name(handlePublicPages, "handlePublicPages");
async function handleLinkPages(c, req, url, b) {
  const m = /^\/(k|r|ok|x)\/([\w-]+)$/.exec(url.pathname.replace(/\/+$/, ""));
  if (!m) return null;
  const [, kind, token] = m;
  const link = await c.db.prepare("SELECT * FROM links WHERE token = ?").bind(token).first();
  const u = link ? await c.user(link.uid) : null;
  if (!link || !u || link.exp && link.exp < Date.now()) return html(donePage("Link expired", "This link is no longer active."), 404);
  const action = String(b.a ?? "");
  const self = `${c.base}${url.pathname}`;
  const post = req.method === "POST";
  if (kind === "ok" && link.kind === "ok") {
    if (post) {
      await humanSignal(c, u, Date.now());
      return html(donePage("Thanks, you're checked in", "Your lantern is lit again. Your circle knows you're OK."));
    }
    return html(donePage("You good?", "").replace("</p>", `</p><form method="post" action="${esc(self)}"><button class="btn go">I'm OK</button></form>`));
  }
  if (kind === "x" && link.kind === "delete") {
    if (post) {
      await deleteUser(c, u.id);
      return html(donePage("Account deleted", "Your Keeper account, your keepers and all check-ins are gone from our server. Go gently."));
    }
    return html(deleteConfirmPage(u.name, self));
  }
  if (!link.cid || link.kind !== "contact") return null;
  const k = await c.db.prepare("SELECT * FROM contacts WHERE id = ?").bind(link.cid).first();
  if (!k) return null;
  if (kind === "k") {
    if (post) {
      const leaving = action === "decline" || action === "stop";
      await c.update("contacts", k.id, { status: leaving ? "declined" : "accepted" });
      return html(
        leaving ? donePage(action === "stop" ? "You've stepped back" : "No problem", `We won't contact you about ${u.name} again.`) : donePage("Thank you", `You're now one of ${u.name}'s keepers. We'll only email you if they go quiet.`)
      );
    }
    if (k.status === "declined") {
      return html(donePage("You're not on the list", `We won't contact you about ${u.name}. If they add you again, you'll get a new invitation.`));
    }
    if (k.status === "accepted" || url.searchParams.get("a") === "stop") return html(keeperStatusPage(u.name, self));
    return html(invitePage(u.name, self));
  }
  if (kind === "r") {
    const open = u.stage >= 3 /* SoftAsk */;
    const ctxLine = contextLine(u.name, ctxOf(u, Date.now()), lastSeenText(u.lastHumanAt, u.tz));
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
__name(handleLinkPages, "handleLinkPages");
async function runTick(env, now) {
  const c = new Ctx(env, baseUrl(env, null));
  const quiet = await c.db.prepare("SELECT * FROM users WHERE lastHumanAt < ? LIMIT 500").bind(now - 9 * HOUR).all();
  for (const u of quiet.results) {
    const dec = decide(personState(u), now);
    if (!dec.fire.length) continue;
    await c.update("users", u.id, { stage: dec.next, incidentStartedAt: u.incidentStartedAt ?? now });
    for (const s of dec.fire) await fireStage(c, { ...u, stage: dec.next }, s, dec.quietMs, now);
  }
  const d = new Date(now);
  if (env.BREVO_API_KEY && d.getUTCHours() === 12 && d.getUTCMinutes() < 5) {
    const r = await fetch("https://api.brevo.com/v3/account", { headers: { "api-key": env.BREVO_API_KEY, Accept: "application/json" } });
    if (!r.ok) console.error(`Brevo key check failed: ${r.status}`);
  }
  if (!env.FCM_SERVICE_ACCOUNT) return;
  const stale = await c.db.prepare("SELECT id, fcmToken FROM users WHERE lastDeviceAt < ? AND fcmToken IS NOT NULL AND (lastPulseAt IS NULL OR lastPulseAt < ?) LIMIT 40").bind(now - 2 * HOUR, now - 2 * HOUR).all();
  for (const u of stale.results) {
    await push(env, u.fcmToken, "pulse");
    await c.update("users", u.id, { lastPulseAt: now });
  }
}
__name(runTick, "runTick");
function baseUrl(env, url) {
  return (env.PUBLIC_BASE_URL || (url ? url.origin : "http://localhost:8787")).replace(/\/$/, "");
}
__name(baseUrl, "baseUrl");
var index_default = {
  async fetch(req, env) {
    const url = new URL(req.url);
    const c = new Ctx(env, baseUrl(env, url));
    const path = url.pathname.replace(/\/+$/, "");
    try {
      const b = await readBody(req);
      if (env.DEBUG === "1" && ["localhost", "127.0.0.1"].includes(url.hostname)) {
        if (path === "/debug/tick") {
          await runTick(env, Date.now());
          return json({ ok: true });
        }
        if (path === "/debug/sql" && req.method === "POST") {
          const r = await env.DB.prepare(String(b.sql)).bind(...b.params ?? []).all();
          return json(r.results);
        }
      }
      return await handlePublicPages(c, req, path, b) ?? await handleLinkPages(c, req, url, b) ?? await handleApi(c, req, path, b);
    } catch (e) {
      console.error("api error", e instanceof Error ? e.stack : String(e));
      return json({ error: "server error" }, 500);
    }
  },
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(runTick(env, Date.now()));
  }
};
export {
  index_default as default,
  runTick
};
//# sourceMappingURL=index.js.map
