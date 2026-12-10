import { apiUrl } from './config';
import { authHeader } from './api';

/** Downloads a protected file (e.g. an invoice PDF) with the session token. */
export async function downloadFile(path: string, filename: string) {
  const res = await fetch(apiUrl() + path, { headers: authHeader() });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message || 'Download failed');
  const url = URL.createObjectURL(await res.blob());
  Object.assign(document.createElement('a'), { href: url, download: filename }).click();
  URL.revokeObjectURL(url);
}
