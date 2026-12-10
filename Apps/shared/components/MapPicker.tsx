import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import MapView, { Marker, Polygon, type MapPressEvent } from 'react-native-maps';
import { LocateFixed } from 'lucide-react-native';
import { api } from '../lib/api';
import { getPosition } from '../lib/geo';
import { reverseGeocode, type Place } from '../lib/place';
import { Button, Note, Text } from '../ui';
import PlaceSearch from './PlaceSearch';

const INDIA = { latitude: 22.9734, longitude: 78.6569, latitudeDelta: 18, longitudeDelta: 18 };
const CLOSE = { latitudeDelta: 0.006, longitudeDelta: 0.006 };

type Zone = { status?: 'IN_SERVICE' | 'OUT_OF_SERVICE'; zone?: { name: string } } | null;

/**
 * Address picker: search (Google, via the backend), tap the map or drag the pin, or "use my current location", with a live "do we serve here?"
 * check against the admin's service zones (drawn in green). Apple Maps on iOS, Google Maps on Android.
 *   value   { lat, lng } of the current pin, or null
 *   onPick  (place) => void   called on tap, drag and GPS
 */
export default function MapPicker({ value, onPick, height = 260 }: { value: { lat: number; lng: number } | null; onPick: (p: Place) => void; height?: number }) {
  const map = useRef<MapView>(null);
  const [zones, setZones] = useState<{ _id: string; coordinates: { latitude: number; longitude: number }[] }[]>([]);
  const [zone, setZone] = useState<Zone>(null);
  const [error, setError] = useState('');
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    api('/zones/public').then(({ items }) => setZones(items || [])).catch(() => {});
    if (value) checkZone(value.lat, value.lng);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const checkZone = async (lat: number, lng: number) => {
    try { setZone(await api(`/zones/detect?lat=${lat}&lng=${lng}`)); } catch { setZone(null); }
  };

  const place = async (lat: number, lng: number) => {
    map.current?.animateToRegion({ latitude: lat, longitude: lng, ...CLOSE }, 300);
    checkZone(lat, lng);
    onPick(await reverseGeocode({ lat, lng }));
  };

  const locate = async () => {
    setLocating(true);
    try {
      const pos = await getPosition();
      setError('');
      await place(pos.lat, pos.lng);
    } catch {
      setError('Could not get your location. Allow location access, or tap the map to drop a pin.');
    } finally {
      setLocating(false);
    }
  };

  // a search result already has the address fields: no reverse geocode needed
  const fromSearch = (p: Place) => {
    if (p.lat == null || p.lng == null) return;
    map.current?.animateToRegion({ latitude: p.lat, longitude: p.lng, ...CLOSE }, 300);
    checkZone(p.lat, p.lng);
    onPick(p);
  };

  const onPress = (e: MapPressEvent) => place(e.nativeEvent.coordinate.latitude, e.nativeEvent.coordinate.longitude);

  return (
    <View className="gap-2">
      <PlaceSearch near={value} onPick={fromSearch} />
      <View className="overflow-hidden rounded-xl border border-[#e2e8f0]" style={{ height }}>
        <MapView
          ref={map}
          style={{ flex: 1 }}
          initialRegion={value ? { latitude: value.lat, longitude: value.lng, ...CLOSE } : INDIA}
          onPress={onPress}
          showsUserLocation
          toolbarEnabled={false}
        >
          {zones.map((z) => <Polygon key={z._id} coordinates={z.coordinates} strokeColor="#16a34a" strokeWidth={1.5} fillColor="rgba(22,163,74,0.08)" tappable={false} />)}
          {value && <Marker coordinate={{ latitude: value.lat, longitude: value.lng }} draggable onDragEnd={(e) => place(e.nativeEvent.coordinate.latitude, e.nativeEvent.coordinate.longitude)} />}
        </MapView>
      </View>
      <Text className="text-[11.5px] text-[#6b7280]">Search above, or tap the map to drop a pin and drag it to the exact spot.</Text>
      <Button variant="secondary" size="sm" icon={LocateFixed} loading={locating} onPress={locate} className="self-start">Use my current location</Button>
      {error ? <Text className="text-[12px] text-red-600">{error}</Text> : null}
      {zone?.status === 'IN_SERVICE' && <Note tone="bg-green-50 text-green-700">We serve this location — zone: {zone.zone?.name}</Note>}
      {zone?.status === 'OUT_OF_SERVICE' && <Note tone="bg-red-50 text-red-700">Sorry, we do not serve this location yet.</Note>}
    </View>
  );
}
