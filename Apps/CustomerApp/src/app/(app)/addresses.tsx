import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { AlertCircle, Building2, Check, CheckCircle2, Edit2, Factory, Home as HomeIcon, MapPin, Plus, Trash2 } from 'lucide-react-native';
import MapPicker from '@aftenza/shared/components/MapPicker';
import { api } from '@aftenza/shared/lib/api';
import { useApi } from '@aftenza/shared/lib/useApi';
import { useToast } from '@aftenza/shared/context/ToastContext';
import { cn } from '@aftenza/shared/lib/utils';
import { Button, C, Checkbox, ErrorNote, Field, Input, Note, Page, Screen, Sheet, Skeleton, Text, type IconType } from '@aftenza/shared/ui';

type Addr = { label: string; line: string; landmark: string; city: string; state: string; pincode: string; lat: number | null; lng: number | null; isDefault: boolean };
const EMPTY_ADDR: Addr = { label: 'Home', line: '', landmark: '', city: '', state: '', pincode: '', lat: null, lng: null, isDefault: false };

const ADDRESS_TAGS: { id: string; label: string; icon: IconType }[] = [
  { id: 'Home', label: 'Home', icon: HomeIcon },
  { id: 'Office', label: 'Office', icon: Building2 },
  { id: 'Site', label: 'Site / Plant', icon: Factory },
  { id: 'Other', label: 'Other', icon: MapPin },
];
const PRESET = ['Home', 'Office', 'Site'];
const tagIcon = (label: string) => ADDRESS_TAGS.find((t) => t.id === label)?.icon || MapPin;

