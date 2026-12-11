import { useState } from 'react';
import { Button } from '@/shared/components/ui/button';
import { Badge } from '@/shared/components/ui/badge';
import { PromptDialog } from '@/shared/components/Dialogs';
import ResourcePage from '@/shared/components/ResourcePage';
import { api } from '@/shared/lib/api';
import { useToast } from '@/shared/context/ToastContext';
import { fmtDateTime, humanize } from '@/shared/lib/format';
import { inr } from '@/shared/lib/utils';

const STATUSES = ['admin_review', 'pending', 'approved', 'rejected', 'expired', 'admin_rejected'];
const LABEL = { admin_review: 'Waiting for admin', pending: 'With customer', admin_rejected: 'Sent back' };

/** Lines the engineer quoted (labour + parts) from the quote's proposed bill. */
const quotedLines = (q) => (q?.bill?.lines || []).filter((l) => l.kind === 'labour' || l.kind === 'part');

/**
 * Engineers' on-site quotes. Quotes above Settings → "Quotes above this need admin approval" wait here before the
 * customer sees them.
 */
export default function QuoteApprovals() {
  const toast = useToast();
  const [act, setAct] = useState(null); // { row, decision }
  const [version, setVersion] = useState(0);

  return (
    <>
      <ResourcePage
        eyebrow="Operations"
        title="Quote Approvals"
        endpoint="/service-requests"
        params={{ 'quote.status': 'admin_review' }}
        filterKey="quote.status"
        filterLabel="Waiting for admin"
        filterOptions={STATUSES.map((v) => ({ value: v, label: LABEL[v] || humanize(v) }))}
        refreshKey={version}
        header={<p className="text-sm text-neutral-600">Quotes above the approval limit (Settings) wait for you before the customer sees them. Approving sends the quote to the customer, who then has the approval window to accept it.</p>}
        columns={[
          { key: 'srNumber', label: 'SR' },
          { key: 'engineerName', label: 'Engineer' },
          { key: 'product', label: 'Product', render: (r) => [r.brand, r.subtypeName || r.productTypeName].filter(Boolean).join(' · '), csv: (r) => [r.brand, r.subtypeName || r.productTypeName].filter(Boolean).join(' · ') },
          {
            key: 'lines', label: 'Quoted work',
            render: (r) => (
              <div className="space-y-0.5 text-xs">
                {quotedLines(r.quote).map((l) => <div key={l.code}>{l.label}{l.qty > 1 ? ` × ${l.qty}` : ''} — {inr(l.listAmount)}</div>)}
              </div>
            ),
            csv: (r) => quotedLines(r.quote).map((l) => `${l.label} ${l.listAmount}`).join('; '),
          },
          { key: 'newTotal', label: 'Quote total', render: (r) => <b>{inr(r.quote?.newTotal)}</b>, csv: (r) => r.quote?.newTotal },
          { key: 'oldTotal', label: 'Before', render: (r) => inr(r.quote?.oldTotal), csv: (r) => r.quote?.oldTotal },
          { key: 'quotedAt', label: 'Quoted', render: (r) => fmtDateTime(r.quote?.createdAt), csv: (r) => fmtDateTime(r.quote?.createdAt) },
          { key: 'qstatus', label: 'Status', render: (r) => <Badge>{LABEL[r.quote?.status] || humanize(r.quote?.status || '')}</Badge> },
        ]}
        rowActions={({ row }) => row.quote?.status === 'admin_review' && (
          <>
            <Button size="sm" onClick={() => setAct({ row, decision: 'approve' })}>Approve</Button>
            <Button size="sm" variant="outline" className="text-red-600" onClick={() => setAct({ row, decision: 'reject' })}>Send back</Button>
          </>
        )}
      />
      <PromptDialog
        open={!!act} onOpenChange={(o) => !o && setAct(null)}
        title={`${act?.decision === 'approve' ? 'Approve' : 'Send back'} quote · ${act?.row.srNumber}`}
        description={act ? `${inr(act.row.quote?.newTotal)} — ${act.row.quote?.reason || ''}` : ''}
        label={act?.decision === 'approve' ? 'Note (optional)' : 'Tell the engineer what to change'}
        required={act?.decision === 'reject'} destructive={act?.decision === 'reject'}
        confirmLabel={act?.decision === 'approve' ? 'Approve & send to customer' : 'Send back'}
        onConfirm={async (note) => {
          await api(`/service-requests/${act.row._id}/quote/review`, { method: 'PATCH', body: { decision: act.decision, note } });
          toast.success(act.decision === 'approve' ? 'Sent to the customer' : 'Sent back to the engineer');
          setVersion((v) => v + 1);
        }}
      />
    </>
  );
}
