import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Ban, Camera, CheckCircle2, MessageSquareText, QrCode, ScanLine, Upload } from 'lucide-react-native';
import { ProductFacts, ProductHero, ServiceTimeline } from '@aftenza/shared/components/ProductRecord';
import { api, uploadFiles } from '@aftenza/shared/lib/api';
import { pickDocument, takePhoto } from '@aftenza/shared/lib/pickers';
import { useApi } from '@aftenza/shared/lib/useApi';
import { useToast } from '@aftenza/shared/context/ToastContext';
import { Button, C, ErrorNote, Field, Input, Page, Panel, Screen, Section, Select, Skeleton, Text } from '@aftenza/shared/ui';
import { DateField } from '@aftenza/shared/ui/DateField';
import QrScanner from './QrScanner';

const EMPTY = {
  customerPhone: '', customerName: '', productId: '', brand: '', model: '', subtypeId: '', serialNumber: '',
  purchaseDate: '', warrantyEnd: '', invoiceUrl: '', images: [] as string[], line: '', city: '', pincode: '',
};
const OTP_LENGTH = 4;

const CodeChip = ({ code }: { code: string }) => (
  <View className="flex-row items-center gap-1 self-start rounded-lg bg-[#e9f0fe] px-2 py-0.5">
    <QrCode size={14} color={C.primary} /><Text className="text-[12px] font-bold tracking-wider text-[#1456d8]">{code}</Text>
  </View>
);

