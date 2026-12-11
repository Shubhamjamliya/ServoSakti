import { View } from 'react-native';
import { ShieldCheck } from 'lucide-react-native';
import { cn, inr } from '../lib/utils';
import { COVERAGE } from '../lib/format';
import { Text } from '../ui/Text';

const COVERAGE_COLOR: Record<string, string> = { none: '#334155', warranty: '#047857', amc: '#0369a1', cmc: '#6d28d9' };

/** Coverage chip: OEM warranty / AMC / CMC / not covered. */
export function CoverageBadge({ coverage }: { coverage?: string }) {
  const key = coverage && COVERAGE[coverage] ? coverage : 'none';
  const c = COVERAGE[key];
  const [bg, fg] = c.tone.split(' ');
  return (
    <View className={cn('flex-row items-center gap-1 self-start rounded-full px-2 py-0.5', bg)}>
      <ShieldCheck size={12} color={COVERAGE_COLOR[key]} />
      <Text className={cn('text-[11px] font-semibold', fg)}>{c.label}</Text>
    </View>
  );
}

const Row = ({ label, value, strong, muted, className }: { label: string; value: string; strong?: boolean; muted?: boolean; className?: string }) => (
  <View className="flex-row justify-between gap-3 py-1">
    <Text className={cn('flex-1 text-[13px]', strong && 'font-bold', muted && 'text-[#5d667a]', className)}>{label}</Text>
    <Text className={cn('text-[13px]', strong && 'font-bold', muted && 'text-[#5d667a]', className)}>{value}</Text>
  </View>
);

/**
 * A bill as the server computed it: every line, covered lines struck through with the reason, discount, GST, total
 * and (once payments exist) paid / refunded / due. Nothing is calculated here.
 */
export default function BillView({ bill, showPayments = true, title }: { bill: any; showPayments?: boolean; title?: string }) {
  if (!bill) return null;
  const prepaid = bill.prepaidDiscount ?? (bill.couponDiscount ? 0 : bill.discount);
  return (
    <View className="gap-0.5">
      {title ? <Text className="pb-1 text-[12px] font-bold uppercase tracking-wide text-[#5d667a]">{title}</Text> : null}
      {(bill.lines || []).map((l: any) => (
        <View key={l.code} className="flex-row justify-between gap-3 py-1">
          <View className="min-w-0 flex-1 flex-row flex-wrap items-center gap-1.5">
            <Text className="text-[13px]">{l.label}{l.qty > 1 ? ` × ${l.qty}` : ''}</Text>
            {(l.covered || l.note) && <View className="rounded bg-emerald-50 px-1.5 py-0.5"><Text className="text-[10.5px] font-semibold text-emerald-700">{l.note || 'Covered'}</Text></View>}
          </View>
          <View className="flex-row items-center gap-1.5">
            {/* covered, or the visit charge adjusted in the repair: the full price struck through */}
            {(l.covered || l.amount < l.unitPrice * (l.qty || 1)) && <Text className="text-[13px] text-[#9aa5b8] line-through">{inr(l.covered ? l.listAmount : l.unitPrice * (l.qty || 1))}</Text>}
            <Text className="text-[13px]">{inr(l.amount)}</Text>
          </View>
        </View>
      ))}
      <View className="my-1 border-t border-dashed border-[#e1e6ef]" />
      {prepaid > 0 && <Row label="Prepaid discount" value={`− ${inr(bill.prepaidDiscount ?? bill.discount)}`} className="text-emerald-700" />}
      {bill.couponDiscount > 0 && <Row label={`Coupon ${bill.couponCode || ''}`} value={`− ${inr(bill.couponDiscount)}`} className="text-emerald-700" />}
      {bill.couponNote ? <Text className="py-0.5 text-[11.5px] text-amber-700">{bill.couponNote}</Text> : null}
      <Row label={`GST ${bill.gstPercent ?? 18}%`} value={inr(bill.gst)} muted />
      <Row label="Total" value={inr(bill.total)} strong />
      {showPayments && bill.paid > 0 && <Row label="Paid" value={inr(bill.paid)} muted />}
      {showPayments && bill.refunded > 0 && <Row label="Refunded" value={inr(bill.refunded)} muted />}
      {showPayments && bill.due > 0 && <Row label="Due" value={inr(bill.due)} strong className="text-[#b42318]" />}
    </View>
  );
}
