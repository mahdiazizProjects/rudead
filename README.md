# Keeper (Are You Dead?)

> "Am I my brother's keeper?" (Genesis 4:9). Yes.

A quiet safety net for people who live alone. Use your phone as usual and your lantern stays lit.
If the phone goes untouched for too long, Keeper asks you first, then gently asks the people you chose
(your keepers) to call or text you. Built on Christian care for one another: daily verses from the
World English Bible, "Pray for" taps and a "hard day" check-in. All of it can be turned off.

## How it works

```
phone (Android)                         server (Cloudflare Worker)            keepers
unlock / tap "I'm OK"  --heartbeat-->   last human time, battery   --email-->  "Can you check on Alex?"
                       <--push------    clock every 5 min:                     "I reached them" link ends it
                                        nudge -> loud check -> soft ask -> urgent
```

* **No special permissions.** Internet, notifications and boot only. No usage access, SMS, contacts or location.
* **Proof of life** = the phone is unlocked (screen on and keyguard open) when a background check runs,
  an unlock seen while the app is alive, or a tap on "I'm OK" (app, notification, Quick Settings tile).
* **The server raises the alarm**, so a dead battery or a broken phone still gets noticed.
  Battery level in each heartbeat sets the tone: "probably a flat battery" vs "phone is on but untouched".
* Sleep hours never count. Keepers are not emailed for a soft ask during your sleep hours.

| Folder | What |
| --- | --- |
| `android/` | Kotlin + Jetpack Compose app (minSdk 26, targetSdk 36) |
| `worker/` | Cloudflare Worker (TypeScript): HTTP API, pages for keepers, the 5-minute clock. Data in D1 (SQLite) |
| `worker/scripts/smoke.mjs` | End-to-end test against a local Worker |

## Runs free

Everything fits in free plans, no credit card:

* **Cloudflare Workers + D1:** 100,000 requests a day, a cron trigger every 5 minutes, 5 GB of storage.
* **Brevo** for email: 300 a day, and the sender only needs a verified email address, no domain.
  (Resend also works if you own a domain: set `RESEND_API_KEY` instead.)
* **Firebase Cloud Messaging** (optional) for pushes: free on the Spark plan.

## Setup

1. `cd worker && npm install && npx wrangler login`
2. `npx wrangler d1 create keeper`, put the printed `database_id` in `wrangler.toml`, then `npm run db:init`.
3. In Brevo, verify a sender address and create an API key. Put the sender in `MAIL_FROM` in `wrangler.toml`,
   then `npx wrangler secret put BREVO_API_KEY`.
4. `npm run deploy`. The printed `https://keeper.<you>.workers.dev` URL is the server.
   Put it in `PUBLIC_BASE_URL` in `wrangler.toml` and in `keeperApiBase` in `android/gradle.properties`.
5. Optional pushes: make a free Firebase project, add the Android app `com.rudead.app`, put `google-services.json`
   in `android/app/`, and `npx wrangler secret put FCM_SERVICE_ACCOUNT` with the service account JSON.
   Without it the app still works: the background check runs every 15 minutes and the email ladder still runs.

## Pages for keepers and for Google Play

Served by the Worker, no website needed:

* `/privacy` is the privacy policy. Use it as the Privacy policy URL in Play Console.
* `/delete` lets someone delete their account without the app: they enter their email and confirm from a link that works for 24 hours. Use it as the account deletion URL in Play's Data safety form.
* Every email to a keeper ends with "Stop being Alex's keeper". Stepping back takes them off all future alerts, and the app shows them as "Stepped back".

## Tests

* Ladder and email logic: `cd worker && npm test`
* Whole flow: `npx wrangler d1 execute keeper --local --file=schema.sql`, `npx wrangler dev` (with `DEBUG=1` in `.dev.vars`), then `npm run smoke`
* App: `cd android && ./gradlew assembleDebug`
* GitHub Actions runs all of these on every push to `v2-keeper` and every Friday (`.github/workflows/ci.yml`). The debug APK is attached to each run.

## Before Google Play

* Choose the final name and application id (`com.rudead.app` is permanent once published).
* Privacy policy URL (`/privacy`, done), web account deletion URL (`/delete`, done), in-app account deletion (done).
* Data safety form: name, email, keepers' names and emails, check-in times, battery level, push token. Shared with no one; processed by Cloudflare, Brevo and Firebase Cloud Messaging.
* Play requires target API 36 for new apps (done).
