import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { FileText, Shield, Trash2, UserPlus, Users, Wrench } from 'lucide-react';
import { Input } from '@/shared/components/ui/input';
import { ErrorNote, Panel, Screen, Section, primaryBtn, secondaryBtn } from '@/shared/components/Mobile';
import { ProductFacts, ProductHero, ServiceTimeline } from '@/shared/components/ProductRecord';
import { api } from '@/shared/lib/api';
import { useApi } from '@/shared/lib/useApi';
import { useToast } from '@/shared/context/ToastContext';
import { fmtDate } from '@/shared/lib/format';
import { PlansPanel } from './ProductPassport.jsx';

const MAX_SHARED = 5;

/** Owner only: numbers that may also view this product and book service on it. */
function SharedAccess({ p, onChange }) {
  const toast = useToast();
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const list = p.authorizedUsers || [];

  const add = async (e) => {
    e.preventDefault();
    if (!/^\d{10}$/.test(phone)) return setError('Enter a valid 10-digit mobile number');
    setBusy(true); setError('');
    try {
      await api(`/products/passports/${p._id}/access`, { method: 'POST', body: { phone, name } });
      toast.success('Number added');
      setPhone(''); setName('');
      onChange();
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  };
  const remove = async (u) => {
    if (!window.confirm(`Remove ${u.name || u.phone}? They will no longer see this product or book service for it.`)) return;
    try { await api(`/products/passports/${p._id}/access/${u.phone}`, { method: 'DELETE' }); toast.success('Number removed'); onChange(); } catch (err) { toast.error(err.message); }
  };

  return (
    <Section title="Who can book service" action={<span className="text-[12px] font-semibold text-[#5d667a]">{list.length}/{MAX_SHARED}</span>}>
      <Panel className="space-y-3">
        <p className="text-[12px] text-[#5d667a]">Family or staff on these numbers can scan the QR sticker, see this product and book service. Only you can add or remove numbers.</p>
        {list.length > 0 && (
          <div className="divide-y divide-[#eef1f6] rounded-xl border border-[#eef1f6]">
            {list.map((u) => (
              <div key={u.phone} className="flex items-center gap-3 px-3 py-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#eef4ff] text-[#1456d8]"><Users className="h-4 w-4" /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-bold text-[#0b1324]">{u.name || u.phone}</p>
                  <p className="truncate text-[11.5px] text-[#5d667a]">{u.name ? `${u.phone} · ` : ''}added {fmtDate(u.addedAt)}</p>
                </div>
                <button type="button" onClick={() => remove(u)} aria-label="Remove" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-red-600 hover:bg-red-50"><Trash2 className="h-4 w-4" /></button>
              </div>
            ))}
          </div>
        )}
        {list.length < MAX_SHARED ? (
          <form onSubmit={add} className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <Input inputMode="numeric" maxLength={10} placeholder="Mobile number" value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))} />
              <Input placeholder="Name (optional)" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <ErrorNote>{error}</ErrorNote>
            <button className={secondaryBtn} disabled={busy}><UserPlus className="h-4 w-4" /> {busy ? 'Adding...' : 'Add number'}</button>
          </form>
        ) : (
          <p className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11.5px] text-amber-800">You have added the maximum of {MAX_SHARED} numbers. Remove one to add another.</p>
        )}
      </Panel>
    </Section>
  );
}

export default function ProductDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { data: p, loading, error, reload } = useApi(`/products/passports/${id}`);
  const [plansOpen, setPlansOpen] = useState(false);
  const owner = p?.access === 'owner';

  const leave = async () => {
    if (!window.confirm('Remove this product from your list? The owner can add you again.')) return;
    try { await api(`/products/passports/${p._id}/access/me`, { method: 'DELETE' }); toast.success('Removed'); navigate('/customer/product-passport', { replace: true }); } catch (err) { toast.error(err.message); }
  };

  return (
    <Screen back="/customer/product-passport" title="Product details">
      {loading && <div className="space-y-3">{[1, 2, 3].map((n) => <div key={n} className="h-28 animate-pulse rounded-[18px] bg-[#e8eef8]" />)}</div>}
      <ErrorNote>{error}</ErrorNote>
      {p && (
        <>
          {!owner && (
            <Panel className="flex items-center gap-3 border-[#bcd2fa] bg-[#f4f8ff] p-3">
              <Users className="h-5 w-5 shrink-0 text-[#1456d8]" />
              <p className="min-w-0 flex-1 text-[12.5px] text-[#344054]"><span className="font-bold">Shared with you by {p.ownerName}.</span> You can book service for it.</p>
              <button type="button" onClick={leave} className="shrink-0 text-[12px] font-semibold text-red-600">Remove</button>
            </Panel>
          )}
          <ProductHero p={p} />
          {p.warrantyVerification === 'pending' && <p className="rounded-xl bg-amber-50 px-3 py-2 text-[12px] font-medium text-amber-800">Warranty verification pending — our team is checking the invoice</p>}
          {p.blocked && <p className="rounded-xl bg-red-50 px-3 py-2 text-[12px] font-medium text-red-700">This product is blocked. Please contact support.</p>}

          <div className="grid grid-cols-2 gap-2">
            <Link to={`/customer/service-requests?new=true&passportId=${p._id}`} className={primaryBtn}><Wrench className="h-4 w-4" /> Book service</Link>
            {owner && p.subtypeId ? (
              <button type="button" className={secondaryBtn} onClick={() => setPlansOpen((v) => !v)}><Shield className="h-4 w-4" /> AMC / CMC</button>
            ) : p.invoiceUrl ? (
              <a href={p.invoiceUrl} target="_blank" rel="noreferrer" className={secondaryBtn}><FileText className="h-4 w-4" /> Invoice</a>
            ) : <span />}
          </div>
          {plansOpen && <Panel className="pt-1"><PlansPanel p={p} /></Panel>}

          <ProductFacts p={p} />
          {owner && <SharedAccess p={p} onChange={reload} />}
          <ServiceTimeline history={p.history} />
        </>
      )}
    </Screen>
  );
}
