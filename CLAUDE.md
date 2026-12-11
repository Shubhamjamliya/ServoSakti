# Servoshakti FieldForce — project context for agents

Multi-company OEM, warranty & field-service platform. One backend, several frontends.
Read this before changing anything in `frontend/` or `Apps/`.

## Repo layout

| Path | What | Stack | Platforms |
|---|---|---|---|
| `backend/` | Single shared API for every panel/app | Express, MongoDB (mongoose), socket.io, firebase-admin (FCM), node-cron jobs, Cloudinary | Server |
| `frontend/` | Web panels — module per role in `src/modules/{admin,vendor,oem,customer,engineer,auth}` | Vite + React 19, Tailwind 4, react-router 7, Radix UI | Web only |
| `Apps/CustomerApp/` | Customer app "Aftenza" (products, service requests, tracking, wallet, complaints) | Expo SDK 58 + Expo Router + Uniwind | Android / iOS / Web |
| `Apps/EngineerApp/` | Engineer app "Aftenza Engineer" (duty, offers, jobs, eFSR, QR, earnings) | Same as CustomerApp | Android / iOS / Web |
| `Apps/shared/` | `@aftenza/shared`: API, session, UI kit, maps, payments | TS | — |

Shared web helpers live in `frontend/src/shared/` (`lib/api.js`, `push.js`, `useLiveLocation.js`, `razorpay.js`, `googleMaps.js`, `qr.js`, ...).

## Current state (as of 2026-12-08)

- `Apps/CustomerApp` and `Apps/EngineerApp` are **Expo SDK 58** apps (npm workspace at `Apps/`, shared code in
  `Apps/shared` = `@aftenza/shared`). All customer and engineer screens are ported from
  `frontend/src/modules/{customer,engineer}`; both apps type-check, pass `expo-doctor` and bundle for Android + web.
  How to run / build / update: `Apps/README.md`.
- Styling: Uniwind (Tailwind 4 classes on RN components). Always use `Text` from `@aftenza/shared/ui` (maps
  `font-bold` etc. to Plus Jakarta Sans files, `truncate` → numberOfLines). No `grid`/`hover:` on native — use flex.
- Platform splits use `.web.tsx` files: maps (`MapPicker`, `RouteMap`), Razorpay (`razorpay.web.ts`), dates, files, confirm.
- Backend additions for the apps: `DELETE /api/engineers/me` (refuses with open jobs / wallet money / held hold,
  then anonymises and frees the phone) and `/api/maps/{autocomplete,place/:id,route}` (Google Places New + Routes
  through `GOOGLE_MAPS_SERVER_KEY`; 503 without it and the apps fall back). Complaint mic: `expo-speech-recognition`.
- Push: Firebase project `aftenza`; Android push wired with `expo-notifications` (FCM token, channels `servoshakti` + engineer `offers`). iOS push not wired (needs APNs key + FCM token).
- Engineer job offers (app 1.1.0+): backend sends them **data-only** (`push.service.js` `buildOfferMessage`, plus silent
  `offer_closed`); `src/features/offerAlerts.tsx` background task → native `modules/offer-overlay` rings (insistent,
  channel `offers_v3`; the ring file `assets/sounds/offer_ring.mp3` can change over OTA) and shows the Accept/Reject/Mute card over other apps (`SYSTEM_ALERT_WINDOW`, user-granted).
  Native changes to that module need a new build; JS changes ship OTA.
- Pricing (client-confirmed Dec 2026, `pricing.service.js`): breakdowns and products not in the list are **visit + quote**
  — the customer pays the zone's fixed visit charge (`Zone.visitCharge`, else `Setting.pricing.defaultVisitCharge`; no
  distance pricing), the engineer quotes labour + parts (custom lines allowed) on site, quotes above
  `pricing.quoteApprovalLimit` go to admin (`quote.status: 'admin_review'`) first, rejected / unanswered = visit charge only.
  Listed installation / PM keep fixed `PriceCard` prices. Payouts are one **commission %** rule for every job
  (`pricing.commission`, `settlement.service.js`); rate cards are no longer used for payouts. Products carry `area`,
  `group` (Electrical / Electronics / Machinery) and optional typed `productTypeName`. AI label scan: `POST /api/ai/scan-label`
  (`ai.service.js`, Google Gemini REST, key `AI_API`, optional `AI_MODEL`, default `gemini-2.5-flash`).
