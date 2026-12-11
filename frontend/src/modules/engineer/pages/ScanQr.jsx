import { useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Ban, Camera, CheckCircle2, FileText, ImagePlus, MessageSquareText, QrCode, ScanLine, Upload } from 'lucide-react';
import { Input, NativeSelect } from '@/shared/components/ui/input';
import { ErrorNote, Field, Panel, Screen, Section, primaryBtn, secondaryBtn } from '@/shared/components/Mobile';
import QrScanner from '@/shared/components/QrScanner';
import { ProductFacts, ProductHero, ServiceTimeline } from '@/shared/components/ProductRecord';
import { api, uploadFiles } from '@/shared/lib/api';
import { useApi } from '@/shared/lib/useApi';
import { useToast } from '@/shared/context/ToastContext';

const EMPTY = {
  customerPhone: '', customerName: '', productId: '', brand: '', model: '', subtypeId: '', serialNumber: '',
  purchaseDate: '', warrantyEnd: '', invoiceUrl: '', images: [], line: '', city: '', pincode: '',
};
const OTP_LENGTH = 4;
const CodeChip = ({ code }) => <span className="inline-flex items-center gap-1 rounded-lg bg-[#e9f0fe] px-2 py-0.5 font-mono text-[12px] font-bold tracking-wider text-[#1456d8]"><QrCode className="h-3.5 w-3.5" />{code}</span>;

