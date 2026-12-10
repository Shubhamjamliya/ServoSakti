import { useEffect, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowRight, CalendarDays, CheckCircle2, ChevronRight, ClipboardList, Package, Wrench } from 'lucide-react-native';
import { useApi } from '@aftenza/shared/lib/useApi';
import { useBranding } from '@aftenza/shared/lib/useBranding';
import { useAuth } from '@aftenza/shared/context/AuthContext';
import { fmtDate } from '@aftenza/shared/lib/format';
import { cn, inr } from '@aftenza/shared/lib/utils';
import { resolveProductImage } from '@aftenza/shared/lib/productImages';
import { C, CardLink, Empty, Page, Skeleton, Text, type IconType } from '@aftenza/shared/ui';
import { resolveHome } from '@/features/homeDefaults';
import { customerAction, isActive } from '@/features/srStatus';
import { EngineerRow, SrPill, StepBar } from '@/features/SrParts';

const MARK = require('@aftenza/shared/assets/images/aftenza-mark.png');

const WARRANTY_PILL: Record<string, [string, string, string]> = {
  'In Warranty': ['Under Warranty', 'bg-[#e8f7ee] text-[#137a43]', '#1f9d55'],
  'Expiring Soon': ['Expiring Soon', 'bg-amber-50 text-amber-700', '#f59e0b'],
  Expired: ['Warranty Expired', 'bg-red-50 text-red-700', '#ef4444'],
  Unknown: ['Warranty Unknown', 'bg-slate-100 text-slate-600', '#94a3b8'],
};

const matches = (q: string, ...fields: any[]) => !q || fields.some((f) => String(f || '').toLowerCase().includes(q));

function Hero({ banners }: { banners: { image: string }[] }) {
  const [i, setI] = useState(0);
  const { width } = useWindowDimensions();
  useEffect(() => {
    if (banners.length < 2) return undefined;
    const t = setInterval(() => setI((n) => (n + 1) % banners.length), 5000);
    return () => clearInterval(t);
  }, [banners.length]);
  const b = banners[i % banners.length];
  const w = Math.min(width, 480) - 32;
  return (
    <View>
      <View className="overflow-hidden rounded-[22px] bg-[#eef4ff]" style={{ width: w, height: w / 2 }}>
        {b?.image ? <Image source={{ uri: b.image }} contentFit="cover" transition={250} style={{ width: '100%', height: '100%' }} /> : null}
      </View>
      {banners.length > 1 && (
        <View className="mt-2.5 flex-row justify-center gap-1.5">
          {banners.map((_, n) => (
            <Pressable key={n} onPress={() => setI(n)} hitSlop={6} accessibilityLabel={`Banner ${n + 1}`} className={cn('h-2 w-2 rounded-full', n === i ? 'bg-[#1456d8]' : 'bg-[#d3dcea]')} />
          ))}
        </View>
      )}
    </View>
  );
}

const SectionHead = ({ title, href, label = 'View All' }: { title: string; href?: Href; label?: string }) => (
  <View className="mb-3 flex-row items-center justify-between">
    <Text className="text-[19px] font-bold">{title}</Text>
    {href ? (
      <Pressable onPress={() => router.navigate(href)} className="flex-row items-center gap-0.5">
        <Text className="text-[14px] font-semibold text-[#1456d8]">{label}</Text>
        <ChevronRight size={16} color={C.primary} strokeWidth={2.4} />
      </Pressable>
    ) : null}
  </View>
);

