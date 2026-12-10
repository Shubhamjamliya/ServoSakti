import { useEffect } from 'react';
import { View } from 'react-native';
import type { Href } from 'expo-router';
import { Bell } from 'lucide-react-native';
import { api } from '../lib/api';
import { useApi } from '../lib/useApi';
import { fmtDateTime } from '../lib/format';
import { cn } from '../lib/utils';
import { C, Empty, Page, Screen, Skeleton, Text } from '../ui';

/** Shared by the Engineer and Customer apps. `back`: fallback route for the back button. */
export default function NotificationsScreen({ back }: { back: Href }) {
  const { data, loading, reload } = useApi('/notifications');
  useEffect(() => {
    if (data?.unread) api('/notifications/read', { method: 'PATCH' }).then(reload).catch(() => {});
  }, [data?.unread, reload]);

  return (
    <Page onRefresh={reload}>
      <Screen title="Notifications" subtitle="Updates on your calls and account" back={back}>
        {loading && !data && <Skeleton className="h-40" />}
        {!loading && !data?.items?.length && <Empty icon={Bell}>Nothing yet. New updates will appear here.</Empty>}
        <View className="gap-2">
          {(data?.items || []).map((n: any) => (
            <View key={n._id} className={cn('flex-row gap-3 rounded-[18px] border bg-white p-3.5', n.read ? 'border-[#e6ebf3]' : 'border-[#bcd2fa]')}>
              <View className={cn('h-10 w-10 items-center justify-center rounded-xl', n.read ? 'bg-[#f1f4f9]' : 'bg-[#e9f0fe]')}>
                <Bell size={20} strokeWidth={1.9} color={n.read ? C.faint : C.primary} />
              </View>
              <View className="min-w-0 flex-1">
                <View className="flex-row items-start justify-between gap-2">
                  <Text className="flex-1 text-[14px] font-bold">{n.title}</Text>
                  {!n.read && <View className="mt-1.5 h-2 w-2 rounded-full bg-[#1456d8]" />}
                </View>
                <Text className="text-[12.5px] text-[#4a5263]">{n.body}</Text>
                <Text className="mt-1 text-[11px] text-[#8a93a5]">{fmtDateTime(n.createdAt)}</Text>
              </View>
            </View>
          ))}
        </View>
      </Screen>
    </Page>
  );
}
