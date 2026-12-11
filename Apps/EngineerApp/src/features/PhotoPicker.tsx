import { useState } from 'react';
import { ActivityIndicator, Linking, Pressable, View } from 'react-native';
import { Image } from 'expo-image';
import { Camera, ImagePlus, X } from 'lucide-react-native';
import { uploadFiles } from '@aftenza/shared/lib/api';
import { socketUrl } from '@aftenza/shared/lib/config';
import { pickImages, takePhoto } from '@aftenza/shared/lib/pickers';
import { useToast } from '@aftenza/shared/context/ToastContext';
import { C, Field, Text } from '@aftenza/shared/ui';

// The local upload provider returns /uploads/<file>; the phone needs the server origin in front of it.
export const fullUrl = (u: string) => (u.startsWith('/') ? `${socketUrl()}${u}` : u);

/** Evidence photos: take with the camera or choose from the gallery; uploaded at once, kept as URLs. */
export default function PhotoPicker({ label, urls, onChange, max }: { label: string; urls: string[]; onChange: (u: string[]) => void; max?: number }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const add = async (source: 'camera' | 'gallery') => {
    try {
      const files = source === 'camera' ? await takePhoto() : await pickImages({ multiple: max !== 1 });
      if (!files.length) return;
      setBusy(true);
      const uploaded = await uploadFiles(files);
      onChange(max === 1 ? uploaded.slice(-1) : [...urls, ...uploaded]);
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  const tile = 'h-16 w-16 items-center justify-center rounded-xl';
  return (
    <Field label={label}>
      <View className="flex-row flex-wrap gap-2">
        {urls.map((u) => (
          <View key={u} className="relative">
            <Pressable onPress={() => Linking.openURL(fullUrl(u))} className={`${tile} overflow-hidden border border-[#e6ebf3] bg-[#f7f9fd]`}>
              <Image source={{ uri: fullUrl(u) }} contentFit="cover" style={{ width: '100%', height: '100%' }} />
            </Pressable>
            <Pressable onPress={() => onChange(urls.filter((x) => x !== u))} accessibilityLabel="Remove photo" className="absolute -right-1.5 -top-1.5 h-5 w-5 items-center justify-center rounded-full bg-slate-800"><X size={12} color="#fff" /></Pressable>
          </View>
        ))}
        {busy ? <View className={`${tile} border border-[#e6ebf3]`}><ActivityIndicator color={C.primary} /></View> : (
          <>
            <Pressable onPress={() => add('camera')} className={`${tile} gap-0.5 border-2 border-dashed border-[#c7d9fc] bg-[#f4f8ff]`}>
              <Camera size={20} color={C.primary} /><Text className="text-[10.5px] font-semibold text-[#1456d8]">Camera</Text>
            </Pressable>
            <Pressable onPress={() => add('gallery')} className={`${tile} gap-0.5 border-2 border-dashed border-[#c7d9fc] bg-[#f4f8ff]`}>
              <ImagePlus size={20} color={C.primary} /><Text className="text-[10.5px] font-semibold text-[#1456d8]">Gallery</Text>
            </Pressable>
          </>
        )}
      </View>
    </Field>
  );
}
