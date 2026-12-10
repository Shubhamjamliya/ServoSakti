// Push notifications (Firebase Cloud Messaging) on Android / iOS.
//
// expo-notifications hands back the device's native push token. On Android that is the FCM registration token,
// which the backend's firebase-admin sends to directly (POST /notifications/fcm-token). Firebase is configured by
// google-services.json in each app folder. iOS returns an APNs token instead; iOS push is not wired yet.
// Needs a development / preview build — push never works in Expo Go.
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { router } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { api } from './api';
import { appRole } from './config';

type PushMessage = { title?: string; body?: string; data?: Record<string, string> };

// Same ids the backend sends in android.notification.channelId (backend/src/services/push.service.js).
const DEFAULT_CHANNEL = 'servoshakti';
const OFFER_CHANNEL = 'offers';
// Engineer alerts that need an answer quickly: they ring with ring.wav even when the app is closed.
const URGENT = ['offer', 'assignment'];

// While the app is open the engineer app rings for offers itself (useOfferRing), so the system sound is muted there.
Notifications.setNotificationHandler({
  handleNotification: async (n) => {
    const type = (n.request.content.data as Record<string, string> | undefined)?.type;
    const ringsInApp = appRole() === 'engineer' && URGENT.includes(type || '');
    return { shouldShowBanner: true, shouldShowList: true, shouldPlaySound: !ringsInApp, shouldSetBadge: false };
  },
});

async function createChannels() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(DEFAULT_CHANNEL, {
    name: 'Updates',
    importance: Notifications.AndroidImportance.HIGH,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  });
  if (appRole() === 'engineer') {
    await Notifications.setNotificationChannelAsync(OFFER_CHANNEL, {
      name: 'Job offers',
      description: 'Rings for new job offers and assignments',
      importance: Notifications.AndroidImportance.MAX,
      sound: 'ring.wav',
      vibrationPattern: [0, 400, 200, 400, 200, 400],
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      bypassDnd: false,
    });
  }
}

let savedToken: string | null = null;

/** Asks for permission after login and saves this device's FCM token on the account. Safe to call repeatedly. */
export async function registerPushToken(): Promise<string | null> {
  try {
    if (Platform.OS !== 'android') return null; // iOS: needs an FCM token (APNs key + Firebase iOS SDK) — not wired yet
    await createChannels(); // channels must exist before Android 13+ shows the permission prompt
    let { granted, canAskAgain } = await Notifications.getPermissionsAsync();
    if (!granted && canAskAgain) ({ granted } = await Notifications.requestPermissionsAsync());
    if (!granted) return null;
    const { data: token } = await Notifications.getDevicePushTokenAsync();
    if (!token) return null;
    if (token !== savedToken) await api('/notifications/fcm-token', { method: 'POST', body: { token } });
    savedToken = token;
    return token;
  } catch (e: any) {
    console.warn('Push registration failed:', e?.message);
    return null;
  }
}

/** Detaches this device from the account before logout so the next user of the phone does not get its alerts. */
export async function unregisterPushToken() {
  const token = savedToken;
  savedToken = null;
  if (token) await api('/notifications/fcm-token', { method: 'DELETE', body: { token } }).catch(() => {});
}

/** Calls back for messages that arrive while the app is open. Returns an unsubscribe function. */
export function onForegroundPush(callback: (msg: PushMessage) => void): () => void {
  const sub = Notifications.addNotificationReceivedListener((n) => {
    const { title, body, data } = n.request.content;
    callback({ title: title ?? undefined, body: body ?? undefined, data: data as Record<string, string> });
  });
  return () => sub.remove();
}

// The backend sends web-panel paths in data.link (e.g. /engineer/jobs, /customer/product-passport); map them to app routes.
const ALIASES: Record<string, string> = { '/product-passport': '/products' };
function routeFor(link?: string) {
  if (!link) return '/';
  const path = link.replace(/^\/(customer|engineer)(?=\/|$)/, '') || '/';
  return ALIASES[path] || path;
}

/** Opens the screen a tapped notification points to — including the tap that launched the app. Mount once, after login. */
export function usePushTaps(enabled: boolean) {
  useEffect(() => {
    if (!enabled || Platform.OS === 'web') return;
    const open = (r: Notifications.NotificationResponse | null) => {
      if (!r) return;
      const data = r.notification.request.content.data as Record<string, string> | undefined;
      Notifications.clearLastNotificationResponse();
      // let the (app) stack mount before navigating
      setTimeout(() => { try { router.push(routeFor(data?.link) as any); } catch {} }, 0);
    };
    open(Notifications.getLastNotificationResponse());
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, [enabled]);
}
