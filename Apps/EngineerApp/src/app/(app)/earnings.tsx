import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowDownLeft, ArrowUpRight, Banknote, CheckCircle2, Clock, Gift, IndianRupee, Landmark, ShieldCheck, Wallet } from 'lucide-react-native';
import { api } from '@aftenza/shared/lib/api';
import { useApi } from '@aftenza/shared/lib/useApi';
import { useToast } from '@aftenza/shared/context/ToastContext';
import { JOB_TYPES, fmtDate, fmtDateTime, labelOf } from '@aftenza/shared/lib/format';
import { cn, inr } from '@aftenza/shared/lib/utils';
import { Button, C, Empty, Field, Input, Note, Page, Panel, Screen, Section, Select, Skeleton, StatusPill, Text, type IconType } from '@aftenza/shared/ui';

const payoutStatus = (p: any) => (['paid', 'credited'].includes(p.paymentStatus) ? 'credited' : p.approval === 'approved' ? 'approved' : p.approval === 'held' ? 'held' : 'pending');

const KIND: Record<string, string> = {
  job_earning: 'Job earning', cash_collected: 'Cash collected from customer', cash_handover: 'Cash given to company', cash_deposit: 'Cash deposited',
  withdrawal: 'Withdrawal', withdrawal_reversal: 'Withdrawal returned', adjustment: 'Adjustment',
};
const TONE: Record<string, string> = { requested: 'bg-amber-50 text-amber-700', submitted: 'bg-amber-50 text-amber-700', paid: 'bg-emerald-50 text-emerald-700', confirmed: 'bg-emerald-50 text-emerald-700', rejected: 'bg-red-50 text-red-600' };
const Tag = ({ s }: { s: string }) => {
  const [bg, fg] = (TONE[s] || 'bg-neutral-100 text-neutral-600').split(' ');
  return <View className={cn('rounded-lg px-2 py-0.5', bg)}><Text className={cn('text-[11px] font-semibold', fg)}>{['requested', 'submitted'].includes(s) ? 'Waiting' : s[0].toUpperCase() + s.slice(1)}</Text></View>;
};

const Figure = ({ label, value, className }: { label: string; value: string; className?: string }) => (
  <View className="flex-1 items-center">
    <Text className="text-[10.5px] font-semibold uppercase text-[#5d667a]">{label}</Text>
    <Text className={cn('text-[16px] font-extrabold', className)}>{value}</Text>
  </View>
);

const ListRow = ({ children, last }: { children: React.ReactNode; last?: boolean }) => (
  <View className={cn('flex-row items-center justify-between gap-2 py-1.5', !last && 'border-b border-[#f0f3f8]')}>{children}</View>
);

