import { useCallback, useEffect, useRef, useState } from 'react';
import * as Location from 'expo-location';
import { api } from './api';

export type LatLng = { lat: number; lng: number };

// Foreground ("while using the app") location only. Background location for engineers on duty is separate
// (EngineerApp, started only when they go Online — see STORE_SUBMISSION_GUIDELINES.md §2).

async function ensurePermission() {
  const { granted } = await Location.requestForegroundPermissionsAsync();
  if (!granted) throw new Error('Allow location access to continue');
}

/** Resolves to { lat, lng } from the device GPS, or rejects with a readable message. */
export async function getPosition(): Promise<LatLng> {
  await ensurePermission();
  const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
  return { lat: p.coords.latitude, lng: p.coords.longitude };
}

/** Great-circle distance in km between two { lat, lng } points (null if either is missing). */
export const haversineKm = (a?: Partial<LatLng> | null, b?: Partial<LatLng> | null) => {
  if (a?.lat == null || b?.lat == null || a.lng == null || b.lng == null) return null;
  const rad = (x: number) => (x * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
};

const SYNC_EVERY_MS = 30000;

export type LivePos = LatLng & { accuracy?: number | null; heading?: number | null; speed?: number | null };

/**
 * Watches the device GPS while the screen is open. status: 'pending' | 'granted' | 'denied'.
 * With `sync`, the position is also saved on the engineer's profile (at most every 30 s).
 */
export function useLiveLocation({ sync = false } = {}) {
  const [pos, setPos] = useState<LivePos | null>(null);
  const [status, setStatus] = useState<'pending' | 'granted' | 'denied'>('pending');
  const lastSync = useRef(0);
  const sub = useRef<Location.LocationSubscription | null>(null);

  const start = useCallback(async () => {
    setStatus('pending');
    sub.current?.remove();
    try {
      await ensurePermission();
      sub.current = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: 10000, distanceInterval: 10 }, (p) => {
        const next = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy, heading: p.coords.heading, speed: p.coords.speed };
        setPos(next);
        setStatus('granted');
        if (sync && Date.now() - lastSync.current > SYNC_EVERY_MS) {
          lastSync.current = Date.now();
          api('/engineers/me', { method: 'PATCH', body: { location: { lat: next.lat, lng: next.lng } } }).catch(() => {});
        }
      });
    } catch {
      setStatus('denied');
    }
  }, [sync]);

  useEffect(() => {
    start();
    return () => sub.current?.remove();
  }, [start]);

  return { pos, status, retry: start };
}

/** Turn-by-turn directions in Google Maps (app or website). */
export const directionsUrl = (lat: number, lng: number) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
