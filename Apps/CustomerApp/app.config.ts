import { existsSync } from 'node:fs';
import type { ExpoConfig } from 'expo/config';

// Aftenza customer app. Android, iOS and web from this one project.
//
// APP_VARIANT is set per build profile in eas.json: development | preview | production.
// Production talks to https://aftenza.com/api only; the others may also use plain-http local backends.

const VARIANT = process.env.APP_VARIANT || 'development';
const IS_PROD = VARIANT === 'production';

// Package / bundle id. Proposed, NOT final until confirmed — it can never change once the app is on the stores.
const APP_ID = 'com.aftenza.customer';

// Expo project id (expo.dev, account ratnesh_01) used for builds and OTA updates.
const EAS_PROJECT_ID = process.env.EAS_PROJECT_ID || '0631279f-3643-4200-b5b0-49acddfefcb4';

// Firebase (push). Added automatically once the files are dropped into this folder.
const ANDROID_FIREBASE = existsSync('./google-services.json') ? './google-services.json' : undefined;
const IOS_FIREBASE = existsSync('./GoogleService-Info.plist') ? './GoogleService-Info.plist' : undefined;

const config: ExpoConfig = {
  name: 'Aftenza',
  slug: 'aftenza-customer',
  scheme: 'aftenza',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'light',
  backgroundColor: '#f7f9fd',
  // OTA updates only reach builds with the same app version. Bump `version` whenever native code changes
  // (new native library, permission, icon/splash, Expo SDK upgrade) and make a new store build.
  runtimeVersion: { policy: 'appVersion' },
  updates: EAS_PROJECT_ID ? { url: `https://u.expo.dev/${EAS_PROJECT_ID}`, checkAutomatically: 'ON_LOAD', fallbackToCacheTimeout: 0 } : undefined,
  extra: { eas: EAS_PROJECT_ID ? { projectId: EAS_PROJECT_ID } : {} },
  ios: {
    bundleIdentifier: APP_ID,
    supportsTablet: false,
    googleServicesFile: IOS_FIREBASE,
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
      // plain http only to local addresses, and only outside production builds
      ...(IS_PROD ? {} : { NSAppTransportSecurity: { NSAllowsLocalNetworking: true } }),
    },
  },
  android: {
    package: APP_ID,
    adaptiveIcon: { foregroundImage: './assets/adaptive-icon.png', backgroundColor: '#ffffff' },
    googleServicesFile: ANDROID_FIREBASE,
    // RECORD_AUDIO: speaking a complaint to the AI complaint assistant (speech-to-text only, nothing is recorded)
    permissions: ['ACCESS_COARSE_LOCATION', 'ACCESS_FINE_LOCATION', 'CAMERA', 'RECORD_AUDIO'],
    // store rules: no background location, no broad gallery/storage access (system photo picker is used instead)
    blockedPermissions: [
      'android.permission.ACCESS_BACKGROUND_LOCATION',
      'android.permission.READ_MEDIA_IMAGES',
      'android.permission.READ_MEDIA_VIDEO',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.SYSTEM_ALERT_WINDOW',
    ],
    // QR sticker links (https://aftenza.com/p/<code>) open the app when it is installed.
    // Needs https://aftenza.com/.well-known/assetlinks.json with this app's signing certificate (see Apps/README.md).
    intentFilters: [
      { action: 'VIEW', autoVerify: true, data: [{ scheme: 'https', host: 'aftenza.com', pathPrefix: '/p/' }], category: ['BROWSABLE', 'DEFAULT'] },
    ],
  },
  web: {
    bundler: 'metro',
    output: 'single',
    favicon: './assets/favicon.png',
    name: 'Aftenza',
    themeColor: '#1456d8',
  },
  plugins: [
    'expo-router',
    'expo-font',
    'expo-image',
    'expo-web-browser',
    'expo-sharing',
    ['expo-splash-screen', { image: './assets/splash-icon.png', imageWidth: 200, backgroundColor: '#ffffff' }],
    ['expo-location', { locationWhenInUsePermission: 'Aftenza uses your location to fill in your service address and to show how far the engineer is.' }],
    ['expo-camera', { cameraPermission: 'Aftenza uses the camera to scan the QR sticker on your product.', recordAudioAndroid: false }],
    ['expo-image-picker', {
      photosPermission: 'Aftenza lets you choose photos of your product, invoice or warranty card to attach to your account.',
      cameraPermission: 'Aftenza uses the camera to take photos of your product, invoice or warranty card.',
      microphonePermission: false,
    }],
    ['expo-speech-recognition', {
      microphonePermission: 'Aftenza uses the microphone so you can speak your complaint instead of typing it.',
      speechRecognitionPermission: 'Aftenza turns what you say into text for your complaint.',
    }],
    // Google Maps on Android needs a key (Maps SDK for Android) set as an EAS environment variable; iOS uses Apple Maps.
    ['react-native-maps', { androidGoogleMapsApiKey: process.env.GOOGLE_MAPS_ANDROID_KEY }],
    // FCM push on Android (google-services.json); channel 'servoshakti' is the one the backend sends to
    ['expo-notifications', { icon: './assets/notification-icon.png', color: '#1456d8', defaultChannel: 'servoshakti' }],
    ['expo-build-properties', { android: { usesCleartextTraffic: !IS_PROD } }],
  ],
};

export default config;
