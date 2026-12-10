import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { api } from '../lib/api';
import { useApi } from '../lib/useApi';
import { useToast } from '../context/ToastContext';
import { Button, Checkbox, Text } from '../ui';

export const saveCoverage = (zoneIds: string[]) => api('/zones/coverage', { method: 'PUT', body: { zoneIds } });

/**
 * Checkbox list of the admin's service zones. Engineers say where they work; dispatch then matches jobs to
 * people by zone. `onSave(zoneIds)` persists the choice.
 */
export default function ZonePicker({ selected = [], onSave, hint }: { selected?: string[]; onSave: (ids: string[]) => Promise<void>; hint?: string }) {
  const toast = useToast();
  const { data } = useApi('/zones/public');
  const [ids, setIds] = useState(selected.map(String));
  const [busy, setBusy] = useState(false);
  useEffect(() => { setIds(selected.map(String)); }, [selected.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (id: string) => setIds((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const save = async () => {
    setBusy(true);
    try { await onSave(ids); toast.success('Service zones saved'); } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };

  const zones: any[] = data?.items || [];
  if (data && !zones.length) return <Text className="text-[13.5px] text-neutral-500">No service zones have been created yet. The admin adds them under Service Zones.</Text>;
  return (
    <View className="gap-3">
      {hint ? <Text className="text-[12px] text-neutral-500">{hint}</Text> : null}
      <View className="gap-2">
        {zones.map((z) => (
          <View key={z._id} className="rounded-lg border border-[#e6ebf3] px-3 py-2.5">
            <Checkbox checked={ids.includes(z._id)} onChange={() => toggle(z._id)}>
              <Text className="text-[13.5px]">{z.name}{z.city ? <Text className="text-[13.5px] text-neutral-500"> · {z.city}</Text> : null}</Text>
            </Checkbox>
          </View>
        ))}
      </View>
      <Button size="sm" className="self-start" loading={busy} onPress={save}>Save zones</Button>
    </View>
  );
}
