// Google Maps JavaScript loader for the web build (same as frontend/src/shared/lib/googleMaps.js).
// Key: EXPO_PUBLIC_GOOGLE_MAPS_KEY (Maps JavaScript, Places and Geocoding APIs enabled).
import { mapsKey } from './config';

let pending: Promise<any> | null = null;

export const mapsEnabled = () => Boolean(mapsKey());

export function loadGoogleMaps(): Promise<any> {
  const w = window as any;
  if (!mapsKey()) return Promise.reject(new Error('Google Maps key is not configured (EXPO_PUBLIC_GOOGLE_MAPS_KEY)'));
  if (w.google?.maps?.places) return Promise.resolve(w.google.maps);
  if (pending) return pending;
  pending = new Promise((resolve, reject) => {
    const cb = `__sfMapsReady${Date.now()}`;
    w[cb] = () => { delete w[cb]; resolve(w.google.maps); };
    const s = document.createElement('script');
    s.src = `https://maps.googleapis.com/maps/api/js?key=${mapsKey()}&libraries=places,geometry&callback=${cb}`;
    s.async = true;
    s.onerror = () => { pending = null; reject(new Error('Failed to load Google Maps')); };
    document.head.appendChild(s);
  });
  return pending;
}

export const INDIA_CENTER = { lat: 22.9734, lng: 78.6569 };

/** Turns a Geocoder result into the address fields the app stores. */
export function parsePlace(result: any, lat: number, lng: number) {
  const part = (type: string) => result?.address_components?.find((c: any) => c.types.includes(type))?.long_name || '';
  return {
    lat, lng,
    line: result?.formatted_address || '',
    city: part('locality') || part('administrative_area_level_3') || part('administrative_area_level_2'),
    state: part('administrative_area_level_1'),
    pincode: part('postal_code'),
  };
}
