## 0. Provisioning status — 21 December 2026

> **Current naming notice (2026-12-25):** Historical OPoint and Omy Play registration evidence follows. Neither is the new Otya customer app. Atlas Web is the active staff interface and does not need a new Firebase credential. Use the [Otya Client Firebase setup](https://github.com/OtyaHQ/OEnd/blob/main/docs/operations/OTYA_CLIENT_FIREBASE_SETUP.md) for the new customer app. Do not follow the old provisioning steps below for a new release.

The OPoint project and Android registration were independently inspected in Firebase Console on 21 December 2026. The console confirms the dedicated production project and the following Android identity. FCM HTTP v1 is enabled and the legacy API is disabled. A follow-up console inspection on 21 December confirmed SHA-1 and SHA-256 are now registered, both Android and Web registrations exist, the project is marked Production under `otyahq-org`, the plan is Spark, and Android App Check now shows Registered (Play Integrity), using the existing SHA-256 fingerprint and a one-hour token lifetime. Enforcement was not enabled; the Web app remains unregistered. The fingerprints must still be compared to the actual distribution certificate before enforcement. Google Cloud IAM and end-to-end push delivery remain unverified.

| Field | Confirmed value |
|---|---|
| Firebase project ID | `opoint-otya-prod` |
| Firebase project number / sender ID | `364659191146` |
| Firebase Android App ID | `1:364659191146:android:159ab2c76deafd5628c913` |
| Android application ID | `com.otya.opoint` |
| OAuth client entries in this config | None |

The current `google-services.json` has not been independently verified in this repository session. Do not claim it is configured or use it for a release until its `project_id`, `project_number`, `mobilesdk_app_id` and `package_name` are checked against the Firebase Console. Never commit service-account credentials or private keys.

# OPoint Firebase setup (manual console checklist)

Firebase project creation and Android/web registrations are already present; do not create duplicate projects or app registrations. **OPoint and Omy Play use separate Firebase projects and separate Android application IDs.** OPoint's project identity and Android App ID are verified above. Omy Play uses its own dedicated Firebase project `omyplay-otya-prod` and Android application ID `com.otya.omyplay`. Do not register either app in the other product's Firebase project.

## 1. Product identity and package names

| Product | Android application ID | Firebase project |
|---|---|---|
| OPoint | `com.otya.opoint` | `opoint-otya-prod` |
| Omy Play | `com.otya.omyplay` | `omyplay-otya-prod` |

Omy Play's current rebuild uses `com.otya.omyplay`; its Firebase app registration is separate from OPoint.

OPoint is a new Android app and should use `com.otya.opoint`, provided the identifier is not already registered in Google Play or another relevant distribution channel. Confirm it before registering. Once an app is published, changing the application ID makes it a different app rather than an update.

## 2. Existing OPoint project (do not recreate)

1. Open https://console.firebase.google.com/
2. Open the existing **OPoint** project, `opoint-otya-prod`.
3. Verify the project number and app identifiers against the table above.
4. Keep this project separate from Omy Play's `omyplay-otya-prod` Firebase project.
5. Enable Google Analytics only if its data collection purpose and consent/privacy notices are configured for OPoint.

## 3. Existing OPoint Android app

1. In the existing OPoint Firebase project, open the registered Android app.
2. Confirm the exact application ID: `com.otya.opoint`.
3. Confirm the Firebase App ID matches the table above.
4. Download `google-services.json` for the OPoint app. It is a client configuration file with identifiers, not a server service-account private key.
5. Keep the file out of public repositories and apply the team's private build-configuration process.

Do not register `com.otya.omyplay` in this OPoint project. That app belongs to Omy Play.

## 4. Mobile service rollout

FCM HTTP v1 is enabled in the console, but backend delivery is not validated. Configure the following only after client implementation and acceptance testing, with consent where required:
- Firebase Cloud Messaging;
- Firebase App Check;
- Crashlytics;
- Performance Monitoring;
- Analytics, subject to privacy/consent requirements.

Do not enable Firestore or Firebase Storage for the initial OPoint financial backend. Cloudflare D1 remains the financial source of truth; Cloudflare R2 stores business documents and receipts.

## 5. App Check

1. Register the OPoint Android app with App Check.
2. Select Play Integrity for release builds.
3. Add the development/debug provider only for controlled developer builds.
4. Add the production signing certificate SHA-256 fingerprint once the release signing key is established.
5. Start in monitor mode. Review real-device attestation signals before enabling enforcement.
6. App Check supplements authentication and authorisation; it does not replace Otya ID, role checks or transaction controls.

## 6. Server-side FCM credentials

OPoint's Cloudflare Worker needs Firebase Admin credentials to send FCM messages:

1. Create or select a dedicated service account in the OPoint Google Cloud project with only the roles required for FCM.
2. Prefer a workload-identity-based approach where supported. If a service-account key is needed, generate it only for the OPoint project.
3. Store the credential in the OPoint-scoped Cloudflare Secrets Store. Never put it in GitHub, the Flutter app, public configuration, logs or chat.
4. Do not reuse Omy Play's service-account credentials.
5. Restrict access and rotate credentials under a documented process.

## 7. Notification design

- Persist notification intent, target identity/device, event type and delivery state in OPoint D1.
- Use an outbox and Queue consumer to send FCM.
- Use authenticated WebSockets for immediate updates while the application is open.
- FCM payloads should contain only a minimal event reference and safe display text.
- The Android app must fetch current transaction status from OPoint after receiving a notification.
- Never put PINs, full customer references, balances or sensitive payment details in push payloads.

## 8. Values to record (not secrets)

After setup, record these values in a private deployment inventory:
- Firebase project ID;
- Firebase project number / sender ID;
- Firebase Android App ID;
- Android package name (`com.otya.opoint`);
- registered SHA-256 certificate fingerprint;
- App Check enforcement mode.

Do not paste a service-account JSON key or private key into ChatGPT. Enter it directly into Cloudflare Secrets Store.

## 9. Validation before enabling production notifications

- Install a signed OPoint build on a real Android device.
- Confirm App Check attestation is received by the backend.
- Register and refresh an FCM token.
- Send a test notification to that device from the OPoint backend.
- Test foreground, background, force-stopped and token-rotation cases.
- Confirm duplicate Queue delivery does not create duplicate business actions.
- Confirm the notification opens the right OPoint screen and the displayed transaction state comes from the API.


## 10. Omy Play identity (separate project)

Omy Play's dedicated Firebase registration is confirmed:

- Project ID: `omyplay-otya-prod`
- Project number / sender ID: `181484175543`
- Android App ID: `1:181484175543:android:b7eae0234df6eb7e370d32`
- Android package: `com.otya.omyplay`

Its `google-services.json` is not committed to this public repository. The Omy Play CI signing SHA-1 and SHA-256 fingerprints are now registered in its own Firebase project; the Play-distributed certificate, if different, must also be verified before enforcement. See the Omy Play repository's `docs/ANDROID_SIGNING_SHA.md`.
