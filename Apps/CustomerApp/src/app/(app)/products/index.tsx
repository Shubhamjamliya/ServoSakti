import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { ChevronDown, ChevronUp, FileText, Package, Plus, Search, Shield, Upload, Users, Wrench } from 'lucide-react-native';
import { api, uploadFiles } from '@aftenza/shared/lib/api';
import { useApi } from '@aftenza/shared/lib/useApi';
import { useToast } from '@aftenza/shared/context/ToastContext';
import { daysLeftText, fmtDate } from '@aftenza/shared/lib/format';
import { cn } from '@aftenza/shared/lib/utils';
import { pickDocument } from '@aftenza/shared/lib/pickers';
import { resolveProductImage } from '@aftenza/shared/lib/productImages';
import { WarrantyPill } from '@aftenza/shared/components/ProductRecord';
import { AreaPicker, LabelScanCard, ProductTypePicker, SerialInput, type LabelScan, type TypeValue } from '@aftenza/shared/components/ProductForm';
import { Button, C, ErrorNote, Field, Input, KeyValue, Page, Screen, Select, Skeleton, Text } from '@aftenza/shared/ui';
import { DateField } from '@aftenza/shared/ui/DateField';
import { PlansPanel } from '@/features/PlansPanel';

const EMPTY = { area: '', group: '', subtypeId: '', other: false, productTypeName: '', brand: '', model: '', serialNumber: '', purchaseDate: '', warrantyEnd: '', invoiceUrl: '' };

const matches = (q: string, ...fields: any[]) => !q || fields.some((f) => String(f || '').toLowerCase().includes(q));

const WARRANTY_NOTE: Record<string, [string, string]> = {
  pending: ['Warranty verification pending — our team is checking your invoice', 'bg-amber-50 text-amber-800'],
  rejected: ['Warranty not approved — service is charged as non-warranty', 'bg-red-50 text-red-700'],
};

const bookService = (id: string) => router.navigate({ pathname: '/service-requests', params: { new: 'true', passportId: id } });

/** Lets the customer set the product type on an unverified product (needed to price a service). */
function SubtypePicker({ p, onSaved }: { p: any; onSaved: () => void }) {
  const toast = useToast();
  const { data } = useApi('/catalog/subtypes?limit=200');
  const save = async (subtypeId: string) => {
    try { await api(`/products/passports/${p._id}`, { method: 'PATCH', body: { subtypeId } }); toast.success('Product type saved'); onSaved(); } catch (e: any) { toast.error(e.message); }
  };
  return (
    <View className="flex-1">
      <Select value={p.subtypeId || ''} onChange={save} placeholder="Choose product type…" options={(data?.items || []).map((s: any) => ({ value: s._id, label: `${s.category} · ${s.name}` }))} />
    </View>
  );
}

