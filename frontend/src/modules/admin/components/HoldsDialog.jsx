import { useState } from 'react';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/components/ui/dialog';
import { PromptDialog } from '@/shared/components/Dialogs';
import { api } from '@/shared/lib/api';
import { useApi } from '@/shared/lib/useApi';
import { useToast } from '@/shared/context/ToastContext';
import { fmtDateTime } from '@/shared/lib/format';
import { inr } from '@/shared/lib/utils';

const TONE = { held: 'amber', returned: 'green', created: 'gray', failed: 'red' };
const LABEL = { held: 'Held', returned: 'Returned', created: 'Not paid', failed: 'Failed' };

/**
 * An engineer's urgent-job holds. "Mark returned" only records that the admin paid the money back outside the app;
 * nothing is refunded from here.
 */
export default function HoldsDialog({ engineer, onClose, onChanged }) {
  const toast = useToast();
  const { data, reload } = useApi(engineer ? `/engineers/holds?engineerId=${engineer._id}&limit=100` : null);
  const [returning, setReturning] = useState(null);
  const rows = (data?.items || []).filter((h) => h.status !== 'created');
  const held = rows.filter((h) => h.status === 'held').reduce((a, h) => a + h.amount, 0);

  return (
    <>
      <Dialog open={!!engineer} onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{engineer?.name} · urgent job holds</DialogTitle>
            <DialogDescription>Currently held: <b>{inr(held)}</b>. Pay the engineer back outside the app, then mark the hold returned.</DialogDescription>
          </DialogHeader>
          {!rows.length && <p className="text-sm text-neutral-500">{data ? 'No holds paid yet.' : 'Loading...'}</p>}
          <div className="divide-y rounded-xl border">
            {rows.map((h) => (
              <div key={h._id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
                <div className="min-w-0">
                  <p className="font-semibold">{h.srNumber} · {inr(h.amount)}</p>
                  <p className="text-xs text-neutral-500">
                    Paid {fmtDateTime(h.paidAt)} · {h.won ? 'Got the job' : 'Did not get the job'}
                    {h.status === 'returned' && ` · Returned ${fmtDateTime(h.returnedAt)}${h.returnNote ? ` (${h.returnNote})` : ''}`}
                  </p>
                </div>
                <span className="flex items-center gap-2">
                  <Badge tone={TONE[h.status]}>{LABEL[h.status]}</Badge>
                  {h.status === 'held' && <Button size="sm" variant="outline" onClick={() => setReturning(h)}>Mark returned</Button>}
                </span>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
      <PromptDialog
        open={!!returning} onOpenChange={(o) => !o && setReturning(null)}
        title={`Mark ${returning ? inr(returning.amount) : ''} returned`}
        description="Only the status changes. Make sure you have already paid this amount back to the engineer outside the app."
        label="Note (e.g. UPI reference)" confirmLabel="Mark returned"
        onConfirm={async (note) => {
          await api(`/engineers/holds/${returning._id}/return`, { method: 'PATCH', body: { note } });
          toast.success('Hold marked returned');
          reload();
          onChanged();
        }}
      />
    </>
  );
}
