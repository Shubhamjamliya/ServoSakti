import { Platform } from 'react-native';
import * as Location from 'expo-location';
import { api } from './api';
import { getPosition, type LatLng } from './geo';

export type Place = LatLng & { line: string; city: string; state: string; pincode: string; zoneName?: string };

/** Address fields for a point. Native uses the phone's geocoder (no API key); web falls back to coordinates. */
export async function reverseGeocode({ lat, lng }: LatLng): Promise<Place> {
  const fallback: Place = { lat, lng, line: `Lat: ${lat.toFixed(4)}, Lng: ${lng.toFixed(4)}`, city: '', state: '', pincode: '' };
  if (Platform.OS === 'web') return fallback;
  try {
    const [a] = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
    if (!a) return fallback;
    const line = a.formattedAddress || [a.name, a.street, a.district, a.city, a.region, a.postalCode].filter(Boolean).join(', ');
    return { lat, lng, line: line || fallback.line, city: a.city || a.subregion || '', state: a.region || '', pincode: a.postalCode || '' };
  } catch {
    return fallback;
  }
}

/** The device's current position with address fields and the service zone it falls in. */
export async function currentPlace(): Promise<Place> {
  const pos = await getPosition();
  const place = await reverseGeocode(pos);
  try {
    const z = await api(`/zones/detect?lat=${pos.lat}&lng=${pos.lng}`);
    if (z?.zone?.name) place.zoneName = z.zone.name;
  } catch { /* outside every zone: the server says so when booking */ }
  return place;
}
