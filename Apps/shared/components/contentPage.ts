import {
  Baby, BadgeCheck, Bell, Clock, Database, FileCheck2, FileClock, FileText, Lock, Mail, MapPin, RefreshCw, Share2,
  ShieldCheck, Smartphone, Target, UserCheck, Wallet,
} from 'lucide-react-native';
import { useApi } from '../lib/useApi';
import { fmtDate } from '../lib/format';
import type { IconType } from '../ui';

/** Icons an admin-edited page may name (backend models/ContentPage). Unknown names fall back to a document icon. */
const ICONS: Record<string, IconType> = {
  Baby, BadgeCheck, Bell, Clock, Database, FileCheck2, FileClock, FileText, Lock, Mail, MapPin, RefreshCw, Share2,
  ShieldCheck, Smartphone, Target, UserCheck, Wallet,
};

export type ContentSection = { icon: IconType; title: string; paras?: string[]; bullets?: [string, string][] };

/**
 * An admin-editable text page (e.g. 'privacy-customer'), loaded from /content/<key> — public, works before login.
 * Sections come back numbered and with their icons, ready for InfoSections.
 */
export function useContentPage(key: string) {
  const { data, loading, error, reload } = useApi<any>(`/content/${key}`);
  const sections: ContentSection[] = (data?.sections || []).map((s: any, i: number) => ({
    icon: ICONS[s.icon] || FileText,
    title: `${i + 1}. ${s.title}`,
    paras: s.paras || [],
    bullets: (s.bullets || []).map((x: any) => [x.label || '', x.text || ''] as [string, string]),
  }));
  const subtitle = data ? [data.subtitle, `updated ${fmtDate(data.updatedAt)}`].filter(Boolean).join(' · ') : '';
  return { page: data, sections, subtitle, loading, error, reload };
}