function ProductCard({ p }: { p: any }) {
  const [label, pill, iconColor] = WARRANTY_PILL[p.warrantyStatus] || WARRANTY_PILL.Unknown;
  const bg = pill.split(' ')[0];
  const fg = pill.split(' ')[1];
  return (
    <CardLink href={`/products/${p._id}`} className="flex-row items-center gap-3.5 p-3.5">
      <View className="h-[66px] w-[86px] items-center justify-center overflow-hidden rounded-xl border border-[#edf2f9] bg-[#f8fafc] p-1">
        <Image source={resolveProductImage(p)} contentFit="contain" style={{ width: '100%', height: '100%' }} />
      </View>
      <View className="min-w-0 flex-1">
        <Text className="truncate text-[15.5px] font-bold">{p.model || p.brand || 'Product'}</Text>
        <Text className="truncate text-[12px] font-medium text-[#5d667a]">
          {[p.brand && `Brand: ${p.brand}`, p.serialNumber && `Serial: ${p.serialNumber}`].filter(Boolean).join('  |  ')}
        </Text>
        <View className={cn('mt-1.5 flex-row items-center gap-1 self-start rounded-md px-2 py-0.5', bg)}>
          <CheckCircle2 size={14} color="#fff" fill={iconColor} />
          <Text className={cn('text-[11.5px] font-semibold', fg)}>{label}</Text>
        </View>
      </View>
      <ChevronRight size={20} color="#8a94a6" />
    </CardLink>
  );
}

/** One active request: header, product line, engineer row and the 5-step progress. */
function RequestCard({ r }: { r: any }) {
  const action = customerAction(r);
  return (
    <CardLink href={{ pathname: '/tracking', params: { focus: r._id } }} className="overflow-hidden">
      <View className="flex-row gap-3 p-3.5 pb-3">
        <View className="h-11 w-11 items-center justify-center rounded-xl bg-[#e9f0fe]"><Wrench size={20} color={C.primary} strokeWidth={1.9} /></View>
        <View className="min-w-0 flex-1">
          <View className="flex-row items-center justify-between gap-2">
            <Text className="flex-1 truncate text-[15.5px] font-bold">SR #{String(r.srNumber).replace(/^SR-/, '')}</Text>
            <SrPill status={r.status} />
          </View>
          <Text className="mt-0.5 truncate text-[12.5px] text-[#4a5263]">{[r.model || r.brand, r.issue].filter(Boolean).join(' – ')}</Text>
          <View className="mt-1 flex-row items-center gap-1.5">
            <CalendarDays size={14} color={C.muted} />
            <Text className="text-[11.5px] text-[#5d667a]">Created: {fmtDate(r.createdAt)}</Text>
          </View>
        </View>
      </View>
      {action ? <View className="mx-3.5 mb-2.5 rounded-xl bg-amber-50 px-3 py-2"><Text className="text-[12.5px] font-semibold text-amber-800">{action} · tap to open</Text></View> : null}
      <View className="mx-3.5 border-t border-[#eef1f6] py-2.5"><EngineerRow r={r} /></View>
      <View className="border-t border-[#eef1f6] bg-[#fafbfe] px-2 pb-3 pt-3"><StepBar status={r.status} /></View>
    </CardLink>
  );
}

function QuickTile({ a }: { a: { key: string; label: string; image: any; href: Href; tile: string } }) {
  return (
    <Pressable onPress={() => router.navigate(a.href)} style={{ backgroundColor: a.tile }} className="flex-1 items-center gap-2 rounded-[18px] border border-black/[0.03] px-1 pb-3 pt-3.5 active:opacity-80">
      <Image source={a.image} contentFit="contain" style={{ width: 44, height: 44 }} />
      <Text className="text-center text-[11.5px] font-semibold leading-[14px]">{a.label}</Text>
    </Pressable>
  );
}

