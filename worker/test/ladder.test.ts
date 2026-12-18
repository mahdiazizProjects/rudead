import { test } from "node:test";
import assert from "node:assert/strict";
import { awakeQuietMs, decide, HOUR, isAsleep, PersonState, phoneContext, Stage } from "../src/ladder";

// Tokyo has no daylight saving time, so the fixed UTC times below stay true.
const TZ = "Asia/Tokyo";
// Monday 2026-12-07 12:00 noon in Tokyo (UTC+9) = 03:00 UTC.
const NOON = Date.UTC(2026, 11, 7, 3, 0);

function person(over: Partial<PersonState> = {}): PersonState {
  return { windowHours: 24, tz: TZ, sleep: null, awayUntil: null, lastHumanAt: NOON, stage: Stage.None, ...over };
}

test("sleep window that crosses midnight", () => {
  const sleep = { start: "23:00", end: "07:00" };
  assert.equal(isAsleep(Date.UTC(2026, 11, 7, 15, 0), TZ, sleep), true); // 00:00 local
  assert.equal(isAsleep(Date.UTC(2026, 11, 7, 21, 59), TZ, sleep), true); // 06:59 local
  assert.equal(isAsleep(Date.UTC(2026, 11, 7, 22, 0), TZ, sleep), false); // 07:00 local
  assert.equal(isAsleep(NOON, TZ, sleep), false);
});

test("sleep hours do not count as quiet time", () => {
  const sleep = { start: "23:00", end: "07:00" };
  // From noon Monday to noon Tuesday is 24 h, 8 of them asleep.
  assert.equal(awakeQuietMs(NOON, NOON + 24 * HOUR, TZ, sleep), 16 * HOUR);
  assert.equal(awakeQuietMs(NOON, NOON + 24 * HOUR, TZ, null), 24 * HOUR);
});

test("nothing happens before 75% of the window", () => {
  const d = decide(person(), NOON + 17 * HOUR);
  assert.deepEqual(d.fire, []);
  assert.equal(d.next, Stage.None);
});

test("ladder climbs one stage at a time as quiet grows", () => {
  assert.deepEqual(decide(person(), NOON + 18 * HOUR).fire, [Stage.Nudge]);
  assert.deepEqual(decide(person({ stage: Stage.Nudge }), NOON + 24 * HOUR).fire, [Stage.LoudCheck]);
  assert.deepEqual(decide(person({ stage: Stage.LoudCheck }), NOON + 25 * HOUR).fire, [Stage.SoftAsk]);
  assert.deepEqual(decide(person({ stage: Stage.SoftAsk }), NOON + 27 * HOUR).fire, [Stage.Urgent]);
  assert.deepEqual(decide(person({ stage: Stage.Urgent }), NOON + 40 * HOUR).fire, []);
});

test("a missed tick fires the skipped stages in order", () => {
  assert.deepEqual(decide(person(), NOON + 26 * HOUR).fire, [Stage.Nudge, Stage.LoudCheck, Stage.SoftAsk]);
});

test("away mode pauses the ladder", () => {
  const d = decide(person({ awayUntil: NOON + 72 * HOUR }), NOON + 48 * HOUR);
  assert.deepEqual(d.fire, []);
});

test("keepers are not woken at night for a soft ask", () => {
  const sleep = { start: "23:00", end: "07:00" };
  // Last seen 9:30 Monday; at 23:30 that is 13.5 h awake quiet. Window 12 h: soft ask at 13 h, urgent at 15 h.
  const lastHuman = Date.UTC(2026, 11, 7, 0, 30);
  const at2330 = Date.UTC(2026, 11, 7, 14, 30);
  const d = decide(person({ windowHours: 12, sleep, lastHumanAt: lastHuman, stage: Stage.LoudCheck }), at2330);
  assert.deepEqual(d.fire, []);
  assert.equal(d.next, Stage.LoudCheck);
});

test("phone context sets the tone", () => {
  const now = NOON;
  assert.equal(phoneContext(now - HOUR, 80, true, now), "untouched-online");
  assert.equal(phoneContext(now - 10 * HOUR, 3, false, now), "battery-died");
  assert.equal(phoneContext(now - 10 * HOUR, 80, false, now), "phone-off");
  assert.equal(phoneContext(null, null, null, now), "unknown");
});