/** New sticker: product + customer details, then the customer's SMS OTP confirms the product goes on their number. */
function RegisterForm({ code, onDone }: { code: string; onDone: () => void }) {
  const toast = useToast();
  const { data: catalog } = useApi('/products?limit=200');
  const { data: subtypes } = useApi('/catalog/subtypes?limit=200');
  const [f, setF] = useState(EMPTY);
  const [step, setStep] = useState<'form' | 'otp'>('form');
  const [otp, setOtp] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const set = (k: keyof typeof EMPTY) => (v: string) => setF((s) => ({ ...s, [k]: v }));
  const catalogItem = catalog?.items?.find((x: any) => x._id === f.productId);
  const pick = (id: string) => {
    const p = catalog?.items?.find((x: any) => x._id === id);
    setF((s) => ({ ...s, productId: id, brand: p?.brand || s.brand, model: p?.model || s.model, subtypeId: p?.subtypeId || s.subtypeId }));
  };
  const body = () => {
    const { line, city, pincode, ...rest } = f;
    return { ...Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== '' && !(Array.isArray(v) && !v.length))), installAddress: { line, city, pincode } };
  };
  const upload = async (key: 'images' | 'invoiceUrl') => {
    try {
      const files = key === 'images' ? await takePhoto() : await pickDocument();
      if (!files.length) return;
      setBusy(key);
      const urls = await uploadFiles(files);
      setF((s) => (key === 'images' ? { ...s, images: [...s.images, ...urls] } : { ...s, invoiceUrl: urls[0] }));
      toast.success(key === 'images' ? 'Photo added' : 'Invoice attached');
    } catch (e: any) { toast.error(e.message); } finally { setBusy(''); }
  };

  const sendOtp = async () => {
    if (!/^\d{10}$/.test(f.customerPhone)) return setError("Enter the customer's 10-digit mobile number");
    if (!f.brand || !f.serialNumber || !(f.model || f.subtypeId)) return setError('Brand, serial number and the model or product type are required');
    setBusy('otp'); setError('');
    try {
      const r = await api(`/qr/scan/${code}/otp`, { method: 'POST', body: body() });
      toast.success(r.message);
      setOtp('');
      setStep('otp');
    } catch (e: any) { setError(e.message); } finally { setBusy(''); }
  };
  const register = async () => {
    if (otp.length !== OTP_LENGTH) return setError(`Enter the ${OTP_LENGTH}-digit OTP the customer received`);
    setBusy('register'); setError('');
    try {
      await api(`/qr/scan/${code}/register`, { method: 'POST', body: { ...body(), otp } });
      toast.success('Product registered to the customer');
      onDone();
    } catch (e: any) { setError(e.message); } finally { setBusy(''); }
  };

  if (step === 'otp') {
    return (
      <View className="gap-4">
        <Panel className="items-center gap-3">
          <View className="h-12 w-12 items-center justify-center rounded-2xl bg-[#e9f0fe]"><MessageSquareText size={24} color={C.primary} /></View>
          <Text className="text-[15px] font-bold">Ask the customer for the OTP</Text>
          <Text className="text-center text-[12.5px] text-[#5d667a]">We sent a {OTP_LENGTH}-digit code by SMS to {f.customerName || 'the customer'} on ••••••{f.customerPhone.slice(-4)}.</Text>
          <Input autoFocus keyboardType="number-pad" maxLength={OTP_LENGTH} value={otp} onChangeText={(t) => setOtp(t.replace(/\D/g, '').slice(0, OTP_LENGTH))} placeholder="• • • •" className="h-12 w-40 text-center text-[22px] tracking-[10px]" />
          <Button variant="ghost" size="sm" disabled={!!busy} onPress={sendOtp}>Resend OTP</Button>
        </Panel>
        <ErrorNote>{error}</ErrorNote>
        <View className="flex-row gap-2">
          <Button variant="secondary" className="flex-1" onPress={() => { setStep('form'); setError(''); }}>Edit details</Button>
          <Button className="flex-1" loading={busy === 'register'} onPress={register}>Register product</Button>
        </View>
      </View>
    );
  }

  return (
    <View className="gap-4">
      <Section title="Customer">
        <Panel className="gap-3.5">
          <Field label="Mobile number (gets the OTP)"><Input keyboardType="number-pad" maxLength={10} placeholder="10-digit mobile" value={f.customerPhone} onChangeText={(t) => set('customerPhone')(t.replace(/\D/g, '').slice(0, 10))} /></Field>
          <Field label="Customer name"><Input placeholder="Full name" value={f.customerName} onChangeText={set('customerName')} /></Field>
          <Field label="Installed at (address)"><Input placeholder="House / flat, street, area" value={f.line} onChangeText={set('line')} /></Field>
          <View className="flex-row gap-2.5">
            <View className="flex-1"><Field label="City"><Input value={f.city} onChangeText={set('city')} /></Field></View>
            <View className="flex-1"><Field label="Pincode"><Input keyboardType="number-pad" maxLength={6} value={f.pincode} onChangeText={(t) => set('pincode')(t.replace(/\D/g, ''))} /></Field></View>
          </View>
        </Panel>
      </Section>

      <Section title="Product">
        <Panel className="gap-3.5">
          <Field label="Pick from catalog (optional)">
            <Select value={f.productId} onChange={pick} placeholder="Not listed — enter manually" options={[{ value: '', label: 'Not listed — enter manually' }, ...(catalog?.items || []).map((p: any) => ({ value: p._id, label: `${p.brand} · ${p.model}` }))]} />
          </Field>
          <Field label="Brand"><Input placeholder="e.g. Voltas, LG" value={f.brand} onChangeText={set('brand')} /></Field>
          <Field label="Model"><Input placeholder="As on the nameplate" value={f.model} onChangeText={set('model')} /></Field>
          <Field label="Product type">
            {catalogItem?.subtypeId
              ? <Input editable={false} value={subtypes?.items?.find((s: any) => s._id === f.subtypeId)?.name || ''} className="bg-neutral-100" />
              : <Select value={f.subtypeId} onChange={set('subtypeId')} placeholder="Choose (for example Split AC 1.5 Ton)" options={(subtypes?.items || []).map((s: any) => ({ value: s._id, label: `${s.category} · ${s.name}` }))} />}
          </Field>
          <Field label="Serial number"><Input placeholder="From the nameplate" autoCapitalize="characters" value={f.serialNumber} onChangeText={set('serialNumber')} /></Field>
          <View className="flex-row gap-2.5">
            <View className="flex-1"><Field label="Purchase date"><DateField value={f.purchaseDate} onChange={set('purchaseDate')} max={new Date()} /></Field></View>
            <View className="flex-1"><Field label="Warranty till"><DateField value={f.warrantyEnd} onChange={set('warrantyEnd')} /></Field></View>
          </View>
          <View className="flex-row gap-2">
            <Button variant="secondary" className="flex-1" icon={Camera} loading={busy === 'images'} disabled={!!busy} onPress={() => upload('images')}>
              {f.images.length ? `${f.images.length} photo${f.images.length > 1 ? 's' : ''}` : 'Nameplate photo'}
            </Button>
            <Button variant="secondary" className="flex-1" icon={Upload} loading={busy === 'invoiceUrl'} disabled={!!busy} onPress={() => upload('invoiceUrl')}>
              {f.invoiceUrl ? 'Invoice ✓' : 'Invoice'}
            </Button>
          </View>
        </Panel>
      </Section>

      <ErrorNote>{error}</ErrorNote>
      <Button loading={busy === 'otp'} disabled={!!busy} onPress={sendOtp}>Send OTP to customer</Button>
    </View>
  );
}

