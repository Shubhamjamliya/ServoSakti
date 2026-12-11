import { useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Camera, Image as ImageIcon, ScanBarcode, Sparkles } from 'lucide-react-native';
import { api, filesForm, type PickedFile } from '../lib/api';
import { pickImages, takePhoto } from '../lib/pickers';
import { cn } from '../lib/utils';
import { Button, C, Field, Input, Panel, Select, Sheet, Text } from '../ui';

/**
 * Building blocks of the Add Product form, shared by the customer app (My Products) and the engineer app (QR sticker
 * registration): AI label scan, serial number with barcode scan, category → product type (or "Other"), and area.
 */

export const AREAS = ['Home', 'Office', 'Factory', 'Gym', 'Hospital'] as const;
export const GROUPS = ['Electrical', 'Electronics', 'Machinery'] as const;
export const OTHER = '__other__';

/** What the AI read from the label (backend services/ai.service.js). Empty strings / null = not found. */
export type LabelScan = {
  brand: string; model: string; serialNumber: string; capacity: string; purchaseDate: string;
  subtypeId: string | null; subtypeName: string | null; group: string | null; productTypeName: string | null;
};

/** Photo of the nameplate / sticker / invoice → filled form fields. Sits at the top of the form. */
export function LabelScanCard({ onResult }: { onResult: (r: LabelScan) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const run = async (pick: () => Promise<PickedFile[]>) => {
    setError('');
    setDone('');
    try {
      const files = await pick();
      if (!files.length) return;
      setBusy(true);
      const r = await api<LabelScan>('/ai/scan-label', { method: 'POST', body: filesForm(files.slice(0, 3)) });
      onResult(r);
      setDone(r.serialNumber ? 'Details filled from the photo. Please check them.' : 'Details filled. The serial number was not clear — type it or scan its barcode below.');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel className="gap-2.5 border-[#c7d9fc] bg-[#f5f8ff]">
      <View className="flex-row items-center gap-2.5">
        <View className="h-9 w-9 items-center justify-center rounded-xl bg-[#e3ecff]"><Sparkles size={18} color={C.primary} /></View>
        <View className="flex-1">
          <Text className="text-[14px] font-bold">Scan product label</Text>
          <Text className="text-[11.5px] text-[#5d667a]">Photo of the nameplate / sticker or the invoice — we fill the details for you</Text>
        </View>
      </View>
      <View className="flex-row gap-2">
        <Button className="flex-1" size="sm" icon={Camera} loading={busy} onPress={() => run(() => takePhoto())}>{busy ? 'Reading…' : 'Take photo'}</Button>
        <Button className="flex-1" size="sm" variant="secondary" icon={ImageIcon} disabled={busy} onPress={() => run(() => pickImages({ multiple: true }))}>Upload photo</Button>
      </View>
      {done ? <Text className="text-[12px] font-medium text-emerald-700">{done}</Text> : null}
      {error ? <Text className="text-[12px] text-red-600">{error}</Text> : null}
    </Panel>
  );
}

// barcodes printed next to serial numbers (1D) and the 2D codes some brands use
const SERIAL_BARCODES = ['code128', 'code39', 'code93', 'ean13', 'ean8', 'upc_a', 'upc_e', 'itf14', 'codabar', 'qr', 'datamatrix', 'pdf417'] as const;

/** Serial number field: type it, or scan the barcode next to it with the camera. */
export function SerialInput({ value, onChange, label = 'Serial number' }: { value: string; onChange: (v: string) => void; label?: string }) {
  const [open, setOpen] = useState(false);
  const [perm, requestPerm] = useCameraPermissions();
  const got = useRef(false);

  const start = () => { got.current = false; setOpen(true); };
  const onScan = (data: string) => {
    if (got.current) return;
    const serial = String(data || '').trim().replace(/\s+/g, '').toUpperCase();
    if (!serial) return;
    got.current = true;
    onChange(serial.slice(0, 40));
    setOpen(false);
  };

  return (
    <Field label={label} hint="Scan the barcode next to the serial number, or type it exactly as printed">
      <View className="flex-row items-center gap-2">
        <View className="flex-1"><Input placeholder="Serial number on the sticker" autoCapitalize="characters" value={value} onChangeText={(t) => onChange(t.toUpperCase())} /></View>
        <Pressable onPress={start} accessibilityLabel="Scan serial barcode" className="h-11 w-11 items-center justify-center rounded-xl border border-[#c7d9fc] bg-[#eef4ff] active:opacity-80">
          <ScanBarcode size={20} color={C.primary} />
        </Pressable>
      </View>
      <Sheet open={open} onClose={() => setOpen(false)} title="Scan serial barcode">
        {perm?.granted ? (
          <View className="overflow-hidden rounded-[18px] bg-black" style={{ aspectRatio: 4 / 3 }}>
            <CameraView style={{ flex: 1 }} facing="back" barcodeScannerSettings={{ barcodeTypes: [...SERIAL_BARCODES] }} onBarcodeScanned={({ data }) => onScan(data)} />
            <View pointerEvents="none" className="absolute inset-x-6 top-1/3 h-1/3 rounded-xl border-2 border-white/80" />
          </View>
        ) : (
          <View className="items-center gap-3 py-4">
            <Text className="text-center text-[13px] text-[#5d667a]">{perm && !perm.canAskAgain ? 'Camera access is off. Turn it on in your phone settings, or type the serial number.' : 'Allow the camera to scan the barcode.'}</Text>
            {(!perm || perm.canAskAgain) && <Button className="self-stretch" icon={Camera} onPress={requestPerm}>Turn on camera</Button>}
          </View>
        )}
        <Text className="text-center text-[12px] text-[#5d667a]">Hold the barcode inside the box. Not scanning? Close this and type the number.</Text>
      </Sheet>
    </Field>
  );
}

/** Home / Office / Factory / Gym / Hospital chips. */
export function AreaPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <Field label="Area">
      <View className="flex-row flex-wrap gap-2">
        {AREAS.map((a) => {
          const on = a === value;
          return (
            <Pressable key={a} onPress={() => onChange(a)} className={cn('rounded-full border px-3.5 py-2', on ? 'border-[#1456d8] bg-[#e9f0fe]' : 'border-[#e6ebf3] bg-white')}>
              <Text className={cn('text-[13px] font-semibold', on ? 'text-[#1456d8]' : 'text-[#0b1324]')}>{a}</Text>
            </Pressable>
          );
        })}
      </View>
    </Field>
  );
}

