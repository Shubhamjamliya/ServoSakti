import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowDownLeft, ArrowUpRight, CreditCard, Hourglass, Plus, Wallet as WalletIcon } from 'lucide-react-native';
import { api } from '@aftenza/shared/lib/api';
import { payWith } from '@aftenza/shared/lib/razorpay';
import { useApi } from '@aftenza/shared/lib/useApi';
import { useToast } from '@aftenza/shared/context/ToastContext';
import { fmtDateTime } from '@aftenza/shared/lib/format';
import { cn, inr } from '@aftenza/shared/lib/utils';
import { Button, C, Empty, Page, Panel, Screen, Text } from '@aftenza/shared/ui';

const KIND: Record<string, string> = { refund: 'Refund', wallet_payment: 'Paid from wallet', adjustment: 'Adjustment by support', topup: 'Added money' };
const QUICK = [200, 500, 1000, 2000];

/** Add money to the wallet through Razorpay. The balance updates once the server has verified the payment. */
function TopUp({ onDone }: { onDone: () => void }) {
  const toast = useToast();
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const value = Number(amount);
  const add = async () => {
    setBusy(true);
    try {
      const payment = await api('/wallet/topup', { method: 'POST', body: { amount: value } });
      await payWith(payment);
      toast.success(`${inr(value)} added to your wallet`);
      setAmount('');
      onDone();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  return (
    <Panel className="gap-2.5">
      <Text className="text-[14px] font-bold">Add money</Text>
      <View className="h-12 flex-row items-center rounded-xl border border-[#d0d5dd] bg-white px-3">
        <Text className="text-[15px] font-bold text-[#5d667a]">₹</Text>
        <TextInput keyboardType="number-pad" placeholder="Enter amount" placeholderTextColor="#94a3b8" value={amount} onChangeText={(v) => setAmount(v.replace(/\D/g, ''))}
          className="h-full flex-1 px-2 text-[15px] text-[#0b1324]" style={{ fontFamily: 'PlusJakartaSans_600SemiBold' }} />
      </View>
      <View className="flex-row gap-2">
        {QUICK.map((q) => (
          <Pressable key={q} onPress={() => setAmount(String(q))} className={cn('flex-1 items-center rounded-lg border px-1 py-1.5', value === q ? 'border-[#1456d8] bg-[#eef3fd]' : 'border-[#d0d5dd] bg-white')}>
            <Text className={cn('text-[12.5px] font-semibold', value === q ? 'text-[#1456d8]' : 'text-[#344054]')}>+{inr(q)}</Text>
          </Pressable>
        ))}
      </View>
      <Button icon={Plus} loading={busy} disabled={!(value >= 10 && value <= 50000)} onPress={add}>{value > 0 ? `Add ${inr(value)}` : 'Add money'}</Button>
      <Text className="text-[11px] text-[#5d667a]">Pay securely with UPI, card or net banking via Razorpay. Min ₹10, max ₹50,000.</Text>
    </Panel>
  );
}

const STATUS: Record<string, [string, string]> = {
  awaiting_customer: ['Choose where to refund', 'bg-amber-100 text-amber-800'],
  pending_approval: ['Waiting for approval', 'bg-sky-100 text-sky-800'],
  completed: ['Refunded', 'bg-emerald-100 text-emerald-800'],
  rejected: ['Not approved', 'bg-red-100 text-red-700'],
  cancelled: ['Cancelled', 'bg-neutral-100 text-neutral-600'],
};

/** A refund waiting for the customer: wallet (instant after approval) or the original payment (5–7 working days). */
function ChooseRefund({ r, onDone }: { r: any; onDone: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState('');
  const online = r.sourceRefundable ?? 0;
  const choose = async (destination: 'wallet' | 'source') => {
    setBusy(destination);
    try { await api(`/refunds/${r._id}/choose`, { method: 'PATCH', body: { destination } }); toast.success(r.preApproved ? 'Refund done' : 'Sent for approval'); onDone(); } catch (e: any) { toast.error(e.message); } finally { setBusy(''); }
  };
  return (
    <View className="gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 p-3.5">
      <View>
        <Text className="text-[13.5px] font-bold">{inr(r.amount)} refund · {r.srNumber || 'AMC / CMC plan'}</Text>
        <Text className="text-[12px] text-[#4a5263]">{r.reason}</Text>
      </View>
      <Text className="text-[11.5px] text-[#5d667a]">Where should we send it?</Text>
      <View className="flex-row gap-2">
        <Pressable disabled={!!busy} onPress={() => choose('wallet')} className={cn('flex-1 items-center rounded-xl bg-[#1456d8] px-2 py-2.5', busy && 'opacity-50')}>
          <WalletIcon size={16} color="#fff" />
          <Text className="text-[12.5px] font-bold text-white">{busy === 'wallet' ? 'Sending...' : 'App wallet'}</Text>
          <Text className="text-center text-[10.5px] text-white/80">Use on your next booking</Text>
        </Pressable>
        <Pressable disabled={!!busy || online < r.amount} onPress={() => choose('source')} className={cn('flex-1 items-center rounded-xl border border-[#d0d5dd] bg-white px-2 py-2.5', (busy || online < r.amount) && 'opacity-50')}>
          <CreditCard size={16} color="#344054" />
          <Text className="text-[12.5px] font-bold text-[#344054]">{busy === 'source' ? 'Sending...' : 'Original payment'}</Text>
          <Text className="text-center text-[10.5px] text-[#5d667a]">{online >= r.amount ? '5–7 working days' : online > 0 ? `Only ${inr(online)} was paid online` : 'Paid in cash: wallet only'}</Text>
        </Pressable>
      </View>
      {!r.preApproved && <Text className="text-[11px] text-[#5d667a]">Refunds are checked and approved by our team before the money moves.</Text>}
    </View>
  );
}

export default function Wallet() {
  const [v, setV] = useState(0);
  const { data: w } = useApi(`/wallet/me?v=${v}`);
  const { data: refunds } = useApi(`/refunds?limit=50&v=${v}`);
  const { data: txns } = useApi(`/wallet/txns?limit=50&v=${v}`);
  const reload = () => setV((x) => x + 1);
  const items: any[] = refunds?.items || [];
  const waiting = items.filter((r) => r.status === 'awaiting_customer');
  const others = items.filter((r) => r.status !== 'awaiting_customer');

  return (
    <Page onRefresh={reload}>
      <Screen back="/profile" title="Wallet & refunds" subtitle="Add money, refunds you keep in the app and how you used them">
        <LinearGradient colors={['#1456d8', '#0b3a9c']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 20, padding: 16 }}>
          <Text className="text-[12px] font-medium text-white/80">Wallet balance</Text>
          <Text className="mt-0.5 text-[30px] font-extrabold text-white">{inr(w?.balance || 0)}</Text>
          <Text className="text-[11.5px] text-white/80">Tick “Use wallet balance” when you book or pay to use it.</Text>
        </LinearGradient>

        <TopUp onDone={reload} />

        {waiting.length > 0 && <View className="gap-2">{waiting.map((r) => <ChooseRefund key={r._id} r={r} onDone={reload} />)}</View>}

        <Panel className="gap-1">
          <Text className="mb-1 text-[14px] font-bold">Refunds</Text>
          {!others.length && <Text className="py-2 text-[12.5px] text-[#5d667a]">No refunds yet.</Text>}
          {others.map((r, i) => {
            const [label, tone] = STATUS[r.status] || [r.status, 'bg-neutral-100 text-neutral-600'];
            return (
              <View key={r._id} className={cn('flex-row items-start justify-between gap-3 py-2', i < others.length - 1 && 'border-b border-[#f0f3f8]')}>
                <View className="min-w-0 flex-1">
                  <Text className="text-[13px] font-semibold">{inr(r.amount)} · {r.srNumber || 'AMC / CMC plan'}</Text>
                  <Text className="truncate text-[11.5px] text-[#5d667a]">{r.reason}</Text>
                  <Text className="text-[11px] text-[#8a93a5]">{fmtDateTime(r.completedAt || r.updatedAt)}{r.destination ? ` · to ${r.destination === 'wallet' ? 'wallet' : 'original payment'}` : ''}{r.status === 'rejected' && r.note ? ` · ${r.note}` : ''}</Text>
                </View>
                <View className={cn('flex-row items-center gap-0.5 rounded-lg px-2 py-0.5', tone.split(' ')[0])}>
                  {r.status === 'pending_approval' && <Hourglass size={12} color="#075985" />}
                  <Text className={cn('text-[11px] font-semibold', tone.split(' ')[1])}>{label}</Text>
                </View>
              </View>
            );
          })}
        </Panel>

        <Panel className="gap-1">
          <Text className="mb-1 text-[14px] font-bold">Wallet transactions</Text>
          {!txns?.items?.length && <Empty>No wallet transactions yet.</Empty>}
          {(txns?.items || []).map((t: any, i: number) => {
            const credit = t.direction === 'credit';
            return (
              <View key={t._id} className={cn('flex-row items-center gap-3 py-2', i < txns.items.length - 1 && 'border-b border-[#f0f3f8]')}>
                <View className={cn('h-8 w-8 items-center justify-center rounded-full', credit ? 'bg-emerald-50' : 'bg-red-50')}>
                  {credit ? <ArrowDownLeft size={16} color="#047857" /> : <ArrowUpRight size={16} color={C.danger} />}
                </View>
                <View className="min-w-0 flex-1">
                  <Text className="text-[13px] font-semibold">{KIND[t.kind] || t.kind}{t.srNumber ? ` · ${t.srNumber}` : ''}</Text>
                  <Text className="text-[11px] text-[#8a93a5]">{fmtDateTime(t.createdAt)}</Text>
                </View>
                <Text className={cn('text-[13.5px] font-bold', credit ? 'text-emerald-700' : 'text-red-600')}>{credit ? '+' : '−'}{inr(t.amount)}</Text>
              </View>
            );
          })}
        </Panel>
      </Screen>
    </Page>
  );
}
