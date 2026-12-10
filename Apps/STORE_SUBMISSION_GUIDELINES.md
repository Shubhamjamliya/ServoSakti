# Play Store (AAB) & App Store (IPA) Submission Guidelines

Pre-build checklist for `Apps/CustomerApp` and `Apps/EngineerApp` before generating production `.aab` / `.ipa` builds with EAS. Following these rules prevents Google Play and Apple App Store rejections.

---

## 1. Incoming Job Offer Ringing (`EngineerApp`)
Reference: `frontend/src/shared/lib/useOfferRing.js`

- **DO NOT USE:**
  - Android `FOREGROUND_SERVICE_MEDIA_PLAYBACK` / `foregroundServiceType="mediaPlayback"` (rejected unless the app is a media player).
  - iOS `UIBackgroundModes: ["audio"]` or silent/looping background audio (rejected under Apple Guideline 2.5.4).
  - Android `USE_FULL_SCREEN_INTENT` (restricted on Android 14+ to alarm clocks and VoIP/calling apps).
  - Android `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` (Play-restricted): send the engineer to the app info page instead.
- **USE INSTEAD:**
  - **Background / killed / locked (Android, app 1.1.0+):** the backend sends offers as **data-only** high-priority FCM
    messages. The expo-notifications background task wakes the app and the native module
    `Apps/EngineerApp/modules/offer-overlay` rings at ringer volume until answered / muted / expired, also on the lock
    screen: with the card allowed it loops the app's `offer_ring.mp3` itself next to a quiet notification
    (`offers_v3_quiet`); otherwise an **insistent** notification on `offers_v3` with the bundled copy. It shows the offer card
    over other apps with Accept / Reject / Mute.
  - **`SYSTEM_ALERT_WINDOW` ("Display over other apps") is allowed this way:** it is a special permission the engineer
    turns on in system settings. Explain why first (Home → "Don't miss job offers" card), open
    `ACTION_MANAGE_OVERLAY_PERMISSION`, and keep working without it (ringing notification only). No Play Console
    declaration is needed for it today; re-check the policy before each store release.
  - **iOS:** no overlays exist; high-priority APNs alert with `sound`.
  - **Foreground state:** Play the ringtone/chime with `expo-audio` and `Vibration.vibrate(...)` only while the app is in
    the foreground (media volume raised while ringing, restored afterwards).

---

## 2. Live GPS & Background Location
References: `frontend/src/shared/lib/useLiveLocation.js`, `frontend/src/modules/engineer/duty.jsx`

- **CustomerApp:**
  - **DO NOT** include `ACCESS_BACKGROUND_LOCATION` (Android) or `Always` location usage (iOS).
  - **USE:** Foreground-only location (`ACCESS_FINE_LOCATION` / `WhenInUse` via `expo-location` `requestForegroundPermissionsAsync()`).
- **EngineerApp:**
  - **DO NOT** collect background location silently or outside active duty.
  - **USE:**
    - Foreground location for map/address checks.
    - Start background location (`startLocationUpdatesAsync` with Android `foregroundServiceType="location"` / `FOREGROUND_SERVICE_LOCATION` + persistent notification, e.g. *"You are Online — sharing live location for job dispatch"*) **only when the engineer toggles Online**, and stop it immediately when going Offline or at day-close.
    - Show an **in-app prominent disclosure modal** *before* the OS background location prompt explaining why location is collected when the app is minimized/closed (required by Google Play, along with a Play Console declaration video).

---

## 3. Photos, Camera & Document Uploads
References: `JobDetail.jsx`, `ProductPassport.jsx`, `Profile.jsx`, `ScanQr.jsx`

- **DO NOT USE:**
  - `READ_MEDIA_IMAGES`, `READ_MEDIA_VIDEO`, `READ_EXTERNAL_STORAGE`, or `MANAGE_EXTERNAL_STORAGE` on Android (Google Play Photo & Video Permissions policy rejects broad gallery access for one-off uploads).
  - Generic iOS `Info.plist` permission strings (e.g., *"App needs camera"*).
- **USE INSTEAD:**
  - **Gallery/photos:** Android System Photo Picker via `expo-image-picker` (requires zero `READ_MEDIA_*` permissions).
  - **Invoices / PDFs:** `expo-document-picker` (uses Android Storage Access Framework / iOS Document Picker; no storage permissions needed).
  - **QR scan & live evidence/selfie:** `expo-camera` (`CAMERA` permission only) with clear, specific iOS `NSCameraUsageDescription` / `NSPhotoLibraryUsageDescription` strings.

---

## 4. In-App Account Deletion (Required by Both Stores)
References: `frontend/src/modules/customer/pages/Profile.jsx`, `frontend/src/modules/engineer/pages/Profile.jsx`

- **CustomerApp:** Port the existing `Delete Account` (`DELETE /customers/me`) flow from `Profile.jsx`.
- **EngineerApp:** **Must add** an in-app `Delete Account` (or request deletion) flow in Engineer `Profile` (currently only `DELETE /engineers/me/changes` exists).
- Also provide a **public web URL** for account/data deletion in Google Play Console's Data Safety form.

---

## 5. Payments (`razorpay.js`, Wallet, Service Requests, Urgent Holds)
Reference: `frontend/src/shared/lib/razorpay.js`

- **DO NOT USE:** Generic WebView wrappers around `checkout.js` on native (breaks UPI intents like `upi://`, `tez://`, `phonepe://` and risks Apple Guideline 2.1 / 4.0 rejections).
- **USE INSTEAD:**
  - `react-native-razorpay` native SDK on Android/iOS (keep `razorpay.js` for `.web.tsx`).
  - Keep copy and App Review notes clear that payments are for **physical, in-person field/repair services** (exempt from Apple IAP under Guideline 3.1.3(e)). Avoid wording like "buy in-app coins/credits".

---

## 6. Over-the-Air (OTA) Updates (`eas update`)
- Use `eas update` **only** for JS/UI/asset bugfixes and styling updates (never to change app purpose or bypass store review).
- Always configure `runtimeVersion` (`appVersion` or `fingerprint`) in `app.json` / `app.config.ts` so OTA bundles never load on an incompatible native binary.

---

## 7. Pre-Submission Store Checklist (Both Apps)
- **Demo reviewer login:** Both apps use phone + 4-digit OTP. Maintain a whitelisted test phone number + static OTP on the backend for both Customer and Engineer roles and include them in Apple App Review & Google Play App Access instructions.
- **Push notifications (`push.ts`):** Request notification permission after login (or via a soft pre-prompt), not on cold-launch splash before the user has context.
- **Package queries & installs:** Never add `REQUEST_INSTALL_PACKAGES` or `QUERY_ALL_PACKAGES` on Android. Declare only specific `<queries>` schemes (e.g., `geo:`, `https:`, needed UPI schemes) if opening external apps.
- **iOS Privacy Manifest & Play Data Safety:** Ensure `PrivacyInfo.xcprivacy` (via Expo SDK / config plugins) and Play Console Data Safety accurately declare AsyncStorage (`UserDefaults`), Firebase FCM, location, camera, and phone auth.
