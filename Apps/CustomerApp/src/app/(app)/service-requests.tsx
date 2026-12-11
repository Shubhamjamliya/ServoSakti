import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import { CheckCircle2, LocateFixed, MapPin, Plus } from 'lucide-react-native';
import { api } from '@aftenza/shared/lib/api';
import { useApi } from '@aftenza/shared/lib/useApi';
import { useToast } from '@aftenza/shared/context/ToastContext';
import { JOB_TYPES, SLOTS, fmtDate } from '@aftenza/shared/lib/format';
import { resolveProductImage } from '@aftenza/shared/lib/productImages';
import { currentPlace, type Place } from '@aftenza/shared/lib/place';
import { payWith } from '@aftenza/shared/lib/razorpay';
import { cn, inr } from '@aftenza/shared/lib/utils';
import BillView, { CoverageBadge } from '@aftenza/shared/components/BillView';
import { Button, C, Checkbox, Empty, ErrorNote, Field, Input, LinkText, Page, Panel, RowLink, Screen, Segmented, Select, StatusPill, Text } from '@aftenza/shared/ui';
import { DateField } from '@aftenza/shared/ui/DateField';
import { WalletToggle } from '@/features/MoneyParts';

/** Tomorrow 10:00 in the phone's time zone, as an ISO string. */
const tomorrowAt10 = () => {
  const d = new Date(Date.now() + 86400000);
  d.setHours(10, 0, 0, 0);
  return d.toISOString();
};

const EMPTY = { passportId: '', addressId: '', jobType: 'breakdown', slot: 'scheduled', scheduledAt: tomorrowAt10(), addOnIds: [] as string[], paymentMode: 'postpaid', city: '', address: '', issue: '' };

