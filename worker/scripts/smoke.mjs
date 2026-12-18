// End-to-end check against a local Worker with a local D1 database:
//   npx wrangler d1 execute keeper --local --file=schema.sql
//   npx wrangler dev --port 8787 &   (with DEBUG=1 in .dev.vars)
//   node scripts/smoke.mjs
const API = process.env.API ?? "http://127.0.0.1:8787";
const assert = (cond, msg) => { if (!cond) { console.error("FAIL:", msg); process.exit(1); } console.log("ok -", msg); };

async function call(method, path, body, auth) {
  const r = await fetch(API + path, {
    method, headers: { "Content-Type": "application/json", ...(auth ? { Authorization: `Bearer ${auth}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  try { return { status: r.status, json: JSON.parse(text) }; } catch { return { status: r.status, text }; }
}
const sql = async (q, ...params) => (await call("POST", "/debug/sql", { sql: q, params })).json;
const page = async (path) => (await fetch(API + path)).text();
const form = (path, body) => fetch(API + path, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });

const reg = await call("POST", "/v1/register", {
  name: "Alex", email: "alex@example.com", tz: "America/Vancouver", windowHours: 12,
  contacts: [{ name: "Maya", email: "maya@example.com" }, { name: "Daniel", email: "daniel@example.com" }],
});
assert(reg.status === 200 && reg.json.uid, "register returns uid and token");
const uid = reg.json.uid;
const auth = `${uid}.${reg.json.token}`;
assert((await call("GET", "/v1/me", null, "nope.bad")).status === 401, "bad token is refused");

const contacts = await sql("SELECT * FROM contacts WHERE uid = ?", uid);
assert(contacts.length === 2, "two keepers invited");
const maya = contacts.find((c) => c.name === "Maya");
const daniel = contacts.find((c) => c.name === "Daniel");
assert((await page(`/k/${maya.link}`)).includes("Will you look out for Alex?"), "invite page renders");
await form(`/k/${maya.link}`, "a=accept");
assert((await sql("SELECT status FROM contacts WHERE id = ?", maya.id))[0].status === "accepted", "Maya accepted");

const me = await call("GET", "/v1/me", null, auth);
assert(me.json.contacts.length === 2 && me.json.stage === 0, "me shows keepers, no incident");

// Simulate 20 hours of silence with no sleep window, phone online.
await sql("UPDATE users SET lastHumanAt = ?, sleepStart = NULL, sleepEnd = NULL, lastDeviceAt = ?, battery = 64, charging = 1 WHERE id = ?", Date.now() - 20 * 3600e3, Date.now() - 600e3, uid);
await call("GET", "/debug/tick");
const stage = async () => (await sql("SELECT stage FROM users WHERE id = ?", uid))[0]?.stage;
assert((await stage()) === 4, "20 h quiet on a 12 h window climbs to urgent");

assert((await page(`/r/${maya.link}`)).includes("phone is on, but nobody has used it"), "keeper page explains the phone is on but untouched");
await form(`/r/${maya.link}`, "a=resolved");
assert((await stage()) === 0, "keeper's 'I reached them' ends the incident");

// Heartbeat with a fresh human signal, then a hard-day check-in and settings through the PATCH override.
assert((await call("POST", "/v1/heartbeat", { lastHumanAt: Date.now(), battery: 80, charging: false }, auth)).status === 200, "heartbeat accepted");
assert((await call("POST", "/v1/checkin", { kind: "hard" }, auth)).status === 200, "hard-day check-in accepted");
const r = await fetch(API + "/v1/settings", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${auth}`, "X-HTTP-Method-Override": "PATCH" }, body: JSON.stringify({ windowHours: 48, faith: false }) });
const row = (await sql("SELECT windowHours, faith, battery, charging FROM users WHERE id = ?", uid))[0];
assert(r.status === 200 && row.windowHours === 48 && row.faith === 0, "settings update through method override");
assert(row.battery === 80 && row.charging === 0, "heartbeat stored battery and charging");

// "Need help" goes straight to urgent.
assert((await call("POST", "/v1/checkin", { kind: "help" }, auth)).status === 200 && (await stage()) === 4, "Need help goes straight to urgent");
await call("POST", "/v1/checkin", { kind: "ok" }, auth);
assert((await stage()) === 0, "I'm OK ends it");

// Keeper side: Maya registers and can pray for Alex; Daniel (not accepted) cannot.
const m = await call("POST", "/v1/register", { name: "Maya", email: "maya@example.com", tz: "America/Vancouver", contacts: [] });
const mAuth = `${m.json.uid}.${m.json.token}`;
const mMe = await call("GET", "/v1/me", null, mAuth);
assert(mMe.json.watching.length === 1 && mMe.json.watching[0].name === "Alex", "Maya sees Alex on her street");
assert((await call("POST", "/v1/pray", { personUid: uid }, mAuth)).status === 200, "Maya can pray for Alex");
const d = await call("POST", "/v1/register", { name: "Daniel", email: "daniel@example.com", tz: "America/Vancouver", contacts: [] });
assert((await call("POST", "/v1/pray", { personUid: uid }, `${d.json.uid}.${d.json.token}`)).status === 403, "Daniel (not yet accepted) cannot");

// Keepers: add, remove, cap of five.
const added = await call("POST", "/v1/contacts", { name: "Sam", email: "sam@example.com" }, auth);
assert(added.status === 200, "add a keeper");
assert((await call("DELETE", `/v1/contacts/${added.json.id}`, null, auth)).status === 200 && (await sql("SELECT * FROM links WHERE cid = ?", added.json.id)).length === 0, "remove a keeper and its link");

// A keeper can step back from any email, and is then left out of alerts.
assert((await page(`/k/${daniel.link}?a=stop`)).includes("Stop being Alex"), "stop link shows a stop button");
await form(`/k/${daniel.link}`, "a=stop");
assert((await sql("SELECT status FROM contacts WHERE id = ?", daniel.id))[0].status === "declined", "Daniel stepped back");
assert((await page(`/k/${daniel.link}`)).includes("not on the list"), "a stepped-back keeper sees that they're off the list");
assert((await page(`/k/${maya.link}`)).includes("You're one of Alex"), "an accepted keeper sees their status, not the invite again");

// Person's own "I'm OK" link from email.
const okLink = (await sql("SELECT okLink FROM users WHERE id = ?", uid))[0].okLink;
assert((await page(`/ok/${okLink}`)).includes("I'm OK"), "I'm OK page renders");
assert((await (await form(`/ok/${okLink}`, "")).text()).includes("checked in"), "I'm OK link checks in");

// Public pages for Google Play.
const privacy = await fetch(`${API}/privacy`);
assert(privacy.status === 200 && (await privacy.text()).includes("What we never collect"), "privacy policy page renders");
assert((await page("/delete")).includes("Email me a confirmation link"), "web deletion page renders");
assert((await (await form("/delete", "email=nobody%40example.com")).text()).includes("Check your email"), "unknown email gets the same answer");

// Web deletion for Maya's account: request, confirm link, delete.
await form("/delete", "email=MAYA%40example.com");
const delLinks = await sql("SELECT * FROM links WHERE uid = ? AND kind = 'delete'", m.json.uid);
assert(delLinks.length === 1, "one confirmation link is made");
await form("/delete", "email=maya%40example.com");
assert((await sql("SELECT * FROM links WHERE uid = ? AND kind = 'delete'", m.json.uid)).length === 1, "a second request within the hour sends nothing");
const confirmPath = `/x/${delLinks[0].token}`;
assert((await page(confirmPath)).includes("Delete Maya"), "confirm page names the account");
await form(confirmPath, "a=delete");
assert((await sql("SELECT * FROM users WHERE id = ?", m.json.uid)).length === 0, "web deletion removes the account");
assert((await sql("SELECT * FROM links WHERE uid = ?", m.json.uid)).length === 0, "and its links");
await sql("INSERT INTO links (token, uid, kind, exp) VALUES ('expiredtok', ?, 'delete', ?)", uid, Date.now() - 1000);
assert((await page("/x/expiredtok")).includes("no longer active"), "an expired link does nothing");

assert((await call("DELETE", "/v1/me", null, auth)).status === 200 && (await sql("SELECT * FROM users WHERE id = ?", uid)).length === 0, "account deletion removes everything");
assert((await sql("SELECT * FROM links WHERE uid = ?", uid)).length === 0 && (await sql("SELECT * FROM contacts WHERE uid = ?", uid)).length === 0, "no links or keepers are left behind");
console.log("\nAll smoke checks passed.");
