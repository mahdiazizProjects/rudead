# Rudead Android

Rudead is a playful-but-serious safety app that checks for long periods of phone inactivity and escalates to trusted contacts if you might need help.

## What it does
- Tracks last device unlock and foreground app usage time.
- Runs periodic background checks via WorkManager.
- Notifies you first, then sends SMS alerts to trusted contacts after a grace period.
- Lets you manage contacts and monitoring settings.

## Permissions
- `PACKAGE_USAGE_STATS` (Usage Access): detects last app usage time.
- `POST_NOTIFICATIONS`: show status and alert notifications.
- `SEND_SMS`: send escalation SMS messages.
- `RECEIVE_BOOT_COMPLETED`: resume monitoring after reboot.

## Setup flow
1. Add trusted contacts.
2. Enable monitoring and set inactivity threshold + grace period.
3. Grant Usage Access and notification/SMS permissions.

## Key settings
- Inactivity threshold (hours)
- Grace period (minutes)
- Check interval (hours)
- Toggle SMS and notifications

## Notes / limitations
- Usage access permission must be granted manually in system settings.
- SMS alerts require carrier support and user-granted permission.
- Background checks run on WorkManager intervals (minimum 15 minutes).

## Run / build
Open `android/` in Android Studio and run the `app` module.




