import {
  Baby, BadgeCheck, Bell, Clock, Database, FileCheck2, FileClock, FileText, Lock, Mail, MapPin, RefreshCw, Share2,
  ShieldCheck, Smartphone, Target, UserCheck, Wallet,
} from 'lucide-react';
import { useApi } from '@/shared/lib/useApi';
import { fmtDate } from '@/shared/lib/format';

/** Icons an admin-edited page may name (backend models/ContentPage). Same list as the apps. */
export const CONTENT_ICONS = {
  Baby, BadgeCheck, Bell, Clock, Database, FileCheck2, FileClock, FileText, Lock, Mail, MapPin, RefreshCw, Share2,
  ShieldCheck, Smartphone, Target, UserCheck, Wallet,
};

/** An admin-editable text page (e.g. 'privacy-customer') from /content/<key>, numbered and with icons. Public. */
export function useContentPage(key) {
  const { data, loading, error, reload } = useApi(`/content/${key}`);
  const sections = (data?.sections || []).map((s, i) => ({
    icon: CONTENT_ICONS[s.icon] || FileText,
    title: `${i + 1}. ${s.title}`,
    paras: s.paras || [],
    bullets: (s.bullets || []).map((x) => [x.label || '', x.text || '']),
  }));
  const subtitle = data ? [data.subtitle, `updated ${fmtDate(data.updatedAt)}`].filter(Boolean).join(' · ') : '';
  return { page: data, sections, subtitle, loading, error, reload };
}

/** Loading / error states around the sections. */
export function ContentBody({ state, Sections }) {
  if (state.loading && !state.page) return <p className="text-sm text-neutral-500">Loading…</p>;
  if (state.error) return <p className="text-sm text-red-600">{state.error} <button type="button" className="underline" onClick={state.reload}>Try again</button></p>;
  return <Sections sections={state.sections} />;
}
