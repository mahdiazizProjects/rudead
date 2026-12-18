# Keeper (Are You Dead?)

> "Am I my brother's keeper?" (Genesis 4:9). Yes.

A quiet safety net for people who live alone. Use your phone as usual and your lantern stays lit.
If the phone goes untouched for too long, Keeper asks you first, then gently asks the people you chose
(your keepers) to call or text you. Built on Christian care for one another: daily verses from the
World English Bible, "Pray for" taps and a "hard day" check-in. All of it can be turned off.

## How it works

```
phone (Android)                         server (Firebase)                    keepers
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
| `server/functions/` | Cloud Functions (TypeScript): HTTP API, pages for keepers, the 5-minute clock |
| `server/scripts/smoke.mjs` | End-to-end test against the local emulators |

## One-time setup (about 20 minutes)

1. **Firebase project.** Create one at console.firebase.google.com and switch it to the **Blaze** plan
   (scheduled functions and outbound email need it; a small app stays within the free allowance).
   Put its id in `server/.firebaserc`. Enable **Firestore** (production mode).
2. **Email.** Make a free account at resend.com, verify your sending domain, then:
   `firebase functions:secrets:set RESEND_API_KEY` and set `MAIL_FROM` (for example `Keeper <alerts@yourdomain.com>`)
   and `PUBLIC_BASE_URL` (the `api` function URL, printed after the first deploy) in `server/functions/.env`.
3. **Deploy the server:** `cd server/functions && npm install && npm run deploy`.
4. **Android app:** in the Firebase console add an Android app with package `com.rudead.app`, download
   `google-services.json` into `android/app/`, and set `keeperApiBase` in `android/gradle.properties`
   to the `api` URL. Open `android/` in Android Studio and run.

Without `google-services.json` the app still builds and runs; only server pushes are off.

## Pages for keepers and for Google Play

All served by the `api` function, no website needed:

* `/privacy` is the privacy policy. Use `<api url>/privacy` as the Privacy policy URL in Play Console. Set `SUPPORT_EMAIL` in `server/functions/.env` for its contact line.
* `/delete` lets someone delete their account without the app: they enter their email and confirm from a link that works for 24 hours. Use `<api url>/delete` as the account deletion URL in Play's Data safety form.
* Every email to a keeper ends with "Stop being Alex's keeper". Stepping back takes them off all future alerts, and the app shows them as "Stepped back".

## Tests

* Ladder logic: `cd server/functions && npm test`
* Whole flow (emulators): `cd server && firebase emulators:exec --only functions,firestore --project demo-keeper "node scripts/smoke.mjs"`
* App: `cd android && ./gradlew assembleDebug`
* GitHub Actions runs all three on every push to `v2-keeper` and every Friday (`.github/workflows/ci.yml`). The debug APK is attached to each run.

## Before Google Play

* Choose the final name and application id (`com.rudead.app` is permanent once published).
* Privacy policy URL (`/privacy`, done), web account deletion URL (`/delete`, done), in-app account deletion (done).
* Data safety form: name, email, keepers' names and emails, check-in times, battery level, push token. Shared with no one; processed by Firebase and Resend.
* Play requires target API 36 for new apps (done).
