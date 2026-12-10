import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { AlertTriangle, BellRing, CalendarDays, MapPin, Navigation, ShieldCheck, Timer, User, Wrench, X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useToast } from '@aftenza/shared/context/ToastContext';
import { COVERAGE, JOB_TYPES, labelOf, slotText } from '@aftenza/shared/lib/format';
import { Button, C, Input, Text, type IconType } from '@aftenza/shared/ui';
import { acceptLabel, respondToOffer } from './offerActions';
import { useOfferRing } from './useOfferRing';
import { useDuty } from './duty';

const isUrgent = (sr: any) => sr?.slot === 'urgent' || sr?.priority === 'Urgent';

export function useSecondsLeft(to?: string) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  return to ? Math.max(0, Math.floor((new Date(to).getTime() - now) / 1000)) : 0;
}

const Row = ({ icon: Icon, label, children }: { icon: IconType; label: string; children?: string | null }) => (children ? (
  <View className="min-w-[45%] flex-1 flex-row items-start gap-2.5">
    <Icon size={16} color={C.faint} />
    <View className="min-w-0 flex-1">
      <Text className="text-[10.5px] font-semibold uppercase tracking-wider text-[#8a93a5]">{label}</Text>
      <Text className="text-[13.5px] font-semibold">{children}</Text>
    </View>
  </View>
) : null);

/**
 * Full-screen accept / reject card for a job offer: every detail the engineer needs to decide, a countdown, and the
 * urgent-job hold. Rings until answered; "Later" (X) silences it (the offer stays on Home until it expires).
 */
export default function OfferPopup() {
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { jobsChanged } = useDuty();
  const { waiting, silence, refresh } = useOfferRing({ onJobsChanged: jobsChanged });
  const offer = waiting[0];
  const [busy, setBusy] = useState('');
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const left = useSecondsLeft(offer?.expiresAt);
  const total = offer ? Math.max(1, (new Date(offer.expiresAt).getTime() - new Date(offer.offeredAt).getTime()) / 1000) : 1;

  useEffect(() => { setRejecting(false); setReason(''); }, [offer?._id]);
  useEffect(() => { if (offer && left === 0) refresh(); }, [offer, left, refresh]);

  if (!offer) return null;
  const sr = offer.sr || {};
  const urgent = isUrgent(sr);
  const expired = left === 0;
  const done = () => { refresh(); jobsChanged(); };

  const act = async (accept: boolean) => {
    setBusy(accept ? 'accept' : 'reject');
    try {
      await respondToOffer(offer, accept, reason.trim());
      toast.success(accept ? `${offer.srNumber} accepted — it's yours` : 'Job rejected');
      done();
    } catch (e: any) {
      toast.error(e.message);
      if (/already accepted|no longer available|expired/i.test(e.message)) done();
    } finally { setBusy(''); }
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={silence} statusBarTranslucent>
      <View className="flex-1 justify-end bg-black/50">
        <View className="max-h-[92%] overflow-hidden rounded-t-3xl bg-white">
          <LinearGradient colors={urgent ? ['#d92d20', '#f04438'] : ['#1456d8', '#3b82f6']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ paddingHorizontal: 20, paddingTop: 20, paddingBottom: 16 }}>
            <Pressable onPress={silence} accessibilityLabel="Decide later" className="absolute right-3 top-3 rounded-full bg-white/15 p-1.5"><X size={16} color="#fff" /></Pressable>
            <View className="flex-row items-center gap-2">
              <BellRing size={16} color="rgba(255,255,255,0.85)" />
              <Text className="text-[11px] font-bold uppercase tracking-[2px] text-white/85">{offer.priority === 0 ? 'Job assigned to you' : 'New service request'}</Text>
              {waiting.length > 1 && <View className="rounded-full bg-white/20 px-2 py-0.5"><Text className="text-[11px] font-bold text-white">+{waiting.length - 1} more</Text></View>}
            </View>
            <Text className="mt-1.5 text-[21px] font-extrabold leading-tight text-white">{sr.subtypeName || [sr.brand, sr.model].filter(Boolean).join(' ') || offer.srNumber}</Text>
            <Text className="text-[12.5px] text-white/85">{offer.srNumber}{offer.assignedByName ? ` · ${offer.assignedByName}` : ''}</Text>
            <View className="mt-3 flex-row items-center justify-between">
              <View className="flex-row items-center gap-1.5"><Timer size={16} color="#fff" /><Text className="text-[12px] font-semibold text-white">{expired ? 'Time is up' : 'Respond within'}</Text></View>
              <Text className="text-[20px] font-extrabold text-white">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</Text>
            </View>
            <View className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/25">
              <View className="h-full rounded-full bg-white" style={{ width: `${(left / total) * 100}%` }} />
            </View>
          </LinearGradient>

          <ScrollView contentContainerClassName="gap-3.5 px-5 py-4" keyboardShouldPersistTaps="handled">
            {urgent && (
              <View className="flex-row items-start gap-2 rounded-xl bg-red-50 px-3 py-2.5">
                <AlertTriangle size={16} color="#991b1b" />
                <Text className="flex-1 text-[12.5px] text-red-800">
                  <Text className="text-[12.5px] font-bold text-red-800">Urgent job. </Text>
                  {offer.hold?.amount > 0 && !offer.hold.paid ? `Pay a refundable hold of ₹${offer.hold.amount} to accept it. The admin returns it to you later.` : 'Please reach the customer as soon as possible.'}
                </Text>
              </View>
            )}
            <View className="flex-row flex-wrap gap-3">
              <Row icon={Wrench} label="Job">{labelOf(JOB_TYPES, sr.jobType)}</Row>
              <Row icon={CalendarDays} label="Visit">{slotText(sr)}</Row>
              <Row icon={Navigation} label="Distance">{offer.distanceKm != null ? `${offer.distanceKm.toFixed(1)} km away` : null}</Row>
              <Row icon={ShieldCheck} label="Coverage">{COVERAGE[sr.coverage || 'none']?.label}</Row>
            </View>
            <Row icon={MapPin} label="Location">{[sr.address, sr.zoneName, sr.city].filter(Boolean).join(', ')}</Row>
            <Row icon={User} label="Customer">{sr.customerFirstName}</Row>
            {sr.issue ? (
              <View className="rounded-xl bg-[#f6f8fc] px-3 py-2.5">
                <Text className="text-[10.5px] font-semibold uppercase tracking-wider text-[#8a93a5]">Problem reported</Text>
                <Text className="text-[13px]">{sr.issue}</Text>
              </View>
            ) : null}
            {rejecting && <Input autoFocus multiline value={reason} onChangeText={setReason} placeholder="Why are you rejecting? (optional)" />}
          </ScrollView>

          <View className="flex-row gap-2.5 border-t border-[#eef1f6] px-5 pt-4" style={{ paddingBottom: Math.max(insets.bottom, 16) }}>
            {rejecting ? (
              <>
                <Button variant="secondary" className="flex-1" onPress={() => setRejecting(false)}>Back</Button>
                <Button className="flex-1 bg-red-600" loading={busy === 'reject'} disabled={!!busy || expired} onPress={() => act(false)}>Confirm reject</Button>
              </>
            ) : (
              <>
                <Button variant="secondary" className="flex-1" textClassName="text-red-600" disabled={!!busy || expired} onPress={() => setRejecting(true)}>Reject</Button>
                <Button className={urgent ? 'flex-1 bg-red-600' : 'flex-1'} loading={busy === 'accept'} disabled={!!busy || expired} onPress={() => act(true)}>{acceptLabel(offer)}</Button>
              </>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}
