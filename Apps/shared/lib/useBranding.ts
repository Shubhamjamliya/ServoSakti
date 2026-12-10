import { useEffect, useState } from 'react';
import { apiUrl } from './config';

// Company name, logos, app texts and rules from Admin → Business Setup. One shared fetch; refreshBranding() re-reads.
export type Branding = {
  companyName?: string;
  appTagline?: string;
  logo?: string;
  customerLogo?: string;
  engineerLogo?: string;
  customerHome?: any;
  rules?: { disputesEnabled?: boolean; disputeWindowDays?: number; [k: string]: any };
  [k: string]: any;
};

let cache: Branding | null = null;
let inflight: Promise<void> | null = null;
const listeners = new Set<(b: Branding) => void>();

export function refreshBranding() {
  inflight = fetch(`${apiUrl()}/branding`)
    .then((r) => (r.ok ? r.json() : null))
    .then((b) => {
      if (!b) return;
      cache = b;
      listeners.forEach((fn) => fn(b));
    })
    .catch(() => {});
  return inflight;
}

export function useBranding() {
  const [b, setB] = useState<Branding | null>(cache);
  useEffect(() => {
    listeners.add(setB);
    if (!cache && !inflight) refreshBranding();
    return () => { listeners.delete(setB); };
  }, []);
  return b;
}
