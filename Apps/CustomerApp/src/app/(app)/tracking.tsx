import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { CalendarDays, ChevronDown, ChevronUp, ClipboardList, KeyRound, MapPin, ShieldAlert, Star, Wrench } from 'lucide-react-native';
import { api } from '@aftenza/shared/lib/api';
import { useApi } from '@aftenza/shared/lib/useApi';
import { useSocket } from '@aftenza/shared/lib/socket';
import { useToast } from '@aftenza/shared/context/ToastContext';
import { cn, inr } from '@aftenza/shared/lib/utils';
import { fmtDate, fmtDateTime } from '@aftenza/shared/lib/format';
import { payWith } from '@aftenza/shared/lib/razorpay';
import { confirm } from '@aftenza/shared/lib/confirm';
import BillView, { CoverageBadge } from '@aftenza/shared/components/BillView';
import { Button, C, Empty, Input, Page, Screen, Skeleton, Text, type IconType } from '@aftenza/shared/ui';
import { DateField } from '@aftenza/shared/ui/DateField';
import { ENDED, customerAction, isActive } from '@/features/srStatus';
import { EndedNote, EngineerRow, SrPill, StepBar, Timeline } from '@/features/SrParts';
import { InvoiceButton, ReportProblem, WalletToggle, hasInvoice } from '@/features/MoneyParts';

/** SOP stage 7: the customer reads this code out to the engineer on site to confirm the work. */
function OtpBox({ otp }: { otp: any }) {
  return (
    <View className="flex-row items-center gap-3 rounded-2xl border border-[#cfe0fb] bg-[#eef4ff] px-3.5 py-3">
      <View className="h-10 w-10 items-center justify-center rounded-xl bg-white"><KeyRound size={20} color={C.primary} /></View>
      <View className="min-w-0 flex-1">
        <Text className="text-[12px] font-medium text-[#4a5263]">Share this OTP with the engineer to confirm the work</Text>
        <Text className="text-[11px] text-[#5d667a]">Valid till {fmtDateTime(otp.expiresAt)}</Text>
      </View>
      <Text className="text-[24px] font-extrabold tracking-[4px] text-[#1456d8]">{otp.code}</Text>
    </View>
  );
}

/** After the service is approved: rate it, which closes the request. */
function RateBox({ sr, onDone }: { sr: any; onDone: () => void }) {
  const toast = useToast();
  const [rating, setRating] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try { await api(`/service-requests/${sr._id}/confirm-closure`, { method: 'POST', body: { rating, feedback } }); toast.success('Thanks for your feedback'); onDone(); }
    catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  return (
    <View className="gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3.5">
      <Text className="text-[13px] font-semibold">Service completed. How was it?</Text>
      <View className="flex-row gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable key={n} onPress={() => setRating(n)} accessibilityLabel={`${n} stars`} hitSlop={4}>
            <Star size={28} color={n <= rating ? '#fbbf24' : '#cfd6e2'} fill={n <= rating ? '#fbbf24' : 'transparent'} />
          </Pressable>
        ))}
      </View>
      <Input multiline value={feedback} onChangeText={setFeedback} placeholder="Tell us more (optional)" />
      <Button disabled={!rating} loading={busy} onPress={submit}>Submit & Close Request</Button>
    </View>
  );
}

const BEFORE_VISIT = ['pending_payment', 'created', 'verified', 'offered', 'unassigned', 'assigned'];

