import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { apiUrl } from './config';
import { authHeader } from './api';

/** Downloads a protected file (e.g. an invoice PDF) with the session token, then opens the share / open-with sheet. */
export async function downloadFile(path: string, filename: string) {
  const dir = new Directory(Paths.cache, 'downloads');
  if (!dir.exists) dir.create({ intermediates: true });
  const file = await File.downloadFileAsync(apiUrl() + path, new File(dir, filename), { headers: authHeader(), idempotent: true });
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri, { mimeType: 'application/pdf', dialogTitle: filename });
}
