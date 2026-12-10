import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { FileText, Shield, Trash2, UserPlus, Users, Wrench } from 'lucide-react-native';
import { ProductFacts, ProductHero, ServiceTimeline } from '@aftenza/shared/components/ProductRecord';
import { api } from '@aftenza/shared/lib/api';
import { useApi } from '@aftenza/shared/lib/useApi';
import { useToast } from '@aftenza/shared/context/ToastContext';
import { fmtDate } from '@aftenza/shared/lib/format';
import { confirm } from '@aftenza/shared/lib/confirm';
import { Button, C, ErrorNote, Input, Note, Page, Panel, Screen, Section, Skeleton, Text } from '@aftenza/shared/ui';
import { PlansPanel } from '@/features/PlansPanel';

const MAX_SHARED = 5;

/** Owner only: numbers that may also view this product and book service on it. */
function SharedAccess({ p, onChange }: { p: any; onChange: () => void }) {
  const toast = useToast();
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const list: any[] = p.authorizedUsers || [];

  const add = async () => {
    if (!/^\d{10}$/.test(phone)) return setError('Enter a valid 10-digit mobile number');
    setBusy(true); setError('');
    try {
      await api(`/products/passports/${p._id}/access`, { method: 'POST', body: { phone, name } });
      toast.success('Number added');
      setPhone(''); setName('');
      onChange();
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };
  const remove = async (u: any) => {
    if (!(await confirm(`Remove ${u.name || u.phone}? They will no longer see this product or book service for it.`, { ok: 'Remove', destructive: true }))) return;
    try { await api(`/products/passports/${p._id}/access/${u.phone}`, { method: 'DELETE' }); toast.success('Number removed'); onChange(); } catch (e: any) { toast.error(e.message); }
  };

  return (
    <Section title="Who can book service" action={<Text className="text-[12px] font-semibold text-[#5d667a]">{list.length}/{MAX_SHARED}</Text>}>
      <Panel className="gap-3">
        <Text className="text-[12px] text-[#5d667a]">Family or staff on these numbers can scan the QR sticker, see this product and book service. Only you can add or remove numbers.</Text>
        {list.length > 0 && (
          <View className="rounded-xl border border-[#eef1f6]">
            {list.map((u, i) => (
              <View key={u.phone} className={`flex-row items-center gap-3 px-3 py-2.5 ${i ? 'border-t border-[#eef1f6]' : ''}`}>
                <View className="h-9 w-9 items-center justify-center rounded-xl bg-[#eef4ff]"><Users size={16} color={C.primary} /></View>
                <View className="min-w-0 flex-1">
                  <Text className="truncate text-[13.5px] font-bold">{u.name || u.phone}</Text>
                  <Text className="truncate text-[11.5px] text-[#5d667a]">{u.name ? `${u.phone} · ` : ''}added {fmtDate(u.addedAt)}</Text>
                </View>
                <Pressable onPress={() => remove(u)} accessibilityLabel="Remove" className="h-9 w-9 items-center justify-center rounded-xl active:bg-red-50"><Trash2 size={16} color={C.danger} /></Pressable>
              </View>
            ))}
          </View>
        )}
        {list.length < MAX_SHARED ? (
          <View className="gap-2">
            <View className="flex-row gap-2">
              <View className="flex-1"><Input keyboardType="number-pad" maxLength={10} placeholder="Mobile number" value={phone} onChangeText={(v) => setPhone(v.replace(/\D/g, '').slice(0, 10))} /></View>
              <View className="flex-1"><Input placeholder="Name (optional)" value={name} onChangeText={setName} /></View>
            </View>
            <ErrorNote>{error}</ErrorNote>
            <Button variant="secondary" icon={UserPlus} loading={busy} onPress={add}>Add number</Button>
          </View>
        ) : (
          <Note>You have added the maximum of {MAX_SHARED} numbers. Remove one to add another.</Note>
        )}
      </Panel>
    </Section>
  );
}

export default function ProductDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const { data: p, loading, error, reload } = useApi(`/products/passports/${id}`);
  const [plansOpen, setPlansOpen] = useState(false);
  const owner = p?.access === 'owner';

  const leave = async () => {
    if (!(await confirm('Remove this product from your list? The owner can add you again.', { ok: 'Remove', destructive: true }))) return;
    try { await api(`/products/passports/${p._id}/access/me`, { method: 'DELETE' }); toast.success('Removed'); router.replace('/products'); } catch (e: any) { toast.error(e.message); }
  };

  return (
    <Page onRefresh={reload}>
      <Screen back="/products" title="Product details">
        {loading && !p && [1, 2, 3].map((n) => <Skeleton key={n} className="h-28" />)}
        <ErrorNote>{error}</ErrorNote>
        {p && (
          <>
            {!owner && (
              <Panel className="flex-row items-center gap-3 border-[#bcd2fa] bg-[#f4f8ff] p-3">
                <Users size={20} color={C.primary} />
                <Text className="min-w-0 flex-1 text-[12.5px] text-[#344054]"><Text className="text-[12.5px] font-bold text-[#344054]">Shared with you by {p.ownerName}.</Text> You can book service for it.</Text>
                <Pressable onPress={leave}><Text className="text-[12px] font-semibold text-red-600">Remove</Text></Pressable>
              </Panel>
            )}
            <ProductHero p={p} />
            {p.warrantyVerification === 'pending' && <Note>Warranty verification pending — our team is checking the invoice</Note>}
            {p.blocked && <Note tone="bg-red-50 text-red-700">This product is blocked. Please contact support.</Note>}

            <View className="flex-row gap-2">
              <Button className="flex-1" icon={Wrench} onPress={() => router.navigate({ pathname: '/service-requests', params: { new: 'true', passportId: p._id } })}>Book service</Button>
              {owner && p.subtypeId
                ? <Button className="flex-1" variant="secondary" icon={Shield} onPress={() => setPlansOpen((v) => !v)}>AMC / CMC</Button>
                : p.invoiceUrl ? <Button className="flex-1" variant="secondary" icon={FileText} onPress={() => Linking.openURL(p.invoiceUrl)}>Invoice</Button> : <View className="flex-1" />}
            </View>
            {plansOpen && <Panel className="pt-1"><PlansPanel p={p} /></Panel>}

            <ProductFacts p={p} />
            {owner && <SharedAccess p={p} onChange={reload} />}
            <ServiceTimeline history={p.history} />
          </>
        )}
      </Screen>
    </Page>
  );
}
