import { useEffect, useMemo, useRef, useState } from 'react';

// Speech-to-text for the complaint assistant: the phone's speech recognizer on Android / iOS, the browser's
// Web Speech API on the website. A native module, so it is missing in Expo Go — `available` is then false.

type SpeechModule = {
  isRecognitionAvailable: () => boolean;
  requestPermissionsAsync: () => Promise<{ granted: boolean }>;
  start: (o: object) => void;
  stop: () => void;
  addListener: (event: string, fn: (e: any) => void) => { remove: () => void };
};

function load(): SpeechModule | null {
  try {
    return require('expo-speech-recognition').ExpoSpeechRecognitionModule as SpeechModule;
  } catch {
    return null;
  }
}

const MESSAGES: Record<string, string> = {
  'no-speech': "Didn't catch that. Tap the mic and speak again.",
  'not-allowed': 'Allow the microphone to speak your complaint, or type it instead.',
  'service-not-allowed': 'Speech recognition is turned off on this phone. Type your complaint instead.',
  network: 'Speech recognition needs an internet connection.',
};

/** `onText` gets each finished sentence. */
export function useVoiceInput(onText: (text: string) => void) {
  const mod = useMemo(load, []);
  const available = useMemo(() => {
    try { return !!mod?.isRecognitionAvailable(); } catch { return false; }
  }, [mod]);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState('');
  const cb = useRef(onText);
  cb.current = onText;

  useEffect(() => {
    if (!mod || !available) return undefined;
    const subs = [
      mod.addListener('result', (e) => { if (e.isFinal && e.results?.[0]?.transcript) cb.current(e.results[0].transcript); }),
      mod.addListener('end', () => setListening(false)),
      mod.addListener('error', (e) => { setListening(false); if (e.error !== 'aborted') setError(MESSAGES[e.error] || e.message || 'Could not hear you — type instead'); }),
    ];
    return () => subs.forEach((s) => s.remove());
  }, [mod, available]);

  const start = async () => {
    if (!mod) return;
    setError('');
    const perm = await mod.requestPermissionsAsync();
    if (!perm.granted) { setError(MESSAGES['not-allowed']); return; }
    mod.start({ lang: 'en-IN', interimResults: false, continuous: false, addsPunctuation: true });
    setListening(true);
  };
  const stop = () => { mod?.stop(); setListening(false); };

  return { available, listening, error, toggle: () => (listening ? stop() : start()) };
}
