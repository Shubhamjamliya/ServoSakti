import { View } from 'react-native';
import { CalendarDays, ChevronRight, MapPin, UserRound, Wrench, Zap } from 'lucide-react-native';
import { JOB_TYPES, fmtDate, fmtDateTime, labelOf } from '@aftenza/shared/lib/format';
import { cn, inr } from '@aftenza/shared/lib/utils';
import { C, CardLink, StatusPill, Text } from '@aftenza/shared/ui';

/** What needs the engineer's attention on a job, or null. */
const attention = (j: any): [string, string, string] | null => {
  if (j.quote?.status === 'pending') return ['Waiting for customer to approve the revised price', 'bg-amber-50', 'text-amber-800'];
  if (j.bill?.due > 0 && ['in_progress', 'failed'].includes(j.status)) return [`Collect ${inr(j.bill.due)} before closing`, 'bg-red-50', 'text-red-700'];
  if (j.status === 'assigned') return ['Check in at the site when you arrive', 'bg-[#eef4ff]', 'text-[#1456d8]'];
  return null;
};

const Meta = ({ icon: Icon, children, className }: { icon: any; children: string; className?: string }) => (
  <View className="flex-row items-center gap-1">
    <Icon size={14} color={className?.includes('red') ? '#dc2626' : C.muted} />
    <Text className={cn('text-[11.5px] text-[#5d667a]', className)}>{children}</Text>
  </View>
);

/** One job in the engineer's lists, in the customer app's card style. */
export default function JobCard({ j, done = false }: { j: any; done?: boolean }) {
  const note = !done && attention(j);
  const urgent = j.slot === 'urgent' && !done;
  const when = j.slot === 'urgent' ? 'Urgent · within 3 hours' : j.scheduledAt ? fmtDateTime(j.scheduledAt) : null;
  return (
    <CardLink href={`/jobs/${j._id}`} className="overflow-hidden">
      <View className="flex-row gap-3 p-3.5">
        <View className={cn('h-11 w-11 items-center justify-center rounded-xl', urgent ? 'bg-red-50' : 'bg-[#e9f0fe]')}>
          {urgent ? <Zap size={20} color="#dc2626" strokeWidth={1.9} /> : <Wrench size={20} color={C.primary} strokeWidth={1.9} />}
        </View>
        <View className="min-w-0 flex-1">
          <View className="flex-row items-center justify-between gap-2">
            <Text className="flex-1 truncate text-[15px] font-bold">SR #{String(j.srNumber).replace(/^SR-/, '')}</Text>
            <StatusPill status={j.status} />
          </View>
          <Text className="mt-0.5 truncate text-[12.5px] text-[#4a5263]">
            {[[j.brand, j.model].filter(Boolean).join(' '), j.subtypeName].filter(Boolean).join(' · ')} — {labelOf(JOB_TYPES, j.jobType)}
          </Text>
          <View className="mt-1.5 flex-row flex-wrap gap-x-3 gap-y-1">
            {done
              ? <Meta icon={CalendarDays}>{fmtDate(j.approvedAt || j.updatedAt || j.createdAt)}</Meta>
              : when ? <Meta icon={CalendarDays} className={j.slot === 'urgent' ? 'font-semibold text-red-600' : undefined}>{when}</Meta> : null}
            {j.customerName ? <Meta icon={UserRound}>{j.customerName}</Meta> : null}
            {j.city ? <Meta icon={MapPin}>{j.city}</Meta> : null}
          </View>
        </View>
        <View className="justify-center"><ChevronRight size={16} color={C.icon} /></View>
      </View>
      {note ? <View className={cn('border-t border-[#eef1f6] px-3.5 py-2', note[1])}><Text className={cn('text-[12px] font-semibold', note[2])}>{note[0]}</Text></View> : null}
    </CardLink>
  );
}
