import { useEffect, useState } from 'react';
import { Linking, TextInput, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { CalendarDays, MapPin, Navigation, Phone, Plus, ShieldCheck, Trash2, Undo2, Wrench } from 'lucide-react-native';
import BillView, { CoverageBadge } from '@aftenza/shared/components/BillView';
import { SerialInput } from '@aftenza/shared/components/ProductForm';
import { api } from '@aftenza/shared/lib/api';
import { directionsUrl, getPosition } from '@aftenza/shared/lib/geo';
import { useApi } from '@aftenza/shared/lib/useApi';
import { useToast } from '@aftenza/shared/context/ToastContext';
import { confirm } from '@aftenza/shared/lib/confirm';
import { JOB_TYPES, PAYMENT_STATUSES, fmtDateTime, labelOf } from '@aftenza/shared/lib/format';
import { cn, initials, inr } from '@aftenza/shared/lib/utils';
import { Button, C, Checkbox, ErrorNote, Field, Input, KeyValue, Note, Page, Panel, Screen, Section, Select, Skeleton, StatusPill, Text } from '@aftenza/shared/ui';
import PhotoPicker from '@/features/PhotoPicker';

const parseReadings = (text: string) =>
  Object.fromEntries(String(text || '').split('\n').map((l) => l.split(':').map((s) => s.trim())).filter(([k, v]) => k && v));
const readingsText = (obj: Record<string, string>) => Object.entries(obj || {}).map(([k, v]) => `${k}: ${v}`).join('\n');

type Line = { name: string; price: string; qty?: string };
const money = (s: string) => Number(String(s).replace(/[^0-9.]/g, '')) || 0;
const RELEASE_REASONS = ['Cannot reach on time', 'Too far from my location', 'Not my skill / product', 'Vehicle or health problem', 'Other'];

/** Editable rows of typed lines (labour, or parts not in the list). */
function LineRows({ rows, onChange, qty, namePlaceholder }: { rows: Line[]; onChange: (r: Line[]) => void; qty?: boolean; namePlaceholder: string }) {
  const edit = (i: number, k: keyof Line, val: string) => onChange(rows.map((r, j) => (j === i ? { ...r, [k]: val } : r)));
  return (
    <View className="gap-2">
      {rows.map((r, i) => (
        <View key={i} className="flex-row items-center gap-2">
          <View className="flex-1"><Input value={r.name} onChangeText={(t) => edit(i, 'name', t)} placeholder={namePlaceholder} /></View>
          {qty && <View className="w-14"><Input keyboardType="number-pad" value={r.qty} onChangeText={(t) => edit(i, 'qty', t.replace(/\D/g, ''))} placeholder="Qty" className="text-center" /></View>}
          <View className="w-24"><Input keyboardType="decimal-pad" value={r.price} onChangeText={(t) => edit(i, 'price', t.replace(/[^0-9.]/g, ''))} placeholder="₹" /></View>
          <Button size="sm" variant="ghost" icon={Trash2} onPress={() => onChange(rows.filter((_, j) => j !== i))}>{''}</Button>
        </View>
      ))}
    </View>
  );
}

/**
 * On-site steps. The engineer verifies the product (nameplate photo + serial), then quotes the work: labour lines,
 * parts from the list and parts not in the list. The server prices it; any increase goes to the customer for approval
 * (above the admin's limit, to the admin first).
 */
function OnSite({ sr, reload }: { sr: any; reload: () => void }) {
  const toast = useToast();
  const { data: subtypes } = useApi('/catalog/subtypes?limit=200');
  const { data: partList } = useApi(sr.subtypeId ? `/catalog/parts?limit=300&subtype=${sr.subtypeId}` : '/catalog/parts?limit=300');
  const [v, setV] = useState({ subtypeId: sr.subtypeId || '', jobType: sr.jobType, serialNumber: sr.verification?.serialNumber || sr.serialNumber || '', nameplate: sr.verification?.nameplatePhoto ? [sr.verification.nameplatePhoto] : [] as string[], damage: !!sr.damage, damageNote: '', damagePhotos: [] as string[] });
  const [parts, setParts] = useState<Record<string, number>>(() => Object.fromEntries((sr.parts || []).filter((p: any) => p.partId).map((p: any) => [p.partId, p.qty])));
  const [labour, setLabour] = useState<Line[]>(() => (sr.labour || []).map((l: any) => ({ name: l.name, price: String(l.price) })));
  const [custom, setCustom] = useState<Line[]>(() => (sr.parts || []).filter((p: any) => p.custom).map((p: any) => ({ name: p.name, price: String(p.price), qty: String(p.qty) })));
  const [repair, setRepair] = useState(sr.repair || sr.jobType === 'breakdown');
  const [busy, setBusy] = useState('');
  const verified = !!sr.verification?.nameplatePhoto;
  const quoteBased = !!sr.priceSnapshot?.card?.quoteBased;
  const quote = ['pending', 'admin_review'].includes(sr.quote?.status) ? sr.quote : null;

  const run = async (name: string, fn: () => Promise<any>, ok: string) => {
    setBusy(name);
    try {
      const r = await fn();
      toast.success(r?.applied === false ? (r.quote?.status === 'admin_review' ? 'Quote sent to Aftenza for approval' : 'Quote sent to the customer for approval') : ok);
      reload();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(''); }
  };
  const verify = () => run('verify', () => api(`/field/${sr._id}/verify-product`, {
    method: 'POST',
    body: { nameplatePhoto: v.nameplate[0], serialNumber: v.serialNumber, subtypeId: v.subtypeId || undefined, jobType: v.jobType, damage: v.damage, damageNote: v.damageNote, damagePhotos: v.damagePhotos },
  }), 'Product verified');
  const saveQuote = () => run('parts', () => api(`/field/${sr._id}/parts`, {
    method: 'PUT',
    body: {
      labour: labour.filter((l) => l.name.trim() || money(l.price)).map((l) => ({ name: l.name.trim(), price: money(l.price) })),
      parts: [
        ...Object.entries(parts).filter(([, q]) => q > 0).map(([partId, qty]) => ({ partId, qty })),
        ...custom.filter((p) => p.name.trim() || money(p.price)).map((p) => ({ name: p.name.trim(), price: money(p.price), qty: Number(p.qty) || 1 })),
      ],
      repair,
    },
  }), 'Quote saved');
  const collect = async () => {
    if (await confirm(`Confirm you collected ₹${sr.bill.due} in cash from the customer?`)) run('cash', () => api(`/field/${sr._id}/collect-cash`, { method: 'POST', body: { amount: sr.bill.due } }), 'Cash recorded');
  };
  const noShow = async () => {
    if (await confirm('Customer not available? Only after waiting 15 minutes and calling them. The visit charge applies.', { destructive: true })) run('noshow', () => api(`/field/${sr._id}/no-show`, { method: 'POST' }), 'Marked as customer not available');
  };

  return (
    <>
      <Section title="1 · Verify product">
        <Panel className="gap-3">
          {verified && <View className="flex-row items-center gap-1"><ShieldCheck size={16} color="#15803d" /><Text className="text-[13.5px] text-green-700">Nameplate checked</Text></View>}
          <PhotoPicker label="Nameplate photo (model & capacity sticker)" urls={v.nameplate} max={1} onChange={(u) => setV((x) => ({ ...x, nameplate: u }))} />
          <SerialInput label="Serial number on the unit" value={v.serialNumber} onChange={(t) => setV((x) => ({ ...x, serialNumber: t }))} />
          {!sr.subtypeId && sr.productTypeName ? <Note tone="bg-[#f4f7fc] text-[#475467]">Customer's product (not in the list): {sr.productTypeName}. Pick the matching type below if there is one.</Note> : null}
          <Field label="Product type (as on the nameplate)">
            <Select value={v.subtypeId} onChange={(id) => setV((x) => ({ ...x, subtypeId: id }))} placeholder="Not set" options={(subtypes?.items || []).map((s: any) => ({ value: s._id, label: `${s.category} · ${s.name}` }))} />
          </Field>
          <Field label="Service actually needed">
            <Select value={v.jobType} onChange={(j) => setV((x) => ({ ...x, jobType: j }))} options={JOB_TYPES} />
          </Field>
          {sr.coverage !== 'none' && !sr.damage && <Checkbox checked={v.damage} onChange={(d) => setV((x) => ({ ...x, damage: d }))}>Physical damage found (coverage will not apply)</Checkbox>}
          {v.damage && !sr.damage && (
            <>
              <Field label="Describe the damage"><Input multiline value={v.damageNote} onChangeText={(t) => setV((x) => ({ ...x, damageNote: t }))} /></Field>
              <PhotoPicker label="Damage photos" urls={v.damagePhotos} onChange={(u) => setV((x) => ({ ...x, damagePhotos: u }))} />
            </>
          )}
          <Button disabled={!v.nameplate.length || !!busy || !!quote} loading={busy === 'verify'} onPress={verify}>{verified ? 'Update product details' : 'Confirm product details'}</Button>
        </Panel>
      </Section>

      {verified && (
        <Section title={quoteBased ? '2 · Quote for the customer' : '2 · Parts and extra work'}>
          <Panel className="gap-2">
            {sr.jobType === 'breakdown' && !quoteBased && <Checkbox checked={repair} onChange={setRepair}>Repair confirmed (repair labour replaces the visit charge)</Checkbox>}
            <Text className="text-[13px] font-bold">Labour</Text>
            <LineRows rows={labour} onChange={setLabour} namePlaceholder="e.g. Compressor replacement labour" />
            <Button size="sm" variant="secondary" icon={Plus} className="self-start" onPress={() => setLabour((x) => [...x, { name: '', price: '' }])}>Add labour</Button>
            <Text className="pt-2 text-[13px] font-bold">Parts from the list</Text>
            {(partList?.items || []).map((p: any) => (
              <View key={p._id} className="flex-row items-center justify-between gap-2">
                <Text className="min-w-0 flex-1 text-[13.5px]" numberOfLines={2}>{p.name} <Text className="text-[13.5px] text-neutral-500">· {inr(p.price)}/{p.unit}{p.coveredBy?.length ? ` · covered by ${p.coveredBy.join(', ').toUpperCase()}` : ''}</Text></Text>
                <TextInput
                  keyboardType="number-pad" value={parts[p._id] ? String(parts[p._id]) : ''} placeholder="0" placeholderTextColor="#94a3b8"
                  onChangeText={(t) => setParts((x) => ({ ...x, [p._id]: Number(t.replace(/\D/g, '')) || 0 }))}
                  className="h-9 w-16 rounded-lg border border-[#d8e0ed] bg-white text-center text-[14px] text-[#0b1324]"
                  style={{ fontFamily: 'PlusJakartaSans_600SemiBold' }}
                />
              </View>
            ))}
            {!partList?.items?.length && <Text className="text-[13.5px] text-neutral-500">No parts in the list for this product.</Text>}
            <Text className="pt-2 text-[13px] font-bold">Parts not in the list</Text>
            <LineRows rows={custom} onChange={setCustom} qty namePlaceholder="Part name" />
            <Button size="sm" variant="secondary" icon={Plus} className="self-start" onPress={() => setCustom((x) => [...x, { name: '', price: '', qty: '1' }])}>Add part</Button>
            <Button className="mt-2" disabled={!!busy || !!quote} loading={busy === 'parts'} onPress={saveQuote}>Send quote to customer</Button>
            <Text className="text-[11.5px] text-neutral-500">Prices before GST. The customer approves the quote in their app; start the work only after approval. Quotes are recorded — never agree a price outside the app.</Text>
          </Panel>
        </Section>
      )}

      {quote && (
        <Panel className="gap-1 border-amber-200 bg-amber-50">
          <Text className="text-[13.5px] font-semibold text-amber-900">{quote.status === 'admin_review' ? 'Waiting for Aftenza approval' : 'Waiting for customer approval'}: {inr(quote.oldTotal)} → {inr(quote.newTotal)}</Text>
          <Text className="text-[11.5px] text-amber-900">{quote.reason}. Do not start the work until it is approved.{quote.expiresAt ? ` Expires ${fmtDateTime(quote.expiresAt)}.` : ' The quote is above the approval limit, so Aftenza checks it first.'}</Text>
          <Button size="sm" variant="secondary" className="self-start" onPress={reload}>Refresh</Button>
        </Panel>
      )}
      {sr.quote?.status === 'admin_rejected' && <Note tone="bg-red-50 text-red-800">Quote not approved by Aftenza{sr.quote.adminNote ? `: ${sr.quote.adminNote}` : ''}. Change it and send again.</Note>}
      {sr.quote?.status === 'expired' && <Panel><Text className="text-[13.5px] text-neutral-700">Quote expired. Do only the work already agreed and offer a follow-up visit.</Text></Panel>}

      {sr.bill && (
        <Section title="3 · Bill">
          <Panel className="gap-3">
            <BillView bill={sr.bill} />
            {sr.bill.due > 0 && !quote && (
              <>
                <Text className="text-[11.5px] text-neutral-500">The customer can pay {inr(sr.bill.due)} online in their app, or hand you cash.</Text>
                <Button variant="secondary" disabled={!!busy} loading={busy === 'cash'} onPress={collect}>Collected {inr(sr.bill.due)} in cash</Button>
              </>
            )}
            {sr.bill.due <= 0 && <Text className="text-[13.5px] font-semibold text-green-700">Fully paid</Text>}
          </Panel>
        </Section>
      )}
      {!verified && <Button variant="ghost" textClassName="text-red-700" disabled={!!busy} onPress={noShow}>Customer not available</Button>}
    </>
  );
}

export default function JobDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const { data: sr, loading, error, reload } = useApi(`/service-requests/${id}`);
  const [form, setForm] = useState<any>(null);
  const [otp, setOtp] = useState('');
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState('');
  const [releasing, setReleasing] = useState(false);
  const [releaseReason, setReleaseReason] = useState('');

  useEffect(() => {
    if (sr) {
      const r = sr.report || {};
      setForm({ serialNumber: r.serialNumber || sr.serialNumber || '', crmRef: r.crmRef || '', workDone: r.workDone || '', remarks: r.remarks || '', readings: readingsText(r.readings), beforePhotos: r.beforePhotos || [], afterPhotos: r.afterPhotos || [], productWorking: r.productWorking });
    }
  }, [sr]);

  const run = async (name: string, fn: () => Promise<any>, ok?: string) => {
    setBusy(name);
    setProblem('');
    try { await fn(); if (ok) toast.success(ok); reload(); } catch (e: any) { setProblem(e.message); toast.error(e.message); } finally { setBusy(''); }
  };

  const checkIn = () => run('checkin', async () => api(`/field/${id}/check-in`, { method: 'POST', body: await getPosition() }), 'Checked in at site');
  const saveReport = () => api(`/field/${id}/report`, { method: 'PATCH', body: { ...form, readings: parseReadings(form.readings) } });
  const save = () => run('save', saveReport, 'Progress saved');
  const sendOtp = () => run('otp', async () => { await saveReport(); await api(`/field/${id}/otp`, { method: 'POST' }); }, 'OTP sent to customer');
  const verifyOtp = () => run('verify', () => api(`/field/${id}/otp/verify`, { method: 'POST', body: { otp } }), 'Customer confirmed');
  const submit = () => run('submit', async () => { await saveReport(); await api(`/field/${id}/submit`, { method: 'POST' }); }, 'eFSR submitted for review');
  const giveBack = async () => {
    if (await confirm('Give this job back? It goes to another engineer. Giving jobs back often is reported to the admin.', { ok: 'Give back', destructive: true })) {
      run('release', () => api(`/field/${id}/release`, { method: 'POST', body: { reason: releaseReason } }), 'Job given back');
    }
  };
  const collectFailed = async () => {
    if (await confirm(`Confirm you collected ₹${sr.bill.due} in cash?`)) run('cash', () => api(`/field/${id}/collect-cash`, { method: 'POST', body: { amount: sr.bill.due } }), 'Cash recorded');
  };

  if (loading && !sr) return <Page><Skeleton className="h-10 w-40 rounded-xl" /><Skeleton className="h-48" /></Page>;
  if (error) return <Page><ErrorNote>{error}</ErrorNote></Page>;
  if (!sr) return null;
  const set = (k: string) => (t: string) => setForm((f: any) => ({ ...f, [k]: t }));
  const rejected = sr.report?.review?.status === 'rejected';

  return (
    <Page onRefresh={reload}>
      <Screen back="/jobs" title={`SR #${String(sr.srNumber).replace(/^SR-/, '')}`} subtitle={`Created ${fmtDateTime(sr.createdAt)}`} action={<StatusPill status={sr.status} />}>
        {rejected && sr.status === 'in_progress' && <ErrorNote>Sent back by reviewer: {sr.report.review.note || 'please redo the evidence'}</ErrorNote>}

        <View className="overflow-hidden rounded-[18px] border border-[#e6ebf3] bg-white">
          <View className="flex-row gap-3 p-3.5">
            <View className={cn('h-11 w-11 items-center justify-center rounded-xl', sr.slot === 'urgent' ? 'bg-red-50' : 'bg-[#e9f0fe]')}><Wrench size={20} color={sr.slot === 'urgent' ? '#dc2626' : C.primary} /></View>
            <View className="min-w-0 flex-1">
              <Text className="truncate text-[15px] font-bold">{[sr.brand, sr.model].filter(Boolean).join(' ') || 'Equipment'}</Text>
              <Text className="text-[12.5px] text-[#4a5263]">{[sr.subtypeName, labelOf(JOB_TYPES, sr.jobType)].filter(Boolean).join(' · ')}</Text>
              <View className="mt-1.5 flex-row flex-wrap items-center gap-1.5">
                <CoverageBadge coverage={sr.coverage} />
                {sr.slot === 'urgent'
                  ? <View className="rounded-full bg-red-50 px-2 py-0.5"><Text className="text-[11px] font-semibold text-red-700">Urgent · within 3 hours</Text></View>
                  : sr.scheduledAt ? <View className="flex-row items-center gap-1 rounded-full bg-[#f1f4f9] px-2 py-0.5"><CalendarDays size={12} color="#4a5263" /><Text className="text-[11px] font-semibold text-[#4a5263]">{fmtDateTime(sr.scheduledAt)}</Text></View> : null}
              </View>
            </View>
          </View>
          {sr.issue ? <View className="mx-3.5 mb-3 rounded-xl bg-[#f7f9fd] px-3 py-2"><Text className="text-[12.5px] text-[#4a5263]"><Text className="text-[12.5px] font-semibold">Issue: </Text>{sr.issue}</Text></View> : null}
          <View className="border-t border-[#eef1f6] px-3.5 py-3">
            <View className="flex-row items-center gap-2.5">
              <View className="h-9 w-9 items-center justify-center rounded-full bg-[#1d2848]"><Text className="text-[12px] font-bold text-white">{initials(sr.customerName || 'C')}</Text></View>
              <View className="min-w-0 flex-1">
                <Text className="truncate text-[13.5px] font-semibold">{sr.customerName || 'Customer'}</Text>
                <Text className="text-[11.5px] text-[#5d667a]" numberOfLines={2}>{[sr.address, sr.city].filter(Boolean).join(', ') || 'Address not provided'}{sr.zoneName ? ` · ${sr.zoneName}` : ''}</Text>
              </View>
            </View>
            <View className="mt-2.5 flex-row gap-2">
              <Button variant="secondary" className="flex-1" icon={Phone} disabled={!sr.customerPhone} onPress={() => Linking.openURL(`tel:${sr.customerPhone}`)}>{sr.customerPhone ? 'Call' : 'No phone'}</Button>
              <Button variant="secondary" className="flex-1" icon={sr.location?.lat != null ? Navigation : MapPin} disabled={sr.location?.lat == null} onPress={() => Linking.openURL(directionsUrl(sr.location.lat, sr.location.lng))}>{sr.location?.lat != null ? 'Navigate' : 'No map pin'}</Button>
            </View>
          </View>
          <View className="border-t border-[#eef1f6] px-3.5 py-1">
            <KeyValue label="Payment">{`${sr.paymentMode === 'prepaid' ? 'Prepaid online' : 'Pay after service'}${sr.bill ? ` · ${labelOf(PAYMENT_STATUSES, sr.paymentStatus)}` : ''}`}</KeyValue>
            <KeyValue label="Priority" last>{sr.priority}</KeyValue>
          </View>
        </View>

        {(sr.status === 'assigned' || (sr.status === 'in_progress' && !sr.report?.checkIn?.at)) && (
          <Button className="h-12" icon={MapPin} loading={busy === 'checkin'} onPress={checkIn}>{busy === 'checkin' ? 'Getting location...' : 'Check in at site (GPS)'}</Button>
        )}
        {sr.status === 'assigned' && (releasing ? (
          <Panel className="gap-2">
            <Field label="Why are you giving this job back?">
              <Select value={releaseReason} onChange={setReleaseReason} placeholder="Choose a reason" options={RELEASE_REASONS} />
            </Field>
            <View className="flex-row gap-2">
              <Button variant="secondary" className="flex-1" onPress={() => setReleasing(false)}>Keep the job</Button>
              <Button variant="danger" className="flex-1" disabled={!releaseReason || !!busy} loading={busy === 'release'} onPress={giveBack}>Give back</Button>
            </View>
          </Panel>
        ) : (
          <Button variant="ghost" icon={Undo2} textClassName="text-red-700" onPress={() => setReleasing(true)}>Can't attend? Give the job back</Button>
        ))}

        {sr.status === 'in_progress' && form && (
          <>
            {sr.report?.checkIn?.at && (
              <View className="flex-row items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2">
                <ShieldCheck size={16} color="#047857" />
                <Text className="text-[12.5px] font-semibold text-emerald-700">Checked in at site{sr.report.checkIn.distanceKm != null ? ` · ${sr.report.checkIn.distanceKm} km from the pin` : ''}</Text>
              </View>
            )}
            {sr.report?.checkIn?.at && <OnSite key={`${sr.updatedAt}`} sr={sr} reload={reload} />}
            <Section title="Service report">
              <Panel className="gap-3">
                <SerialInput label="Equipment serial number" value={form.serialNumber} onChange={set('serialNumber')} />
                <Field label="CRM / SR reference"><Input value={form.crmRef} onChangeText={set('crmRef')} /></Field>
                <Field label="Work performed"><Input multiline value={form.workDone} onChangeText={set('workDone')} /></Field>
                <Field label="Readings (one per line, e.g. DC bus: 540V)"><Input multiline value={form.readings} onChangeText={set('readings')} /></Field>
                <Field label="Remarks"><Input value={form.remarks} onChangeText={set('remarks')} /></Field>
                {sr.jobType === 'inspection' && <Checkbox checked={form.productWorking !== false} onChange={(c) => setForm((f: any) => ({ ...f, productWorking: c }))}>Product is working (customer can then buy AMC / CMC)</Checkbox>}
                <PhotoPicker label="Before photos" urls={form.beforePhotos} onChange={(u) => setForm((f: any) => ({ ...f, beforePhotos: u }))} />
                <PhotoPicker label="After photos" urls={form.afterPhotos} onChange={(u) => setForm((f: any) => ({ ...f, afterPhotos: u }))} />
                <Button variant="secondary" disabled={!!busy} loading={busy === 'save'} onPress={save}>Save progress</Button>
              </Panel>
            </Section>

            <Section title="Customer confirmation">
              <Panel className="gap-3">
                <Text className="text-[12.5px] text-[#5d667a]">Ask the customer for the OTP shown in their app to confirm the service is complete.</Text>
                <Button variant="secondary" disabled={!!busy} loading={busy === 'otp'} onPress={sendOtp}>Send OTP to customer</Button>
                {sr.otp?.verified ? (
                  <View className="flex-row items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-2"><ShieldCheck size={16} color="#047857" /><Text className="text-[12.5px] font-semibold text-emerald-700">Customer confirmed</Text></View>
                ) : (
                  <View className="flex-row gap-2">
                    <View className="flex-1">
                      <Input keyboardType="number-pad" maxLength={6} placeholder="Enter OTP" value={otp} onChangeText={(t) => setOtp(t.replace(/[^0-9]/g, ''))} className="text-center text-[16px] tracking-[6px]" />
                    </View>
                    <Button className="w-28" disabled={otp.length < 4 || !!busy} loading={busy === 'verify'} onPress={verifyOtp}>Verify</Button>
                  </View>
                )}
              </Panel>
            </Section>

            <ErrorNote>{problem}</ErrorNote>
            <Button className="h-12" disabled={!!busy} loading={busy === 'submit'} onPress={submit}>Submit eFSR for review</Button>
          </>
        )}

        {sr.status === 'failed' && sr.bill?.due > 0 && (
          <Panel className="gap-3">
            <Text className="text-[13px] font-semibold">Visit ended: <Text className="text-[13px] text-[#4a5263]">{sr.failReason}</Text></Text>
            <BillView bill={sr.bill} />
            <Button disabled={!!busy} loading={busy === 'cash'} onPress={collectFailed}>Collected {inr(sr.bill.due)} in cash</Button>
          </Panel>
        )}
        {sr.status === 'under_review' && <Note>Report submitted. Waiting for review — you will be notified once it is approved.</Note>}
        {['approved', 'closed'].includes(sr.status) && <Note tone="bg-emerald-50 text-emerald-900">Call approved. {sr.reviewNote ? `${sr.reviewNote}. ` : ''}Payout details are under Earnings.</Note>}
      </Screen>
    </Page>
  );
}
