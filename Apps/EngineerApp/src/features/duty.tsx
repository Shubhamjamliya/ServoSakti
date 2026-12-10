import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { MapPin } from 'lucide-react-native';
import { api } from '@aftenza/shared/lib/api';
import { getPosition } from '@aftenza/shared/lib/geo';
import { useApi } from '@aftenza/shared/lib/useApi';
import { useToast } from '@aftenza/shared/context/ToastContext';
import { cn } from '@aftenza/shared/lib/utils';
import { Button, C, Sheet, Text } from '@aftenza/shared/ui';
import { backgroundSupported, startDutyTracking, stopDutyTracking } from './backgroundLocation';

/**
 * Online / offline for the engineer app, shared by the header toggle, the Home card and Profile.
 * Online = available for dispatch AND today's day started (going online starts it with GPS). Offline stops new
 * offers; jobs already accepted stay. The 11:59 PM day close puts everyone offline.
 */
type Duty = {
  me: any; reloadMe: () => void; day: any; dayClosed: boolean; online: boolean; busy: boolean; loading: boolean;
  setOnline: (next: boolean) => void;
  /** bumps when offers / jobs change (accepted from the popup, live notifications) so Home reloads */
  jobsVersion: number; jobsChanged: () => void;
};

const DutyContext = createContext<Duty | null>(null);

export function DutyProvider({ children }: { children: ReactNode }) {
  const toast = useToast();
  const me = useApi('/engineers/me');
  const day = useApi('/field/day');
  const [busy, setBusy] = useState(false);
  const [disclosure, setDisclosure] = useState(false);
  const [jobsVersion, setJobsVersion] = useState(0);
  const today = day.data?.day;
  const dayClosed = !!today?.closedAt;
  const online = !!me.data?.available && !!today && !dayClosed;

  // keep the background service in step with the server's state (e.g. the 11:59 PM day close)
  useEffect(() => { if (me.data && day.data && !online) stopDutyTracking(); }, [online, me.data, day.data]);

  const goOnline = async () => {
    setDisclosure(false);
    setBusy(true);
    try {
      const pos = await getPosition();
      await api('/engineers/me/duty', { method: 'POST', body: { online: true, ...pos } });
      const background = await startDutyTracking().catch(() => false);
      toast.success(background ? "You're online — new calls can reach you" : "You're online — keep the app open to receive calls");
      me.reload(); day.reload();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };

  const goOffline = async () => {
    setBusy(true);
    try {
      await api('/engineers/me/duty', { method: 'POST', body: { online: false } });
      await stopDutyTracking();
      toast.success("You're offline — no new calls until you go online");
      me.reload(); day.reload();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };

  // Google Play requires a prominent in-app disclosure before the "Allow all the time" prompt
  const setOnline = async (next: boolean) => {
    if (!next) return goOffline();
    if (await backgroundSupported()) setDisclosure(true);
    else goOnline();
  };

  const value: Duty = {
    me: me.data, reloadMe: me.reload, day: today, dayClosed, online, busy, loading: !me.data || !day.data, setOnline,
    jobsVersion, jobsChanged: () => setJobsVersion((v) => v + 1),
  };

  return (
    <DutyContext.Provider value={value}>
      {children}
      <Sheet open={disclosure} onClose={() => setDisclosure(false)} title="Location while you are Online">
        <View className="flex-row gap-3 rounded-xl bg-[#eef4ff] p-3">
          <MapPin size={20} color={C.primary} />
          <Text className="flex-1 text-[13px] leading-snug text-[#344054]">
            Aftenza Engineer collects your location <Text className="text-[13px] font-bold text-[#344054]">even when the app is closed or not in use</Text>, but only while you are Online. It is used to offer you jobs near you and to show customers and your service company where you are on an active job.
          </Text>
        </View>
        <Text className="text-[12.5px] text-[#5d667a]">A notification stays visible while location is shared. Going Offline (or the 11:59 PM day close) stops it. On the next screen, choose "Allow all the time".</Text>
        <View className="flex-row gap-2 pt-1">
          <Button variant="secondary" className="flex-1" onPress={() => setDisclosure(false)}>Not now</Button>
          <Button className="flex-1" onPress={goOnline}>Continue</Button>
        </View>
      </Sheet>
    </DutyContext.Provider>
  );
}

export const useDuty = () => {
  const ctx = useContext(DutyContext);
  if (!ctx) throw new Error('useDuty must be used inside <DutyProvider>');
  return ctx;
};

/** Online / Offline switch. `compact` for the header. */
export function DutySwitch({ compact = false }: { compact?: boolean }) {
  const { online, busy, loading, dayClosed, setOnline } = useDuty();
  if (loading) return <View className={cn('rounded-full bg-[#e8eef8]', compact ? 'h-9 w-[92px]' : 'h-7 w-12')} />;
  const knob = (
    <View className={cn('h-7 w-12 justify-center rounded-full px-0.5', online ? 'items-end bg-emerald-500' : 'items-start bg-[#cfd6e2]')}>
      <View className="h-6 w-6 rounded-full bg-white shadow" />
    </View>
  );
  if (!compact) {
    return (
      <Pressable accessibilityRole="switch" accessibilityState={{ checked: online }} disabled={busy || (dayClosed && !online)} onPress={() => setOnline(!online)} className={cn((busy || (dayClosed && !online)) && 'opacity-60')}>
        {busy ? <ActivityIndicator color={C.primary} /> : knob}
      </Pressable>
    );
  }
  return (
    <Pressable
      accessibilityRole="switch" accessibilityState={{ checked: online }} disabled={busy || (dayClosed && !online)} onPress={() => setOnline(!online)}
      className={cn('h-9 flex-row items-center gap-2 rounded-full border py-1 pl-3 pr-1', online ? 'border-emerald-200 bg-emerald-50' : 'border-[#eef1f6] bg-white', (busy || (dayClosed && !online)) && 'opacity-60')}
    >
      <Text className={cn('text-[12px] font-bold', online ? 'text-emerald-700' : 'text-[#5d667a]')}>{busy ? '...' : online ? 'Online' : 'Offline'}</Text>
      {knob}
    </Pressable>
  );
}
