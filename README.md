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

## Tests

* Ladder logic: `cd server/functions && npm test`
* Whole flow (emulators): `cd server && firebase emulators:exec --only functions,firestore --project demo-keeper "node scripts/smoke.mjs"`
* App: `cd android && ./gradlew assembleDebug`

## Before Google Play

* Choose the final name and application id (`com.rudead.app` is permanent once published).
* Privacy policy URL, Data safety form (name, emails, check-in times, battery level), in-app account deletion (done).
* Play requires target API 36 for new apps (done).
