import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import type { PickedFile } from './api';

// Store rules (Apps/STORE_SUBMISSION_GUIDELINES.md §3): the gallery goes through the system photo picker and
// documents through the system document picker, so neither needs storage permissions. Only the camera asks.

const extOf = (mime?: string) => (mime?.split('/')[1] || 'jpg').replace('jpeg', 'jpg');

const toPicked = (a: { uri: string; fileName?: string | null; name?: string; mimeType?: string; file?: File }, i: number): PickedFile => {
  const type = a.mimeType || 'image/jpeg';
  return { uri: a.uri, type, name: a.fileName || a.name || `upload-${Date.now()}-${i}.${extOf(type)}`, file: a.file };
};

/** Gallery photos. Resolves to [] when the user cancels. */
export async function pickImages({ multiple = false } = {}): Promise<PickedFile[]> {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: multiple, quality: 0.7 });
  return res.canceled ? [] : res.assets.map(toPicked);
}

/** Takes a photo with the camera. `front` for selfies. Throws a readable error if permission is refused. */
export async function takePhoto({ front = false } = {}): Promise<PickedFile[]> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) throw new Error('Camera permission is needed to take a photo. You can allow it in Settings.');
  const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7, cameraType: front ? ImagePicker.CameraType.front : ImagePicker.CameraType.back });
  return res.canceled ? [] : res.assets.map(toPicked);
}

/** An image or a PDF (invoices, KYC documents). */
export async function pickDocument(): Promise<PickedFile[]> {
  const res = await DocumentPicker.getDocumentAsync({ type: ['image/*', 'application/pdf'], copyToCacheDirectory: true });
  return res.canceled ? [] : res.assets.map(toPicked);
}