- Not done yet: package ids unconfirmed, EAS project ids not created. The web panels' customer/engineer
  modules in `frontend/` are still live — retire them only after the Expo web builds are deployed.
- Web env vars (panels): `VITE_API_URL`, `VITE_GOOGLE_MAPS_API_KEY`, `VITE_GOOGLE_MAP_ID`, `VITE_FIREBASE_*`.
  Apps: `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_GOOGLE_MAPS_KEY`, `GOOGLE_MAPS_ANDROID_KEY`, `EAS_PROJECT_ID`, `APP_VARIANT`.

## Branding & production config

| | CustomerApp | EngineerApp |
|---|---|---|
| Display name | **Aftenza** | **Aftenza Engineer** |
| Package / bundle id (proposed, confirm before first store build) | `com.aftenza.customer` | `com.aftenza.engineer` |
| Logo source (1254×1254, black on white, no alpha) | `Apps/CustomerApp/assets/branding/logo.png` | `Apps/EngineerApp/assets/branding/logo.png` (mark + "Engineer" wordmark — this is the official engineer logo; use it for the app icon, splash and login) |

- Production domain: **https://aftenza.com**. Production API base URL: **`https://aftenza.com/api`** (confirmed — e.g. `GET /api/branding` returns 200).
- Production `EXPO_PUBLIC_API_URL` is stored as an EAS environment variable (`production` environment), never in local `.env`;
  publish OTA with `eas update --channel production --environment production` so a local IP can never ship to users.
- Product name in older code/docs is "Servoshakti"; user-facing app branding is "Aftenza".

## Target architecture (decided — migration in progress)

Goal: **one codebase per app → Android + iOS + Web**, so a change reflects everywhere, with
cloud builds and over-the-air updates.

```
Apps/
  shared/        API client, socket, auth helpers, constants, formatters (used by both apps)
  CustomerApp/   Expo (Expo Router) → Android + iOS + Web
  EngineerApp/   Expo (Expo Router) → Android + iOS + Web
frontend/        Admin / Vendor / OEM panels only (customer & engineer modules retired after port)
backend/         unchanged
```

Decisions:
- **Expo (managed, Expo Router)** replaces the bare RN CLI + Vite setup. Write screens with RN primitives
  (`View`, `Text`, `Pressable`); use `.web.tsx` / `.native.tsx` only where a platform truly differs
  (e.g. maps, Razorpay, QR scanning).
- **Web** for customer/engineer = `npx expo export -p web` (static output, deploy like any SPA).
- **Builds** in the cloud with EAS Build (`eas build`) — no Android Studio / Xcode on the dev laptop.
  Profiles in `eas.json`: `development` (dev client), `preview` (installable APK), `production` (AAB / IPA).
- **OTA updates** with EAS Update (`eas update --branch production`). JS/UI/assets ship OTA; a new
  store build is required for native changes (new native library, permissions, icon/splash,
  package id, Expo SDK upgrade). Use `runtimeVersion` policy `appVersion` or `fingerprint` so OTA
  updates never reach an incompatible binary.
- **Push: keep Firebase FCM** via `@react-native-firebase/app` + `messaging` config plugins
  (`google-services.json`, `GoogleService-Info.plist`; APNs key uploaded in Firebase for iOS).
  Backend `firebase-admin` stays as is. FCM does **not** run in Expo Go — test with a
  development build (`eas build --profile development`) or a preview APK.
- Testing on device: install the dev build once, then `npx expo start` for live reload.

Migration order: shared package → CustomerApp (port from `frontend/src/modules/customer`) →
EngineerApp (port from `frontend/src/modules/engineer`) → FCM wiring → `eas.json` + EAS Update →
preview APK test → store builds → remove customer/engineer modules from `frontend/`.

## Conventions

- Don't run jest during feature work unless asked.
- API base URL in apps must come from config (`app.config` / `EXPO_PUBLIC_API_URL`), never hard-coded.
- Keep the backend API contract shared: if an endpoint changes, update web panels and both apps.
- Before building `.aab` / `.ipa` store binaries, check `Apps/STORE_SUBMISSION_GUIDELINES.md` for Play Store & App Store compliance (no `mediaPlayback` FGS / background `audio` for offer ringing, no background location in CustomerApp, System Photo Picker instead of `READ_MEDIA_IMAGES`, in-app account deletion in both apps, native Razorpay SDK, and demo OTP credentials).
