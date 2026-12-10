# Aftenza apps (Expo)

Two apps, one codebase each, running on **Android, iOS and web**:

| Folder | App | Package id (not final until confirmed) |
|---|---|---|
| `CustomerApp/` | **Aftenza** | `com.aftenza.customer` |
| `EngineerApp/` | **Aftenza Engineer** | `com.aftenza.engineer` |
| `shared/` | `@aftenza/shared`: API client, login session, UI kit, maps, payments, formatters | — |

Expo SDK 58, Expo Router (`src/app/` = screens), Tailwind classes through **Uniwind** (same class names as the web panels).
Backend: `https://aftenza.com/api` (production).

## First-time setup (once per laptop)

```bash
cd Apps
npm install          # one install for both apps (npm workspaces)
npm i -g eas-cli     # cloud builds and OTA updates
eas login
```

## Run on your phone

```bash
cd Apps/CustomerApp        # or EngineerApp
cp .env.example .env       # then put your laptop's IP in it (ipconfig)
npm start                  # QR code in the terminal
```

- **Expo Go** (Play Store / App Store): scan the QR. Everything works except push notifications, online payment
  (Razorpay), the complaint mic and the engineer's background location — those need a development build.
- **Development build** (recommended once): `npm run build:dev:android`, install the APK from the link, then `npm start`
  and open it from the dev build. Rebuild only when a native library is added.
- Phone on another network: `npm run start:tunnel`. Backend must still be reachable (local IP on the same WiFi, or
  `cloudflared tunnel --url http://localhost:5000`).
- Web: press `w`, or `npm run web`.

Local backend checklist: laptop and phone on the same WiFi · `EXPO_PUBLIC_API_URL=http://<laptop-ip>:5000/api` · Windows
firewall allows port 5000.

## Before the first cloud build

1. Confirm the package ids in `app.config.ts` (`APP_ID`). They can never change after store release.
2. In each app folder: `eas init` → copy the printed project id into the EAS env var `EAS_PROJECT_ID` (or into
   `EAS_PROJECT_ID` in `app.config.ts`). It enables builds and OTA updates.
3. EAS environment variables (expo.dev → project → Environment variables), per environment:
   - `EXPO_PUBLIC_API_URL` = `https://aftenza.com/api` for **production** (and preview if it should hit the live server)
   - `GOOGLE_MAPS_ANDROID_KEY` (Maps SDK for Android) — maps on Android builds
   - `EXPO_PUBLIC_GOOGLE_MAPS_KEY` (Maps JavaScript + Places + Geocoding) — maps on the web build
4. Firebase push — see below.

## Builds (in Expo's cloud — nothing heavy on the laptop)

| Command (inside an app folder) | Gives you |
|---|---|
| `npm run build:dev:android` | Development APK (live reload from your laptop) |
| `npm run build:preview:android` | Installable test APK |
| `npm run build:prod:android` | Play Store AAB |
| `eas build --profile production-apk -p android` | Production APK for direct sharing |
| `npm run build:prod:ios` | App Store IPA (needs the Apple Developer account) |

## Over-the-air updates (no new APK / AAB)

```bash
npm run update:prod      # = eas update --channel production --environment production
```

Takes the API URL from the EAS **production** environment, never from your local `.env`, so a laptop IP can't reach
users. Users get the update the next time they open the app.

OTA covers JS / UI / images. **A new store build is needed** after: adding a native library, changing permissions,
icon, splash, app name or package id, or upgrading the Expo SDK. Bump `version` in `app.config.ts` when you do —
`runtimeVersion` follows it, so old installs never receive an update they can't run.

## Firebase push (Android wired, iOS later)

- Firebase project **aftenza**. `google-services.json` (both Android apps) and `GoogleService-Info.plist` sit in each app
  folder; `app.config.ts` picks them up. Backend sends with `FIREBASE_SERVICE_ACCOUNT` (firebase-admin).
- `shared/lib/push.ts` uses `expo-notifications`: after login it asks permission, reads the device token (on Android
  this is the FCM token) and saves it with `POST /notifications/fcm-token`; logout removes it. Tapping a notification
  opens the screen from `data.link`.
- Android channels: `servoshakti` (updates) and, in the engineer app, `offers` (rings with `assets/sounds/ring.wav`).
  The backend sends engineer `offer` / `assignment` pushes to `offers`.
- iOS (later): upload the APNs .p8 key in Firebase and switch iOS to an FCM token (e.g. `@react-native-firebase/messaging`),
  since `getDevicePushTokenAsync` returns an APNs token there.
- Test with a preview / development build — push never works in Expo Go.

## Store rules already applied

See `STORE_SUBMISSION_GUIDELINES.md`. In code: system photo / document pickers (no gallery permissions), camera-only
permission, foreground-only location for customers, engineer background location only while Online with a
disclosure screen and a visible notification, offer ringing only in the foreground, native Razorpay SDK
(checkout.js on web), in-app account deletion in both apps.

Open item: the reviewer demo phone/OTP for both stores (the backend's `STATIC_OTP_PHONE` can serve as it).

## Address search and road routes

Phones search addresses and draw road routes through the backend (`/api/maps`), so no Google key ships in the apps.
Set `GOOGLE_MAPS_SERVER_KEY` in the backend `.env` on the VPS (Google Cloud key with **Places API (New)** and
**Routes API** enabled; restrict it to the VPS IP). Without it, search hides itself and routes fall back to a straight
line. The web build keeps using `EXPO_PUBLIC_GOOGLE_MAPS_KEY` for its maps.
