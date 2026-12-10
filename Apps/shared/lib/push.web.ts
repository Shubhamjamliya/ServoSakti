// Web build: no push yet (the frontend/ panels still deliver web push to customers and engineers).
// Same exports as push.ts so shared code can call them on every platform.

export async function registerPushToken(): Promise<string | null> {
  return null;
}

export async function unregisterPushToken() {}

export function onForegroundPush(_callback: (msg: { title?: string; body?: string; data?: Record<string, string> }) => void): () => void {
  return () => {};
}

export function usePushTaps(_enabled: boolean) {}
