import { useCallback, useEffect, useState } from 'react';
import { AppState, Platform, Pressable, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Asset } from 'expo-asset';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { BellRing, CheckCircle2, ChevronRight } from 'lucide-react-native';
import { useAuth } from '@aftenza/shared/context/AuthContext';
import { apiUrl } from '@aftenza/shared/lib/config';
import { getSession } from '@aftenza/shared/lib/session';
import { cn } from '@aftenza/shared/lib/utils';
import { C, Panel, Text } from '@aftenza/shared/ui';
import { OfferOverlay } from '../../modules/offer-overlay';

// Job offers while the app is in the background, closed or the phone is locked (Android).
//
// The backend sends offers as data-only FCM pushes ("offer", and "offer_closed" when one is taken / expires).
// expo-notifications runs this background task for them even when the app was killed; the task hands over to the
// native OfferOverlay, which fetches the open offers, rings (insistent notification, also on the lock screen) and
// shows the accept / reject card over other apps. With the app on screen, OfferPopup + useOfferRing do it instead.
// Store rules: STORE_SUBMISSION_GUIDELINES.md §1.

export const OFFER_PUSH_TASK = 'aftenza-offer-push';

/**
 * The job-offer ring, used in the app and (handed to the native side as a file) while the app is closed.
 * To change it, replace this file and publish an OTA update: no new APK needed. The copy bundled in the APK
 * (res/raw/offer_ring via app.config sounds) is only the fallback when the app ring cannot be played.
 */
export const OFFER_RING = require('../../assets/sounds/offer_ring.mp3');

async function handOverRing() {
  try {
    const asset = Asset.fromModule(OFFER_RING);
    await asset.downloadAsync();
    OfferOverlay.setRingSound(asset.localUri?.startsWith('file:') ? asset.localUri : null);
  } catch {
    OfferOverlay.setRingSound(null);
  }
}

// Must be defined at module scope, before the app renders: the root layout imports this file.
if (Platform.OS === 'android') {
  TaskManager.defineTask(OFFER_PUSH_TASK, async () => {
    await OfferOverlay.sync().catch(() => {});
  });
}

/**
 * Keeps the native side in step with the login: API url + token after sign-in (so the card can accept / reject
 * without opening the app), cleared at logout. Mounted once in the root layout.
 */
export function OfferAlertsBridge() {
  const { user } = useAuth();
  useEffect(() => {
    if (!OfferOverlay.available) return;
    if (user) {
      OfferOverlay.configure(apiUrl(), getSession().token);
      handOverRing();
      Notifications.registerTaskAsync(OFFER_PUSH_TASK).catch(() => {});
    } else {
      OfferOverlay.configure(null, null);
    }
  }, [user]);
  return null;
}

// ---- one-time phone setup so offers can reach the engineer ----

const BRANDS_WITH_AUTOSTART = ['xiaomi', 'redmi', 'poco', 'oppo', 'realme', 'oneplus', 'vivo', 'iqoo', 'huawei', 'honor', 'asus'];
const MIUI = ['xiaomi', 'redmi', 'poco'];
const DONE_KEY = 'offer_setup_done'; // steps Android cannot check (autostart, MIUI pop-ups), ticked by the engineer

type Step = { key: string; title: string; text: string; done: boolean; open: () => void; manual?: boolean };

