import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import type { LatLng } from '../lib/geo';
import type { Route } from '../lib/mapsApi';
import { Text } from '../ui';

const toCoord = (p: LatLng) => ({ latitude: p.lat, longitude: p.lng });

/**
 * The engineer's live position, the customer's site and the road route between them (from useRoute).
 * A dashed straight line while the route loads or when the server has no Maps key.
 */
export default function RouteMap({ origin, destination, route, height = 240 }: { origin?: LatLng | null; destination?: LatLng | null; route?: Route | null; height?: number }) {
  const map = useRef<MapView>(null);
  const line = route?.points?.length ? route.points : ([origin, destination].filter(Boolean) as LatLng[]);

  useEffect(() => {
    if (line.length) map.current?.fitToCoordinates(line.map(toCoord), { edgePadding: { top: 50, right: 50, bottom: 50, left: 50 }, animated: true });
    // refit when the route arrives or the destination changes, not on every GPS tick
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route, destination?.lat, destination?.lng]);

  if (!line.length) {
    return <View className="items-center justify-center bg-[#f1f4f9]" style={{ height }}><Text className="text-[12.5px] text-[#5d667a]">Waiting for location...</Text></View>;
  }
  const road = route && !route.approx;
  return (
    <MapView ref={map} style={{ height }} initialRegion={{ ...toCoord(line[0]), latitudeDelta: 0.05, longitudeDelta: 0.05 }} showsUserLocation toolbarEnabled={false}>
      {destination && <Marker coordinate={toCoord(destination)} title="Customer site" pinColor="#1456d8" />}
      {origin && destination && (
        <Polyline coordinates={line.map(toCoord)} strokeColor="#1456d8" strokeWidth={road ? 5 : 3} lineDashPattern={road ? undefined : [8, 6]} />
      )}
    </MapView>
  );
}
