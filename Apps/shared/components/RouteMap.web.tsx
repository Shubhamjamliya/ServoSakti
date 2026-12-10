import { createElement, useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { MapPin } from 'lucide-react-native';
import type { LatLng } from '../lib/geo';
import type { Route } from '../lib/mapsApi';
import { loadGoogleMaps, mapsEnabled } from '../lib/googleMaps.web';
import { C, Text } from '../ui';

/** Web build: Google Maps JS with the same road route as the phone (from useRoute). */
export default function RouteMap({ origin, destination, route, height = 240 }: { origin?: LatLng | null; destination?: LatLng | null; route?: Route | null; height?: number }) {
  const el = useRef<HTMLDivElement | null>(null);
  const map = useRef<any>(null);
  const layers = useRef<any[]>([]);
  const [ready, setReady] = useState(false);
  const enabled = mapsEnabled();

  useEffect(() => {
    if (!enabled) return;
    loadGoogleMaps().then((maps) => {
      if (!el.current) return;
      map.current = new maps.Map(el.current, { center: destination || origin || { lat: 22.97, lng: 78.65 }, zoom: 12, streetViewControl: false, mapTypeControl: false, fullscreenControl: false, gestureHandling: 'greedy' });
      setReady(true);
    }).catch(() => {});
  }, [enabled]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const maps = (window as any).google?.maps;
    if (!ready || !maps) return;
    layers.current.forEach((l) => l.setMap(null));
    const line = route?.points?.length ? route.points : ([origin, destination].filter(Boolean) as LatLng[]);
    const road = route && !route.approx;
    layers.current = [
      ...(origin ? [new maps.Marker({ map: map.current, position: origin, title: 'You', icon: { path: maps.SymbolPath.CIRCLE, scale: 7, fillColor: '#1456d8', fillOpacity: 1, strokeColor: '#fff', strokeWeight: 2 } })] : []),
      ...(destination ? [new maps.Marker({ map: map.current, position: destination, title: 'Customer site' })] : []),
      ...(line.length > 1 ? [new maps.Polyline({ map: map.current, path: line, strokeColor: '#1456d8', strokeWeight: road ? 5 : 3, strokeOpacity: road ? 0.9 : 0.6 })] : []),
    ];
    if (line.length > 1) {
      const bounds = new maps.LatLngBounds();
      line.forEach((p) => bounds.extend(p));
      map.current.fitBounds(bounds, 40);
    }
  }, [ready, route, origin?.lat, origin?.lng, destination?.lat, destination?.lng]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!enabled) {
    return (
      <View className="items-center justify-center gap-1 bg-[#f1f4f9]" style={{ height: 120 }}>
        <MapPin size={22} color={C.primary} />
        <Text className="text-[12.5px] text-[#5d667a]">{route ? [route.distanceText, route.durationText].filter(Boolean).join(' · ') : 'Waiting for location...'}</Text>
      </View>
    );
  }
  return createElement('div', { ref: el, style: { width: '100%', height } });
}