/** Wallet: approved earnings come in, customer cash counts against it, withdrawals are paid by the admin by hand. */
function WalletBox() {
  const toast = useToast();
  const [v, setV] = useState(0);
  const { data: w } = useApi(`/wallet/me?v=${v}`);
  const { data: txns } = useApi(`/wallet/txns?limit=30&v=${v}`);
  const { data: wds } = useApi(`/wallet/withdrawals?limit=10&v=${v}`);
  const { data: deps } = useApi(w?.independent ? `/wallet/cash/deposits?limit=10&v=${v}` : null);
  const [panel, setPanel] = useState<'' | 'wd' | 'bank' | 'dep'>('');
  const [amount, setAmount] = useState('');
  const [bank, setBank] = useState<any>(null);
  const [dep, setDep] = useState({ amount: '', method: 'upi', reference: '' });
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<any>, ok: string, after?: () => void) => {
    setBusy(true);
    try { await fn(); toast.success(ok); setPanel(''); after?.(); setV((x) => x + 1); } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  if (!w) return <Skeleton className="h-32" />;
  const b = bank || w.bank || {};
  const setB = (k: string) => (t: string) => setBank({ ...b, [k]: t });
  const canDeposit = w.independent && w.cashHeld > 0;
  const toggle = (p: typeof panel) => setPanel(panel === p ? '' : p);
  const rows = [...(wds?.items || []).map((x: any) => ({ ...x, kind: 'wd' })), ...(deps?.items || []).map((x: any) => ({ ...x, kind: 'dep' }))];

  return (
    <Section title="Wallet">
      <Panel className="gap-3">
        <View className="flex-row gap-2">
          <Figure label="Balance" value={inr(w.balance)} className={w.balance < 0 ? 'text-red-600' : undefined} />
          <Figure label="Cash held" value={inr(w.cashHeld)} className="text-amber-700" />
          <Figure label="Withdrawable" value={inr(w.withdrawable)} className="text-emerald-700" />
        </View>
        {w.cashHeld > 0 && <Note>{w.independent ? 'Deposit the customer cash you hold to the platform and report it here.' : 'Hand the customer cash you hold to your service company. They confirm it in their panel.'}</Note>}
        {w.openWithdrawal && <Note tone="bg-sky-50 text-sky-800">{inr(w.openWithdrawal.amount)} withdrawal requested on {fmtDate(w.openWithdrawal.createdAt)} is waiting to be paid.</Note>}
        <View className="flex-row gap-2">
          <Button className="flex-1" icon={Landmark} disabled={!!w.openWithdrawal || w.withdrawable < w.minWithdrawal} onPress={() => toggle('wd')}>Withdraw</Button>
          {canDeposit
            ? <Button className="flex-1" variant="secondary" icon={Banknote} onPress={() => toggle('dep')}>Deposit cash</Button>
            : <Button className="flex-1" variant="secondary" onPress={() => toggle('bank')}>Bank details</Button>}
        </View>
        {w.withdrawable < w.minWithdrawal && !w.openWithdrawal && <Text className="text-center text-[11px] text-[#5d667a]">Minimum withdrawal is {inr(w.minWithdrawal)}</Text>}
        {canDeposit && <Pressable onPress={() => toggle('bank')}><Text className="text-center text-[12px] font-semibold text-[#1456d8]">Bank details</Text></Pressable>}

        {panel === 'wd' && (
          <View className="gap-2 rounded-xl border border-[#e6ebf3] p-3">
            {!w.bank?.accountNumber && !w.bank?.upi && <Text className="text-[11.5px] text-red-600">Add your bank details or UPI first.</Text>}
            <Field label={`Amount (max ${inr(w.withdrawable)})`}><Input keyboardType="decimal-pad" value={amount} onChangeText={setAmount} /></Field>
            <Button loading={busy} disabled={!(Number(amount) > 0)} onPress={() => run(() => api('/wallet/withdrawals', { method: 'POST', body: { amount: Number(amount) } }), 'Withdrawal requested', () => setAmount(''))}>Request withdrawal</Button>
          </View>
        )}
        {panel === 'bank' && (
          <View className="gap-2 rounded-xl border border-[#e6ebf3] p-3">
            <Field label="Account holder"><Input value={b.accountName || ''} onChangeText={setB('accountName')} /></Field>
            <Field label="Account number"><Input keyboardType="number-pad" value={b.accountNumber || ''} onChangeText={setB('accountNumber')} /></Field>
            <View className="flex-row gap-2">
              <View className="flex-1"><Field label="IFSC"><Input autoCapitalize="characters" value={b.ifsc || ''} onChangeText={setB('ifsc')} /></Field></View>
              <View className="flex-1"><Field label="Bank"><Input value={b.bankName || ''} onChangeText={setB('bankName')} /></Field></View>
            </View>
            <Field label="UPI ID"><Input autoCapitalize="none" value={b.upi || ''} onChangeText={setB('upi')} placeholder="name@okaxis" /></Field>
            <Button loading={busy} onPress={() => run(() => api('/wallet/bank', { method: 'PUT', body: b }), 'Bank details saved')}>Save</Button>
          </View>
        )}
        {panel === 'dep' && (
          <View className="gap-2 rounded-xl border border-[#e6ebf3] p-3">
            <Text className="text-[11.5px] text-[#5d667a]">Pay the cash to the platform account, then report it here. Admin confirms it.</Text>
            <View className="flex-row gap-2">
              <View className="flex-1"><Field label="Amount"><Input keyboardType="decimal-pad" value={dep.amount} onChangeText={(t) => setDep({ ...dep, amount: t })} /></Field></View>
              <View className="flex-1"><Field label="Paid by"><Select value={dep.method} onChange={(m) => setDep({ ...dep, method: m })} options={[{ value: 'upi', label: 'UPI' }, { value: 'bank', label: 'Bank transfer' }, { value: 'cash', label: 'Cash at office' }]} /></Field></View>
            </View>
            <Field label="Reference (UTR / UPI ref)"><Input value={dep.reference} onChangeText={(t) => setDep({ ...dep, reference: t })} /></Field>
            <Button loading={busy} disabled={!(Number(dep.amount) > 0) || !dep.reference.trim()} onPress={() => run(() => api('/wallet/cash/deposits', { method: 'POST', body: { ...dep, amount: Number(dep.amount) } }), 'Deposit reported', () => setDep({ amount: '', method: 'upi', reference: '' }))}>Report deposit</Button>
          </View>
        )}
      </Panel>

      {rows.length > 0 && (
        <Panel className="gap-1">
          {rows.map((x: any, i: number) => (
            <ListRow key={x._id} last={i === rows.length - 1}>
              <Text className="min-w-0 flex-1 text-[12.5px]">
                {x.kind === 'wd' ? 'Withdrawal' : 'Deposit'} {inr(x.amount)}
                <Text className="text-[11px] text-[#8a93a5]"> · {fmtDate(x.createdAt)}{x.reference ? ` · ${x.reference}` : ''}{x.status === 'rejected' && x.note ? ` · ${x.note}` : ''}</Text>
              </Text>
              <Tag s={x.status} />
            </ListRow>
          ))}
        </Panel>
      )}

      <Panel className="gap-1">
        <Text className="text-[13px] font-bold">Transactions</Text>
        {!txns?.items?.length && <Text className="py-2 text-[12px] text-[#5d667a]">No wallet transactions yet.</Text>}
        {(txns?.items || []).map((t: any, i: number) => {
          const credit = t.direction === 'credit';
          return (
            <View key={t._id} className={cn('flex-row items-center gap-2.5 py-2', i < txns.items.length - 1 && 'border-b border-[#f0f3f8]')}>
              <View className={cn('h-7 w-7 items-center justify-center rounded-full', credit ? 'bg-emerald-50' : 'bg-red-50')}>
                {credit ? <ArrowDownLeft size={14} color="#047857" /> : <ArrowUpRight size={14} color={C.danger} />}
              </View>
              <View className="min-w-0 flex-1">
                <Text className="truncate text-[12.5px] font-semibold">{KIND[t.kind] || t.kind}{t.srNumber ? ` · ${t.srNumber}` : ''}</Text>
                <Text className="text-[10.5px] text-[#8a93a5]">{fmtDateTime(t.createdAt)} · balance {inr(t.balanceAfter)}</Text>
              </View>
              <Text className={cn('text-[13px] font-bold', credit ? 'text-emerald-700' : 'text-red-600')}>{credit ? '+' : '−'}{inr(t.amount)}</Text>
            </View>
          );
        })}
      </Panel>
    </Section>
  );
}

