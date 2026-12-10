import { existsSync } from 'node:fs';
import type { ExpoConfig } from 'expo/config';

// Aftenza engineer app. Android, iOS and web from this one project.
//
// APP_VARIANT is set per build profile in eas.json: development | preview | production.
// Production talks to https://aftenza.com/api only; the others may also use plain-http local backends.

const VARIANT = process.env.APP_VARIANT || 'development';
const IS_PROD = VARIANT === 'production';

// Package / bundle id. Proposed, NOT final until confirmed — it can never change once the app is on the stores.
const APP_ID = 'com.aftenza.engineer';

// Expo project id (expo.dev, account ratnesh_01) used for builds and OTA updates.
const EAS_PROJECT_ID = process.env.EAS_PROJECT_ID || '5b4ed834-ae33-45fc-a761-f25915c45d56';

// Firebase (push). Added automatically once the files are dropped into this folder.
const ANDROID_FIREBASE = existsSync('./google-services.json') ? './google-services.json' : undefined;
const IOS_FIREBASE = existsSync('./GoogleService-Info.plist') ? './GoogleService-Info.plist' : undefined;

const config: ExpoConfig = {
  name: 'Aftenza Engineer',
  slug: 'aftenza-engineer',
  scheme: 'aftenza-engineer',
  // 1.1.0: native job-offer card over other apps (modules/offer-overlay). OTA updates for 1.0.0 do not reach it.
  version: '1.1.0',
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
      ...(IS_PROD ? {} : { NSAppTransportSecurity: { NSAllowsLocalNetworking: true } }),
    },
  },
  android: {
    package: APP_ID,
    adaptiveIcon: { foregroundImage: './assets/adaptive-icon.png', backgroundColor: '#ffffff' },
    googleServicesFile: ANDROID_FIREBASE,
    // Background location only while the engineer is Online, with a visible notification (store guideline §2).
    permissions: [
      'ACCESS_COARSE_LOCATION',
      'ACCESS_FINE_LOCATION',
      'ACCESS_BACKGROUND_LOCATION',
      'FOREGROUND_SERVICE',
      'FOREGROUND_SERVICE_LOCATION',
      'CAMERA',
      'VIBRATE',
      // job-offer card over other apps; a special permission the engineer turns on in settings (store guideline §1)
      'SYSTEM_ALERT_WINDOW',
    ],
    // store rules: no media-playback service / full-screen intents for offer ringing, no broad gallery access
    blockedPermissions: [
      'android.permission.READ_MEDIA_IMAGES',
      'android.permission.READ_MEDIA_VIDEO',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.RECORD_AUDIO',
      'android.permission.USE_FULL_SCREEN_INTENT',
      'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK',
    ],
  },
  web: {
    bundler: 'metro',
    output: 'single',
    favicon: './assets/favicon.png',
    name: 'Aftenza Engineer',
    themeColor: '#1456d8',
  },
  plugins: [
    'expo-router',
    'expo-font',
    'expo-image',
    'expo-web-browser',
    'expo-sharing',
    ['expo-splash-screen', { image: './assets/splash-icon.png', imageWidth: 200, backgroundColor: '#ffffff' }],
    ['expo-location', {
      locationWhenInUsePermission: 'Aftenza Engineer uses your location to show nearby jobs, check you are at the customer site and guide you there.',
      locationAlwaysAndWhenInUsePermission: 'While you are Online, Aftenza Engineer shares your location even when the app is closed so new jobs near you can be sent to you. It stops when you go Offline.',
      isAndroidBackgroundLocationEnabled: true,
      isAndroidForegroundServiceEnabled: true,
      isIosBackgroundLocationEnabled: true,
    }],
    ['expo-camera', { cameraPermission: 'Aftenza Engineer uses the camera to scan product QR stickers and take job evidence photos.', recordAudioAndroid: false }],
    ['expo-image-picker', {
      photosPermission: 'Aftenza Engineer lets you attach photos of the product, invoice and finished work to a job.',
      cameraPermission: 'Aftenza Engineer uses the camera to take job evidence photos and your profile selfie.',
      microphonePermission: false,
    }],
    ['expo-audio', { microphonePermission: false }],
    // Google Maps on Android needs a key (Maps SDK for Android) set as an EAS environment variable; iOS uses Apple Maps.
    ['react-native-maps', { androidGoogleMapsApiKey: process.env.GOOGLE_MAPS_ANDROID_KEY }],
    // FCM push on Android (google-services.json). Channels 'servoshakti' (updates) and 'offers' (job assigned, ring.wav)
    // match the channelId the backend sends. Job offers come data-only and ring natively on 'offers_v3' /
    // 'offers_v3_quiet' with
    // offer_ring.mp3 (modules/offer-overlay; the app's current copy is played, this bundled one is the fallback).
    ['expo-notifications', {
      icon: './assets/notification-icon.png',
      color: '#1456d8',
      defaultChannel: 'servoshakti',
      sounds: ['./assets/sounds/ring.wav', './assets/sounds/offer_ring.mp3'],
    }],
    ['expo-build-properties', { android: { usesCleartextTraffic: !IS_PROD } }],
  ],
};

export default config;
