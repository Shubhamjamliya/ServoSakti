import { File as FsFile } from 'expo-file-system';
import { Platform } from 'react-native';
import { apiUrl } from './config';
import { clearSession, getSession } from './session';

type Options = { method?: string; body?: any };

const jsonOrEmpty = (res: Response) => res.json().catch(() => ({}));

export async function api<T = any>(path: string, { method = 'GET', body }: Options = {}): Promise<T> {
  const { token } = getSession();
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  const res = await fetch(apiUrl() + path, {
    method,
    // FormData sets its own multipart boundary header
    headers: { ...(isForm ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
  });
  const data = await jsonOrEmpty(res);
  // session expired or account deactivated: the auth guard in the app layout sends the user back to login
  if (res.status === 401 && token && !path.startsWith('/auth/')) await clearSession();
  if (!res.ok) throw new Error(data.message || `Request failed (${res.status})`);
  return data as T;
}

export const qs = (params: Record<string, any> = {}) => {
  const p = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => v !== undefined && v !== null && v !== '' && v !== 'all' && p.set(k, String(v)));
  const s = p.toString();
  return s ? `?${s}` : '';
};

/** A picked image or document, as returned by lib/pickers. `file` is the browser File on web. */
export type PickedFile = { uri: string; name: string; type: string; file?: File };

function formOf(files: PickedFile[]) {
  const form = new FormData();
  files.forEach((f) => {
    if (Platform.OS === 'web') form.append('files', f.file || (f as any));
    // SDK 58's global fetch (expo/fetch) reads file parts through bytes(); `uri` keeps React Native's fetch working too
    else form.append('files', { uri: f.uri, name: f.name, type: f.type, bytes: () => new FsFile(f.uri).bytes() } as any);
  });
  return form;
}

/** Multipart body of picked files (field `files`), for api(path, { method: 'POST', body }). */
export const filesForm = formOf;

/** Uploads images/PDFs and resolves to their URLs. */
export async function uploadFiles(files: PickedFile[]): Promise<string[]> {
  const res = await fetch(`${apiUrl()}/uploads`, { method: 'POST', headers: { Authorization: `Bearer ${getSession().token}` }, body: formOf(files) });
  const data = await jsonOrEmpty(res);
  if (!res.ok) throw new Error(data.message || 'Upload failed');
  return data.urls;
}

/** Uploads KYC files during onboarding, authorised by the phone-verification (signup) token instead of a session. */
export async function uploadSignupFiles(files: PickedFile[], signupToken: string): Promise<string[]> {
  const res = await fetch(`${apiUrl()}/uploads/signup`, { method: 'POST', headers: { 'X-Signup-Token': signupToken || '' }, body: formOf(files) });
  const data = await jsonOrEmpty(res);
  if (!res.ok) throw new Error(data.message || 'Upload failed');
  return data.urls;
}

/** For downloads of protected files (see lib/files). */
export const authHeader = () => ({ Authorization: `Bearer ${getSession().token}` });