/** A pill-style two-way switch (Pay now / Pay after, Saved / GPS). */
function Toggle({ options, value, onChange }: { options: [string, string][]; value: string; onChange: (v: string) => void }) {
  return (
    <View className="flex-row gap-1 rounded-xl bg-[#edf2fa] p-1">
      {options.map(([v, l]) => (
        <Pressable key={v} onPress={() => onChange(v)} className={cn('flex-1 flex-row items-center justify-center gap-1 rounded-lg py-2', value === v && 'bg-white shadow-sm')}>
          {v === 'gps' && <LocateFixed size={14} color={value === v ? C.primary : C.muted} />}
          <Text className={cn('text-[12px]', value === v ? 'font-bold text-[#1456d8]' : 'font-semibold text-[#5d667a]')}>{l}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function NewRequestForm({ initialPassport, onClose, onDone }: { initialPassport?: string; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const { data: passports } = useApi('/products/passports?limit=100');
  const { data: me } = useApi('/customers/me');
  const { data: couponList } = useApi('/coupons/available');
  const [f, setF] = useState({ ...EMPTY, passportId: initialPassport || '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [estimate, setEstimate] = useState<any>(null);
  const [estimateError, setEstimateError] = useState('');
  const [coupon, setCoupon] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [useWallet, setUseWallet] = useState(true);
  const [gps, setGps] = useState<Place | null>(null);
  const [useGps, setUseGps] = useState(false);
  const [locating, setLocating] = useState(false);

  const set = (k: keyof typeof EMPTY) => (v: any) => setF((s) => ({ ...s, [k]: v }));
  const addresses: any[] = me?.addresses || [];
  const saved = addresses.find((x) => x._id === f.addressId) || addresses.find((x) => x.isDefault) || addresses[0];
  const selectedProduct = passports?.items?.find((p: any) => p._id === f.passportId);
  const { data: addOnData } = useApi(selectedProduct?.subtypeId ? `/catalog/add-ons?limit=100&subtype=${selectedProduct.subtypeId}` : null);
  const addOns = (addOnData?.items || []).filter((a: any) => !a.jobTypes?.length || a.jobTypes.includes(f.jobType));

  const locate = async () => {
    setLocating(true);
    setError('');
    try {
      setGps(await currentPlace());
      setUseGps(true);
      toast.success('Current location detected');
    } catch (e: any) {
      setError(e.message || 'Could not access current location. Please allow location permissions or select a saved address.');
    } finally {
      setLocating(false);
    }
  };

  const buildBody = () => {
    const body: any = { ...f, scheduledAt: f.slot === 'scheduled' && f.scheduledAt ? f.scheduledAt : undefined, couponCode: coupon || undefined, useWallet };
    if (useGps && gps) {
      body.addressId = undefined;
      body.address = gps.line;
      body.city = gps.city;
      body.location = { lat: gps.lat, lng: gps.lng };
    } else {
      body.addressId = saved?._id;
      body.city = saved ? undefined : f.city;
      body.address = saved ? undefined : f.address;
    }
    return body;
  };

  // Live price from the server whenever anything that changes it changes. Nothing is calculated in the app.
  const estimateKey = JSON.stringify([f.passportId, f.jobType, f.slot, f.scheduledAt, f.addOnIds, f.paymentMode, saved?._id, useGps && gps?.lat, coupon]);
  useEffect(() => {
    if (!f.passportId) { setEstimate(null); return undefined; }
    let live = true;
    const t = setTimeout(() => {
      api('/service-requests/estimate', { method: 'POST', body: buildBody() })
        .then((r) => { if (live) { setEstimate(r); setEstimateError(''); } })
        .catch((e) => { if (live) { setEstimate(null); setEstimateError(e.message); } });
    }, 350);
    return () => { live = false; clearTimeout(t); };
  }, [estimateKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = async () => {
    if (!f.passportId) return setError('Select the product that needs service');
    if (!f.issue.trim()) return setError('Describe the problem');
    setBusy(true);
    setError('');
    try {
      const created = await api('/service-requests', { method: 'POST', body: buildBody() });
      if (!created.payment && created.status === 'pending_payment') toast.success('Paid from wallet. Booking confirmed.');
      else if (created.payment) {
        try {
          await payWith(created.payment);
          toast.success('Payment received. Booking confirmed.');
        } catch (payErr: any) {
          toast.error(`${payErr.message}. You can pay from Track Service within 15 minutes to keep the booking.`);
        }
      } else toast.success('Service request raised successfully');
      onDone();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const toggleAddOn = (id: string) => setF((s) => ({ ...s, addOnIds: s.addOnIds.includes(id) ? s.addOnIds.filter((x) => x !== id) : [...s.addOnIds, id] }));
  const upfront = estimate?.bill?.upfront || 0;
  const left = Math.max(0, upfront - (useWallet ? estimate?.walletBalance || 0 : 0));
  const submitLabel = upfront > 0 ? (left > 0 ? `Pay ${inr(left)} & book` : 'Pay from wallet & book') : 'Book service';

  return (
    <Screen back={onClose} title="New service request" subtitle="Pick the product that needs service">
      <Panel className="gap-3">
        <Field label="Product">
          <Select
            value={f.passportId}
            onChange={set('passportId')}
            placeholder={passports?.items?.length ? 'Select product...' : 'Add a product first'}
            options={(passports?.items || []).map((p: any) => ({ value: p._id, label: `${p.brand} ${p.model || ''} · ${p.serialNumber} (${p.warrantyStatus})` }))}
          />
        </Field>

        {selectedProduct && (
          <View className="flex-row items-center gap-3 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-2.5">
            <View className="h-12 w-14 items-center justify-center overflow-hidden rounded-lg border border-[#e2e8f0] bg-white p-1">
              <Image source={resolveProductImage(selectedProduct)} contentFit="contain" style={{ width: '100%', height: '100%' }} />
            </View>
            <View className="min-w-0 flex-1">
              <Text className="truncate text-[13.5px] font-bold">{selectedProduct.brand} {selectedProduct.model}</Text>
              <Text className="truncate text-[11.5px] text-[#5d667a]">Model: {selectedProduct.model} | Serial: {selectedProduct.serialNumber}</Text>
              <View className="mt-1 flex-row items-center gap-1 self-start rounded-full bg-[#e8f7ee] px-2 py-0.5">
                <CheckCircle2 size={12} color="#137a43" />
                <Text className="text-[10.5px] font-semibold text-[#137a43]">{selectedProduct.warrantyStatus || 'Under Warranty'}</Text>
              </View>
            </View>
          </View>
        )}

        <Field label="Service type">
          <Select value={f.jobType} options={JOB_TYPES} onChange={(v) => setF((s) => ({ ...s, jobType: v, addOnIds: [] }))} title="Service type" />
        </Field>

        <Field label="When do you need it?">
          <Segmented options={SLOTS} value={f.slot} onChange={set('slot')} />
        </Field>
        {f.slot === 'scheduled' && (
          <Field label="Preferred date and time">
            <DateField mode="datetime" value={f.scheduledAt} onChange={set('scheduledAt')} min={new Date(Date.now() + 86400000)} />
          </Field>
        )}

        {addOns.length > 0 && (
          <Field label="Add-ons (optional)">
            <View className="gap-1.5">
              {addOns.map((a: any) => (
                <View key={a._id} className="flex-row items-center justify-between gap-2 rounded-xl border border-[#e2e8f0] bg-white px-3 py-2.5">
                  <View className="flex-1"><Checkbox checked={f.addOnIds.includes(a._id)} onChange={() => toggleAddOn(a._id)}>{a.name}</Checkbox></View>
                  <Text className="text-[13px] font-semibold">{inr(a.price)}</Text>
                </View>
              ))}
            </View>
          </Field>
        )}

        {!estimate?.quoteBased && (
          <Field label="Payment">
            <Toggle options={[['prepaid', 'Pay now (online)'], ['postpaid', 'Pay after service']]} value={f.paymentMode} onChange={set('paymentMode')} />
          </Field>
        )}

        <View className="gap-2 pt-1">
          <View className="flex-row items-center justify-between">
            <Text className="text-[11.5px] font-semibold uppercase tracking-wide text-neutral-600">Service Location *</Text>
            <LinkText href="/addresses" className="text-[11.5px]">Manage Addresses</LinkText>
          </View>
          <Toggle options={[['saved', `Saved Addresses (${addresses.length})`], ['gps', 'Use Current GPS']]} value={useGps ? 'gps' : 'saved'} onChange={(v) => (v === 'gps' ? locate() : setUseGps(false))} />

          {useGps ? (
            <View className="gap-2 rounded-xl border border-[#c7d9fc] bg-[#f0f6ff] p-3">
              <View className="flex-row items-start justify-between gap-2">
                <View className="flex-1 flex-row items-start gap-2">
                  <LocateFixed size={16} color={C.primary} />
                  <View className="flex-1">
                    <Text className="text-[12.5px] font-bold">Using Current Device Location</Text>
                    {gps ? (
                      <>
                        <Text className="mt-0.5 text-[12px] text-[#475467]">{gps.line}</Text>
                        <View className="mt-1.5 flex-row flex-wrap gap-2">
                          <View className="flex-row items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5"><CheckCircle2 size={12} color="#065f46" /><Text className="text-[10.5px] font-semibold text-emerald-800">GPS Pin Verified</Text></View>
                          {gps.zoneName ? <View className="rounded-full bg-blue-100 px-2 py-0.5"><Text className="text-[10.5px] font-semibold text-blue-800">Zone: {gps.zoneName}</Text></View> : null}
                        </View>
                      </>
                    ) : <Text className="mt-0.5 text-[11.5px] text-[#5d667a]">Fetching coordinates...</Text>}
                  </View>
                </View>
                <Button size="sm" variant="secondary" loading={locating} onPress={locate}>Refresh</Button>
              </View>
            </View>
          ) : addresses.length ? (
            <View className="gap-1.5">
              <Select
                value={saved?._id || ''}
                onChange={set('addressId')}
                title="Service address"
                options={addresses.map((x) => ({ value: x._id, label: `${x.label || 'Address'} — ${x.line}${x.zoneName ? ` (${x.zoneName})` : ''}` }))}
              />
              {saved && (
                <View className="rounded-xl border border-[#e2e8f0] bg-[#fafbfd] p-2.5">
                  <View className="flex-row items-center gap-1">
                    <MapPin size={14} color={C.primary} />
                    <Text className="text-[11.5px] font-semibold">{saved.label || 'Address'}{saved.isDefault ? ' • (Default)' : ''}</Text>
                  </View>
                  <Text className="mt-0.5 truncate text-[11.5px] text-[#475467]">{saved.line}, {saved.city} {saved.pincode}</Text>
                </View>
              )}
            </View>
          ) : (
            <View className="gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3">
              <Text className="text-[12px] leading-snug text-amber-900">No saved address found. You can use your current location or save a permanent address.</Text>
              <View className="flex-row gap-2">
                <Button size="sm" icon={LocateFixed} loading={locating} onPress={locate}>Use Current GPS</Button>
                <Button size="sm" variant="secondary" onPress={() => router.push({ pathname: '/addresses', params: { action: 'add-address' } })}>+ Add to Saved</Button>
              </View>
            </View>
          )}
        </View>

        <Field label="What is the problem?">
          <Input multiline value={f.issue} onChangeText={set('issue')} placeholder="Describe the problem" />
        </Field>
      </Panel>

      {f.passportId ? (
        <Panel className="gap-2">
          <View className="flex-row items-center justify-between gap-2">
            <Text className="text-[14px] font-bold">Price estimate</Text>
            {estimate && <CoverageBadge coverage={estimate.coverage} />}
          </View>
          {estimateError ? (
            <Text className="text-[12.5px] text-amber-800">
              {estimateError}
              {/product type/i.test(estimateError) ? <Text className="text-[12.5px] font-semibold text-amber-800 underline" onPress={() => router.navigate('/products')}> Set it in My Products</Text> : null}
            </Text>
          ) : null}
          {estimate && (
            <>
              <BillView bill={estimate.bill} showPayments={false} />
              {estimate.subscription && <Text className="text-[11.5px] text-[#5d667a]">{estimate.subscription.type.toUpperCase()} · PM visits used {estimate.subscription.pmVisitsUsed} of {estimate.subscription.pmVisitsTotal}</Text>}
              {estimate.quoteBased ? (
                <View className="gap-1 rounded-lg bg-[#f4f7fc] px-2.5 py-2">
                  <Text className="text-[12px] font-bold text-[#0b1324]">You pay only the visit charge now</Text>
                  <Text className="text-[11.5px] text-[#475467]">The engineer checks your product and sends a quote for the repair and parts in the app. Work starts only after you approve it{estimate.visitChargeOnApproval === 'add' ? '' : ', and the visit charge is adjusted in the repair price'}. If you don't approve, you pay only the visit charge.</Text>
                </View>
              ) : (
                <View className="rounded-lg bg-[#f4f7fc] px-2.5 py-1.5"><Text className="text-[11.5px] text-[#475467]">Fixed price for this service. Any extra parts or work the engineer finds need your approval in the app.</Text></View>
              )}
              {upfront > 0 && <Text className="text-[12.5px] font-semibold">To pay now: {inr(upfront)}{f.paymentMode === 'postpaid' && !estimate.quoteBased ? <Text className="text-[12.5px] text-[#5d667a]"> (visit charge / slot surcharge, the rest after service)</Text> : null}</Text>}
              {upfront > 0 && <WalletToggle balance={estimate.walletBalance} checked={useWallet} onChange={setUseWallet} amount={upfront} />}
            </>
          )}
        </Panel>
      ) : null}

      {f.passportId ? (
        <Panel className="gap-2">
          <Text className="text-[14px] font-bold">Coupon</Text>
          {coupon ? (
            <View className="flex-row items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2">
              <Text className="flex-1 text-[12.5px]">
                <Text className="text-[12.5px] font-bold text-emerald-800">{coupon}</Text>
                {estimate?.couponError ? <Text className="text-[12.5px] text-red-600"> · {estimate.couponError}</Text> : estimate?.bill?.couponDiscount > 0 ? <Text className="text-[12.5px] text-emerald-700"> · you save {inr(estimate.bill.couponDiscount)}</Text> : null}
              </Text>
              <Pressable onPress={() => { setCoupon(''); setCouponInput(''); }}><Text className="text-[12.5px] font-semibold text-red-600">Remove</Text></Pressable>
            </View>
          ) : (
            <View className="flex-row gap-2">
              <View className="flex-1"><Input value={couponInput} autoCapitalize="characters" onChangeText={(v) => setCouponInput(v.toUpperCase())} placeholder="Enter coupon code" /></View>
              <Button variant="secondary" disabled={!couponInput.trim()} onPress={() => setCoupon(couponInput.trim())}>Apply</Button>
            </View>
          )}
          {!coupon && (couponList?.items || []).map((c: any) => (
            <Pressable key={c._id} onPress={() => { setCoupon(c.code); setCouponInput(c.code); }} className="flex-row items-start justify-between gap-2 rounded-xl border border-dashed border-[#c7d9fc] bg-[#f6f9ff] px-3 py-2">
              <View className="min-w-0 flex-1">
                <Text className="text-[12.5px] font-bold text-[#1456d8]">{c.code}</Text>
                <Text className="text-[11.5px] text-[#4a5263]">
                  {c.title || (c.type === 'percent' ? `${c.value}% off${c.maxDiscount ? ` up to ${inr(c.maxDiscount)}` : ''}` : `${inr(c.value)} off`)}
                  {c.minOrder ? ` · on service charges of ${inr(c.minOrder)}+` : ''}{c.firstBookingOnly ? ' · first booking' : ''}
                </Text>
              </View>
              <Text className="text-[12px] font-semibold text-[#1456d8]">Apply</Text>
            </Pressable>
          ))}
        </Panel>
      ) : null}

      <ErrorNote>{error}</ErrorNote>
      <View className="flex-row gap-2">
        <Button variant="secondary" className="flex-1" onPress={onClose}>Cancel</Button>
        <Button className="flex-1" loading={busy} disabled={(!!f.passportId && !estimate) || !!estimate?.couponError} onPress={submit}>{submitLabel}</Button>
      </View>
    </Screen>
  );
}

export default function ServiceRequests() {
  const params = useLocalSearchParams<{ new?: string; passportId?: string }>();
  const { data, reload, loading } = useApi('/service-requests?limit=100');
  const [open, setOpen] = useState(!!(params.new || params.passportId));

  // opened again from the + button / Book Service while this screen is already mounted
  useEffect(() => { if (params.new || params.passportId) setOpen(true); }, [params.new, params.passportId]);

  const close = () => {
    router.setParams({ new: undefined, passportId: undefined });
    setOpen(false);
  };

  if (open) {
    return (
      <Page>
        <NewRequestForm
          key={params.passportId || 'new'}
          initialPassport={params.passportId}
          onClose={close}
          onDone={() => { close(); reload(); router.navigate('/tracking'); }}
        />
      </Page>
    );
  }

  return (
    <Page onRefresh={reload} refreshing={loading && !!data}>
      <Screen back="/" title="Service requests" action={<Button size="sm" icon={Plus} onPress={() => setOpen(true)}>New</Button>}>
        <Text className="text-[13.5px] text-neutral-500">
          Prefer to describe it in your own words?{' '}
          <Text className="text-[13.5px] text-[#1456d8] underline" onPress={() => router.push('/complaints')}>Use the AI complaint assistant</Text>.
        </Text>
        {!loading && !data?.items?.length && <Empty>No service requests yet.</Empty>}
        <View className="gap-2">
          {(data?.items || []).map((r: any) => (
            <RowLink
              key={r._id}
              href={{ pathname: '/tracking', params: { focus: r._id } }}
              title={`${r.srNumber} · ${[r.brand, r.model].filter(Boolean).join(' ')}`}
              meta={`${fmtDate(r.createdAt)} · ${r.city || ''}`}
              right={<StatusPill status={r.status} />}
            />
          ))}
        </View>
      </Screen>
    </Page>
  );
}