export default function Home() {
  const { user } = useAuth();
  const branding = useBranding();
  const home = resolveHome(branding?.customerHome);
  const q = (useLocalSearchParams<{ q?: string }>().q || '').toLowerCase();
  const reqs = useApi('/service-requests?limit=50');
  const passports = useApi('/products/passports?limit=50');
  const refunds = useApi('/refunds?status=awaiting_customer&limit=20');

  const waitingRefund = (refunds.data?.items || []).reduce((t: number, r: any) => t + r.amount, 0);
  const products = (passports.data?.items || []).filter((p: any) => matches(q, p.brand, p.model, p.serialNumber, p.warrantyNo));
  const active = (reqs.data?.items || []).filter((r: any) => isActive(r) && matches(q, r.srNumber, r.brand, r.model, r.issue));
  const refresh = () => { reqs.reload(); passports.reload(); refunds.reload(); };
  const logo = branding?.customerLogo || branding?.logo;

  return (
    <Page onRefresh={refresh} className="gap-5">
      {!q && (
        <>
          <View>
            <Text className="text-[26px] font-bold leading-tight">Hello, {user?.name?.split(' ')[0] || 'there'} 👋</Text>
            <Text className="mt-1 max-w-[340px] text-[15px] leading-snug text-[#4a5263]">{home.subtitle}</Text>
          </View>

          {waitingRefund > 0 && (
            <Pressable onPress={() => router.navigate('/wallet')} className="flex-row items-center justify-between gap-3 rounded-[18px] border border-amber-300 bg-amber-50 px-3.5 py-3">
              <Text className="flex-1 text-[13px]"><Text className="text-[13px] font-bold">{inr(waitingRefund)}</Text> refund is waiting. Choose wallet or original payment.</Text>
              <ArrowRight size={16} color={C.amber} />
            </Pressable>
          )}

          <Hero banners={home.banners} />

          <View className="flex-row gap-2.5">
            {home.quick.map((a) => <QuickTile key={a.key} a={a} />)}
          </View>

          <LinearGradient colors={['#1456d8', '#1d63e6']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ borderRadius: 20 }}>
            <View className="flex-row items-center gap-3 px-3.5 py-4">
              <View className="h-12 w-12 items-center justify-center rounded-full bg-white">
                <Image source={logo ? { uri: logo } : MARK} contentFit="contain" style={{ width: 28, height: 28 }} />
              </View>
              <View className="min-w-0 flex-1">
                <Text className="text-[16px] font-bold leading-tight text-white" numberOfLines={1}>Need a Service?</Text>
                <Text className="text-[11px] leading-snug text-blue-100">Create a service request for your product</Text>
              </View>
              <Pressable onPress={() => router.navigate({ pathname: '/service-requests', params: { new: 'true' } })} className="flex-row items-center gap-1.5 rounded-xl bg-white px-3 py-2.5 active:opacity-80">
                <Text className="text-[12.5px] font-bold">Raise Request</Text>
                <ArrowRight size={16} color={C.ink} strokeWidth={2.4} />
              </Pressable>
            </View>
          </LinearGradient>
        </>
      )}

      <View>
        <SectionHead title="My Products" href="/products" />
        <View className="gap-3">
          {passports.loading && !passports.data && <Skeleton className="h-[92px]" />}
          {!passports.loading && products.length === 0 && (
            q ? <Empty icon={Package as IconType}>No products match your search.</Empty>
              : <Empty icon={Package as IconType} cta="Register your product" onCta={() => router.navigate('/products')}>No products registered yet.</Empty>
          )}
          {products.slice(0, q ? 20 : 2).map((p: any) => <ProductCard key={p._id} p={p} />)}
        </View>
      </View>

      <View>
        <SectionHead title={active.length > 1 ? 'Active Service Requests' : 'Active Service Request'} href={active.length > 2 ? '/tracking' : undefined} />
        <View className="gap-3">
          {reqs.loading && !reqs.data && <Skeleton className="h-[170px]" />}
          {!reqs.loading && active.length === 0 && (
            <Empty icon={ClipboardList as IconType} cta={q ? undefined : 'Raise a request'} onCta={() => router.navigate({ pathname: '/service-requests', params: { new: 'true' } })}>
              {q ? 'No requests match your search.' : 'No active service requests.'}
            </Empty>
          )}
          {active.slice(0, q ? 20 : 2).map((r: any) => <RequestCard key={r._id} r={r} />)}
        </View>
      </View>
    </Page>
  );
}
