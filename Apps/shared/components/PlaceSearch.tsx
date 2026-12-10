import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { MapPin, Search, X } from 'lucide-react-native';
import { newSearchSession, placeDetails, searchPlaces, type Suggestion } from '../lib/mapsApi';
import type { Place } from '../lib/place';
import type { LatLng } from '../lib/geo';
import { C, Input, Text } from '../ui';

/**
 * "Search your address, area or landmark" with Google suggestions (via the backend). Hides itself when the server
 * has no Maps key, so the picker still works by tapping the map.
 */
export default function PlaceSearch({ near, onPick }: { near?: LatLng | null; onPick: (p: Place) => void }) {
  const [q, setQ] = useState('');
  const [items, setItems] = useState<Suggestion[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [hidden, setHidden] = useState(false);
  const session = useRef(newSearchSession());
  const picked = useRef(false);

  useEffect(() => {
    if (picked.current) { picked.current = false; return undefined; }
    if (q.trim().length < 3) { setItems([]); return undefined; }
    let live = true;
    const t = setTimeout(() => {
      setBusy(true);
      searchPlaces(q.trim(), session.current, near)
        .then((r) => { if (live) { setItems(r); setError(''); } })
        .catch((e) => {
          if (!live) return;
          if (/not configured/i.test(e.message)) setHidden(true);
          else setError(e.message);
        })
        .finally(() => live && setBusy(false));
    }, 350);
    return () => { live = false; clearTimeout(t); };
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = async (s: Suggestion) => {
    setBusy(true);
    try {
      const place = await placeDetails(s.placeId, session.current);
      picked.current = true;
      setQ(s.title);
      setItems([]);
      session.current = newSearchSession();
      onPick(place);
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  if (hidden) return null;
  return (
    <View className="gap-1.5">
      <View>
        <Input icon={Search} value={q} onChangeText={setQ} placeholder="Search your address, area or landmark" autoCorrect={false} />
        <View className="absolute bottom-0 right-3 top-0 justify-center">
          {busy ? <ActivityIndicator size="small" color={C.primary} /> : q ? <Pressable onPress={() => { setQ(''); setItems([]); }} hitSlop={8} accessibilityLabel="Clear search"><X size={16} color="#94a3b8" /></Pressable> : null}
        </View>
      </View>
      {items.length > 0 && (
        <View className="overflow-hidden rounded-xl border border-[#e2e8f0] bg-white">
          {items.map((s, i) => (
            <Pressable key={s.placeId} onPress={() => choose(s)} className={`flex-row items-start gap-2.5 px-3 py-2.5 active:bg-[#f4f8ff] ${i ? 'border-t border-[#f0f4fa]' : ''}`}>
              <MapPin size={16} color={C.muted} />
              <View className="min-w-0 flex-1">
                <Text className="truncate text-[13.5px] font-semibold">{s.title}</Text>
                {s.subtitle ? <Text className="truncate text-[11.5px] text-[#5d667a]">{s.subtitle}</Text> : null}
              </View>
            </Pressable>
          ))}
          <Text className="px-3 pb-1.5 text-right text-[9.5px] text-[#9aa5b8]">Powered by Google</Text>
        </View>
      )}
      {error ? <Text className="text-[12px] text-red-600">{error}</Text> : null}
    </View>
  );
}
