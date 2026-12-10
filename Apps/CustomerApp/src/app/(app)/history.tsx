import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { CalendarDays, ChevronDown, ChevronUp, ClipboardList, Star, Wrench } from 'lucide-react-native';
import BillView from '@aftenza/shared/components/BillView';
import { inr } from '@aftenza/shared/lib/utils';
import { useApi } from '@aftenza/shared/lib/useApi';
import { COVERAGE, JOB_TYPES, WARRANTY_TYPES, fmtDate, labelOf } from '@aftenza/shared/lib/format';
import { C, Empty, Page, Skeleton, Text, type IconType } from '@aftenza/shared/ui';
import { ENDED } from '@/features/srStatus';
import { EndedNote, SrPill } from '@/features/SrParts';
import { InvoiceButton, ReportProblem, hasInvoice } from '@/features/MoneyParts';

const toTracking = (id: string) => router.navigate({ pathname: '/tracking', params: { focus: id } });

/** Amount line with an expandable bill (lines, coverage, discount, GST, paid / refunded / due). */
function BillToggle({ r }: { r: any }) {
  const [open, setOpen] = useState(false);
  return (
    <View className="mt-3 rounded-xl bg-[#f7f9fd] px-3 py-2">
      <Pressable onPress={() => setOpen(!open)} className="flex-row items-center justify-between gap-2">
        <Text className="flex-1 text-[12.5px] text-[#4a5263]">
          {r.bill.total > 0 ? <>Total <Text className="text-[12.5px] font-bold">{inr(r.bill.total)}</Text></> : <Text className="text-[12.5px] font-semibold text-emerald-700">Free of charge</Text>}
          {r.bill.due > 0 ? <Text className="text-[12.5px] font-semibold text-red-600"> · {inr(r.bill.due)} due</Text> : null}
          {r.bill.refunded > 0 ? <Text className="text-[12.5px] text-[#5d667a]"> · {inr(r.bill.refunded)} refunded</Text> : null}
        </Text>
        <View className="flex-row items-center gap-0.5">
          <Text className="text-[12.5px] font-semibold text-[#1456d8]">{open ? 'Hide bill' : 'View bill'}</Text>
          {open ? <ChevronUp size={14} color={C.primary} /> : <ChevronDown size={14} color={C.primary} />}
        </View>
      </Pressable>
      {open && <View className="mt-2 border-t border-[#e6ebf3] pt-2"><BillView bill={r.bill} /></View>}
      {r.bill.due > 0 && <Pressable onPress={() => toTracking(r._id)}><Text className="mt-1 text-[12px] font-semibold text-[#1456d8]">Pay now</Text></Pressable>}
    </View>
  );
}

// Finished requests. "approved" is complete but still waiting for the customer's rating, so it links to Tracking.
const FINISHED = ['approved', 'closed', ...ENDED];

export default function History() {
  const { data, loading, reload } = useApi('/service-requests?limit=100');
  const done = (data?.items || []).filter((r: any) => FINISHED.includes(r.status));

  return (
    <Page onRefresh={reload}>
      <View>
        <Text className="text-[22px] font-bold">Service History</Text>
        <Text className="text-[13.5px] text-[#5d667a]">Completed, cancelled and unsuccessful requests</Text>
      </View>
      {loading && !data && <Skeleton className="h-40" />}
      {!loading && done.length === 0 && <Empty icon={ClipboardList as IconType}>No completed services yet.</Empty>}
      {done.map((r: any) => (
        <View key={r._id} className="rounded-[18px] border border-[#e6ebf3] bg-white p-3.5">
          <View className="flex-row gap-3">
            <View className="h-11 w-11 items-center justify-center rounded-xl bg-[#f1f4f9]"><Wrench size={20} color={C.muted} strokeWidth={1.9} /></View>
            <View className="min-w-0 flex-1">
              <View className="flex-row items-center justify-between gap-2">
                <Text className="flex-1 truncate text-[15px] font-bold">SR #{String(r.srNumber).replace(/^SR-/, '')}</Text>
                <SrPill status={r.status} />
              </View>
              <Text className="mt-0.5 truncate text-[12.5px] text-[#4a5263]">{[r.model || r.brand, r.issue].filter(Boolean).join(' – ')}</Text>
              <View className="mt-1 flex-row flex-wrap items-center gap-x-1.5">
                <CalendarDays size={14} color={C.muted} />
                <Text className="text-[11.5px] text-[#5d667a]">
                  {fmtDate(r.closedAt || r.approvedAt || r.createdAt)} · {labelOf(JOB_TYPES, r.jobType)} · {r.bill ? COVERAGE[r.coverage || 'none']?.label : labelOf(WARRANTY_TYPES, r.warranty)}
                </Text>
              </View>
            </View>
          </View>
          {r.bill && <BillToggle r={r} />}
          {ENDED.includes(r.status) ? <View className="mt-3"><EndedNote r={r} /></View> : (
            <View className="mt-3 flex-row items-center justify-between gap-2 border-t border-[#eef1f6] pt-2.5">
              <Text className="flex-1 truncate text-[12.5px] text-[#4a5263]">
                {r.engineerName ? <>Serviced by <Text className="text-[12.5px] font-semibold">{r.engineerName}</Text></> : 'Service completed'}
              </Text>
              {r.rating
                ? <View className="flex-row gap-0.5">{[1, 2, 3, 4, 5].map((n) => <Star key={n} size={14} color={n <= r.rating ? '#fbbf24' : '#d6dce7'} fill={n <= r.rating ? '#fbbf24' : 'transparent'} />)}</View>
                : r.status === 'approved' ? <Pressable onPress={() => toTracking(r._id)}><Text className="text-[12.5px] font-semibold text-[#1456d8]">Rate service</Text></Pressable> : null}
            </View>
          )}
          {(hasInvoice(r) || r.status !== 'cancelled') && (
            <View className="mt-2 gap-2">
              {hasInvoice(r) && <InvoiceButton path={`/service-requests/${r._id}/invoice`} filename={`Invoice-${r.srNumber}.pdf`} />}
              <ReportProblem r={r} onDone={reload} />
            </View>
          )}
        </View>
      ))}
    </Page>
  );
}
