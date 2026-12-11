import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Ban, CheckCircle2, FileText, MessageSquareText, QrCode, ScanLine, Upload } from 'lucide-react-native';
import { ProductFacts, ProductHero, ServiceTimeline } from '@aftenza/shared/components/ProductRecord';
import { AreaPicker, LabelScanCard, ProductTypePicker, SerialInput, type LabelScan } from '@aftenza/shared/components/ProductForm';
import { api, uploadFiles } from '@aftenza/shared/lib/api';
import { pickDocument } from '@aftenza/shared/lib/pickers';
import { useApi } from '@aftenza/shared/lib/useApi';
import { useToast } from '@aftenza/shared/context/ToastContext';
import { Button, C, ErrorNote, Field, Input, Page, Panel, Screen, Section, Skeleton, Text } from '@aftenza/shared/ui';
import { DateField } from '@aftenza/shared/ui/DateField';
import PhotoPicker, { fullUrl } from './PhotoPicker';
import QrScanner from './QrScanner';

const EMPTY = {
  customerPhone: '', customerName: '', area: '', group: '', subtypeId: '', other: false, productTypeName: '', brand: '', model: '', serialNumber: '',
  purchaseDate: '', warrantyEnd: '', invoiceUrl: '', images: [] as string[], line: '', city: '', pincode: '',
};
const OTP_LENGTH = 4;

const CodeChip = ({ code }: { code: string }) => (
  <View className="flex-row items-center gap-1 self-start rounded-lg bg-[#e9f0fe] px-2 py-0.5">
    <QrCode size={14} color={C.primary} /><Text className="text-[12px] font-bold tracking-wider text-[#1456d8]">{code}</Text>
  </View>
);

/** Nameplate photos and invoice saved when the sticker was registered. */
function RegistrationFiles({ p }: { p: any }) {
  const images: string[] = p.images || [];
  if (!images.length && !p.invoiceUrl) return null;
  return (
    <Section title="Nameplate & invoice">
      <Panel className="gap-3">
        {images.length > 0 && (
          <View className="flex-row flex-wrap gap-2">
            {images.map((u) => (
              <Pressable key={u} onPress={() => Linking.openURL(fullUrl(u))} className="h-20 w-20 overflow-hidden rounded-xl border border-[#e6ebf3] bg-[#f7f9fd]">
                <Image source={{ uri: fullUrl(u) }} contentFit="cover" style={{ width: '100%', height: '100%' }} />
              </Pressable>
            ))}
          </View>
        )}
        {p.invoiceUrl ? <Button variant="secondary" icon={FileText} onPress={() => Linking.openURL(fullUrl(p.invoiceUrl))}>View invoice</Button> : null}
      </Panel>
    </Section>
  );
}

/** New sticker: product + customer details, then the customer's SMS OTP confirms the product goes on their number. */
function RegisterForm({ code, onDone }: { code: string; onDone: () => void }) {
  const toast = useToast();
  const { data: subtypes } = useApi('/catalog/subtypes?limit=200');
  const [f, setF] = useState(EMPTY);
  const [step, setStep] = useState<'form' | 'otp'>('form');
  const [otp, setOtp] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const set = (k: keyof typeof EMPTY) => (v: string) => setF((s) => ({ ...s, [k]: v }));
  /** AI read the label: fill what it found, keep what was already typed for the rest. */
  const fromScan = (r: LabelScan) => setF((s) => ({
    ...s,
    brand: r.brand || s.brand, model: r.model || s.model, serialNumber: r.serialNumber || s.serialNumber, purchaseDate: r.purchaseDate || s.purchaseDate,
    group: r.group || s.group,
    ...(r.subtypeId ? { subtypeId: r.subtypeId, other: false, productTypeName: '' } : r.productTypeName ? { subtypeId: '', other: true, productTypeName: r.productTypeName } : {}),
  }));
  const body = () => {
    const { line, city, pincode, other, ...rest } = f;
    const product = { ...rest, productTypeName: other ? f.productTypeName.trim() : '', subtypeId: other ? '' : f.subtypeId };
    return { ...Object.fromEntries(Object.entries(product).filter(([, v]) => v !== '' && !(Array.isArray(v) && !v.length))), installAddress: { line, city, pincode } };
  };
  const attachInvoice = async () => {
    try {
      const files = await pickDocument();
      if (!files.length) return;
      setBusy('invoiceUrl');
      const urls = await uploadFiles(files);
      setF((s) => ({ ...s, invoiceUrl: urls[0] }));
      toast.success('Invoice attached');
    } catch (e: any) { toast.error(e.message); } finally { setBusy(''); }
  };

  const sendOtp = async () => {
    if (!/^\d{10}$/.test(f.customerPhone)) return setError("Enter the customer's 10-digit mobile number");
    if (!f.area) return setError('Choose where the product is installed (Home, Office…)');
    if (!f.subtypeId && !(f.other && f.productTypeName.trim())) return setError('Choose the product type, or pick "Other" and type it');
    if (!f.brand || !f.serialNumber) return setError('Brand and serial number are required');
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
        <View className="gap-3">
          <LabelScanCard onResult={fromScan} />
          <Panel className="gap-3.5">
          <AreaPicker value={f.area} onChange={set('area')} />
          <ProductTypePicker value={{ group: f.group, subtypeId: f.subtypeId, other: f.other, productTypeName: f.productTypeName }} subtypes={subtypes?.items || []} onChange={(v) => setF((s) => ({ ...s, ...v }))} />
          <Field label="Brand"><Input placeholder="e.g. Voltas, LG" value={f.brand} onChangeText={set('brand')} /></Field>
          <Field label="Model"><Input placeholder="As on the nameplate" value={f.model} onChangeText={set('model')} /></Field>
          <SerialInput value={f.serialNumber} onChange={set('serialNumber')} />
          <View className="flex-row gap-2.5">
            <View className="flex-1"><Field label="Purchase date"><DateField value={f.purchaseDate} onChange={set('purchaseDate')} max={new Date()} /></Field></View>
            <View className="flex-1"><Field label="Warranty till"><DateField value={f.warrantyEnd} onChange={set('warrantyEnd')} /></Field></View>
          </View>
          <PhotoPicker label="Nameplate photo" urls={f.images} onChange={(images) => setF((s) => ({ ...s, images }))} />
          <Button variant="secondary" icon={Upload} loading={busy === 'invoiceUrl'} disabled={!!busy} onPress={attachInvoice}>
            {f.invoiceUrl ? 'Invoice ✓' : 'Invoice'}
          </Button>
          </Panel>
        </View>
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
      <RegistrationFiles p={p} />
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
