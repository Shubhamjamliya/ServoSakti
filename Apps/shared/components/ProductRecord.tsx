import { View } from 'react-native';
import { Image } from 'expo-image';
import { CalendarCheck, UserRound, Wrench } from 'lucide-react-native';
import { JOB_TYPES, daysLeftText, fmtDate, labelOf } from '../lib/format';
import { resolveProductImage, WARRANTY_CONFIG } from '../lib/productImages';
import { cn } from '../lib/utils';
import { C, Empty, KeyValue, Panel, Section, StatusPill, Text, type IconType } from '../ui';

/** Warranty pill (Under Warranty / Expiring Soon / ...). */
export function WarrantyPill({ status }: { status?: string }) {
  const cfg = WARRANTY_CONFIG[status || ''] || WARRANTY_CONFIG.Unknown;
  const classes = cfg.pill.split(' ');
  return (
    <View className={cn('flex-row items-center gap-1 self-start rounded-full px-2 py-0.5', classes.filter((c) => !c.startsWith('text-')).join(' '))}>
      <View className={cn('h-1.5 w-1.5 rounded-full', cfg.dot)} />
      <Text className={cn('text-[10.5px] font-semibold', classes.filter((c) => c.startsWith('text-')).join(' '))}>{cfg.label}</Text>
    </View>
  );
}

/** Product image, name, serial, warranty and service count: the top of a product page (customer and engineer). */
export function ProductHero({ p }: { p: any }) {
  return (
    <Panel className="gap-3">
      <View className="flex-row items-center gap-3">
        <View className="h-[78px] w-[86px] items-center justify-center overflow-hidden rounded-xl border border-[#edf2f9] bg-[#f8fafc] p-1">
          <Image source={resolveProductImage(p)} contentFit="contain" style={{ width: '100%', height: '100%' }} />
        </View>
        <View className="min-w-0 flex-1">
          <Text className="truncate text-[16px] font-bold leading-tight">{p.model || p.subtypeName || p.brand}</Text>
          <Text className="mt-0.5 truncate text-[12px] font-medium text-[#5d667a]">{p.brand}  |  Serial: {p.serialNumber}</Text>
          <View className="mt-1.5 flex-row flex-wrap items-center gap-1.5">
            <WarrantyPill status={p.warrantyStatus} />
            {p.warrantyEnd ? <Text className="text-[11px] font-medium text-[#5d667a]">{daysLeftText(p.warrantyDaysLeft)}</Text> : null}
            {p.subtypeName ? <View className="rounded-full bg-[#eef4ff] px-2 py-0.5"><Text className="text-[10.5px] font-semibold text-[#1456d8]">{p.subtypeName}{p.verified ? ' ✓' : ''}</Text></View> : null}
          </View>
        </View>
      </View>
      <View className="flex-row gap-2 border-t border-[#f0f4fa] pt-3">
        {[[String(p.servicesDone ?? 0), 'Services done'], [fmtDate(p.purchaseDate), 'Purchased'], [fmtDate(p.warrantyEnd), 'Warranty till']].map(([v, l], i) => (
          <View key={l} className="flex-1 items-center">
            <Text className={cn('truncate font-bold', i === 0 ? 'text-[17px]' : 'text-[13px]')}>{v}</Text>
            <Text className="text-[10.5px] font-semibold text-[#5d667a]">{l}</Text>
          </View>
        ))}
      </View>
    </Panel>
  );
}

/** Registration details: owner, sticker code, where it is installed, who registered it. */
export function ProductFacts({ p }: { p: any }) {
  const addr = [p.installAddress?.line, p.installAddress?.city, p.installAddress?.pincode].filter(Boolean).join(', ');
  const rows: [string, string | undefined][] = [
    ['Owner', p.ownerName || p.customerName],
    ['Mobile', p.customerPhone],
    ['Manufacturer', p.oemName],
    ['Warranty no.', p.warrantyNo],
    ['QR sticker', p.qrCode],
    ['Installed at', addr],
    ['Registered by', p.registeredByName],
  ];
  const shown = rows.filter(([label, v]) => label === 'Owner' || v);
  return (
    <Panel className="py-2">
      {shown.map(([label, v], i) => <KeyValue key={label} label={label} last={i === shown.length - 1}>{v}</KeyValue>)}
    </Panel>
  );
}

const dotTone = (status: string) => (['approved', 'closed'].includes(status) ? 'bg-emerald-500' : ['cancelled', 'failed'].includes(status) ? 'bg-slate-300' : 'bg-[#1456d8]');

/** Every visit on the product, newest first, with who did it and what was done. */
export function ServiceTimeline({ history = [] }: { history?: any[] }) {
  return (
    <Section title={`Service history${history.length ? ` (${history.length})` : ''}`}>
      {history.length === 0 && <Empty icon={Wrench as IconType}>No service yet. Every visit on this product will show here.</Empty>}
      {history.length > 0 && (
        <View className="gap-3 border-l-2 border-[#e2e8f0] pl-4">
          {history.map((h) => (
            <View key={h._id} className="relative">
              <View className={cn('absolute -left-[23px] top-4 h-3 w-3 rounded-full border-2 border-[#f7f9fd]', dotTone(h.status))} />
              <Panel className="gap-1.5 p-3.5">
                <View className="flex-row items-start justify-between gap-2">
                  <View className="min-w-0 flex-1">
                    <Text className="truncate text-[14px] font-bold">{labelOf(JOB_TYPES, h.jobType)}</Text>
                    <Text className="text-[11.5px] text-[#5d667a]">{h.srNumber} · {fmtDate(h.doneAt || h.createdAt)}{h.warranty === 'warranty' ? ' · Warranty' : ''}</Text>
                  </View>
                  <StatusPill status={h.status} />
                </View>
                {h.issue ? <Text className="text-[12.5px] text-[#4a5263]">{h.issue}</Text> : null}
                {h.workDone ? <View className="rounded-lg bg-emerald-50 px-2.5 py-1.5"><Text className="text-[12px] text-emerald-800"><Text className="text-[12px] font-semibold text-emerald-800">Work done:</Text> {h.workDone}</Text></View> : null}
                {h.parts?.length > 0 && <Text className="text-[11.5px] text-[#5d667a]"><Text className="text-[11.5px] font-semibold text-[#344054]">Parts:</Text> {h.parts.map((x: any) => `${x.name}${x.qty > 1 ? ` ×${x.qty}` : ''}`).join(', ')}</Text>}
                <View className="flex-row flex-wrap gap-x-3 gap-y-0.5">
                  {h.engineerName ? <View className="flex-row items-center gap-1"><Wrench size={12} color={C.faint} /><Text className="text-[11px] text-[#8a93a5]">{h.engineerName}</Text></View> : null}
                  {h.bookedBy ? <View className="flex-row items-center gap-1"><UserRound size={12} color={C.faint} /><Text className="text-[11px] text-[#8a93a5]">Booked by {h.bookedBy}</Text></View> : null}
                  {h.doneAt ? <View className="flex-row items-center gap-1"><CalendarCheck size={12} color={C.faint} /><Text className="text-[11px] text-[#8a93a5]">Done {fmtDate(h.doneAt)}</Text></View> : null}
                </View>
              </Panel>
            </View>
          ))}
        </View>
      )}
    </Section>
  );
}
