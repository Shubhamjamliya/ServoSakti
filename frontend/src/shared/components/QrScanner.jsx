import { useEffect, useRef, useState } from 'react';
import { CameraOff, Keyboard } from 'lucide-react';
import { Input } from '@/shared/components/ui/input';
import { codeFromScan } from '@/shared/lib/qr';
import { primaryBtn } from './Mobile';

/**
 * Live camera QR reader for the phone-width apps. Uses the browser's BarcodeDetector where it exists (Chrome on
 * Android) and falls back to jsQR on canvas frames. Needs HTTPS (or localhost) for camera access. A typed code works
 * too, for scratched stickers. Calls onCode(code) once with the sticker code.
 */
export default function QrScanner({ onCode }) {
  const videoRef = useRef(null);
  const onCodeRef = useRef(onCode);
  onCodeRef.current = onCode;
  const [error, setError] = useState('');
  const [typed, setTyped] = useState('');

  useEffect(() => {
    let stream;
    let timer;
    let stopped = false;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError(window.isSecureContext ? 'This browser cannot open the camera.' : 'The camera only works on a secure (https) link.');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      } catch {
        setError('Camera permission was denied. Allow the camera for this site, or type the code below.');
        return;
      }
      if (stopped) { stream.getTracks().forEach((t) => t.stop()); return; }
      const video = videoRef.current;
      video.srcObject = stream;
      await video.play().catch(() => {});

      const detector = 'BarcodeDetector' in window ? new window.BarcodeDetector({ formats: ['qr_code'] }) : null;
      const jsQR = detector ? null : (await import('jsqr')).default;
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d', { willReadFrequently: true });

      const read = async () => {
        if (detector) return (await detector.detect(video).catch(() => []))[0]?.rawValue;
        const scale = Math.min(1, 640 / video.videoWidth);
        canvas.width = Math.round(video.videoWidth * scale);
        canvas.height = Math.round(video.videoHeight * scale);
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
        return jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' })?.data;
      };
      const tick = async () => {
        if (stopped) return;
        const code = video.readyState >= 2 && video.videoWidth ? codeFromScan(await read()) : null;
        if (code && !stopped) {
          stopped = true;
          navigator.vibrate?.(60);
          onCodeRef.current(code);
          return;
        }
        timer = setTimeout(tick, 180);
      };
      tick();
    })();
    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const submitTyped = (e) => {
    e.preventDefault();
    const code = codeFromScan(typed);
    if (code) onCode(code);
    else setError('Enter the code printed under the QR (8 letters and numbers).');
  };

  return (
    <div className="space-y-3">
      <div className="relative aspect-square w-full overflow-hidden rounded-[18px] bg-[#0b1324] shadow-[0_2px_10px_rgba(15,35,80,0.08)]">
        <video ref={videoRef} playsInline muted className="h-full w-full object-cover" />
        {error ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center text-white">
            <CameraOff className="h-8 w-8 text-white/70" />
            <p className="text-[13px] text-white/90">{error}</p>
          </div>
        ) : (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="h-[62%] w-[62%] rounded-3xl border-[3px] border-white/90 shadow-[0_0_0_9999px_rgba(11,19,36,0.45)]" />
            <p className="absolute bottom-4 left-0 right-0 text-center text-[12.5px] font-semibold text-white">Point the camera at the QR sticker</p>
          </div>
        )}
      </div>
      <form onSubmit={submitTyped} className="flex gap-2">
        <div className="relative flex-1">
          <Keyboard className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8a94a6]" />
          <Input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Or type the code, e.g. K7QX 9M2A" className="h-11 rounded-xl pl-9 font-mono uppercase tracking-wider" />
        </div>
        <button type="submit" className={`${primaryBtn} w-auto px-4`}>Go</button>
      </form>
    </div>
  );
}
