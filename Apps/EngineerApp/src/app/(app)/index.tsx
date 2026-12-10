import { useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Briefcase, CalendarDays, CheckCircle2, ChevronRight, Gift, Headset, LocateOff, MapPin, Navigation, Play, QrCode, Timer, Wallet, Zap } from 'lucide-react-native';
import RouteMap from '@aftenza/shared/components/RouteMap';
import { directionsUrl, useLiveLocation, type LivePos } from '@aftenza/shared/lib/geo';
import { useRoute } from '@aftenza/shared/lib/mapsApi';
import { useApi } from '@aftenza/shared/lib/useApi';
import { useAuth } from '@aftenza/shared/context/AuthContext';
import { useToast } from '@aftenza/shared/context/ToastContext';
import { JOB_TYPES, fmtDateTime, labelOf } from '@aftenza/shared/lib/format';
import { cn } from '@aftenza/shared/lib/utils';
import { Button, C, CardLink, Empty, LinkText, Note, Page, Panel, Section, StatTile, StatusPill, Text } from '@aftenza/shared/ui';
import JobCard from '@/features/JobCard';
import { acceptLabel, respondToOffer } from '@/features/offerActions';
import { useSecondsLeft } from '@/features/OfferPopup';
import { useDuty } from '@/features/duty';
import { OfferAlertSetup } from '@/features/offerAlerts';

const ACTIVE = ['assigned', 'in_progress', 'under_review'];