/** Scanned sticker: register it if new, otherwise show the product and its full service history. */
function ScanResult({ code }: { code: string }) {
  const { data, loading, error, reload } = useApi(`/qr/scan/${code}`);
  const again = <Button variant="secondary" icon={ScanLine} onPress={() => router.replace('/scan')}>Scan another</Button>;

  if (loading && !data) return <View className="gap-3"><Skeleton className="h-28" /><Skeleton className="h-28" /></View>;
  if (error) return <View className="gap-3"><ErrorNote>{error}</ErrorNote>{again}</View>;
  if (!data) return null;
  if (data.status === 'disabled') {
    return (
      <View className="gap-3">
        <Panel className="items-center gap-2 border-red-200 bg-red-50">
          <Ban size={32} color="#dc2626" />
          <Text className="text-[15px] font-bold text-red-800">This sticker is disabled</Text>
          <Text className="text-center text-[12.5px] text-red-700">It was reported lost or damaged. Stick a new QR on the product and scan that one.</Text>
        </Panel>
        {again}
      </View>
    );
  }
  if (data.status === 'unassigned') {
    return (
      <View className="gap-4">
        <Panel className="flex-row items-center gap-3 border-[#bcd2fa] bg-[#f4f8ff]">
          <View className="h-11 w-11 items-center justify-center rounded-xl bg-white"><QrCode size={20} color={C.primary} /></View>
          <View className="min-w-0 flex-1 gap-1">
            <View className="flex-row flex-wrap items-center gap-1.5"><Text className="text-[14.5px] font-bold">New sticker</Text><CodeChip code={code} /></View>
            <Text className="text-[12px] text-[#5d667a]">Fill in the product and customer, then confirm with the customer's OTP.</Text>
          </View>
        </Panel>
        <RegisterForm code={code} onDone={reload} />
      </View>
    );
  }
  const p = data.passport;
  return (
    <View className="gap-4">
      <Panel className="flex-row items-center gap-3 border-emerald-200 bg-emerald-50/70">
        <CheckCircle2 size={24} color="#059669" />
        <View className="min-w-0 flex-1 gap-1">
          <View className="flex-row flex-wrap items-center gap-1.5"><Text className="text-[14px] font-bold text-emerald-800">Registered product</Text><CodeChip code={code} /></View>
          <Text className="text-[12px] text-emerald-700">The customer scans this sticker to book service.</Text>
        </View>
      </Panel>
      <ProductHero p={p} />
      <ProductFacts p={p} />
      <ServiceTimeline history={p.history} />
      {again}
    </View>
  );
}

/** /scan opens the camera; /scan/<code> shows what the sticker is. */
export default function ScanScreen({ code }: { code?: string }) {
  return (
    <Page>
      <Screen back="/" title={code ? 'QR sticker' : 'Scan QR'} subtitle={code ? undefined : 'Register a product or open its service record'}>
        {code ? <ScanResult key={code} code={code} /> : <QrScanner onCode={(c) => router.replace(`/scan/${c}`)} />}
      </Screen>
    </Page>
  );
}
