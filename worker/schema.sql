-- Keeper on Cloudflare D1 (SQLite). Apply with: npx wrangler d1 execute keeper --remote --file=schema.sql
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  tz TEXT NOT NULL,
  windowHours INTEGER NOT NULL,
  sleepStart TEXT,
  sleepEnd TEXT,
  awayUntil INTEGER,
  faith INTEGER NOT NULL DEFAULT 1,
  tokenHash TEXT NOT NULL,
  fcmToken TEXT,
  lastHumanAt INTEGER NOT NULL,
  lastDeviceAt INTEGER,
  battery INTEGER,
  charging INTEGER,
  lastPulseAt INTEGER,
  lastHardDayAt INTEGER,
  stage INTEGER NOT NULL DEFAULT 0,
  incidentStartedAt INTEGER,
  okLink TEXT NOT NULL,
  lastDeleteMailAt INTEGER,
  createdAt INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS users_email ON users(email);
CREATE INDEX IF NOT EXISTS users_lastHumanAt ON users(lastHumanAt);
CREATE INDEX IF NOT EXISTS users_lastDeviceAt ON users(lastDeviceAt);

CREATE TABLE IF NOT EXISTS contacts (
  id TEXT PRIMARY KEY,
  uid TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  status TEXT NOT NULL,
  link TEXT NOT NULL,
  createdAt INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS contacts_uid ON contacts(uid);
CREATE INDEX IF NOT EXISTS contacts_email ON contacts(email);

-- Tokens in email links: "ok" (person's I'm OK), "contact" (keeper pages), "delete" (web deletion).
CREATE TABLE IF NOT EXISTS links (
  token TEXT PRIMARY KEY,
  uid TEXT NOT NULL,
  cid TEXT,
  kind TEXT NOT NULL,
  exp INTEGER
);
CREATE INDEX IF NOT EXISTS links_uid ON links(uid);