/** Ownership transfers: approve/reject as the current owner, or upload proof as the new owner. */
function Transfers() {
  const toast = useToast();
  const { data, reload } = useApi('/products/transfers');
  const items = (data?.items || []).filter((t: any) => t.transfer?.status === 'pending');
  if (!items.length) return null;
  const decide = async (t: any, decision: 'approve' | 'reject') => {
    try { await api(`/products/passports/${t._id}/transfer`, { method: 'PATCH', body: { decision } }); toast.success(decision === 'approve' ? 'Product transferred' : 'Transfer rejected'); reload(); } catch (e: any) { toast.error(e.message); }
  };
  const uploadProof = async (id: string) => {
    try {
      const files = await pickDocument();
      if (!files.length) return;
      const [proofUrl] = await uploadFiles(files);
      await api(`/products/passports/${id}/transfer-proof`, { method: 'PATCH', body: { proofUrl } });
      toast.success('Proof uploaded. Our team will review it.');
      reload();
    } catch (e: any) { toast.error(e.message); }
  };
  return (
    <View className="gap-2">
      {items.map((t: any) => (
        <View key={t._id} className="rounded-2xl border border-amber-200 bg-amber-50 p-3">
          {t.role === 'owner' ? (
            <>
              <Text className="text-[12.5px] font-bold">{t.transfer.requestedName} wants to take over {t.brand} {t.model} ({t.serialNumber})</Text>
              <Text className="text-[12.5px] text-[#5d667a]">Approve if you sold or gave this product to them.</Text>
              <View className="mt-2 flex-row gap-2">
                <Button size="sm" variant="secondary" onPress={() => decide(t, 'reject')}>Reject</Button>
                <Button size="sm" onPress={() => decide(t, 'approve')}>Approve transfer</Button>
              </View>
            </>
          ) : (
            <>
              <Text className="text-[12.5px] font-bold">Transfer requested: {t.brand} {t.model} ({t.serialNumber})</Text>
              <Text className="text-[12.5px] text-[#5d667a]">Waiting for the current owner. {t.transfer.proofUrl ? 'Your proof is with our team for review.' : 'No reply in 72 hours? Upload the invoice or sale note.'}</Text>
              {!t.transfer.proofUrl && <Button size="sm" variant="secondary" icon={Upload} className="mt-2 self-start" onPress={() => uploadProof(t._id)}>Upload proof</Button>}
            </>
          )}
        </View>
      ))}
    </View>
  );
}

