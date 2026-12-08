import { useState } from 'react';
import { Printer, QrCode } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Badge } from '@/shared/components/ui/badge';
import { Input } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/components/ui/dialog';
import ResourcePage from '@/shared/components/ResourcePage';
import { api } from '@/shared/lib/api';
import { useApi } from '@/shared/lib/useApi';
import { useBranding } from '@/shared/lib/useBranding';
import { useToast } from '@/shared/context/ToastContext';
import { fmtDate } from '@/shared/lib/format';
import { printStickers } from '@/shared/lib/qr';

const STATUS = { unassigned: ['Not used', 'blue'], assigned: ['Registered', 'green'], disabled: ['Disabled', 'gray'] };
const statusText = (r) => STATUS[r.status]?.[0] || r.status;

/**
 * Printable QR stickers. Admin generates a batch of random codes and prints the sheet; stickers are put on devices
 * and only become a product when an engineer scans one and registers it with the customer's OTP.
 */
export default function QrTags() {
  const toast = useToast();
  const branding = useBranding();
  const [version, setVersion] = useState(0);
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(48);
  const [busy, setBusy] = useState('');
  const { data: batches, reload: reloadBatches } = useApi(`/qr/batches?v=${version}`);
  const brand = branding?.companyName || 'Service';

  const print = async (codes, title) => {
    try { await printStickers(codes, { brand, title }); } catch (e) { toast.error(e.message); }
  };
  const printBatch = async (batch) => {
    setBusy(batch);
    try {
      const { items } = await api(`/qr?batch=${encodeURIComponent(batch)}&status=unassigned&limit=500`);
      if (!items.length) toast.error('Every sticker in this batch is already used');
      else await print(items.map((t) => t.code).reverse(), `QR stickers ${batch}`);
    } catch (e) { toast.error(e.message); } finally { setBusy(''); }
  };
  const generate = async (e) => {
    e.preventDefault();
    setBusy('generate');
    try {
      const r = await api('/qr/batches', { method: 'POST', body: { count: Number(count) } });
      toast.success(`${r.count} codes generated in batch ${r.batch}`);
      setOpen(false);
      setVersion((v) => v + 1);
      reloadBatches();
    } catch (err) { toast.error(err.message); } finally { setBusy(''); }
  };
  const disable = async (row) => {
    const msg = row.status === 'assigned'
      ? `Disable ${row.code}? It is on ${row.productLabel} (${row.customerName}). The sticker stops working and the engineer can put a new one on the product.`
      : `Disable ${row.code}? Use this for lost or damaged stickers.`;
    if (!window.confirm(msg)) return;
    try { await api(`/qr/tags/${row._id}/disable`, { method: 'PATCH', body: {} }); toast.success('Sticker disabled'); setVersion((v) => v + 1); } catch (e) { toast.error(e.message); }
  };

  return (
    <>
      <ResourcePage
        eyebrow="Operations" title="QR Stickers" endpoint="/qr" refreshKey={version}
        filterKey="status" filterLabel="All stickers" filterOptions={Object.entries(STATUS).map(([value, [label]]) => ({ value, label }))}
        extraActions={<Button onClick={() => setOpen(true)}><QrCode className="h-4 w-4" /> Generate codes</Button>}
        header={(
          <div className="space-y-3">
            <p className="text-sm text-neutral-500">Print a batch, stick the QRs on devices, and engineers register each one on site with the customer&apos;s OTP. Customers then scan the sticker with any camera to see the product and book service.</p>
            {batches?.items?.length > 0 && (
              <div className="flex gap-2.5 overflow-x-auto pb-1">
                {batches.items.map((b) => (
                  <div key={b.batch} className="flex shrink-0 items-center gap-3 rounded-2xl border border-neutral-200/80 bg-white px-3.5 py-2.5">
                    <div>
                      <p className="text-sm font-semibold text-neutral-900">{b.batch}</p>
                      <p className="text-xs text-neutral-500">{b.assigned}/{b.total} registered · {fmtDate(b.createdAt)}</p>
                    </div>
                    <Button size="sm" variant="outline" disabled={busy === b.batch || b.assigned >= b.total} onClick={() => printBatch(b.batch)}>
                      <Printer className="h-3.5 w-3.5" /> {busy === b.batch ? '...' : 'Print'}
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        columns={[
          { key: 'code', label: 'Code', render: (r) => <span className="font-mono font-bold tracking-wider">{r.code}</span> },
          { key: 'batch', label: 'Batch' },
          { key: 'status', label: 'Status', render: (r) => <Badge tone={STATUS[r.status]?.[1]}>{statusText(r)}</Badge>, csv: statusText },
          { key: 'productLabel', label: 'Product', render: (r) => r.productLabel || '—' },
          { key: 'customer', label: 'Customer', render: (r) => (r.customerName ? `${r.customerName} · ${r.customerPhone}` : '—'), csv: (r) => (r.customerName ? `${r.customerName} ${r.customerPhone}` : '') },
          { key: 'assignedByName', label: 'Registered by', render: (r) => (r.assignedByName ? `${r.assignedByName} · ${fmtDate(r.assignedAt)}` : '—') },
          { key: 'createdAt', label: 'Created', render: (r) => fmtDate(r.createdAt) },
        ]}
        rowActions={({ row }) => (
          <>
            {row.status === 'unassigned' && <Button size="sm" variant="outline" onClick={() => print([row.code], `QR ${row.code}`)}><Printer className="h-3.5 w-3.5" /> Print</Button>}
            {row.status !== 'disabled' && <Button size="sm" variant="ghost" className="text-red-600" onClick={() => disable(row)}>Disable</Button>}
          </>
        )}
      />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Generate QR codes</DialogTitle>
            <DialogDescription>Creates a new batch of random, unused codes. An A4 sheet holds 12 stickers.</DialogDescription>
          </DialogHeader>
          <form onSubmit={generate} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="qr-count">How many stickers (1–500)</Label>
              <Input id="qr-count" type="number" min={1} max={500} required value={count} onChange={(e) => setCount(e.target.value)} />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button disabled={busy === 'generate'}>{busy === 'generate' ? 'Generating...' : 'Generate'}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
