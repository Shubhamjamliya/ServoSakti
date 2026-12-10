import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Briefcase } from 'lucide-react-native';
import { useApi } from '@aftenza/shared/lib/useApi';
import { cn } from '@aftenza/shared/lib/utils';
import { Empty, ErrorNote, Page, Screen, Skeleton, Text } from '@aftenza/shared/ui';
import JobCard from '@/features/JobCard';

const ACTIVE = ['offered', 'assigned', 'in_progress', 'under_review'];
// a failed visit with money still to collect stays active until the cash is recorded
const isActive = (j: any) => ACTIVE.includes(j.status) || (j.status === 'failed' && j.bill?.due > 0);

export default function Jobs() {
  const [tab, setTab] = useState<'active' | 'done'>('active');
  const { data, loading, error, reload } = useApi('/service-requests?limit=100');
  const all: any[] = data?.items || [];
  const counts = { active: all.filter(isActive).length, done: all.filter((j) => !isActive(j)).length };
  const items = all.filter((j) => (tab === 'active' ? isActive(j) : !isActive(j)));

  return (
    <Page onRefresh={reload}>
      <Screen title="My Jobs" subtitle="Calls assigned to you">
        <View className="flex-row gap-1 rounded-xl bg-[#edf2fa] p-1">
          {([['active', 'Active'], ['done', 'Completed']] as const).map(([key, label]) => (
            <Pressable key={key} onPress={() => setTab(key)} className={cn('flex-1 flex-row items-center justify-center gap-1.5 rounded-lg py-2', tab === key && 'bg-white shadow-sm')}>
              <Text className={cn('text-[12.5px]', tab === key ? 'font-bold text-[#1456d8]' : 'font-medium text-[#5d667a]')}>{label}</Text>
              <View className={cn('rounded-full px-1.5 py-0.5', tab === key ? 'bg-[#1456d8]/10' : 'bg-[#dce4f0]')}>
                <Text className={cn('text-[10px] font-bold', tab === key ? 'text-[#1456d8]' : 'text-[#5d667a]')}>{counts[key]}</Text>
              </View>
            </Pressable>
          ))}
        </View>
        <ErrorNote>{error}</ErrorNote>
        {loading && !data && <Skeleton className="h-32" />}
        {!loading && items.length === 0 && <Empty icon={Briefcase}>{tab === 'active' ? 'No active jobs right now. New offers appear on Home.' : 'No completed jobs yet.'}</Empty>}
        <View className="gap-3">{items.map((j) => <JobCard key={j._id} j={j} done={tab === 'done'} />)}</View>
      </Screen>
    </Page>
  );
}