function ProductItemCard({ p, onChange }: { p: any; onChange: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const [plansOpen, setPlansOpen] = useState(false);
  const note = WARRANTY_NOTE[p.warrantyVerification];
  const isExpired = p.warrantyDaysLeft != null && p.warrantyDaysLeft < 0;
  const shared = p.access === 'shared';

  return (
    <View className="overflow-hidden rounded-2xl border border-[#e5ebf5] bg-white">
      <View className="flex-row items-center gap-3 p-3">
        <Pressable onPress={() => router.push(`/products/${p._id}`)} className="min-w-0 flex-1 flex-row items-center gap-3">
          <View className="h-[70px] w-[76px] items-center justify-center overflow-hidden rounded-xl border border-[#edf2f9] bg-[#f8fafc] p-1">
            <Image source={resolveProductImage(p)} contentFit="contain" style={{ width: '100%', height: '100%' }} />
          </View>
          <View className="min-w-0 flex-1">
            <Text className="truncate text-[14.5px] font-bold leading-tight">{p.model || p.brand}</Text>
            <Text className="mt-0.5 truncate text-[11.5px] font-medium text-[#5d667a]">{[p.brand, `Serial: ${p.serialNumber}`].filter(Boolean).join('  |  ')}</Text>
            <View className="mt-1.5 flex-row flex-wrap items-center gap-1.5">
              <WarrantyPill status={p.warrantyStatus} />
              {p.warrantyEnd ? <Text className={cn('text-[11px] font-medium', isExpired ? 'text-red-600' : p.warrantyStatus === 'Expiring Soon' ? 'text-amber-700' : 'text-[#5d667a]')}>{daysLeftText(p.warrantyDaysLeft)}</Text> : null}
              {p.subtypeName || p.productTypeName ? <View className="rounded-full bg-[#eef4ff] px-2 py-0.5"><Text className="text-[10.5px] font-semibold text-[#1456d8]">{p.subtypeName || p.productTypeName}{p.verified ? ' ✓' : ''}</Text></View> : null}
              {p.area ? <View className="rounded-full bg-slate-100 px-2 py-0.5"><Text className="text-[10.5px] font-semibold text-slate-600">{p.area}</Text></View> : null}
              {shared && <View className="flex-row items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5"><Users size={12} color="#6d28d9" /><Text className="text-[10.5px] font-semibold text-violet-700">Shared by {p.ownerName}</Text></View>}
            </View>
          </View>
        </Pressable>
        <Pressable onPress={() => setExpanded(!expanded)} hitSlop={6} accessibilityLabel={expanded ? 'Collapse details' : 'Expand details'} className="h-8 w-8 items-center justify-center rounded-lg">
          {expanded ? <ChevronUp size={16} color="#64748b" /> : <ChevronDown size={16} color="#64748b" />}
        </Pressable>
      </View>

      {note ? <View className={cn('mx-3 mb-2 rounded-lg px-2.5 py-1.5', note[1].split(' ')[0])}><Text className={cn('text-[11px] font-medium', note[1].split(' ')[1])}>{note[0]}</Text></View> : null}
      {!p.verified && !shared && (
        <View className="mx-3 mb-2 flex-row items-center gap-2">
          <Text className="text-[11px] text-[#5d667a]">Product type</Text>
          <SubtypePicker p={p} onSaved={onChange} />
        </View>
      )}

      {expanded && (
        <View className="border-t border-[#f0f4fa] bg-[#fafbfd] px-3.5 py-1.5">
          {p.oemName ? <KeyValue label="Manufacturer">{p.oemName}</KeyValue> : null}
          {p.warrantyNo ? <KeyValue label="Warranty No.">{p.warrantyNo}</KeyValue> : null}
          <KeyValue label="Purchase Date">{fmtDate(p.purchaseDate)}</KeyValue>
          <KeyValue label="Warranty Expires" last>{fmtDate(p.warrantyEnd)}</KeyValue>
        </View>
      )}

      <View className="flex-row items-center justify-between gap-2 border-t border-[#f0f4fa] px-3 py-2">
        <View className="min-w-0 flex-1">
          {p.invoiceUrl ? (
            <Pressable onPress={() => Linking.openURL(p.invoiceUrl)} className="flex-row items-center gap-1 self-start rounded-lg border border-[#e2e8f0] px-2 py-1">
              <FileText size={12} color={C.primary} />
              <Text className="text-[11px] font-semibold text-[#475467]">Invoice</Text>
            </Pressable>
          ) : <Text className="text-[10.5px] italic text-[#94a3b8]">No invoice</Text>}
        </View>
        {p.subtypeId && !shared ? (
          <Pressable onPress={() => setPlansOpen(!plansOpen)} className="flex-row items-center gap-1 rounded-lg border border-[#c7d9fc] px-2.5 py-1.5">
            <Shield size={14} color={C.primary} />
            <Text className="text-[11.5px] font-semibold text-[#1456d8]">AMC / CMC</Text>
          </Pressable>
        ) : null}
        <Pressable onPress={() => bookService(p._id)} className="flex-row items-center gap-1 rounded-lg bg-[#1456d8] px-2.5 py-1.5 active:opacity-80">
          <Wrench size={14} color="#fff" />
          <Text className="text-[11.5px] font-semibold text-white">Book Service</Text>
        </Pressable>
      </View>
      {plansOpen && <View className="border-t border-[#f0f4fa] bg-[#fafbfd] px-3 pb-3"><PlansPanel p={p} /></View>}
    </View>
  );
}

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'In Warranty', label: 'Warranty' },
  { key: 'Expiring Soon', label: 'Expiring' },
  { key: 'Expired', label: 'Expired' },
];