/** Bill, revised price approval, payment, cancel / reschedule and disputes for one request. */
function MoneyBox({ r, onChange }: { r: any; onChange: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState('');
  const [rescheduling, setRescheduling] = useState(false);
  const [useWallet, setUseWallet] = useState(true);
  const { data: wallet } = useApi('/wallet/me');
  const [when, setWhen] = useState('');
  const run = async (name: string, fn: () => Promise<any>, ok?: string) => {
    setBusy(name);
    try { await fn(); if (ok) toast.success(ok); setRescheduling(false); onChange(); } catch (e: any) { toast.error(e.message); } finally { setBusy(''); }
  };
  const quote = r.quote?.status === 'pending' ? r.quote : null;
  // a visit + quote job still at the visit charge: no answer ends the visit (only the visit charge is paid)
  const agreedWork = (r.bill?.lines || []).some((l: any) => ['labour', 'part', 'service'].includes(l.kind));
  const offApp = r.offAppCheck?.askedAt && !r.offAppCheck?.answer;
  const answerOffApp = (answer: 'yes' | 'no') => run(`offapp-${answer}`, () => api(`/service-requests/${r._id}/off-app`, { method: 'POST', body: { answer } }), answer === 'yes' ? 'Thank you. Our team will look into it.' : 'Thank you for confirming');

  const pay = () => run('pay', async () => { const { payment } = await api(`/service-requests/${r._id}/pay`, { method: 'POST', body: { useWallet } }); if (payment) await payWith(payment); }, 'Payment received');
  const dueNow = r.status === 'pending_payment' ? (r.bill?.upfront || r.bill?.due) : r.bill?.due;
  const walletBal = wallet?.balance || 0;
  const payLeft = Math.max(0, (dueNow || 0) - (useWallet ? walletBal : 0));
  const answer = async (decision: 'approve' | 'reject') => {
    if (decision === 'reject' && !(await confirm('Rejecting ends this visit. You pay only the visit charge and anything extra you paid is refunded. Only repairs done through the app carry our repair warranty. Reject?', { ok: 'Reject', destructive: true }))) return;
    run(decision, () => api(`/service-requests/${r._id}/quote`, { method: 'POST', body: { decision } }), decision === 'approve' ? 'Approved. The engineer will continue.' : 'Quote rejected');
  };
  const cancel = async () => {
    const note = r.status === 'assigned' ? 'An engineer is already assigned. If your slot is less than 2 hours away, a small cancellation fee applies. Cancel anyway?' : 'Cancel this request? Anything you paid is refunded in full.';
    if (await confirm(note, { ok: 'Cancel request', cancel: 'Keep it', destructive: true })) run('cancel', () => api(`/service-requests/${r._id}/cancel`, { method: 'PATCH', body: { reason: 'Cancelled by customer' } }), 'Request cancelled');
  };
  const reschedule = () => run('reschedule', () => api(`/service-requests/${r._id}/reschedule`, { method: 'PATCH', body: { scheduledAt: when } }), 'Visit rescheduled');

  return (
    <View className="gap-3">
      {r.quote?.status === 'admin_review' && (
        <View className="rounded-2xl border border-[#c7d9fc] bg-[#f5f8ff] p-3.5">
          <Text className="text-[13px] font-bold">Quote being checked</Text>
          <Text className="text-[12px] text-[#4a5263]">The engineer has sent a quote for your repair. Aftenza is checking it and you will get it to approve shortly.</Text>
        </View>
      )}

      {quote && (
        <View className="gap-2 rounded-2xl border border-amber-300 bg-amber-50 p-3.5">
          <Text className="text-[13.5px] font-bold">Approve the quote</Text>
          <Text className="text-[12.5px] text-[#4a5263]">{quote.reason}</Text>
          <Text className="text-[15px] font-bold">{inr(quote.oldTotal)} → {inr(quote.newTotal)}</Text>
          <View className="rounded-xl bg-white p-2.5"><BillView bill={quote.bill} showPayments={false} /></View>
          <Text className="text-[11px] text-[#5d667a]">Answer by {fmtDateTime(quote.expiresAt)}. {agreedWork ? 'If you do not answer, only the work already agreed is done.' : 'If you do not answer, the visit ends and you pay only the visit charge.'}</Text>
          <View className="flex-row gap-2">
            <Button variant="secondary" className="flex-1" disabled={!!busy} onPress={() => answer('reject')}>Reject</Button>
            <Button className="flex-1" disabled={!!busy} loading={busy === 'approve'} onPress={() => answer('approve')}>Approve</Button>
          </View>
        </View>
      )}

      {offApp && (
        <View className="gap-2 rounded-2xl border border-[#e6ebf3] bg-[#fafbfd] p-3.5">
          <Text className="text-[13px] font-bold">Quick check</Text>
          <Text className="text-[12px] text-[#4a5263]">Did anyone offer to do this work for you outside the Aftenza app? Repairs done outside the app have no invoice and no repair warranty from us.</Text>
          <View className="flex-row gap-2">
            <Button size="sm" variant="secondary" className="flex-1" disabled={!!busy} loading={busy === 'offapp-no'} onPress={() => answerOffApp('no')}>No</Button>
            <Button size="sm" variant="danger" className="flex-1" disabled={!!busy} loading={busy === 'offapp-yes'} onPress={() => answerOffApp('yes')}>Yes, report it</Button>
          </View>
        </View>
      )}

      {r.bill && (
        <View className="rounded-2xl border border-[#e6ebf3] p-3">
          <View className="mb-1 flex-row items-center justify-between">
            <Text className="text-[12px] font-bold uppercase tracking-wide text-[#5d667a]">Bill</Text>
            <CoverageBadge coverage={r.coverage} />
          </View>
          <BillView bill={r.bill} />
        </View>
      )}

      {r.bill?.due > 0 && !quote && <WalletToggle balance={walletBal} checked={useWallet} onChange={setUseWallet} amount={dueNow} />}
      {r.bill?.due > 0 && !quote && (
        <Button disabled={!!busy} loading={busy === 'pay'} onPress={pay}>
          {payLeft <= 0 ? 'Pay from wallet' : r.status === 'pending_payment' ? `Pay ${inr(payLeft)} to confirm booking` : `Pay ${inr(payLeft)}`}
        </Button>
      )}

      {BEFORE_VISIT.includes(r.status) && (
        <View className="flex-row gap-2">
          {r.status !== 'pending_payment' && r.slot !== 'urgent' && <Button size="sm" variant="secondary" className="flex-1" onPress={() => setRescheduling(!rescheduling)}>Reschedule</Button>}
          <Button size="sm" variant="danger" className="flex-1" disabled={!!busy} onPress={cancel}>Cancel request</Button>
        </View>
      )}
      {rescheduling && (
        <View className="flex-row gap-2">
          <View className="flex-1"><DateField mode="datetime" value={when} onChange={setWhen} min={new Date()} placeholder="New date and time" /></View>
          <Button disabled={!when} loading={busy === 'reschedule'} onPress={reschedule}>Save</Button>
        </View>
      )}

      {hasInvoice(r) && <InvoiceButton path={`/service-requests/${r._id}/invoice`} filename={`Invoice-${r.srNumber}.pdf`} />}
      <ReportProblem r={r} onDone={onChange} />
    </View>
  );
}

const Detail = ({ icon: Icon, label, children }: { icon: IconType; label: string; children: string }) => (
  <View className="flex-row items-start gap-2.5 py-1.5">
    <Icon size={16} color={C.faint} />
    <View className="min-w-0 flex-1">
      <Text className="text-[12.5px] text-[#5d667a]">{label}</Text>
      <Text className="text-[12.5px] font-medium">{children}</Text>
    </View>
  </View>
);

function TrackCard({ r, onChange, open, onToggle }: { r: any; onChange: () => void; open: boolean; onToggle: () => void }) {
  const action = customerAction(r);
  const ended = ENDED.includes(r.status);
  return (
    <View className={cn('overflow-hidden rounded-[18px] border bg-white', open ? 'border-[#bcd2fa]' : 'border-[#e6ebf3]')}>
      <Pressable onPress={onToggle} className="flex-row gap-3 p-3.5 pb-3">
        <View className="h-11 w-11 items-center justify-center rounded-xl bg-[#e9f0fe]"><Wrench size={20} color={C.primary} strokeWidth={1.9} /></View>
        <View className="min-w-0 flex-1">
          <View className="flex-row items-center justify-between gap-2">
            <Text className="flex-1 truncate text-[15.5px] font-bold">SR #{String(r.srNumber).replace(/^SR-/, '')}</Text>
            <SrPill status={r.status} />
          </View>
          <Text className="mt-0.5 truncate text-[12.5px] text-[#4a5263]">{[r.model || r.brand, r.issue].filter(Boolean).join(' – ')}</Text>
          <View className="mt-1 flex-row items-center justify-between gap-2">
            <View className="flex-row items-center gap-1.5"><CalendarDays size={14} color={C.muted} /><Text className="text-[11.5px] text-[#5d667a]">Created: {fmtDate(r.createdAt)}</Text></View>
            <View className="flex-row items-center gap-0.5">
              <Text className="text-[11.5px] font-semibold text-[#1456d8]">{open ? 'Hide' : 'Details'}</Text>
              {open ? <ChevronUp size={14} color={C.primary} /> : <ChevronDown size={14} color={C.primary} />}
            </View>
          </View>
        </View>
      </Pressable>

      <View className="gap-3 border-t border-[#eef1f6] p-3.5">
        {r.status === 'in_progress' && r.otp?.code && <OtpBox otp={r.otp} />}
        {action && !open ? <View className="rounded-xl bg-amber-50 px-3 py-2"><Text className="text-[12.5px] font-semibold text-amber-800">{action} · open details</Text></View> : null}
        {ended ? <EndedNote r={r} /> : <EngineerRow r={r} chevron={false} call />}
      </View>

      {!open && !ended && <View className="border-t border-[#eef1f6] bg-[#fafbfe] px-2 pb-3 pt-3"><StepBar status={r.status} /></View>}
      {open && !ended && <View className="border-t border-[#eef1f6] bg-[#fafbfe] p-3.5"><Timeline r={r} /></View>}
      {open && <View className="border-t border-[#eef1f6] p-3.5"><MoneyBox r={r} onChange={onChange} /></View>}

      {open && (
        <View className="border-t border-[#eef1f6] px-3.5 py-2">
          {r.scheduledAt && BEFORE_VISIT.includes(r.status) ? <Detail icon={CalendarDays} label="Visit slot">{r.slot === 'urgent' ? 'Urgent (within 3 hours)' : fmtDateTime(r.scheduledAt)}</Detail> : null}
          {r.vendorName ? <Detail icon={Wrench} label="Service company">{r.vendorName}</Detail> : null}
          {r.tatDueAt && !['under_review', 'approved'].includes(r.status) ? <Detail icon={CalendarDays} label="Expected by">{fmtDateTime(r.tatDueAt)}</Detail> : null}
          {r.address ? <Detail icon={MapPin} label="Service address">{r.address}</Detail> : null}
        </View>
      )}

      {r.status === 'approved' && <View className="border-t border-[#eef1f6] p-3.5"><RateBox sr={r} onDone={onChange} /></View>}
    </View>
  );
}

/** Customers are told plainly what they lose if the engineer does the job (or takes money) outside the app. */
function StayInAppWarning() {
  return (
    <View accessibilityRole="alert" className="flex-row gap-3 rounded-[18px] border border-red-200 bg-red-50 p-3.5">
      <View className="h-9 w-9 items-center justify-center rounded-xl bg-red-100"><ShieldAlert size={20} color="#dc2626" /></View>
      <View className="min-w-0 flex-1 gap-1">
        <Text className="text-[13.5px] font-bold text-red-800">Important: keep your service inside the app</Text>
        <Text className="text-[12.5px] leading-snug text-red-800/90">
          If you get this work done outside the app, or pay the engineer directly instead of through the app, we cannot protect you. You will lose the
          <Text className="text-[12.5px] font-bold text-red-800"> 7-day service warranty</Text>, refunds and complaint support, and we take no responsibility for that work, its price or any damage.
        </Text>
        <Text className="text-[12px] font-semibold text-red-700">If anyone asks you to pay or book outside the app, tell us from Support.</Text>
      </View>
    </View>
  );
}

export default function Tracking() {
  const { focus } = useLocalSearchParams<{ focus?: string }>();
  const { data, loading, reload } = useApi('/service-requests?limit=50');
  const active = (data?.items || []).filter(isActive);
  const [openId, setOpenId] = useState<string | null>(null);
  const expanded = openId ?? (focus || active[0]?._id); // tapped card, else the one linked from Home, else the first

  // the closure OTP (and other job updates) appear without a manual refresh
  useSocket({ notification: reload });

  // the card linked from Home goes first so it is on screen without scrolling
  const ordered = focus ? [...active].sort((a: any, b: any) => Number(b._id === focus) - Number(a._id === focus)) : active;

  return (
    <Page onRefresh={reload}>
      <Screen back="/" title="Track Service" subtitle="Live status of your active requests">
        {loading && !data && <Skeleton className="h-64" />}
        {!loading && active.length === 0 && <Empty icon={ClipboardList as IconType}>No active requests to track.</Empty>}
        {active.length > 0 && <StayInAppWarning />}
        {ordered.map((r: any) => <TrackCard key={r._id} r={r} onChange={reload} open={r._id === expanded} onToggle={() => setOpenId(r._id === expanded ? '' : r._id)} />)}
      </Screen>
    </Page>
  );
}
