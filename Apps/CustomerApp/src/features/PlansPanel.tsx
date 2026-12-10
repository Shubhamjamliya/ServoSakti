import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { api } from '@aftenza/shared/lib/api';
import { useApi } from '@aftenza/shared/lib/useApi';
import { useToast } from '@aftenza/shared/context/ToastContext';
import { fmtDate } from '@aftenza/shared/lib/format';
import { inr } from '@aftenza/shared/lib/utils';
import { payWith } from '@aftenza/shared/lib/razorpay';
import { confirm } from '@aftenza/shared/lib/confirm';
import { Button, Text } from '@aftenza/shared/ui';
import { InvoiceButton } from './MoneyParts';

/** AMC / CMC for one product: the active plan (with cancel) and the plans that can be bought. */
export function PlansPanel({ p }: { p: any }) {
  const toast = useToast();
  const offers = useApi(`/plans/offers?passportId=${p._id}`);
  const subs = useApi(`/plans/subscriptions?passportId=${p._id}&status=active`);
  const [busy, setBusy] = useState('');
  const buy = async (plan: any) => {
    setBusy(plan._id);
    try {
      const r = await api('/plans/subscribe', { method: 'POST', body: { planId: plan._id, passportId: p._id } });
      if (r.payment) await payWith(r.payment);
      toast.success(`${plan.type.toUpperCase()} activated`);
      subs.reload(); offers.reload();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(''); }
  };
  const cancel = async (s: any) => {
    if (!(await confirm('Cancel this plan? Full refund within 7 days if no visit was used, otherwise a pro-rata refund. You choose wallet or original payment in Wallet & refunds.', { ok: 'Cancel plan', cancel: 'Keep it', destructive: true }))) return;
    try {
      await api(`/plans/subscriptions/${s._id}/cancel`, { method: 'POST', body: {} });
      toast.success('Plan cancelled. Choose where to get the refund in Wallet & refunds.');
      subs.reload(); offers.reload();
    } catch (e: any) { toast.error(e.message); }
  };
  return (
    <View className="gap-2 pt-2">
      {(subs.data?.items || []).map((s: any) => (
        <View key={s._id} className="rounded-xl border border-sky-200 bg-sky-50 p-2.5">
          <Text className="text-[12.5px] font-bold">{s.planName} · active till {fmtDate(s.endDate)}</Text>
          <Text className="text-[11.5px] text-[#475467]">PM visits left: {s.pmVisitsLeft} of {s.pmVisitsTotal} · Breakdown cover from {fmtDate(s.breakdownFrom)}</Text>
          <View className="mt-1 flex-row items-center gap-4">
            <InvoiceButton path={`/plans/subscriptions/${s._id}/invoice`} filename={`Plan-invoice-${s._id}.pdf`} label="Invoice" className="text-[11.5px]" />
            <Pressable onPress={() => cancel(s)}><Text className="text-[11.5px] font-semibold text-red-700">Cancel plan</Text></Pressable>
          </View>
        </View>
      ))}
      {offers.data?.message ? <Text className="text-[11.5px] text-[#5d667a]">{offers.data.message}</Text> : null}
      {(offers.data?.items || []).map((o: any) => (
        <View key={o._id} className="flex-row items-center justify-between gap-2 rounded-xl border border-[#e2e8f0] bg-white p-2.5">
          <View className="min-w-0 flex-1">
            <Text className="text-[12.5px] font-bold">{o.name} <Text className="text-[12.5px] text-[#5d667a]">({o.type === 'amc' ? 'labour free, parts charged' : 'labour + parts free'})</Text></Text>
            <Text className="text-[11px] text-[#5d667a]">{o.durationMonths} months · {o.pmVisits} PM visits · breakdown cover after {o.waitingDays} days{o.seller === 'oem' ? ' · sold by the brand' : ''}</Text>
            {o.inspectionRequired ? <Text className="text-[11px] text-amber-800">{o.inspectionReason}. Book an Inspection first; its fee is adjusted in the plan price.</Text> : null}
            {o.renewsUntil ? <Text className="text-[11px] text-sky-700">Renews after your current plan ends ({fmtDate(o.renewsUntil)})</Text> : null}
          </View>
          <Button size="sm" disabled={o.inspectionRequired || !!busy} loading={busy === o._id} onPress={() => buy(o)}>
            <View className="flex-row items-center gap-1">
              {o.inspectionCredit > 0 ? <Text className="text-[10px] text-white/70 line-through">{inr(o.price)}</Text> : null}
              <Text className="text-[12.5px] font-bold text-white">{inr(o.payable)}</Text>
            </View>
          </Button>
        </View>
      ))}
    </View>
  );
}