export default function ProductPassport() {
  const toast = useToast();
  const { data, reload, loading } = useApi('/products/passports?limit=100');
  const { data: subtypes } = useApi('/catalog/subtypes?limit=200');
  const [notice, setNotice] = useState('');
  const [mode, setMode] = useState<'list' | 'form' | 'review'>('list');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [f, setF] = useState(EMPTY);
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);

  const set = (k: keyof typeof EMPTY) => (v: string) => setF((s) => ({ ...s, [k]: v }));
  const typeValue: TypeValue = { group: f.group, subtypeId: f.subtypeId, other: f.other, productTypeName: f.productTypeName };
  const typeLabel = f.other ? f.productTypeName : subtypes?.items?.find((s: any) => s._id === f.subtypeId)?.name;

  /** AI read the label: fill what it found, keep what the customer already typed for the rest. */
  const fromScan = (r: LabelScan) => setF((s) => ({
    ...s,
    brand: r.brand || s.brand, model: r.model || s.model, serialNumber: r.serialNumber || s.serialNumber, purchaseDate: r.purchaseDate || s.purchaseDate,
    group: r.group || s.group,
    ...(r.subtypeId ? { subtypeId: r.subtypeId, other: false, productTypeName: '' } : r.productTypeName ? { subtypeId: '', other: true, productTypeName: r.productTypeName } : {}),
  }));

  const review = () => {
    if (!f.area) return setError('Choose where the product is installed (Home, Office…)');
    if (!f.subtypeId && !(f.other && f.productTypeName.trim())) return setError('Choose the product type, or pick "Other" and type it');
    if (!f.brand || !f.serialNumber) return setError('Brand and serial number are required');
    setError('');
    setMode('review');
  };

  const upload = async () => {
    try {
      const files = await pickDocument();
      if (!files.length) return;
      setUploading(true);
      const [url] = await uploadFiles(files);
      setF((s) => ({ ...s, invoiceUrl: url }));
      toast.success('Invoice attached');
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    try {
      const { other, ...rest } = f;
      const body = Object.fromEntries(Object.entries({ ...rest, productTypeName: other ? f.productTypeName.trim() : '', subtypeId: other ? '' : f.subtypeId }).filter(([, v]) => v !== ''));
      const r = await api('/products/passports', { method: 'POST', body });
      if (r.transferRequested) setNotice(r.message);
      else toast.success('Product passport created');
      setF(EMPTY);
      setMode('list');
      reload();
    } catch (e: any) {
      setError(e.message);
      setMode('form');
    }
  };

  const allItems = data?.items || [];
  const filtered = allItems.filter((p: any) => (statusFilter === 'all' || p.warrantyStatus === statusFilter) && matches(search.toLowerCase(), p.brand, p.model, p.serialNumber, p.warrantyNo, p.oemName));
  const count = (k: string) => (k === 'all' ? allItems.length : allItems.filter((p: any) => p.warrantyStatus === k).length);

  if (mode === 'review') {
    return (
      <Page>
        <Screen back={() => setMode('form')} title="Review Product Passport" subtitle="Confirm your equipment details before saving">
          <View className="rounded-2xl border border-[#e5ebf5] bg-white px-4 py-2">
            <KeyValue label="Area">{f.area}</KeyValue>
            <KeyValue label="Category">{f.group || '—'}</KeyValue>
            <KeyValue label="Product type">{typeLabel || '—'}{f.other ? ' (not in the list)' : ''}</KeyValue>
            <KeyValue label="Brand">{f.brand}</KeyValue>
            <KeyValue label="Model">{f.model || '—'}</KeyValue>
            <KeyValue label="Serial Number">{f.serialNumber}</KeyValue>
            <KeyValue label="Purchase Date">{fmtDate(f.purchaseDate)}</KeyValue>
            <KeyValue label="Warranty Ends">{f.warrantyEnd ? fmtDate(f.warrantyEnd) : 'Calculated automatically'}</KeyValue>
            <KeyValue label="Invoice" last>{f.invoiceUrl ? 'Attached' : 'Not attached'}</KeyValue>
          </View>
          <View className="flex-row gap-2 pt-2">
            <Button variant="secondary" className="flex-1" onPress={() => setMode('form')}>Edit</Button>
            <Button className="flex-1" onPress={save}>Save Passport</Button>
          </View>
        </Screen>
      </Page>
    );
  }

  if (mode === 'form') {
    return (
      <Page>
        <Screen back={() => setMode('list')} title="Add Equipment" subtitle="Register product passport for warranty and service">
          <LabelScanCard onResult={fromScan} />
          <View className="gap-3.5 rounded-2xl border border-[#e5ebf5] bg-white p-4">
            <AreaPicker value={f.area} onChange={set('area')} />
            <ProductTypePicker value={typeValue} subtypes={subtypes?.items || []} onChange={(v) => setF((s) => ({ ...s, ...v }))} />
            <Field label="Brand"><Input placeholder="e.g. Aftenza, Voltas" value={f.brand} onChangeText={set('brand')} /></Field>
            <Field label="Model (if you know it)"><Input placeholder="e.g. KS-Q18" value={f.model} onChangeText={set('model')} /></Field>
            <SerialInput value={f.serialNumber} onChange={set('serialNumber')} />
            <Field label="Purchase date (needed for warranty)"><DateField value={f.purchaseDate} onChange={set('purchaseDate')} max={new Date()} /></Field>
            <Field label="Warranty end date (optional)"><DateField value={f.warrantyEnd} onChange={set('warrantyEnd')} /></Field>
            <Button variant="secondary" icon={Upload} loading={uploading} onPress={upload}>{f.invoiceUrl ? 'Invoice attached — Tap to replace' : 'Upload Purchase Invoice'}</Button>
          </View>
          <ErrorNote>{error}</ErrorNote>
          <View className="flex-row gap-2">
            <Button variant="secondary" className="flex-1" onPress={() => setMode('list')}>Cancel</Button>
            <Button className="flex-1" onPress={review}>Continue to Review</Button>
          </View>
        </Screen>
      </Page>
    );
  }

  return (
    <Page onRefresh={reload} className="gap-3.5">
      <View className="flex-row items-center justify-between">
        <View>
          <Text className="text-[22px] font-bold">My Products</Text>
          <Text className="text-[13px] text-[#5d667a]">{allItems.length} registered {allItems.length === 1 ? 'equipment' : 'equipments'}</Text>
        </View>
        <Button size="sm" icon={Plus} onPress={() => setMode('form')}>Add Product</Button>
      </View>

      {notice ? <View className="rounded-2xl border border-sky-200 bg-sky-50 p-3"><Text className="text-[12.5px] text-sky-900">{notice}</Text></View> : null}
      <Transfers />

      <Input icon={Search} value={search} onChangeText={setSearch} placeholder="Search product, model, or serial no..." />

      <View className="flex-row gap-1 rounded-xl bg-[#edf2fa] p-1">
        {FILTERS.map((tab) => {
          const active = statusFilter === tab.key;
          return (
            <Pressable key={tab.key} onPress={() => setStatusFilter(tab.key)} className={cn('flex-1 flex-row items-center justify-center gap-1 rounded-lg px-1 py-2', active && 'bg-white shadow-sm')}>
              <Text className={cn('text-[11.5px]', active ? 'font-bold text-[#1456d8]' : 'font-medium text-[#5d667a]')} numberOfLines={1}>{tab.label}</Text>
              <View className={cn('rounded-full px-1.5 py-0.5', active ? 'bg-[#1456d8]/10' : 'bg-[#dce4f0]')}>
                <Text className={cn('text-[9.5px] font-bold', active ? 'text-[#1456d8]' : 'text-[#5d667a]')}>{count(tab.key)}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      <View className="gap-3">
        {loading && !data && [1, 2, 3].map((n) => <Skeleton key={n} className="h-28 rounded-2xl" />)}
        {!loading && filtered.length === 0 && (
          <View className="items-center rounded-2xl border border-dashed border-[#d3dcee] bg-white p-8">
            <Package size={40} color={C.icon} strokeWidth={1.5} />
            <Text className="mt-2 text-[15px] font-semibold">{search ? 'No products match your search' : 'No products found'}</Text>
            <Text className="mt-1 text-center text-[12.5px] text-[#5d667a]">
              {search ? 'Try a different search keyword or clear the filter.' : 'Register your products to track warranty coverage and book hassle-free service.'}
            </Text>
            {!search && <Button size="sm" icon={Plus} className="mt-3.5" onPress={() => setMode('form')}>Add Product Now</Button>}
          </View>
        )}
        {filtered.map((p: any) => <ProductItemCard key={p._id} p={p} onChange={reload} />)}
      </View>
    </Page>
  );
}
