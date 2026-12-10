import { useRef, useState } from 'react';
import { View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Keyboard as KeyboardIcon, ScanLine } from 'lucide-react-native';
import { Button, C, Field, Input, Panel, Text } from '@aftenza/shared/ui';

/** The sticker code inside whatever the scanner read: our /p/<code> link, or a code typed by hand. */
export function codeFromScan(text: string) {
  const raw = String(text || '').trim();
  const fromLink = raw.match(/\/p\/([0-9A-Za-z-]+)/);
  const code = (fromLink ? fromLink[1] : raw).toUpperCase().replace(/[^0-9A-Z]/g, '');
  return code.length >= 6 && code.length <= 16 ? code : null;
}

/** Camera QR scanner with a typed-code fallback for scratched stickers. Calls onCode(code) once. */
export default function QrScanner({ onCode }: { onCode: (code: string) => void }) {
  const [perm, requestPerm] = useCameraPermissions();
  const [typed, setTyped] = useState('');
  const [error, setError] = useState('');
  const done = useRef(false);

  const handle = (text: string) => {
    if (done.current) return;
    const code = codeFromScan(text);
    if (!code) { setError('That is not one of our QR stickers.'); return; }
    done.current = true;
    onCode(code);
  };

  return (
    <View className="gap-4">
      {perm?.granted ? (
        <View className="overflow-hidden rounded-[18px] border border-[#e6ebf3] bg-black" style={{ aspectRatio: 1 }}>
          <CameraView style={{ flex: 1 }} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={({ data }) => handle(data)} />
          <View pointerEvents="none" className="absolute inset-10 rounded-3xl border-2 border-white/80" />
        </View>
      ) : (
        <Panel className="items-center gap-3 py-6">
          <View className="h-12 w-12 items-center justify-center rounded-2xl bg-[#eef4ff]"><ScanLine size={24} color={C.primary} /></View>
          <Text className="text-center text-[13px] text-[#5d667a]">{perm && !perm.canAskAgain ? 'Camera access is off. Turn it on for Aftenza Engineer in your phone settings, or type the code below.' : 'Allow the camera to scan the QR sticker on the product.'}</Text>
          {(!perm || perm.canAskAgain) && <Button className="self-stretch" icon={ScanLine} onPress={requestPerm}>Turn on camera</Button>}
        </Panel>
      )}
      {error ? <Text className="text-center text-[12.5px] text-red-600">{error}</Text> : null}
      <Panel className="gap-2.5">
        <Field label="Sticker scratched? Type the code">
          <Input icon={KeyboardIcon} autoCapitalize="characters" value={typed} onChangeText={(t) => { setError(''); setTyped(t); }} placeholder="Code printed under the QR" onSubmitEditing={() => handle(typed)} />
        </Field>
        <Button variant="secondary" disabled={!typed.trim()} onPress={() => handle(typed)}>Open</Button>
      </Panel>
    </View>
  );
}
