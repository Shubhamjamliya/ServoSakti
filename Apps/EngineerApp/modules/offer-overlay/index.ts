import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';

// Job-offer pop-up over other apps + ringing while the engineer app is closed (Android only).
// Native side: android/src/main/java/expo/modules/offeroverlay. Missing on web, iOS and builds older than 1.1.0,
// so every call below is a safe no-op there.

type Native = {
  configure(apiUrl: string | null, token: string | null): void;
  setRingSound(uri: string | null): void;
  sync(): Promise<void>;
  dismiss(): void;
  manufacturer(): string;
  canDrawOverlays(): boolean;
  openOverlaySettings(): boolean;
  isIgnoringBatteryOptimizations(): boolean;
  openBatterySettings(): boolean;
  openAutostartSettings(): boolean;
  openBackgroundPopupSettings(): boolean;
  raiseVolume(): void;
  restoreVolume(): void;
};

const native = Platform.OS === 'android' ? requireOptionalNativeModule<Native>('OfferOverlay') : null;

export const OfferOverlay = {
  available: !!native,
  configure: (apiUrl: string | null, token: string | null) => native?.configure(apiUrl, token),
  setRingSound: (uri: string | null) => native?.setRingSound(uri),
  sync: () => native?.sync() ?? Promise.resolve(),
  dismiss: () => native?.dismiss(),
  manufacturer: () => native?.manufacturer() ?? '',
  canDrawOverlays: () => native?.canDrawOverlays() ?? true,
  openOverlaySettings: () => native?.openOverlaySettings(),
  isIgnoringBatteryOptimizations: () => native?.isIgnoringBatteryOptimizations() ?? true,
  openBatterySettings: () => native?.openBatterySettings(),
  openAutostartSettings: () => native?.openAutostartSettings(),
  openBackgroundPopupSettings: () => native?.openBackgroundPopupSettings(),
  raiseVolume: () => native?.raiseVolume(),
  restoreVolume: () => native?.restoreVolume(),
};
