import { useEffect, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { router, useGlobalSearchParams, usePathname } from 'expo-router';
import { Image } from 'expo-image';
import { Bell, Search, X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApi } from '@aftenza/shared/lib/useApi';
import { useBranding } from '@aftenza/shared/lib/useBranding';
import { C, IconButton, Text } from '@aftenza/shared/ui';

const MARK = require('@aftenza/shared/assets/images/aftenza-mark.png');

/** Uploaded logo mark + the company name in the brand font, from Admin → Business Setup. */
function BrandHeader() {
  const b = useBranding();
  const logo = b?.customerLogo || b?.logo;
  return (
    <Pressable onPress={() => router.navigate('/')} className="min-w-0 flex-1 flex-row items-center gap-2.5">
      <Image source={logo ? { uri: logo } : MARK} contentFit="contain" style={{ width: 52, height: 52 }} />
      <View className="min-w-0 flex-1">
        <Text className="font-brand truncate text-[24px] uppercase leading-[28px]">{b?.companyName || 'Aftenza'}</Text>
        {b?.appTagline ? <Text className="truncate text-[10px] font-semibold uppercase tracking-[3px]">{b.appTagline}</Text> : null}
      </View>
    </Pressable>
  );
}

/** Brand, search (filters the home screen) and the notifications bell. Shown above every signed-in screen. */
export function AppHeader() {
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const { q } = useGlobalSearchParams<{ q?: string }>();
  const [searching, setSearching] = useState(!!q);
  const { data: notif, reload } = useApi('/notifications');

  useEffect(() => { reload(); }, [pathname, reload]);

  const search = (text: string) => {
    const query = text.trim();
    if (pathname === '/') router.setParams({ q: query || undefined });
    else router.navigate(query ? { pathname: '/', params: { q: query } } : '/');
  };

  return (
    <View className="bg-[#f7f9fd] px-4 pb-2" style={{ paddingTop: insets.top + 8 }}>
      <View className="flex-row items-center justify-between gap-3">
        <BrandHeader />
        <View className="flex-row items-center gap-2.5">
          <IconButton icon={searching ? X : Search} label="Search" onPress={() => { if (searching) search(''); setSearching(!searching); }} />
          <IconButton icon={Bell} label="Notifications" badge={notif?.unread > 0} onPress={() => router.push('/notifications')} />
        </View>
      </View>
      {searching && (
        <View className="mt-3 flex-row items-center gap-2 rounded-2xl border border-[#e6ebf3] bg-white px-4">
          <Search size={16} color={C.muted} />
          <TextInput
            autoFocus
            defaultValue={q || ''}
            onChangeText={search}
            placeholder="Search products or SR number"
            placeholderTextColor="#94a3b8"
            className="h-11 flex-1 text-[14px] text-[#0b1324]"
            style={{ fontFamily: 'PlusJakartaSans_500Medium' }}
          />
        </View>
      )}
    </View>
  );
}