export type TypeValue = { group: string; subtypeId: string; other: boolean; productTypeName: string };

/**
 * Category (Electrical / Electronics / Machinery) then the product type from the list, or "Other — not in the list"
 * with the type typed in. `subtypes` = /catalog/subtypes items.
 */
export function ProductTypePicker({ value, onChange, subtypes, locked }: { value: TypeValue; onChange: (v: TypeValue) => void; subtypes: any[]; locked?: string }) {
  const choices = subtypes.filter((s) => !value.group || !s.group || s.group === value.group);
  const pick = (id: string) => onChange(id === OTHER ? { ...value, subtypeId: '', other: true } : { ...value, subtypeId: id, other: false, productTypeName: '', group: subtypes.find((s) => s._id === id)?.group || value.group });

  return (
    <>
      <Field label="Category">
        <View className="flex-row gap-2">
          {GROUPS.map((g) => {
            const on = g === value.group;
            return (
              <Pressable key={g} disabled={!!locked} onPress={() => onChange({ ...value, group: g, subtypeId: subtypes.find((s) => s._id === value.subtypeId)?.group === g ? value.subtypeId : '' })} className={cn('flex-1 items-center rounded-xl border px-1 py-2', on ? 'border-[#1456d8] bg-[#e9f0fe]' : 'border-[#e6ebf3] bg-white')}>
                <Text className={cn('text-[12.5px] font-semibold', on ? 'text-[#1456d8]' : 'text-[#0b1324]')}>{g}</Text>
              </Pressable>
            );
          })}
        </View>
      </Field>
      <Field label="Product type">
        {locked
          ? <Input editable={false} value={locked} className="bg-neutral-100" />
          : (
            <Select
              value={value.other ? OTHER : value.subtypeId}
              onChange={pick}
              placeholder="Choose (for example Split AC 1.5 Ton)"
              options={[...choices.map((s: any) => ({ value: s._id, label: `${s.category} · ${s.name}` })), { value: OTHER, label: 'Other — not in the list' }]}
            />
          )}
      </Field>
      {value.other && !locked ? (
        <Field label="Type the product type" hint="For example: Water cooler 50 L, Treadmill, Air compressor 5 HP">
          <Input placeholder="What is the product?" value={value.productTypeName} onChangeText={(t) => onChange({ ...value, productTypeName: t })} />
        </Field>
      ) : null}
    </>
  );
}
