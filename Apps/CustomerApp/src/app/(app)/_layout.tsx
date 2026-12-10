import { View } from 'react-native';
import { Redirect, usePathname, useGlobalSearchParams } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { useAuth } from '@aftenza/shared/context/AuthContext';
import { AppHeader } from '@/components/AppHeader';
import { TabBar } from '@/components/TabBar';

// Every signed-in screen: brand header on top, bottom bar below (like the web customer app).
// Screens that are not on the bar are still plain tabs, so the bar stays visible and back works by history.
// Not `href: null`: Expo Router 58 treats those as hidden and bounces any navigation to them back to the first tab.
// The bar is our own TabBar, so declaring them as tabs adds no buttons.
const MORE = ['service-requests', 'tracking', 'complaints', 'notifications', 'addresses', 'wallet', 'products/[id]', 'scan/[code]'];

export default function SignedInLayout() {
  const { user } = useAuth();
  const pathname = usePathname();
  const params = useGlobalSearchParams();
  if (!user) {
    // remember the page (e.g. a scanned QR product) so login lands back on it
    const next = pathname + (Object.keys(params).length ? `?${new URLSearchParams(params as Record<string, string>)}` : '');
    return <Redirect href={{ pathname: '/login', params: pathname === '/' ? {} : { next } }} />;
  }
  return (
    <View className="flex-1 bg-[#f7f9fd]">
      <AppHeader />
      <Tabs backBehavior="history" tabBar={() => <TabBar />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: '#f7f9fd' } }}>
        <Tabs.Screen name="index" />
        <Tabs.Screen name="products/index" />
        <Tabs.Screen name="history" />
        <Tabs.Screen name="profile" />
        {MORE.map((name) => <Tabs.Screen key={name} name={name} />)}
      </Tabs>
    </View>
  );
}
