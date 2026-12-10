import { useEffect, useRef, useState } from 'react';
import { api } from './api';
import { haversineKm, type LatLng } from './geo';
import type { Place } from './place';

// Google Places search and road routes through the backend (/api/maps), so no Maps key ships in the apps.
// When the server has no key (503) callers fall back: tap-on-map for addresses, straight line for routes.

export type Suggestion = { placeId: string; title: string; subtitle: string };

/** One token per search, reused for the details call, so Google bills it as a single session. */
export const newSearchSession = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;

export async function searchPlaces(q: string, session: string, near?: LatLng | null): Promise<Suggestion[]> {
  const params = new URLSearchParams({ q, session });
  if (near) { params.set('lat', String(near.lat)); params.set('lng', String(near.lng)); }
  const { items } = await api(`/maps/autocomplete?${params}`);
  return items;
}

export const placeDetails = (placeId: string, session: string): Promise<Place> => api(`/maps/place/${encodeURIComponent(placeId)}?session=${session}`);

export type Route = { distanceText: string; durationText: string; points: LatLng[]; approx?: boolean };

const REFRESH_KM = 0.3; // re-route after moving this far
const REFRESH_MS = 120000; // or after this long, for traffic

/**
 * Road route from the engineer to the customer, refreshed as the engineer moves (not on every GPS tick, to keep
 * Google costs down). Falls back to a straight line with `approx: true`.
 */
export function useRoute(origin?: LatLng | null, destination?: LatLng | null) {
  const [route, setRoute] = useState<Route | null>(null);
  const last = useRef<{ from: LatLng; to: LatLng; at: number } | null>(null);
  const unavailable = useRef(false);

  useEffect(() => {
    if (!origin || !destination) { setRoute(null); return undefined; }
    const straight = (): Route => {
      const km = haversineKm(origin, destination) ?? 0;
      return { distanceText: `${km.toFixed(1)} km`, durationText: '', points: [origin, destination], approx: true };
    };
    const prev = last.current;
    const sameTarget = prev && prev.to.lat === destination.lat && prev.to.lng === destination.lng;
    const moved = prev ? haversineKm(prev.from, origin) ?? 0 : Infinity;
    if (sameTarget && moved < REFRESH_KM && Date.now() - prev.at < REFRESH_MS) return undefined;
    if (!sameTarget) setRoute(null);
    last.current = { from: origin, to: destination, at: Date.now() };
    if (unavailable.current) { setRoute(straight()); return undefined; }

    let live = true;
    api(`/maps/route?from=${origin.lat},${origin.lng}&to=${destination.lat},${destination.lng}`)
      .then((r: Route) => { if (live) setRoute(r); })
      .catch((e) => {
        if (/not configured/i.test(e.message)) unavailable.current = true;
        if (live) setRoute(straight());
      });
    return () => { live = false; };
  }, [origin?.lat, origin?.lng, destination?.lat, destination?.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  return route;
}
