import { useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { RussoOne_400Regular } from '@expo-google-fonts/russo-one';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { configure, type Role } from './lib/config';
import { registerPushToken, usePushTaps } from './lib/push';
import { applyPendingUpdate } from './lib/updates';

SplashScreen.preventAutoHideAsync().catch(() => {});

const PROD_API = 'https://aftenza.com/api';

/** Keeps the splash screen up until fonts, the stored session and the OTA update check are done. */
function Gate({ fontsReady, children }: { fontsReady: boolean; children: ReactNode }) {
  const { ready, user } = useAuth();
  const [updateChecked, setUpdateChecked] = useState(false);
  useEffect(() => { applyPendingUpdate().finally(() => setUpdateChecked(true)); }, []);
  const done = fontsReady && ready && updateChecked;
  useEffect(() => { if (done) SplashScreen.hideAsync().catch(() => {}); }, [done]);
  // ask for notification permission after login, not on first launch (store guideline §7)
  useEffect(() => { if (user) registerPushToken(); }, [user]);
  usePushTaps(done && !!user);
  return done ? <>{children}</> : null;
}

/** Root providers shared by both apps. `apiUrl` falls back to the live server. */
export function AppRoot({ role, apiUrl, mapsKey, children }: { role: Role; apiUrl?: string; mapsKey?: string; children: ReactNode }) {
  configure({ role, apiUrl: apiUrl || PROD_API, mapsKey });
  const [fontsReady] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
    RussoOne_400Regular,
  });
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AuthProvider>
          <ToastProvider>
            <StatusBar style="dark" />
            <View className="flex-1 bg-[#f7f9fd]">
              <Gate fontsReady={fontsReady}>{children}</Gate>
            </View>
          </ToastProvider>
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
