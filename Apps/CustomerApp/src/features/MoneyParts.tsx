import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { FileDown, Wallet } from 'lucide-react-native';
import { api } from '@aftenza/shared/lib/api';
import { downloadFile } from '@aftenza/shared/lib/files';
import { useBranding } from '@aftenza/shared/lib/useBranding';
import { useToast } from '@aftenza/shared/context/ToastContext';
import { cn, inr } from '@aftenza/shared/lib/utils';
import { Button, C, Checkbox, Input, Select, Text } from '@aftenza/shared/ui';

/** Downloads the tax invoice PDF and opens the share / open-with sheet. */
export function InvoiceButton({ path, filename, label = 'Download invoice', className }: { path: string; filename: string; label?: string; className?: string }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const get = async () => {
    setBusy(true);
    try { await downloadFile(path, filename); } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  return (
    <Pressable disabled={busy} onPress={get} className={cn('flex-row items-center gap-1', busy && 'opacity-50')}>
      <FileDown size={14} color={C.primary} />
      <Text className={cn('text-[12.5px] font-semibold text-[#1456d8]', className)}>{busy ? 'Preparing...' : label}</Text>
    </Pressable>
  );
}

/** An invoice exists once something was billed and the booking is not still waiting for payment. */
export const hasInvoice = (r: any) => !!r.bill && (r.bill.total > 0 || r.bill.paid > 0) && r.status !== 'pending_payment';

/** "Use wallet balance" choice shown next to a payment button. */
export function WalletToggle({ balance, checked, onChange, amount }: { balance?: number; checked: boolean; onChange: (v: boolean) => void; amount?: number }) {
  if (!(balance && balance > 0)) return null;
  const used = Math.min(balance, amount || 0);
  return (
    <View className="flex-row items-center gap-2.5 rounded-xl border border-[#e6ebf3] bg-white px-3 py-2.5">
      <Checkbox checked={checked} onChange={onChange}>
        <View className="flex-row items-center gap-1.5">
          <Wallet size={16} color={C.primary} />
          <Text className="flex-1 text-[12.5px]">Use wallet balance <Text className="text-[12.5px] text-[#5d667a]">({inr(balance)})</Text></Text>
          {checked && (amount || 0) > 0 ? <Text className="text-[12.5px] font-semibold text-emerald-700">− {inr(used)}</Text> : null}
        </View>
      </Checkbox>
    </View>
  );
}

const FINISHED = ['approved', 'closed', 'failed'];

/** Can the customer still report a problem on this request (admin switch + days after the visit)? */
export function canReport(r: any, rules: any) {
  if (!rules?.disputesEnabled || !FINISHED.includes(r.status)) return false;
  const at = r.closedAt || r.approvedAt || r.completedAt || r.updatedAt;
  return Date.now() - new Date(at).getTime() <= (rules.disputeWindowDays ?? 7) * 86400000;
}

const DISPUTE_TYPES = ['Wrong charge', 'Work not done properly', 'Problem came back', 'Part not replaced', 'Engineer behaviour', 'Damage caused'];

/** "Report a problem" link and form for a finished visit. */
export function ReportProblem({ r, onDone }: { r: any; onDone?: () => void }) {
  const toast = useToast();
  const branding = useBranding();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [d, setD] = useState({ category: 'Wrong charge', reason: '' });
  if (!canReport(r, branding?.rules)) return null;
  const submit = async () => {
    setBusy(true);
    try {
      await api(`/service-requests/${r._id}/dispute`, { method: 'POST', body: d });
      toast.success('Problem reported. We will get back within 72 hours.');
      setOpen(false); setD({ category: 'Wrong charge', reason: '' }); onDone?.();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  return (
    <View className="gap-2">
      <Pressable onPress={() => setOpen(!open)}><Text className="text-[12.5px] font-semibold text-[#1456d8]">Report a problem with this visit</Text></Pressable>
      {open && (
        <View className="gap-2 rounded-2xl border border-[#e6ebf3] p-3">
          <Text className="text-[11.5px] text-[#5d667a]">You can report a problem up to {branding?.rules?.disputeWindowDays} days after the visit.</Text>
          <Select value={d.category} options={DISPUTE_TYPES} onChange={(category) => setD((x) => ({ ...x, category }))} title="What went wrong?" />
          <Input multiline value={d.reason} onChangeText={(reason) => setD((x) => ({ ...x, reason }))} placeholder="What went wrong?" />
          <Button disabled={!d.reason.trim()} loading={busy} onPress={submit}>Submit</Button>
        </View>
      )}
    </View>
  );
}