/** Live map: the engineer's position and the customer's site, with directions in Google Maps. */
function JobMap({ jobs, pos }: { jobs: any[]; pos: LivePos | null }) {
  const [sel, setSel] = useState(jobs[0]?._id);
  const job = jobs.find((j) => j._id === sel) || jobs[0];
  const dest = job?.location?.lat != null ? { lat: job.location.lat, lng: job.location.lng } : null;
  const route = useRoute(pos, dest);

  return (
    <Section title="Route to customer">
      {jobs.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2 pb-1">
          {jobs.map((j) => (
            <Pressable key={j._id} onPress={() => setSel(j._id)} className={cn('rounded-full border px-3 py-1', j._id === job._id ? 'border-[#1456d8] bg-[#1456d8]' : 'border-[#e6ebf3] bg-white')}>
              <Text className={cn('text-[12px] font-semibold', j._id === job._id ? 'text-white' : 'text-[#4a5263]')}>{j.srNumber}</Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
      <View className="overflow-hidden rounded-[18px] border border-[#e6ebf3] bg-white">
        <RouteMap origin={pos} destination={dest} route={route} height={220} />
        <View className="gap-2.5 p-3.5">
          <View className="flex-row items-start justify-between gap-2">
            <View className="min-w-0 flex-1">
              <Text className="truncate text-[14px] font-bold">{job.customerName || 'Customer'} · {job.srNumber}</Text>
              <Text className="text-[12px] text-[#5d667a]">{[job.address, job.city].filter(Boolean).join(', ') || 'Address not provided'}</Text>
            </View>
            <StatusPill status={job.status} />
          </View>
          {dest ? (
            <View className="flex-row items-center justify-between gap-2">
              <Text className="text-[12.5px] font-semibold text-[#1456d8]">{route ? [route.distanceText, route.durationText].filter(Boolean).join(' · ') : 'Finding route...'}</Text>
              <Pressable onPress={() => Linking.openURL(directionsUrl(dest.lat, dest.lng))} className="flex-row items-center gap-1">
                <Navigation size={16} color={C.primary} /><Text className="text-[12.5px] font-semibold text-[#1456d8]">Google Maps</Text>
              </Pressable>
            </View>
          ) : <Note>The customer did not pin a map location. Use the address above or call them.</Note>}
          {route?.approx && <Text className="text-[11px] text-[#8a93a5]">Straight-line distance — road route unavailable right now.</Text>}
          <Button variant="secondary" iconRight={ChevronRight} onPress={() => router.push(`/jobs/${job._id}`)}>Open job</Button>
        </View>
      </View>
    </Section>
  );
}

function Countdown({ to }: { to: string }) {
  const s = useSecondsLeft(to);
  return <Text className="text-[11.5px] font-bold text-amber-700">{Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}</Text>;
}

const Greeting = ({ name }: { name: string }) => {
  const h = new Date().getHours();
  return (
    <View>
      <Text className="text-[22px] font-bold leading-tight">{h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'}, {name}</Text>
      <Text className="text-[13.5px] text-[#5d667a]">{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</Text>
    </View>
  );
};

export default function Home() {
  const { user } = useAuth();
  const toast = useToast();
  const loc = useLiveLocation({ sync: true });
  const duty = useDuty();
  const offers = useApi('/dispatch/offers');
  const jobs = useApi('/service-requests?limit=30');
  const { data: inc } = useApi('/settlements/incentives');
  const firstName = user?.name?.split(' ')[0] || 'Engineer';
  const reload = () => { offers.reload(); jobs.reload(); };
  // accepted from the popup / a live notification
  useEffect(() => { if (duty.jobsVersion) reload(); }, [duty.jobsVersion]); // eslint-disable-line react-hooks/exhaustive-deps

  const items: any[] = jobs.data?.items || [];
  const active = items.filter((j) => ACTIVE.includes(j.status));
  const mine = inc?.items?.[0];
  const done = items.filter((j) => ['approved', 'closed'].includes(j.status)).length;

  const respond = async (offer: any, accept: boolean) => {
    try {
      await respondToOffer(offer, accept); // pays the urgent-job hold first when needed
      toast.success(accept ? 'Call accepted' : 'Declined');
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      reload(); // e.g. someone else accepted first: the offer is gone
    }
  };

  // Location is mandatory: nothing else is shown until the device shares its position.
  if (loc.status !== 'granted') {
    return (
      <Page>
        <Greeting name={firstName} />
        <Panel className="items-center gap-3 border-amber-200 bg-amber-50">
          <View className="h-12 w-12 items-center justify-center rounded-2xl bg-white"><LocateOff size={24} color="#b45309" /></View>
          <Text className="text-[15px] font-bold text-amber-900">{loc.status === 'pending' ? 'Getting your location...' : 'Location is required'}</Text>
          <Text className="text-center text-[12.5px] text-amber-800">
            {loc.status === 'pending' ? 'Please allow location access when your phone asks.' : 'Turn on location for Aftenza Engineer in your phone settings, then try again. You cannot accept or work on calls without it.'}
          </Text>
          {loc.status !== 'pending' && <Button className="self-stretch" onPress={loc.retry}>Try again</Button>}
        </Panel>
      </Page>
    );
  }

  return (
    <Page onRefresh={reload} className="gap-5">
      <Greeting name={firstName} />
      <OfferAlertSetup />

      {duty.dayClosed && !duty.online ? (
        <Panel className="flex-row items-center gap-3">
          <View className="h-11 w-11 items-center justify-center rounded-xl bg-[#f1f4f9]"><CalendarDays size={20} color={C.muted} /></View>
          <View className="flex-1"><Text className="text-[14.5px] font-bold">Day closed</Text><Text className="text-[12px] text-[#5d667a]">Your day ended at 11:59 PM. Go online again tomorrow.</Text></View>
        </Panel>
      ) : duty.online ? (
        <Panel className="flex-row items-center gap-3 border-emerald-200 bg-emerald-50/70">
          <View className="h-11 w-11 items-center justify-center rounded-xl bg-white"><MapPin size={20} color="#059669" /></View>
          <View className="min-w-0 flex-1">
            <Text className="text-[14.5px] font-bold text-emerald-800">You're online</Text>
            <Text className="text-[12px] text-emerald-700">New calls near you can reach you · day started {fmtDateTime(duty.day?.startedAt)}</Text>
          </View>
          <Button size="sm" variant="secondary" className="border-emerald-300" textClassName="text-emerald-700" disabled={duty.busy} onPress={() => duty.setOnline(false)}>Go offline</Button>
        </Panel>
      ) : (
        <LinearGradient colors={['#1456d8', '#3b82f6']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 18, padding: 16 }}>
          <Text className="text-[16px] font-bold text-white">You're offline</Text>
          <Text className="mt-0.5 text-[12.5px] text-white/85">Go online to receive new calls. {duty.day ? 'Jobs you already accepted stay with you.' : 'Your day starts when you go online (uses your location).'}</Text>
          <Pressable onPress={() => duty.setOnline(true)} disabled={duty.busy || duty.loading} className={cn('mt-3 h-11 flex-row items-center justify-center gap-2 rounded-xl bg-white', (duty.busy || duty.loading) && 'opacity-60')}>
            <Play size={16} color={C.primary} />
            <Text className="text-[14px] font-bold text-[#1456d8]">{duty.busy ? 'Getting location...' : 'Go Online'}</Text>
          </Pressable>
        </LinearGradient>
      )}

      <View className="gap-2.5">
        <View className="flex-row gap-2.5">
          <StatTile className="flex-1" label="Active calls" value={active.length} icon={Headset} accent="bg-[#e9f0fe]" href="/jobs" />
          <StatTile className="flex-1" label="New offers" value={offers.data?.total ?? 0} icon={Timer} accent="bg-amber-50" />
        </View>
        <View className="flex-row gap-2.5">
          <StatTile className="flex-1" label="Completed" value={done} icon={CheckCircle2} accent="bg-emerald-50" href="/jobs" />
          <StatTile className="flex-1" label="This month" value={mine ? `${mine.approvedCalls}/${mine.target}` : '—'} icon={Wallet} accent="bg-violet-50" href="/earnings" />
        </View>
      </View>

      <CardLink href="/scan" className="flex-row items-center gap-3 p-4">
        <View className="h-11 w-11 items-center justify-center rounded-xl bg-[#e9f0fe]"><QrCode size={20} color={C.primary} /></View>
        <View className="min-w-0 flex-1">
          <Text className="text-[14.5px] font-bold">Scan QR sticker</Text>
          <Text className="text-[12px] text-[#5d667a]">Register a new product or see its service history</Text>
        </View>
        <ChevronRight size={16} color={C.icon} />
      </CardLink>

      {offers.data?.total > 0 && (
        <Section title={`New offers (${offers.data.total})`}>
          {offers.data.items.map((o: any) => {
            const urgent = o.sr?.slot === 'urgent';
            return (
              <View key={o._id} className="overflow-hidden rounded-[18px] border border-[#bcd2fa] bg-white">
                <View className="flex-row gap-3 p-3.5">
                  <View className={cn('h-11 w-11 items-center justify-center rounded-xl', urgent ? 'bg-red-50' : 'bg-[#e9f0fe]')}>
                    {urgent ? <Zap size={20} color="#dc2626" /> : <Briefcase size={20} color={C.primary} />}
                  </View>
                  <View className="min-w-0 flex-1">
                    <View className="flex-row items-center justify-between gap-2">
                      <Text className="flex-1 truncate text-[15px] font-bold">{o.srNumber}</Text>
                      <View className="flex-row items-center gap-1 rounded-lg bg-amber-50 px-2 py-0.5"><Timer size={14} color="#b45309" /><Countdown to={o.expiresAt} /></View>
                    </View>
                    <Text className="truncate text-[12.5px] text-[#4a5263]">{[o.sr?.brand, o.sr?.model].filter(Boolean).join(' ')}{o.sr?.subtypeName ? ` · ${o.sr.subtypeName}` : ''} — {labelOf(JOB_TYPES, o.sr?.jobType)}</Text>
                    <Text className={cn('mt-0.5 text-[11.5px]', urgent ? 'font-semibold text-red-600' : 'text-[#5d667a]')}>
                      {urgent ? 'Urgent · within 3 hours' : o.sr?.scheduledAt ? fmtDateTime(o.sr.scheduledAt) : o.sr?.priority} {o.sr?.city ? `· ${o.sr.city}` : ''}
                    </Text>
                    {o.sr?.issue ? <Text className="mt-1 text-[12px] text-[#5d667a]" numberOfLines={2}>{o.sr.issue}</Text> : null}
                  </View>
                </View>
                <View className="flex-row gap-2 border-t border-[#eef1f6] p-3">
                  <Button variant="secondary" className="flex-1" onPress={() => respond(o, false)}>Decline</Button>
                  <Button className="flex-1" onPress={() => respond(o, true)}>{acceptLabel(o)}</Button>
                </View>
              </View>
            );
          })}
        </Section>
      )}

      {active.length > 0 && <JobMap jobs={active} pos={loc.pos} />}

      <Section title="Today's calls" action={active.length > 0 ? <LinkText href="/jobs">View all</LinkText> : undefined}>
        {active.length === 0 && <Empty icon={Briefcase}>No active calls. New offers will appear here.</Empty>}
        <View className="gap-3">{active.map((j) => <JobCard key={j._id} j={j} />)}</View>
      </Section>

      {mine && (
        <CardLink href="/earnings" className="gap-2.5 p-4">
          <View className="flex-row items-center gap-3">
            <View className="h-10 w-10 items-center justify-center rounded-xl bg-violet-50"><Gift size={20} color="#6d28d9" /></View>
            <View className="min-w-0 flex-1">
              <Text className="text-[14px] font-bold">Monthly incentive</Text>
              <Text className="text-[12px] text-[#5d667a]">{mine.approvedCalls} of {mine.target} approved calls</Text>
            </View>
            <StatusPill status={mine.status} />
          </View>
          <View className="h-2 overflow-hidden rounded-full bg-[#edf2fa]"><View className="h-full rounded-full bg-[#1456d8]" style={{ width: `${Math.min(100, (mine.approvedCalls / mine.target) * 100)}%` }} /></View>
          <Text className="text-[11.5px] text-[#5d667a]">Reach {mine.target} approved calls this month for a free {mine.rechargeDays}-day mobile recharge.</Text>
        </CardLink>
      )}
    </Page>
  );
}
