import { useEffect, useState } from 'react';
import { AlertTriangle, BellRing, CalendarDays, Loader2, MapPin, Navigation, ShieldCheck, Timer, User, VolumeX, Wrench, X } from 'lucide-react';
import { useOfferRing } from '@/shared/lib/useOfferRing';
import { useToast } from '@/shared/context/ToastContext';
import { COVERAGE, JOB_TYPES, labelOf, slotText } from '@/shared/lib/format';
import { cn } from '@/shared/lib/utils';
import { primaryBtn, secondaryBtn } from '@/shared/components/Mobile';
import { acceptLabel, respondToOffer } from '../offerActions';

const isUrgent = (sr) => sr?.slot === 'urgent' || sr?.priority === 'Urgent';

function useSecondsLeft(to) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  return Math.max(0, Math.floor((new Date(to) - now) / 1000));
}

const Row = ({ icon: Icon, label, children }) => (children ? (
  <div className="flex items-start gap-2.5">
    <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[#8a93a5]" />
    <div className="min-w-0">
      <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[#8a93a5]">{label}</p>
      <p className="text-[13.5px] font-semibold text-[#0b1324]">{children}</p>
    </div>
  </div>
) : null);

/**
 * Full-screen accept / reject card for a job offer: every detail the engineer needs to decide, a countdown, and the
 * urgent-job hold. Rings until answered; "Later" silences it (the offer stays on Home until it expires).
 */
export default function OfferPopup() {
  const toast = useToast();
  const { waiting, silence, refresh, unlocked } = useOfferRing();
  const offer = waiting[0];
  const [busy, setBusy] = useState('');
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const left = useSecondsLeft(offer?.expiresAt);
  const total = offer ? Math.max(1, (new Date(offer.expiresAt) - new Date(offer.offeredAt)) / 1000) : 1;

  useEffect(() => { setRejecting(false); setReason(''); }, [offer?._id]);
  useEffect(() => { if (offer && left === 0) refresh(); }, [offer, left, refresh]);

  if (!offer) return null;
  const sr = offer.sr || {};
  const urgent = isUrgent(sr);
  const expired = left === 0;
  const done = () => { refresh(); window.dispatchEvent(new CustomEvent('sf:jobs-changed')); };

  const act = async (accept) => {
    setBusy(accept ? 'accept' : 'reject');
    try {
      await respondToOffer(offer, accept, reason.trim());
      toast.success(accept ? `${offer.srNumber} accepted — it's yours` : 'Job rejected');
      done();
    } catch (e) {
      toast.error(e.message);
      if (/already accepted|no longer available|expired/i.test(e.message)) done();
    } finally { setBusy(''); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center" role="dialog" aria-modal="true" aria-labelledby="offer-title">
      <div className="sf-rise flex max-h-[92vh] w-full max-w-[460px] flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        {/* header with countdown */}
        <div className={cn('relative px-5 pb-4 pt-5 text-white', urgent ? 'bg-gradient-to-br from-[#d92d20] to-[#f04438]' : 'bg-gradient-to-br from-[#1456d8] to-[#3b82f6]')}>
          <button type="button" onClick={silence} aria-label="Decide later" className="absolute right-3 top-3 rounded-full bg-white/15 p-1.5 hover:bg-white/25"><X className="h-4 w-4" /></button>
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-white/85">
            <BellRing className="h-4 w-4 animate-bounce" />
            {offer.priority === 0 ? 'Job assigned to you' : 'New service request'}
            {waiting.length > 1 && <span className="rounded-full bg-white/20 px-2 py-0.5 normal-case tracking-normal">+{waiting.length - 1} more</span>}
          </div>
          <h2 id="offer-title" className="mt-1.5 text-[21px] font-extrabold leading-tight">{sr.subtypeName || [sr.brand, sr.model].filter(Boolean).join(' ') || offer.srNumber}</h2>
          <p className="text-[12.5px] text-white/85">{offer.srNumber}{offer.assignedByName ? ` · ${offer.assignedByName}` : ''}</p>
          <div className="mt-3 flex items-center justify-between text-[12px] font-semibold">
            <span className="flex items-center gap-1.5"><Timer className="h-4 w-4" />{expired ? 'Time is up' : 'Respond within'}</span>
            <span className="text-[20px] font-extrabold tabular-nums">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/25">
            <div className="h-full rounded-full bg-white transition-[width] duration-1000 ease-linear" style={{ width: `${(left / total) * 100}%` }} />
          </div>
        </div>

        {/* details */}
        <div className="space-y-3.5 overflow-y-auto px-5 py-4">
          {urgent && (
            <div className="flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-[12.5px] text-red-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span><b>Urgent job.</b> {offer.hold?.amount > 0 && !offer.hold.paid ? `Pay a refundable hold of ₹${offer.hold.amount} to accept it. The admin returns it to you later.` : 'Please reach the customer as soon as possible.'}</span>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Row icon={Wrench} label="Job">{labelOf(JOB_TYPES, sr.jobType)}</Row>
            <Row icon={CalendarDays} label="Visit">{slotText(sr)}</Row>
            <Row icon={Navigation} label="Distance">{offer.distanceKm != null ? `${offer.distanceKm.toFixed(1)} km away` : null}</Row>
            <Row icon={ShieldCheck} label="Coverage">{COVERAGE[sr.coverage || 'none']?.label}</Row>
          </div>
          <Row icon={MapPin} label="Location">{[sr.address, sr.zoneName, sr.city].filter(Boolean).join(', ')}</Row>
          <Row icon={User} label="Customer">{sr.customerFirstName}</Row>
          {sr.issue && (
            <div className="rounded-xl bg-[#f6f8fc] px-3 py-2.5">
              <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[#8a93a5]">Problem reported</p>
              <p className="text-[13px] text-[#0b1324]">{sr.issue}</p>
            </div>
          )}
          {rejecting && (
            <textarea
              autoFocus rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why are you rejecting? (optional)"
              className="w-full rounded-xl border border-[#d8e0ed] px-3 py-2 text-[13px] outline-none focus:border-[#1456d8]"
            />
          )}
          {!unlocked && <p className="flex items-center gap-1.5 text-[11.5px] text-[#8a93a5]"><VolumeX className="h-3.5 w-3.5" /> Tap anywhere to turn the ring sound on</p>}
        </div>

        {/* actions */}
        <div className="grid grid-cols-2 gap-2.5 border-t border-[#eef1f6] px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {rejecting ? (
            <>
              <button type="button" onClick={() => setRejecting(false)} className={secondaryBtn}>Back</button>
              <button type="button" disabled={!!busy || expired} onClick={() => act(false)} className={cn(primaryBtn, 'bg-red-600 shadow-red-600/20 hover:bg-red-700')}>
                {busy === 'reject' ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Confirm reject'}
              </button>
            </>
          ) : (
            <>
              <button type="button" disabled={!!busy || expired} onClick={() => setRejecting(true)} className={cn(secondaryBtn, 'text-red-600')}>Reject</button>
              <button type="button" disabled={!!busy || expired} onClick={() => act(true)} className={cn(primaryBtn, urgent && 'bg-red-600 shadow-red-600/20 hover:bg-red-700')}>
                {busy === 'accept' ? <Loader2 className="h-4 w-4 animate-spin" /> : acceptLabel(offer)}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
