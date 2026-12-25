# Fitness Dashboard for Android – 4.0

Native Android companion for the existing Average Dad Tris dashboard. The website's main branch is unchanged. It bundles the current dashboard, OCR and PDF assets; the native WebView uses a local-only origin. The phone's data never goes to GitHub.

## Build

Requires Android SDK 36, JDK 17 and Gradle 8.11.1. From the repo root:
```
node android/tests/sync.test.cjs
gradle -p android :app:assembleDebug
```
APK: `android/app/build/outputs/apk/debug/app-debug.apk`. The optional GitHub Actions workflow builds an APK artifact named Fitness-Dashboard-V4.

## Install and first sync

1. In the current website open **Data → Download backup**. Save your private JSON backup locally.
2. Install the APK on an Android 14+ phone. In its Data tab, restore the JSON backup (the app has separate storage from the browser).
3. Garmin Connect web → Profile & Account → Settings → Personal API Key → Create Key. Select expiration, copy the key, and paste it directly into the Android app's **Sync → Connect Garmin** dialog. Do not paste a key into public GitHub, chat or any source file.
4. In Cronometer, go to More → Connect Apps & Devices → Health Connect. Enable export of food. Back in Fitness Dashboard, go to **Sync → Connect Health Connect** and grant Nutrition, Weight and background read permissions as desired.
5. Select **Sync now**. The app reads the last 90 days of Garmin activities and up to 28 days of supported wellness and Health Connect records. Nutrition values are partial/unconfirmed because Health Connect does not provide Cronometer's diary-completion marker. The app only counts records written by Cronometer and does not overwrite manually imported nutrition.
6. Leave Background sync enabled. WorkManager attempts the sync approximately every four hours; Android may delay jobs under battery restrictions. Background Health Connect access is optional and may require enabling it in Android Settings → Health Connect → App permissions.

## Limitations

Garmin personal API is read-only and does not offer every Garmin Connect proprietary metric (e.g. training readiness and acute training load). No data is fabricated; unsupported metrics remain missing or can be entered/imported. TrainingPeaks personal API access is unavailable, so plans and plan adherence still require imports. Circuit 17 remains linked and its detailed CSV import remains available. Tanita scans and the existing import/backup controls are preserved. Automatic native imports do not update the separate public web/PWA's browser-local data. Garmin keys are encrypted by Android Keystore and expire according to the key's selected lifetime. The Android app has no cloud database or analytics.

## Testing

The JavaScript merge module is fixture-tested for repeat sync, preserving completed Cronometer days and scans, Garmin ID de-duplication, matching TrainingPeaks summaries and race extrapolation. A real-device test with the user's own permissions and Garmin key remains necessary. Do not store personal health data, backups, or keys in the repository.

Debug APKs are for personal testing outside Google Play; future APK builds must use the same signing key for in-place updates. Export a backup before reinstalling.