/** New sticker: product + customer details, then the customer's SMS OTP confirms the product goes on their number. */
function RegisterForm({ code, onDone }) {
  const toast = useToast();
  const { data: catalog } = useApi('/products?limit=200');
  const { data: subtypes } = useApi('/catalog/subtypes?limit=200');
  const [f, setF] = useState(EMPTY);
  const [step, setStep] = useState('form'); // form | otp
  const [otp, setOtp] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const invoiceRef = useRef(null);
  const photoRef = useRef(null);
  const galleryRef = useRef(null);

  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const catalogItem = catalog?.items?.find((x) => x._id === f.productId);
  const pick = (id) => {
    const p = catalog?.items?.find((x) => x._id === id);
    setF((s) => ({ ...s, productId: id, brand: p?.brand || s.brand, model: p?.model || s.model, subtypeId: p?.subtypeId || s.subtypeId }));
  };
  const body = () => {
    const { line, city, pincode, ...rest } = f;
    return { ...Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== '' && !(Array.isArray(v) && !v.length))), installAddress: { line, city, pincode } };
  };
  const upload = (key) => async (e) => {
    setBusy(key);
    try {
      const urls = await uploadFiles(e.target.files);
      setF((s) => (key === 'images' ? { ...s, images: [...s.images, ...urls] } : { ...s, invoiceUrl: urls[0] }));
      toast.success(key === 'images' ? 'Photo added' : 'Invoice attached');
    } catch (err) { toast.error(err.message); } finally { setBusy(''); e.target.value = ''; }
  };

  const sendOtp = async (e) => {
    e?.preventDefault();
    if (!/^\d{10}$/.test(f.customerPhone)) return setError('Enter the customer\'s 10-digit mobile number');
    if (!f.brand || !f.serialNumber || !(f.model || f.subtypeId)) return setError('Brand, serial number and the model or product type are required');
    setBusy('otp'); setError('');
    try {
      const r = await api(`/qr/scan/${code}/otp`, { method: 'POST', body: body() });
      toast.success(r.message);
      setOtp('');
      setStep('otp');
    } catch (err) { setError(err.message); } finally { setBusy(''); }
  };
  const register = async (e) => {
    e.preventDefault();
    if (otp.length !== OTP_LENGTH) return setError(`Enter the ${OTP_LENGTH}-digit OTP the customer received`);
    setBusy('register'); setError('');
    try {
      await api(`/qr/scan/${code}/register`, { method: 'POST', body: { ...body(), otp } });
      toast.success('Product registered to the customer');
      onDone();
    } catch (err) { setError(err.message); } finally { setBusy(''); }
  };

  if (step === 'otp') {
    return (
      <form onSubmit={register} className="space-y-4">
        <Panel className="space-y-3 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#e9f0fe] text-[#1456d8]"><MessageSquareText className="h-6 w-6" /></span>
          <div>
            <p className="text-[15px] font-bold text-[#0b1324]">Ask the customer for the OTP</p>
            <p className="text-[12.5px] text-[#5d667a]">We sent a {OTP_LENGTH}-digit code by SMS to {f.customerName || 'the customer'} on ••••••{f.customerPhone.slice(-4)}.</p>
          </div>
          <Input
            autoFocus inputMode="numeric" maxLength={OTP_LENGTH} value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, OTP_LENGTH))}
            placeholder="• • • •" className="mx-auto h-12 w-40 rounded-xl text-center font-mono text-[22px] tracking-[0.5em]"
          />
          <button type="button" disabled={!!busy} onClick={sendOtp} className="text-[12.5px] font-semibold text-[#1456d8] disabled:opacity-50">Resend OTP</button>
        </Panel>
        <ErrorNote>{error}</ErrorNote>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className={secondaryBtn} onClick={() => { setStep('form'); setError(''); }}>Edit details</button>
          <button className={primaryBtn} disabled={!!busy}>{busy === 'register' ? 'Registering...' : 'Register product'}</button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={sendOtp} className="space-y-4">
      <Section title="Customer">
        <Panel className="space-y-3.5">
          <Field label="Mobile number (gets the OTP)">
            <Input inputMode="numeric" maxLength={10} placeholder="10-digit mobile" value={f.customerPhone} onChange={(e) => setF((s) => ({ ...s, customerPhone: e.target.value.replace(/\D/g, '').slice(0, 10) }))} required />
          </Field>
          <Field label="Customer name"><Input placeholder="Full name" value={f.customerName} onChange={set('customerName')} required /></Field>
          <Field label="Installed at (address)"><Input placeholder="House / flat, street, area" value={f.line} onChange={set('line')} /></Field>
          <div className="grid grid-cols-2 gap-2.5">
            <Field label="City"><Input value={f.city} onChange={set('city')} /></Field>
            <Field label="Pincode"><Input inputMode="numeric" maxLength={6} value={f.pincode} onChange={(e) => setF((s) => ({ ...s, pincode: e.target.value.replace(/\D/g, '') }))} /></Field>
          </div>
        </Panel>
      </Section>

      <Section title="Product">
        <Panel className="space-y-3.5">
          <Field label="Pick from catalog (optional)">
            <NativeSelect value={f.productId} onChange={(e) => pick(e.target.value)}>
              <option value="">Not listed — enter manually</option>
              {catalog?.items?.map((p) => <option key={p._id} value={p._id}>{p.brand} · {p.model}</option>)}
            </NativeSelect>
          </Field>
          <Field label="Brand"><Input placeholder="e.g. Voltas, LG" value={f.brand} onChange={set('brand')} required /></Field>
          <Field label="Model"><Input placeholder="As on the nameplate" value={f.model} onChange={set('model')} /></Field>
          <Field label="Product type">
            <NativeSelect value={f.subtypeId} onChange={set('subtypeId')} disabled={!!catalogItem?.subtypeId}>
              <option value="">Choose (for example Split AC 1.5 Ton)</option>
              {subtypes?.items?.map((s) => <option key={s._id} value={s._id}>{s.category} · {s.name}</option>)}
            </NativeSelect>
          </Field>
          <Field label="Serial number"><Input placeholder="From the nameplate" value={f.serialNumber} onChange={set('serialNumber')} required /></Field>
          <div className="grid grid-cols-2 gap-2.5">
            <Field label="Purchase date"><Input type="date" value={f.purchaseDate} onChange={set('purchaseDate')} /></Field>
            <Field label="Warranty till"><Input type="date" value={f.warrantyEnd} onChange={set('warrantyEnd')} /></Field>
          </div>
          <input ref={invoiceRef} type="file" accept="image/*,.pdf" className="hidden" onChange={upload('invoiceUrl')} />
          <input ref={photoRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={upload('images')} />
          <input ref={galleryRef} type="file" accept="image/*" multiple className="hidden" onChange={upload('images')} />
          <Field label={`Nameplate photo${f.images.length ? ` (${f.images.length} added)` : ''}`}>
            {f.images.length > 0 && (
              <div className="mb-2 flex flex-wrap gap-2">
                {f.images.map((u) => (
                  <span key={u} className="relative">
                    <img src={u} alt="" className="h-16 w-16 rounded-xl border border-[#e6ebf3] object-cover" />
                    <button type="button" aria-label="Remove photo" onClick={() => setF((s) => ({ ...s, images: s.images.filter((x) => x !== u) }))} className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-slate-800 text-[11px] text-white">×</button>
                  </span>
                ))}
              </div>
            )}
            <div className="grid grid-cols-2 gap-2">
              <button type="button" className={secondaryBtn} disabled={!!busy} onClick={() => photoRef.current?.click()}>
                <Camera className="h-4 w-4" /> {busy === 'images' ? 'Uploading...' : 'Camera'}
              </button>
              <button type="button" className={secondaryBtn} disabled={!!busy} onClick={() => galleryRef.current?.click()}>
                <ImagePlus className="h-4 w-4" /> Gallery
              </button>
            </div>
          </Field>
          <button type="button" className={`${secondaryBtn} w-full`} disabled={!!busy} onClick={() => invoiceRef.current?.click()}>
            <Upload className="h-4 w-4" /> {busy === 'invoiceUrl' ? 'Uploading...' : f.invoiceUrl ? 'Invoice ✓' : 'Invoice'}
          </button>
        </Panel>
      </Section>

      <ErrorNote>{error}</ErrorNote>
      <button className={primaryBtn} disabled={!!busy}>{busy === 'otp' ? 'Sending OTP...' : 'Send OTP to customer'}</button>
    </form>
  );
}

