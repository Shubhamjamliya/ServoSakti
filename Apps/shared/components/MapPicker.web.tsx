import { createElement, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { LocateFixed } from 'lucide-react-native';
import { api } from '../lib/api';
import { getPosition } from '../lib/geo';
import { INDIA_CENTER, loadGoogleMaps, mapsEnabled, parsePlace } from '../lib/googleMaps.web';
import type { Place } from '../lib/place';
import { Button, Note, Text } from '../ui';

/** Web: Google Maps JS with place search, draggable pin and the service zones (same as the web panels). */
export default function MapPicker({ value, onPick, height = 260 }: { value: { lat: number; lng: number } | null; onPick: (p: Place) => void; height?: number }) {
  const mapEl = useRef<HTMLDivElement | null>(null);
  const searchEl = useRef<HTMLInputElement | null>(null);
  const map = useRef<any>(null);
  const marker = useRef<any>(null);
  const geocoder = useRef<any>(null);
  const pick = useRef(onPick);
  pick.current = onPick;
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [zone, setZone] = useState<any>(null);
  const enabled = mapsEnabled();

  const checkZone = async (lat: number, lng: number) => {
    try { setZone(await api(`/zones/detect?lat=${lat}&lng=${lng}`)); } catch { setZone(null); }
  };

  const place = (lat: number, lng: number) => {
    marker.current?.setVisible(true);
    marker.current?.setPosition({ lat, lng });
    map.current?.panTo({ lat, lng });
    checkZone(lat, lng);
    if (geocoder.current) geocoder.current.geocode({ location: { lat, lng } }, (results: any, status: string) => pick.current(parsePlace(status === 'OK' ? results[0] : null, lat, lng)));
    else pick.current({ lat, lng, line: '', city: '', state: '', pincode: '' });
  };

  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    loadGoogleMaps().then((maps) => {
      if (cancelled || !mapEl.current) return;
      const start = value ? { lat: value.lat, lng: value.lng } : INDIA_CENTER;
      map.current = new maps.Map(mapEl.current, { center: start, zoom: value ? 16 : 5, streetViewControl: false, mapTypeControl: false, fullscreenControl: false, gestureHandling: 'greedy' });
      marker.current = new maps.Marker({ map: map.current, position: start, draggable: true, visible: !!value });
      geocoder.current = new maps.Geocoder();
      api('/zones/public').then(({ items }) => {
        items.forEach((z: any) => new maps.Polygon({ map: map.current, paths: z.coordinates.map((c: any) => ({ lat: c.latitude, lng: c.longitude })), strokeColor: '#16a34a', strokeWeight: 1.5, fillColor: '#16a34a', fillOpacity: 0.08, clickable: false }));
      }).catch(() => {});
      map.current.addListener('click', (e: any) => place(e.latLng.lat(), e.latLng.lng()));
      marker.current.addListener('dragend', (e: any) => place(e.latLng.lat(), e.latLng.lng()));
      if (searchEl.current) {
        const ac = new maps.places.Autocomplete(searchEl.current, { componentRestrictions: { country: 'in' }, fields: ['geometry', 'formatted_address', 'address_components'] });
        ac.addListener('place_changed', () => {
          const p = ac.getPlace();
          if (!p?.geometry) return;
          const lat = p.geometry.location.lat();
          const lng = p.geometry.location.lng();
          marker.current.setVisible(true);
          map.current.setZoom(16);
          marker.current.setPosition({ lat, lng });
          map.current.panTo({ lat, lng });
          checkZone(lat, lng);
          pick.current(parsePlace(p, lat, lng));
        });
      }
      if (value) checkZone(value.lat, value.lng);
      setReady(true);
    }).catch((e) => setError(e.message));
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const locate = async () => {
    try {
      const pos = await getPosition();
      setError('');
      map.current?.setZoom(16);
      place(pos.lat, pos.lng);
    } catch {
      setError('Could not get your location. Allow location access or search for the address.');
    }
  };

  return (
    <View className="gap-2">
      {enabled && createElement('input', {
        ref: searchEl,
        placeholder: 'Search your address, area or landmark',
        style: { height: 44, borderRadius: 12, border: '1px solid #d8e0ed', padding: '0 12px', fontSize: 14, fontFamily: 'PlusJakartaSans_500Medium', outline: 'none' },
      })}
      {enabled ? (
        <View className="relative overflow-hidden rounded-xl border border-[#e2e8f0]" style={{ height }}>
          {createElement('div', { ref: mapEl, style: { width: '100%', height: '100%' } })}
          {!ready && !error && <View className="absolute inset-0 items-center justify-center bg-neutral-50"><Text className="text-[13px] text-neutral-500">Loading map...</Text></View>}
        </View>
      ) : (
        <View className="rounded-xl border border-dashed border-[#d7deea] p-3">
          <Text className="text-[12px] text-neutral-500">Map search is off (no Google Maps key). Use "Use my current location" and type the address below.</Text>
        </View>
      )}
      <Button variant="secondary" size="sm" icon={LocateFixed} onPress={locate} className="self-start">Use my current location</Button>
      {error ? <Text className="text-[12px] text-red-600">{error}</Text> : null}
      {zone?.status === 'IN_SERVICE' && <Note tone="bg-green-50 text-green-700">We serve this location — zone: {zone.zone.name}</Note>}
      {zone?.status === 'OUT_OF_SERVICE' && <Note tone="bg-red-50 text-red-700">Sorry, we do not serve this location yet.</Note>}
    </View>
  );
}
