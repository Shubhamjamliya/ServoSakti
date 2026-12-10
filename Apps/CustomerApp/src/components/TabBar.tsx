import { Pressable, View } from 'react-native';
import { router, usePathname, type Href } from 'expo-router';
import { ClipboardList, House, Package, Plus, User } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, Text, type IconType } from '@aftenza/shared/ui';
import { cn } from '@aftenza/shared/lib/utils';

const NAV: ({ href: Href; match: string; label: string; icon: IconType } | null)[] = [
  { href: '/', match: '/', label: 'Home', icon: House },
  { href: '/products', match: '/products', label: 'Products', icon: Package },
  null, // centre "New Request" button
  { href: '/history', match: '/history', label: 'History', icon: ClipboardList },
  { href: '/profile', match: '/profile', label: 'Profile', icon: User },
];

/** Bottom bar: Home, Products, + (new request), History, Profile. Same as the web customer app. */
export function TabBar() {
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const isOn = (m: string) => (m === '/' ? pathname === '/' : pathname.startsWith(m));
  return (
    <View className="flex-row border-t border-[#e6ebf3] bg-white" style={{ paddingBottom: insets.bottom }}>
      {NAV.map((item) => item ? (
        <Pressable key={item.match} onPress={() => router.navigate(item.href)} className="h-16 flex-1 items-center justify-center gap-1">
          <item.icon size={22} strokeWidth={1.9} color={isOn(item.match) ? C.primary : '#7a8396'} />
          <Text className={cn('text-[11px] font-medium', isOn(item.match) ? 'text-[#1456d8]' : 'text-[#7a8396]')}>{item.label}</Text>
        </Pressable>
      ) : (
        <View key="new" className="h-16 flex-1 items-center">
          <Pressable
            accessibilityLabel="New request"
            onPress={() => router.navigate({ pathname: '/service-requests', params: { new: 'true' } })}
            className="-mt-5 h-[56px] w-[56px] items-center justify-center rounded-full border-4 border-white bg-[#1456d8] shadow-lg shadow-[#1456d8]/40 active:opacity-90"
          >
            <Plus size={24} color="#fff" strokeWidth={2.4} />
          </Pressable>
        </View>
      ))}
    </View>
  );
}
