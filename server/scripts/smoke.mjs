// End-to-end check against the local emulators:
//   cd server && firebase emulators:exec --only functions,firestore --project demo-keeper "node scripts/smoke.mjs"
import { createRequire } from "module";
const require = createRequire(import.meta.url + "/../../functions/");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");

initializeApp({ projectId: "demo-keeper" });
const db = getFirestore();
const API = "http://127.0.0.1:5001/demo-keeper/us-central1/api";
const assert = (cond, msg) => { if (!cond) { console.error("FAIL:", msg); process.exit(1); } console.log("ok -", msg); };

async function call(method, path, body, auth) {
  const r = await fetch(API + path, {
    method, headers: { "Content-Type": "application/json", ...(auth ? { Authorization: `Bearer ${auth}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  try { return { status: r.status, json: JSON.parse(text) }; } catch { return { status: r.status, text }; }
}
const form = (path, a) => fetch(API + path, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: `a=${a}` });

const reg = await call("POST", "/v1/register", {
  name: "Alex", email: "alex@example.com", tz: "America/Vancouver", windowHours: 12,
  contacts: [{ name: "Maya", email: "maya@example.com" }, { name: "Daniel", email: "daniel@example.com" }],
});
assert(reg.status === 200 && reg.json.uid, "register returns uid and token");
const auth = `${reg.json.uid}.${reg.json.token}`;
assert((await call("GET", "/v1/me", null, "nope.bad")).status === 401, "bad token is refused");

const contacts = await db.collection("users").doc(reg.json.uid).collection("contacts").get();
assert(contacts.size === 2, "two keepers invited");
const maya = contacts.docs.find((d) => d.get("name") === "Maya");
const invitePage = await (await fetch(`${API}/k/${maya.get("link")}`)).text();
assert(invitePage.includes("Will you look out for Alex?"), "invite page renders");
await form(`/k/${maya.get("link")}`, "accept");
assert((await maya.ref.get()).get("status") === "accepted", "Maya accepted");

let me = await call("GET", "/v1/me", null, auth);
assert(me.json.contacts.length === 2 && me.json.stage === 0, "me shows keepers, no incident");

// Simulate 20 hours of silence with no sleep window, phone online.
const userRef = db.collection("users").doc(reg.json.uid);
await userRef.update({ lastHumanAt: Date.now() - 20 * 3600e3, sleepStart: null, sleepEnd: null, lastDeviceAt: Date.now() - 600e3, battery: 64, charging: true });
await call("GET", "/debug/tick");
assert((await userRef.get()).get("stage") === 4, "20 h quiet on a 12 h window climbs to urgent");

const respond = await (await fetch(`${API}/r/${maya.get("link")}`)).text();
assert(respond.includes("phone is on, but nobody has used it"), "keeper page explains the phone is on but untouched");
await form(`/r/${maya.get("link")}`, "resolved");
assert((await userRef.get()).get("stage") === 0, "keeper's 'I reached them' ends the incident");

// Heartbeat with a fresh human signal, then a hard-day check-in and settings through the PATCH override.
const hb = await call("POST", "/v1/heartbeat", { lastHumanAt: Date.now(), battery: 80, charging: false }, auth);
assert(hb.status === 200, "heartbeat accepted");
assert((await call("POST", "/v1/checkin", { kind: "hard" }, auth)).status === 200, "hard-day check-in accepted");
const r = await fetch(API + "/v1/settings", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${auth}`, "X-HTTP-Method-Override": "PATCH" }, body: JSON.stringify({ windowHours: 48 }) });
assert(r.status === 200 && (await userRef.get()).get("windowHours") === 48, "settings update through method override");

// Keeper side: Maya registers and can pray for Alex; Daniel (not accepted) cannot.
const m = await call("POST", "/v1/register", { name: "Maya", email: "maya@example.com", tz: "America/Vancouver", contacts: [] });
const mAuth = `${m.json.uid}.${m.json.token}`;
const mMe = await call("GET", "/v1/me", null, mAuth);
assert(mMe.json.watching.length === 1 && mMe.json.watching[0].name === "Alex", "Maya sees Alex on her street");
assert((await call("POST", "/v1/pray", { personUid: reg.json.uid }, mAuth)).status === 200, "Maya can pray for Alex");
const d = await call("POST", "/v1/register", { name: "Daniel", email: "daniel@example.com", tz: "America/Vancouver", contacts: [] });
assert((await call("POST", "/v1/pray", { personUid: reg.json.uid }, `${d.json.uid}.${d.json.token}`)).status === 403, "Daniel (not yet accepted) cannot");

assert((await call("DELETE", "/v1/me", null, auth)).status === 200 && !(await userRef.get()).exists, "account deletion removes everything");
console.log("\nAll smoke checks passed.");
