import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Vibration } from 'react-native';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { api } from '@aftenza/shared/lib/api';
import { useSocket } from '@aftenza/shared/lib/socket';
import { OfferOverlay } from '../../modules/offer-overlay';
import { OFFER_RING } from './offerAlerts';

/**
 * Rings like a phone while a job offer is waiting, and plays a short chime for a new assignment / new call.
 * Foreground only (STORE_SUBMISSION_GUIDELINES.md §1): when the app is in the background or closed, the native
 * OfferOverlay (offerAlerts.tsx) rings and shows the card over other apps. Offers are re-checked on every live notification and
 * every 15 s, so the ring stops by itself once the offer is accepted, declined or expires.
 */
const POLL_MS = 15000;
const VIBRATE_EVERY_MS = 3000;

let ring: AudioPlayer | null = null;
let chimePlayer: AudioPlayer | null = null;
const players = () => {
  if (!ring) {
    setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
    ring = createAudioPlayer(OFFER_RING);
    ring.loop = true;
    chimePlayer = createAudioPlayer(require('../../assets/sounds/chime.wav'));
  }
  return { ring: ring!, chime: chimePlayer! };
};

const play = (p: AudioPlayer) => {
  try { p.seekTo(0); p.play(); } catch { /* audio unavailable: vibration still works */ }
};
const vibrate = () => Vibration.vibrate([0, 400, 200, 400]);
const stopRing = () => { try { players().ring.pause(); } catch { /* audio unavailable */ } };
export const chime = () => { play(players().chime); Vibration.vibrate(200); };

export function useOfferRing({ onJobsChanged }: { onJobsChanged: () => void }) {
  const [offers, setOffers] = useState<any[]>([]);
  const [silenced, setSilenced] = useState<Set<string>>(() => new Set());
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const live = useRef(true);

  const refresh = useCallback(() => {
    api('/dispatch/offers').then((d) => live.current && setOffers(d.items || [])).catch(() => {});
  }, []);

  useEffect(() => {
    live.current = true;
    refresh();
    const t = setInterval(refresh, POLL_MS);
    // app on screen: the in-app pop-up takes over from the card over other apps and its ringing notification
    if (AppState.currentState === 'active') OfferOverlay.dismiss();
    const sub = AppState.addEventListener('change', (s) => {
      setForeground(s === 'active');
      if (s === 'active') { OfferOverlay.dismiss(); refresh(); }
    });
    return () => { live.current = false; clearInterval(t); sub.remove(); };
  }, [refresh]);

  useSocket({
    notification: (n: any) => {
      if (n?.type === 'offer') refresh();
      else if (['assignment', 'new_call'].includes(n?.type)) { chime(); onJobsChanged(); }
    },
    // someone else accepted (or the request was cancelled / reassigned): drop it at once
    'offer:closed': ({ serviceRequestId }: { serviceRequestId?: string } = {}) => {
      setOffers((list) => list.filter((o) => String(o.serviceRequestId) !== String(serviceRequestId)));
      refresh();
      onJobsChanged();
    },
  });

  // ring (looping) while an offer nobody silenced is waiting and the app is on screen
  const waiting = offers.filter((o) => !silenced.has(String(o._id)));
  useEffect(() => {
    if (!waiting.length || !foreground) return undefined;
    // full device volume while it rings (media volume is put back afterwards)
    OfferOverlay.raiseVolume();
    play(players().ring); // loops until stopped
    vibrate();
    const t = setInterval(vibrate, VIBRATE_EVERY_MS);
    onJobsChanged();
    return () => { clearInterval(t); stopRing(); Vibration.cancel(); OfferOverlay.restoreVolume(); };
  }, [waiting.length, foreground]); // eslint-disable-line react-hooks/exhaustive-deps

  const silence = () => setSilenced(new Set(offers.map((o) => String(o._id))));
  return { offers, waiting, silence, refresh };
}
