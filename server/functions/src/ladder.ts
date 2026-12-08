// The alert ladder: pure functions with no Firebase imports, so they are easy to test.

export const HOUR = 60 * 60 * 1000;
export const MINUTE = 60 * 1000;

export interface SleepWindow {
  start: string; // "23:00", local time
  end: string; // "07:00", local time
}

export interface PersonState {
  windowHours: number; // ask the circle after this much awake quiet time
  tz: string; // IANA time zone, e.g. "America/Vancouver"
  sleep: SleepWindow | null;
  awayUntil: number | null; // epoch ms
  lastHumanAt: number; // last unlock or tap, epoch ms
  stage: Stage; // current incident stage, 0 = no incident
}

export enum Stage {
  None = 0,
  Nudge = 1, // gentle push to the person
  LoudCheck = 2, // loud push + email to the person
  SoftAsk = 3, // keepers asked to call or text
  Urgent = 4, // keepers told it is urgent
}

/** When each stage starts, measured in awake quiet time. */
export function stageThresholds(windowHours: number): Record<Exclude<Stage, Stage.None>, number> {
  const w = windowHours * HOUR;
  return {
    [Stage.Nudge]: Math.round(w * 0.75),
    [Stage.LoudCheck]: w,
    [Stage.SoftAsk]: w + 1 * HOUR,
    [Stage.Urgent]: w + 3 * HOUR,
  };
}

function minutesOfDay(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

const formatterCache = new Map<string, Intl.DateTimeFormat>();
function localMinuteOfDay(epochMs: number, tz: string): number {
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

export function isAsleep(epochMs: number, tz: string, sleep: SleepWindow | null): boolean {
  if (!sleep) return false;
  const now = localMinuteOfDay(epochMs, tz);
  const s = minutesOfDay(sleep.start);
  const e = minutesOfDay(sleep.end);
  return s <= e ? now >= s && now < e : now >= s || now < e; // the window may cross midnight
}

/**
 * Quiet time between the last human signal and now, not counting sleep hours.
 * Walks in 5-minute steps; a 72-hour gap is about 860 steps, which is cheap.
 */
export function awakeQuietMs(lastHumanAt: number, now: number, tz: string, sleep: SleepWindow | null): number {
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

export interface Decision {
  quietMs: number;
  next: Stage; // the stage the person should now be at
  fire: Stage[]; // stages to act on now, in order (normally zero or one)
}

/** Decide whether the ladder moves. It only ever climbs; resolution happens elsewhere. */
export function decide(p: PersonState, now: number): Decision {
  const quietMs = awakeQuietMs(p.lastHumanAt, now, p.tz, p.sleep);
  if (p.awayUntil && p.awayUntil > now) return { quietMs, next: p.stage, fire: [] };
  const t = stageThresholds(p.windowHours);
  let next = Stage.None;
  for (const s of [Stage.Nudge, Stage.LoudCheck, Stage.SoftAsk, Stage.Urgent] as const) {
    if (quietMs >= t[s]) next = s;
  }
  // Keepers are never contacted during the person's sleep hours unless it is already urgent.
  if (next === Stage.SoftAsk && p.stage < Stage.SoftAsk && isAsleep(now, p.tz, p.sleep)) next = Stage.LoudCheck;
  const fire: Stage[] = [];
  for (let s = p.stage + 1; s <= next; s++) fire.push(s as Stage);
  return { quietMs, next: Math.max(next, p.stage) as Stage, fire };
}

export type PhoneContext = "battery-died" | "phone-off" | "untouched-online" | "unknown";

/**
 * What the phone's own pings say about the silence. This sets the tone of keeper emails:
 * a phone that died at 3% is probably just a flat battery; a phone that is online and
 * charging but untouched is the worrying case.
 */
export function phoneContext(
  lastDeviceAt: number | null,
  battery: number | null,
  charging: boolean | null,
  now: number,
): PhoneContext {
  if (lastDeviceAt == null) return "unknown";
  const online = now - lastDeviceAt < 3 * HOUR;
  if (online) return "untouched-online";
  if (battery != null && battery <= 10 && !charging) return "battery-died";
  return "phone-off";
}
