import { Platform } from 'react-native';
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { api } from '@aftenza/shared/lib/api';

// Live location while the engineer is Online, also when the app is in the background
// (STORE_SUBMISSION_GUIDELINES.md §2): started only by going Online, with a visible notification,
// stopped on Offline / logout. Needs a development or store build — Expo Go and web keep foreground-only tracking.

export const TASK = 'aftenza-duty-location';
const SYNC_EVERY_MS = 30000;
let lastSync = 0;

// Must be defined at module scope, before the app renders: the root layout imports this file.
if (Platform.OS !== 'web') {
  TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
    if (error || !data?.locations?.length || Date.now() - lastSync < SYNC_EVERY_MS) return;
    lastSync = Date.now();
    const { latitude: lat, longitude: lng } = data.locations[data.locations.length - 1].coords;
    await api('/engineers/me', { method: 'PATCH', body: { location: { lat, lng } } }).catch(() => {});
  });
}

/** True when background tracking can run here (a real build on a phone). */
export async function backgroundSupported() {
  if (Platform.OS === 'web') return false;
  return TaskManager.isAvailableAsync();
}

/** Asks for "Allow all the time" (after the in-app disclosure) and starts the foreground service. */
export async function startDutyTracking() {
  if (!(await backgroundSupported())) return false;
  const fg = await Location.requestForegroundPermissionsAsync();
  if (!fg.granted) throw new Error('Allow location access to go online');
  const bg = await Location.requestBackgroundPermissionsAsync();
  if (!bg.granted) return false; // keeps working while the app is open
  if (await Location.hasStartedLocationUpdatesAsync(TASK)) return true;
  await Location.startLocationUpdatesAsync(TASK, {
    accuracy: Location.Accuracy.Balanced,
    timeInterval: SYNC_EVERY_MS,
    distanceInterval: 50,
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: 'You are Online',
      notificationBody: 'Sharing live location for job dispatch. Go Offline to stop.',
      notificationColor: '#1456d8',
    },
  });
  return true;
}

export async function stopDutyTracking() {
  if (!(await backgroundSupported())) return;
  if (await Location.hasStartedLocationUpdatesAsync(TASK).catch(() => false)) await Location.stopLocationUpdatesAsync(TASK).catch(() => {});
}