/** Urgent-job holds the engineer paid: what the admin still owes back and what was already returned. */
function HoldsBox() {
  const { data } = useApi('/engineers/me/holds');
  if (!data?.total) return null; // nothing paid yet: keep the screen clean
  return (
    <Section title="Urgent job holds">
      <Panel className="gap-3">
        <View className="flex-row gap-2">
          <Figure label="To be returned" value={inr(data.held)} className="text-amber-700" />
          <Figure label="Returned" value={inr(data.returned)} className="text-emerald-700" />
        </View>
        {data.held > 0 && (
          <View className="flex-row items-start gap-2 rounded-xl bg-amber-50 px-3 py-2">
            <ShieldCheck size={14} color="#92400e" />
            <Text className="flex-1 text-[11.5px] text-amber-800">The admin pays holds back to your bank / UPI and marks them returned here. Keep your bank details up to date in the Wallet.</Text>
          </View>
        )}
        <View>
          {data.items.map((h: any, i: number) => (
            <ListRow key={h._id} last={i === data.items.length - 1}>
              <View className="min-w-0 flex-1">
                <Text className="text-[12.5px] font-semibold">{h.srNumber} · {inr(h.amount)}</Text>
                <Text className="text-[10.5px] text-[#8a93a5]">
                  Paid {fmtDate(h.paidAt)}{h.won ? '' : ' · someone else got the job'}{h.status === 'returned' ? ` · returned ${fmtDate(h.returnedAt)}${h.returnNote ? ` (${h.returnNote})` : ''}` : ''}
                </Text>
              </View>
              <View className={cn('rounded-lg px-2 py-0.5', h.status === 'returned' ? 'bg-emerald-50' : 'bg-amber-50')}>
                <Text className={cn('text-[11px] font-semibold', h.status === 'returned' ? 'text-emerald-700' : 'text-amber-700')}>{h.status === 'returned' ? 'Returned' : 'Held'}</Text>
              </View>
            </ListRow>
          ))}
        </View>
      </Panel>
    </Section>
  );
}

const SUMMARY: [string, IconType, string, string][] = [
  ['In wallet', CheckCircle2, 'bg-emerald-50', '#047857'],
  ['Approved', IndianRupee, 'bg-[#e9f0fe]', C.primary],
  ['In review', Clock, 'bg-amber-50', '#b45309'],
];

