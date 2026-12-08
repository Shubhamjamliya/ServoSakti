import { CalendarCheck, Package, QrCode, UserRound, Wrench } from 'lucide-react';
import { Empty, KeyValue, Panel, Section, StatusPill } from '@/shared/components/Mobile';
import { JOB_TYPES, daysLeftText, fmtDate, labelOf } from '@/shared/lib/format';
import { resolveProductImage, WARRANTY_CONFIG } from '@/shared/lib/productImages';
import { cn } from '@/shared/lib/utils';

/** Product image, name, serial, warranty and service count: the top of a product page (customer and engineer). */
export function ProductHero({ p }) {
  const cfg = WARRANTY_CONFIG[p.warrantyStatus] || WARRANTY_CONFIG.Unknown;
  const img = resolveProductImage(p);
  return (
    <Panel className="space-y-3">
      <div className="flex items-center gap-3">
        <div className="flex h-[78px] w-[86px] shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#edf2f9] bg-[#f8fafc] p-1">
          {img ? <img src={img} alt="" className="h-full w-full object-contain" onError={(e) => { e.currentTarget.style.display = 'none'; }} /> : <Package className="h-7 w-7 text-[#9aa5b8]" strokeWidth={1.6} />}
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[16px] font-bold leading-tight text-[#0b1324]">{p.model || p.subtypeName || p.brand}</h2>
          <p className="mt-0.5 truncate text-[12px] font-medium text-[#5d667a]">{p.brand}<span className="mx-1 text-[#cfd6e2]">|</span>Serial: {p.serialNumber}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold leading-none', cfg.pill)}><span className={cn('h-1.5 w-1.5 rounded-full', cfg.dot)} />{cfg.label}</span>
            {p.warrantyEnd && <span className="text-[11px] font-medium text-[#5d667a]">{daysLeftText(p.warrantyDaysLeft)}</span>}
            {p.subtypeName && <span className="rounded-full bg-[#eef4ff] px-2 py-0.5 text-[10.5px] font-semibold text-[#1456d8]">{p.subtypeName}{p.verified ? ' ✓' : ''}</span>}
          </div>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2 border-t border-[#f0f4fa] pt-3 text-center">
        <div><p className="text-[17px] font-bold text-[#0b1324]">{p.servicesDone ?? 0}</p><p className="text-[10.5px] font-semibold text-[#5d667a]">Services done</p></div>
        <div><p className="truncate text-[13px] font-bold text-[#0b1324]">{fmtDate(p.purchaseDate)}</p><p className="text-[10.5px] font-semibold text-[#5d667a]">Purchased</p></div>
        <div><p className="truncate text-[13px] font-bold text-[#0b1324]">{fmtDate(p.warrantyEnd)}</p><p className="text-[10.5px] font-semibold text-[#5d667a]">Warranty till</p></div>
      </div>
    </Panel>
  );
}

/** Registration details: owner, sticker code, where it is installed, who registered it. */
export function ProductFacts({ p }) {
  const addr = [p.installAddress?.line, p.installAddress?.city, p.installAddress?.pincode].filter(Boolean).join(', ');
  return (
    <Panel className="py-2">
      <KeyValue label="Owner">{p.ownerName || p.customerName}</KeyValue>
      {p.customerPhone && <KeyValue label="Mobile">{p.customerPhone}</KeyValue>}
      {p.oemName && <KeyValue label="Manufacturer">{p.oemName}</KeyValue>}
      {p.warrantyNo && <KeyValue label="Warranty no.">{p.warrantyNo}</KeyValue>}
      {p.qrCode && <KeyValue label={<span className="inline-flex items-center gap-1"><QrCode className="h-3.5 w-3.5" /> QR sticker</span>}><span className="font-mono tracking-wider">{p.qrCode}</span></KeyValue>}
      {addr && <KeyValue label="Installed at">{addr}</KeyValue>}
      {p.registeredByName && <KeyValue label="Registered by">{p.registeredByName}</KeyValue>}
    </Panel>
  );
}

/** Every visit on the product, newest first, with who did it and what was done. */
export function ServiceTimeline({ history = [] }) {
  return (
    <Section title={`Service history${history.length ? ` (${history.length})` : ''}`}>
      {history.length === 0 && <Empty icon={Wrench}>No service yet. Every visit on this product will show here.</Empty>}
      {history.length > 0 && <ol className="relative space-y-3 border-l-2 border-[#e2e8f0] pl-4">
        {history.map((h) => (
          <li key={h._id} className="relative">
            <span className={cn('absolute -left-[23px] top-4 h-3 w-3 rounded-full ring-4 ring-[var(--background)]', ['approved', 'closed'].includes(h.status) ? 'bg-emerald-500' : ['cancelled', 'failed'].includes(h.status) ? 'bg-slate-300' : 'bg-[#1456d8]')} />
            <Panel className="space-y-1.5 p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-bold text-[#0b1324]">{labelOf(JOB_TYPES, h.jobType)}</p>
                  <p className="text-[11.5px] text-[#5d667a]">{h.srNumber} · {fmtDate(h.doneAt || h.createdAt)}{h.warranty === 'warranty' ? ' · Warranty' : ''}</p>
                </div>
                <StatusPill status={h.status} />
              </div>
              {h.issue && <p className="text-[12.5px] text-[#4a5263]">{h.issue}</p>}
              {h.workDone && <p className="rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[12px] text-emerald-800"><span className="font-semibold">Work done:</span> {h.workDone}</p>}
              {h.parts?.length > 0 && <p className="text-[11.5px] text-[#5d667a]"><span className="font-semibold text-[#344054]">Parts:</span> {h.parts.map((x) => `${x.name}${x.qty > 1 ? ` ×${x.qty}` : ''}`).join(', ')}</p>}
              <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-[#8a93a5]">
                {h.engineerName && <span className="inline-flex items-center gap-1"><Wrench className="h-3 w-3" />{h.engineerName}</span>}
                {h.bookedBy && <span className="inline-flex items-center gap-1"><UserRound className="h-3 w-3" />Booked by {h.bookedBy}</span>}
                {h.doneAt && <span className="inline-flex items-center gap-1"><CalendarCheck className="h-3 w-3" />Done {fmtDate(h.doneAt)}</span>}
              </div>
            </Panel>
          </li>
        ))}
      </ol>}
    </Section>
  );
}