/** Nameplate photos and invoice saved when the sticker was registered. */
function RegistrationFiles({ p }) {
  const images = p.images || [];
  if (!images.length && !p.invoiceUrl) return null;
  return (
    <Section title="Nameplate & invoice">
      <Panel className="space-y-3">
        {images.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {images.map((u) => (
              <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="Nameplate" className="h-20 w-20 rounded-xl border border-[#e6ebf3] object-cover" /></a>
            ))}
          </div>
        )}
        {p.invoiceUrl && <a href={p.invoiceUrl} target="_blank" rel="noreferrer" className={`${secondaryBtn} w-full`}><FileText className="h-4 w-4" /> View invoice</a>}
      </Panel>
    </Section>
  );
}

/** Scanned sticker: register it if new, otherwise show the product and its full service history. */
function ScanResult({ code }) {
  const navigate = useNavigate();
  const { data, loading, error, reload } = useApi(`/qr/scan/${code}`);
  const again = <button type="button" className={secondaryBtn} onClick={() => navigate('/engineer/scan', { replace: true })}><ScanLine className="h-4 w-4" /> Scan another</button>;

  if (loading) return <div className="space-y-3">{[1, 2].map((n) => <div key={n} className="h-28 animate-pulse rounded-[18px] bg-[#e8eef8]" />)}</div>;
  if (error) return <div className="space-y-3"><ErrorNote>{error}</ErrorNote>{again}</div>;
  if (data.status === 'disabled') {
    return (
      <div className="space-y-3">
        <Panel className="space-y-2 border-red-200 bg-red-50 text-center">
          <Ban className="mx-auto h-8 w-8 text-red-600" />
          <p className="text-[15px] font-bold text-red-800">This sticker is disabled</p>
          <p className="text-[12.5px] text-red-700">It was reported lost or damaged. Stick a new QR on the product and scan that one.</p>
        </Panel>
        {again}
      </div>
    );
  }
  if (data.status === 'unassigned') {
    return (
      <div className="space-y-4">
        <Panel className="flex items-center gap-3 border-[#bcd2fa] bg-[#f4f8ff]">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-[#1456d8]"><QrCode className="h-5 w-5" /></span>
          <div className="min-w-0"><p className="text-[14.5px] font-bold text-[#0b1324]">New sticker <CodeChip code={code} /></p><p className="text-[12px] text-[#5d667a]">Fill in the product and customer, then confirm with the customer&apos;s OTP.</p></div>
        </Panel>
        <RegisterForm code={code} onDone={reload} />
      </div>
    );
  }
  const p = data.passport;
  return (
    <div className="space-y-4">
      <Panel className="flex items-center gap-3 border-emerald-200 bg-emerald-50/70">
        <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600" />
        <div className="min-w-0"><p className="text-[14px] font-bold text-emerald-800">Registered product <CodeChip code={code} /></p><p className="text-[12px] text-emerald-700">The customer scans this sticker to book service.</p></div>
      </Panel>
      <ProductHero p={p} />
      <ProductFacts p={p} />
      <RegistrationFiles p={p} />
      <ServiceTimeline history={p.history} />
      {again}
    </div>
  );
}

export default function ScanQr() {
  const { code } = useParams();
  const navigate = useNavigate();
  return (
    <Screen back="/engineer/home" title={code ? 'QR sticker' : 'Scan QR'} subtitle={code ? undefined : 'Register a product or open its service record'}>
      {code ? <ScanResult key={code} code={code} /> : <QrScanner onCode={(c) => navigate(`/engineer/scan/${c}`, { replace: true })} />}
    </Screen>
  );
}