export default function Earnings() {
  const pay = useApi('/settlements/payouts?limit=100');
  const inc = useApi('/settlements/incentives');
  const items: any[] = pay.data?.items || [];
  const sum = (fn: (p: any) => boolean) => items.filter(fn).reduce((a, p) => a + (p.engineerAmount || 0), 0);
  const credited = sum((p) => ['paid', 'credited'].includes(p.paymentStatus));
  const approved = sum((p) => p.paymentStatus === 'unpaid' && p.approval === 'approved');
  const pending = sum((p) => p.approval !== 'approved');
  const thisMonth = inc.data?.items?.[0];

  return (
    <Page onRefresh={() => { pay.reload(); inc.reload(); }}>
      <Screen title="Earnings" subtitle="Wallet, call-wise payouts and monthly incentive">
        <LinearGradient colors={['#1456d8', '#3b82f6']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ borderRadius: 18, padding: 16 }}>
          <View className="flex-row items-center gap-1.5"><Wallet size={16} color="rgba(255,255,255,0.85)" /><Text className="text-[12px] font-semibold text-white/85">Total earned</Text></View>
          <Text className="mt-1 text-[28px] font-extrabold text-white">{inr(credited + approved + pending)}</Text>
          <Text className="mt-1 text-[11.5px] text-white/75">{items.length} call{items.length === 1 ? '' : 's'} with a payout</Text>
        </LinearGradient>

        <View className="flex-row gap-2">
          {SUMMARY.map(([label, Icon, bg, color], i) => (
            <View key={label} className="flex-1 items-center rounded-[18px] border border-[#e6ebf3] bg-white p-2.5">
              <View className={cn('h-8 w-8 items-center justify-center rounded-xl', bg)}><Icon size={16} color={color} /></View>
              <Text className="mt-1.5 text-[15px] font-bold">{inr([credited, approved, pending][i])}</Text>
              <Text className="mt-0.5 text-[10.5px] font-medium text-[#5d667a]">{label}</Text>
            </View>
          ))}
        </View>

        <WalletBox />
        <HoldsBox />

        <Section title="Monthly incentive">
          {thisMonth ? (
            <Panel className="gap-2.5">
              <View className="flex-row items-center gap-3">
                <View className="h-10 w-10 items-center justify-center rounded-xl bg-violet-50"><Gift size={20} color="#6d28d9" /></View>
                <View className="min-w-0 flex-1">
                  <Text className="text-[14px] font-bold">{thisMonth.month}</Text>
                  <Text className="text-[12px] text-[#5d667a]">{thisMonth.approvedCalls} of {thisMonth.target} approved calls · {thisMonth.rechargeDays}-day recharge</Text>
                </View>
                <StatusPill status={thisMonth.status} />
              </View>
              <View className="h-2 overflow-hidden rounded-full bg-[#edf2fa]"><View className="h-full rounded-full bg-[#1456d8]" style={{ width: `${Math.min(100, (thisMonth.approvedCalls / thisMonth.target) * 100)}%` }} /></View>
            </Panel>
          ) : <Empty icon={Gift}>No incentive progress yet this month.</Empty>}
          {(inc.data?.items || []).slice(1, 3).map((i: any) => (
            <View key={i._id} className="flex-row items-center justify-between rounded-[18px] border border-[#e6ebf3] bg-white px-3.5 py-2.5">
              <Text className="text-[12.5px] font-semibold">{i.month}</Text>
              <Text className="text-[12.5px] text-[#5d667a]">{i.approvedCalls}/{i.target} calls</Text>
              <StatusPill status={i.status} />
            </View>
          ))}
        </Section>

        <Section title="Call payouts">
          {pay.loading && !pay.data && <Skeleton className="h-24" />}
          {!pay.loading && items.length === 0 && <Empty icon={Wallet}>No payouts yet. They appear after a call is approved.</Empty>}
          <View className="gap-2">
            {items.map((p) => (
              <View key={p._id} className="flex-row items-center gap-3 rounded-[18px] border border-[#e6ebf3] bg-white p-3.5">
                <View className="h-10 w-10 items-center justify-center rounded-xl bg-[#e9f0fe]"><IndianRupee size={20} color={C.primary} /></View>
                <View className="min-w-0 flex-1">
                  <Text className="truncate text-[14px] font-bold">{p.srNumber}</Text>
                  <Text className="truncate text-[11.5px] text-[#5d667a]">{[p.brand, labelOf(JOB_TYPES, p.jobType), fmtDate(p.createdAt)].filter(Boolean).join(' · ')}</Text>
                  {p.cashCollected > 0 ? <Text className="text-[11px] text-amber-700">Cash collected {inr(p.cashCollected)}</Text> : null}
                </View>
                <View className="items-end gap-1">
                  <Text className="text-[15px] font-bold">{inr(p.engineerAmount)}</Text>
                  <StatusPill status={payoutStatus(p)} />
                </View>
              </View>
            ))}
          </View>
        </Section>
      </Screen>
    </Page>
  );
}
