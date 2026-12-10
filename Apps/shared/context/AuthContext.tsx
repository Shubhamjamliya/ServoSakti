import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from '../lib/api';
import { appRole } from '../lib/config';
import { unregisterPushToken } from '../lib/push';
import { clearSession, getSession, loadSession, setSession, setSessionUser, subscribeSession, type SessionUser } from '../lib/session';

type VerifyResult = { isNew: true; signupToken: string } | SessionUser;

type Auth = {
  /** false until the stored session has been read; render nothing (splash) until then */
  ready: boolean;
  user: SessionUser | null;
  sendOtp: (phone: string) => Promise<void>;
  verifyOtp: (phone: string, otp: string) => Promise<VerifyResult>;
  signIn: (token: string, user: SessionUser) => Promise<void>;
  updateUser: (user: SessionUser) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<Auth | null>(null);
export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
};

/** Holds the signed-in account of this app's role (customer or engineer). */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<SessionUser | null>(null);

  useEffect(() => {
    const off = subscribeSession(() => setUser(getSession().user));
    loadSession().finally(() => setReady(true));
    return off;
  }, []);

  const sendOtp = useCallback(async (phone: string) => {
    await api('/auth/send-otp', { method: 'POST', body: { role: appRole(), phone } });
  }, []);

  const verifyOtp = useCallback(async (phone: string, otp: string): Promise<VerifyResult> => {
    const res = await api('/auth/verify-otp', { method: 'POST', body: { role: appRole(), phone, otp } });
    if (res.isNew) return { isNew: true, signupToken: res.signupToken }; // verified number with no account yet: onboarding
    await setSession(res.token, res.user);
    return res.user;
  }, []);

  const value = useMemo<Auth>(() => ({
    ready,
    user,
    sendOtp,
    verifyOtp,
    signIn: setSession,
    updateUser: setSessionUser,
    logout: async () => { await unregisterPushToken(); await clearSession(); },
  }), [ready, user, sendOtp, verifyOtp]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
