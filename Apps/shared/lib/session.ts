import AsyncStorage from '@react-native-async-storage/async-storage';
import { appRole } from './config';

// Same storage keys as the web panels (sf_token_<role>, sf_user_<role>). AsyncStorage is localStorage on web,
// so a customer already signed in on the website stays signed in on the Expo web build.
// Reads are synchronous from an in-memory copy that loadSession() fills before the app renders.

export type SessionUser = { _id: string; name?: string; phone?: string; email?: string; role: string; [k: string]: any };

let token: string | null = null;
let user: SessionUser | null = null;
const listeners = new Set<() => void>();

const keys = () => ({ token: `sf_token_${appRole()}`, user: `sf_user_${appRole()}` });
const emit = () => listeners.forEach((fn) => fn());

export async function loadSession() {
  const k = keys();
  try {
    const [[, t], [, u]] = await AsyncStorage.multiGet([k.token, k.user]);
    token = t;
    user = u ? JSON.parse(u) : null;
  } catch {
    token = null;
    user = null;
  }
  emit();
}

export const getSession = () => ({ token, user });

export async function setSession(nextToken: string, nextUser: SessionUser) {
  token = nextToken;
  user = nextUser;
  emit();
  const k = keys();
  await AsyncStorage.multiSet([[k.token, nextToken], [k.user, JSON.stringify(nextUser)]]).catch(() => {});
}

/** Updates the stored user (e.g. after a profile edit) without touching the token. */
export async function setSessionUser(nextUser: SessionUser) {
  user = nextUser;
  emit();
  await AsyncStorage.setItem(keys().user, JSON.stringify(nextUser)).catch(() => {});
}

export async function clearSession() {
  token = null;
  user = null;
  emit();
  const k = keys();
  await AsyncStorage.multiRemove([k.token, k.user]).catch(() => {});
}

export function subscribeSession(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
