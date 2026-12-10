import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import { Redirect, router, usePathname, type Href } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { Image } from 'expo-image';
import { Bell, Briefcase, House, User, Wallet } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@aftenza/shared/context/AuthContext';
import { useApi } from '@aftenza/shared/lib/useApi';
import { useBranding } from '@aftenza/shared/lib/useBranding';
import { cn } from '@aftenza/shared/lib/utils';
import { C, IconButton, Text, type IconType } from '@aftenza/shared/ui';
import { DutyProvider, DutySwitch } from '@/features/duty';
import OfferPopup from '@/features/OfferPopup';

const LOGO = require('../../../assets/branding/logo.png');

const NAV: { href: Href; match: string; label: string; icon: IconType }[] = [
  { href: '/', match: '/', label: 'Home', icon: House },
  { href: '/jobs', match: '/jobs', label: 'Jobs', icon: Briefcase },
  { href: '/earnings', match: '/earnings', label: 'Earnings', icon: Wallet },
  { href: '/profile', match: '/profile', label: 'Profile', icon: User },
];
// Screens off the bar. Not `href: null`: Expo Router 58 bounces navigation to hidden tabs back to the first tab.
const MORE = ['jobs/[id]', 'scan/index', 'scan/[code]', 'notifications'];

/** Logo + business name (Admin → Business Setup), with "Engineer" under it. */
function Header() {
  const insets = useSafeAreaInsets();
  const b = useBranding();
  const pathname = usePathname();
  const { data: notif, reload } = useApi('/notifications');
  useEffect(() => { reload(); }, [pathname, reload]);
  const logo = b?.engineerLogo;
  return (
    <View className="flex-row items-center justify-between gap-2 bg-[#f7f9fd] px-4 pb-2" style={{ paddingTop: insets.top + 8 }}>
      <Pressable onPress={() => router.navigate('/')} className="min-w-0 flex-1 flex-row items-center gap-2.5">
        <Image source={logo ? { uri: logo } : LOGO} contentFit="contain" style={{ width: 44, height: 44 }} />
        <View className="min-w-0 flex-1">
          <Text className="font-brand truncate text-[20px] uppercase leading-[24px]">{b?.companyName || 'Aftenza'}</Text>
          <Text className="truncate text-[9.5px] font-semibold uppercase tracking-[3px] text-[#1456d8]">Engineer</Text>
        </View>
      </Pressable>
      <View className="flex-row items-center gap-2">
        <DutySwitch compact />
        <IconButton icon={Bell} label="Notifications" badge={notif?.unread > 0} onPress={() => router.push('/notifications')} />
      </View>
    </View>
  );
}

function TabBar() {
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const isOn = (m: string) => (m === '/' ? pathname === '/' : pathname.startsWith(m));
  return (
    <View className="flex-row border-t border-[#e6ebf3] bg-white" style={{ paddingBottom: insets.bottom }}>
      {NAV.map((item) => (
        <Pressable key={item.match} onPress={() => router.navigate(item.href)} className="h-16 flex-1 items-center justify-center gap-1">
          <item.icon size={22} strokeWidth={1.9} color={isOn(item.match) ? C.primary : '#7a8396'} />
          <Text className={cn('text-[11px] font-medium', isOn(item.match) ? 'text-[#1456d8]' : 'text-[#7a8396]')}>{item.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** Engineer app shell: header with duty switch and alerts bell, 4-tab bottom bar, and the job-offer popup. */
export default function SignedInLayout() {
  const { user } = useAuth();
  if (!user) return <Redirect href="/login" />;
  return (
    <DutyProvider>
      <View className="flex-1 bg-[#f7f9fd]">
        <Header />
        <Tabs backBehavior="history" tabBar={() => <TabBar />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: '#f7f9fd' } }}>
          <Tabs.Screen name="index" />
          <Tabs.Screen name="jobs/index" />
          <Tabs.Screen name="earnings" />
          <Tabs.Screen name="profile" />
          {MORE.map((name) => <Tabs.Screen key={name} name={name} />)}
        </Tabs>
        {/* any job offer (assigned by admin / company, or a new request) pops up with accept / reject and a timer */}
        <OfferPopup />
      </View>
    </DutyProvider>
  );
}