export default function Addresses() {
  const toast = useToast();
  const { action } = useLocalSearchParams<{ action?: string }>();
  const { data: me, reload, loading } = useApi('/customers/me');
  const [mode, setMode] = useState<null | 'add' | 'edit'>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Addr>(EMPTY_ADDR);
  const [pinVerified, setPinVerified] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const addresses: any[] = me?.addresses || [];
  const maxReached = addresses.length >= 3;
  const set = (k: keyof Addr) => (v: any) => setForm((s) => ({ ...s, [k]: v }));

  const startAdd = () => {
    if (maxReached) return toast.error('You can save up to 3 addresses. Please edit or delete an existing address.');
    setForm({ ...EMPTY_ADDR, isDefault: addresses.length === 0 });
    setPinVerified(false);
    setError('');
    setEditingId(null);
    setMode('add');
  };

  useEffect(() => {
    if (action === 'add-address' && me && !maxReached) startAdd();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [action, !!me]);

  const startEdit = (a: any) => {
    setForm({ label: a.label || 'Home', line: a.line || '', landmark: a.landmark || '', city: a.city || '', state: a.state || '', pincode: a.pincode || '', lat: a.lat, lng: a.lng, isDefault: !!a.isDefault });
    setPinVerified(a.lat != null && a.lng != null);
    setError('');
    setEditingId(a._id);
    setMode('edit');
  };

  const onMapPick = (p: { lat: number; lng: number; line: string; city: string; state: string; pincode: string }) => {
    setPinVerified(true);
    setError('');
    setForm((prev) => ({ ...prev, lat: p.lat, lng: p.lng, line: p.line || prev.line, city: p.city || prev.city, state: p.state || prev.state, pincode: p.pincode || prev.pincode }));
  };

  const save = async () => {
    if (!pinVerified || form.lat == null || form.lng == null) return setError('Please drop a pin on the map or use your current location. Only verified map coordinates can be saved.');
    if (!form.line.trim() || !form.city.trim()) return setError('Address line and City are required.');
    setSaving(true);
    setError('');
    try {
      if (mode === 'edit' && editingId) {
        await api(`/customers/me/addresses/${editingId}`, { method: 'PATCH', body: form });
        toast.success('Address updated successfully');
      } else {
        await api('/customers/me/addresses', { method: 'POST', body: form });
        toast.success('Address saved successfully');
      }
      setMode(null);
      setForm(EMPTY_ADDR);
      reload();
    } catch (e: any) {
      setError(e.message || 'Failed to save address');
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!deleteId) return;
    setDeleting(true);
    try {
      await api(`/customers/me/addresses/${deleteId}`, { method: 'DELETE' });
      toast.success('Address deleted');
      setDeleteId(null);
      reload();
    } catch (e: any) { toast.error(e.message || 'Failed to delete address'); } finally { setDeleting(false); }
  };

  const makeDefault = async (id: string) => {
    try { await api(`/customers/me/addresses/${id}`, { method: 'PATCH', body: { isDefault: true } }); toast.success('Default address updated'); reload(); }
    catch (e: any) { toast.error(e.message || 'Failed to update default address'); }
  };

  if (loading && !me) return <Page><Skeleton className="h-10" /><Skeleton className="h-44" /><Skeleton className="h-32" /></Page>;

  if (mode) {
    return (
      <Page>
        <Screen back={() => { setMode(null); setForm(EMPTY_ADDR); }} title={mode === 'edit' ? 'Edit Address' : 'Add New Address'} subtitle="Drop a pin on the map or use your location">
          <View className="gap-2.5 rounded-2xl border border-[#e2e8f0] bg-white p-3.5">
            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center gap-1.5"><MapPin size={16} color={C.primary} /><Text className="text-[12px] font-bold uppercase tracking-wider">1. Pinpoint Location *</Text></View>
              {pinVerified
                ? <View className="flex-row items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5"><CheckCircle2 size={12} color="#047857" /><Text className="text-[11px] font-semibold text-emerald-700">Pin Verified</Text></View>
                : <View className="rounded-full bg-amber-50 px-2 py-0.5"><Text className="text-[11px] font-medium text-amber-700">Select pin on map</Text></View>}
            </View>
            <MapPicker value={form.lat != null && form.lng != null ? { lat: form.lat, lng: form.lng } : null} onPick={onMapPick} height={240} />
          </View>

          <View className="gap-3.5 rounded-2xl border border-[#e2e8f0] bg-white p-4">
            <Text className="text-[12px] font-bold uppercase tracking-wider">2. Address Details</Text>
            <Field label="Save As">
              <View className="flex-row gap-1.5">
                {ADDRESS_TAGS.map((tag) => {
                  const active = form.label === tag.id || (tag.id === 'Other' && !PRESET.includes(form.label));
                  return (
                    <Pressable key={tag.id} onPress={() => set('label')(tag.id)} className={cn('flex-1 items-center gap-1 rounded-xl border px-1 py-2', active ? 'border-[#1456d8] bg-[#eff5ff]' : 'border-[#e2e8f0] bg-white')}>
                      <tag.icon size={16} color={active ? C.primary : C.muted} />
                      <Text className={cn('text-[11.5px] font-semibold', active ? 'text-[#1456d8]' : 'text-[#5d667a]')} numberOfLines={1}>{tag.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </Field>
            {!PRESET.includes(form.label) && (
              <Field label="Custom Label"><Input value={form.label === 'Other' ? '' : form.label} placeholder="e.g. Workshop, Warehouse 2" maxLength={30} onChangeText={(v) => set('label')(v || 'Other')} /></Field>
            )}
            <Field label="Complete Street Address / Building / Flat *"><Input value={form.line} onChangeText={set('line')} placeholder="Building no., street name, industrial area" /></Field>
            <Field label="Nearby Landmark (Optional)"><Input value={form.landmark} onChangeText={set('landmark')} placeholder="e.g. Opposite Metro Station" /></Field>
            <View className="flex-row gap-2.5">
              <View className="flex-1"><Field label="City *"><Input value={form.city} onChangeText={set('city')} placeholder="e.g. Indore" /></Field></View>
              <View className="flex-1"><Field label="Pincode"><Input value={form.pincode} onChangeText={set('pincode')} placeholder="e.g. 452010" keyboardType="number-pad" maxLength={6} /></Field></View>
            </View>
            <Checkbox checked={form.isDefault} onChange={set('isDefault')}>Set as default service address</Checkbox>
          </View>

          <ErrorNote>{error}</ErrorNote>
          <View className="flex-row gap-2.5">
            <Button variant="secondary" className="flex-1" onPress={() => { setMode(null); setForm(EMPTY_ADDR); }}>Cancel</Button>
            <Button className="flex-1" loading={saving} disabled={!pinVerified} onPress={save}>{mode === 'edit' ? 'Update Address' : 'Save Address'}</Button>
          </View>
        </Screen>
      </Page>
    );
  }

  return (
    <Page onRefresh={reload}>
      <Screen
        back="/profile"
        title="Saved Addresses"
        subtitle="Manage up to 3 verified service locations"
        action={
          <View className="flex-row items-center gap-2">
            <View className={cn('rounded-full px-2.5 py-0.5', maxReached ? 'bg-amber-100' : 'bg-[#eef2f8]')}><Text className={cn('text-[11px] font-semibold', maxReached ? 'text-amber-800' : 'text-[#5d667a]')}>{addresses.length} / 3</Text></View>
            <Button size="sm" icon={Plus} disabled={maxReached} onPress={startAdd}>Add</Button>
          </View>
        }
      >
        {maxReached && (
          <View className="flex-row items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2">
            <AlertCircle size={16} color="#d97706" />
            <Text className="flex-1 text-[11.5px] font-medium text-amber-800">Maximum 3 service addresses reached. Edit or remove an existing address to change your location.</Text>
          </View>
        )}

        {addresses.length === 0 ? (
          <View className="items-center rounded-2xl border border-dashed border-[#d3dcee] bg-white p-8">
            <MapPin size={40} color={C.icon} />
            <Text className="mt-2 text-[15px] font-bold">No Saved Addresses</Text>
            <Text className="mt-1 max-w-xs text-center text-[12px] text-[#5d667a]">Save up to 3 verified map addresses (Home, Office, Site) for instant field service booking.</Text>
            <Button size="sm" icon={Plus} className="mt-4" onPress={startAdd}>Add First Address</Button>
          </View>
        ) : (
          <View className="gap-3">
            {addresses.map((a) => {
              const TagIcon = tagIcon(a.label);
              return (
                <View key={a._id} className="gap-2.5 rounded-2xl border border-[#e5ebf5] bg-white p-4">
                  <View className="flex-row items-center justify-between gap-2">
                    <View className="flex-1 flex-row flex-wrap items-center gap-1.5">
                      <View className="flex-row items-center gap-1 rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-2.5 py-0.5"><TagIcon size={14} color={C.primary} /><Text className="text-[12.5px] font-bold">{a.label || 'Address'}</Text></View>
                      {a.isDefault && <View className="flex-row items-center gap-0.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5"><Check size={10} color="#047857" /><Text className="text-[10.5px] font-semibold text-emerald-700">Default</Text></View>}
                      {a.zoneName ? <View className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5"><Text className="text-[10.5px] font-semibold text-blue-700">{a.zoneName}</Text></View> : null}
                    </View>
                    <View className="flex-row gap-1">
                      <Pressable onPress={() => startEdit(a)} accessibilityLabel="Edit address" className="h-8 w-8 items-center justify-center rounded-lg border border-[#e2e8f0]"><Edit2 size={14} color={C.muted} /></Pressable>
                      <Pressable onPress={() => setDeleteId(a._id)} accessibilityLabel="Delete address" className="h-8 w-8 items-center justify-center rounded-lg border border-red-100"><Trash2 size={14} color={C.danger} /></Pressable>
                    </View>
                  </View>
                  <View>
                    <Text className="text-[13px]">{a.line}</Text>
                    {a.landmark ? <Text className="text-[12px] text-[#5d667a]">Landmark: {a.landmark}</Text> : null}
                    <Text className="text-[12px] text-[#5d667a]">{[a.city, a.state, a.pincode].filter(Boolean).join(', ')}</Text>
                  </View>
                  {!a.isDefault && <Pressable onPress={() => makeDefault(a._id)}><Text className="text-[12px] font-semibold text-[#1456d8]">Set as default</Text></Pressable>}
                </View>
              );
            })}
          </View>
        )}
        <Note tone="bg-[#f4f7fc] text-[#475467]">Engineers navigate to the pinned location, so keep the pin on the exact building.</Note>
      </Screen>

      <Sheet open={!!deleteId} onClose={() => !deleting && setDeleteId(null)} title="Delete this address?">
        <Text className="text-[13px] text-[#5d667a]">Requests already booked at this address are not affected.</Text>
        <View className="flex-row gap-2 pt-1">
          <Button variant="secondary" className="flex-1" onPress={() => setDeleteId(null)}>Cancel</Button>
          <Button variant="danger" className="flex-1" icon={Trash2} loading={deleting} onPress={remove}>Delete</Button>
        </View>
      </Sheet>
    </Page>
  );
}