function useSetupSteps() {
  const [state, setState] = useState<{ notifications: boolean; overlay: boolean; battery: boolean; ticked: string[] } | null>(null);

  const check = useCallback(async () => {
    const [{ granted }, ticked] = await Promise.all([
      Notifications.getPermissionsAsync(),
      AsyncStorage.getItem(DONE_KEY).then((v) => (v ? JSON.parse(v) as string[] : [])).catch(() => [] as string[]),
    ]);
    setState({ notifications: granted, overlay: OfferOverlay.canDrawOverlays(), battery: OfferOverlay.isIgnoringBatteryOptimizations(), ticked });
  }, []);

  useEffect(() => {
    check();
    // come back from a settings screen: look again
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') check(); });
    return () => sub.remove();
  }, [check]);

  const tick = async (key: string) => {
    const ticked = [...new Set([...(state?.ticked || []), key])];
    await AsyncStorage.setItem(DONE_KEY, JSON.stringify(ticked)).catch(() => {});
    check();
  };

  if (!state || !OfferOverlay.available) return { steps: [] as Step[], tick };
  const brand = OfferOverlay.manufacturer();
  const steps: Step[] = [
    {
      key: 'notifications', title: 'Allow notifications', done: state.notifications,
      text: 'Needed to ring for new job offers.',
      open: async () => {
        const { canAskAgain } = await Notifications.getPermissionsAsync();
        if (canAskAgain) await Notifications.requestPermissionsAsync(); else OfferOverlay.openBatterySettings(); // app info page
        check();
      },
    },
    {
      key: 'overlay', title: 'Show offers over other apps', done: state.overlay,
      text: 'When a job offer comes in while you are using another app, Aftenza Engineer shows it on top of the screen so you can accept or reject at once. Turn on "Display over other apps" for Aftenza Engineer.',
      open: () => OfferOverlay.openOverlaySettings(),
    },
    {
      key: 'battery', title: 'Battery: Unrestricted', done: state.battery,
      text: 'So offers still arrive when the app is closed. Open Battery and choose "Unrestricted" (or "No restrictions").',
      open: () => OfferOverlay.openBatterySettings(),
    },
  ];
  if (BRANDS_WITH_AUTOSTART.some((b) => brand.includes(b))) {
    steps.push({
      key: 'autostart', title: 'Allow Autostart', manual: true, done: state.ticked.includes('autostart'),
      text: 'Your phone stops closed apps from waking up. Turn on Autostart for Aftenza Engineer, then come back and tap Done.',
      open: () => OfferOverlay.openAutostartSettings(),
    });
  }
  if (MIUI.some((b) => brand.includes(b))) {
    steps.push({
      key: 'popups', title: 'Allow pop-ups in background', manual: true, done: state.ticked.includes('popups'),
      text: 'Open "Other permissions" and allow "Display pop-up windows while running in the background", then tap Done.',
      open: () => OfferOverlay.openBackgroundPopupSettings(),
    });
  }
  return { steps, tick };
}

/** Home card listing what still has to be switched on for offers to reach the engineer. Hidden once all are done. */
export function OfferAlertSetup() {
  const { steps, tick } = useSetupSteps();
  const pending = steps.filter((s) => !s.done);
  if (!pending.length) return null;
  return (
    <Panel className="gap-3 border-[#c7d9fc] bg-[#f4f8ff]">
      <View className="flex-row items-center gap-2.5">
        <View className="h-10 w-10 items-center justify-center rounded-xl bg-white"><BellRing size={20} color={C.primary} /></View>
        <View className="min-w-0 flex-1">
          <Text className="text-[14.5px] font-bold">Don't miss job offers</Text>
          <Text className="text-[12px] text-[#5d667a]">{pending.length} setting{pending.length > 1 ? 's' : ''} left so offers ring even when the app is closed</Text>
        </View>
      </View>
      {steps.map((s) => (
        <View key={s.key} className={cn('gap-2 rounded-xl border bg-white p-3', s.done ? 'border-emerald-200' : 'border-[#e2e8f0]')}>
          <View className="flex-row items-center gap-2">
            {s.done ? <CheckCircle2 size={16} color="#059669" /> : <View className="h-4 w-4 rounded-full border-2 border-[#cbd5e1]" />}
            <Text className={cn('flex-1 text-[13.5px] font-bold', s.done && 'text-emerald-700')}>{s.title}</Text>
          </View>
          {!s.done && (
            <>
              <Text className="text-[12px] leading-snug text-[#5d667a]">{s.text}</Text>
              <View className="flex-row gap-2">
                <Pressable onPress={s.open} className="flex-row items-center gap-1 rounded-lg bg-[#1456d8] px-3 py-2 active:opacity-80">
                  <Text className="text-[12.5px] font-bold text-white">Open settings</Text>
                  <ChevronRight size={14} color="#fff" />
                </Pressable>
                {s.manual && (
                  <Pressable onPress={() => tick(s.key)} className="rounded-lg border border-[#d0d5dd] bg-white px-3 py-2 active:opacity-80">
                    <Text className="text-[12.5px] font-bold text-[#344054]">Done</Text>
                  </Pressable>
                )}
              </View>
            </>
          )}
        </View>
      ))}
    </Panel>
  );
}
