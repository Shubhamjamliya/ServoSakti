import { useState } from 'react';
import { Eye } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Badge } from '@/shared/components/ui/badge';
import { PromptDialog } from '@/shared/components/Dialogs';
import ResourcePage from '@/shared/components/ResourcePage';
import { api } from '@/shared/lib/api';
import { useToast } from '@/shared/context/ToastContext';
import { fmtDate, humanize } from '@/shared/lib/format';
import { ChangesBadge, ChangesDialog } from '@/shared/components/EngineerChanges';
import ApplicantDialog from '../components/ApplicantDialog';
import HoldsDialog from '../components/HoldsDialog';
import Stars from '@/shared/components/Stars';
import { inr } from '@/shared/lib/utils';

const STATUSES = ['pending', 'approved', 'suspended', 'rejected', 'banned'].map((v) => ({ value: v, label: humanize(v) }));
// status actions that need a reason: what the prompt says and which status it sets
const ACTIONS = {
  reject: { title: 'Reject', status: 'rejected' },
  suspend: { title: 'Suspend', status: 'suspended' },
  ban: { title: 'Ban', status: 'banned', description: 'The engineer is logged out at once, cannot log in, and gets no jobs until you unban them.' },
};
const brands = (r) => (r.certifications || []).map((c) => c.brand).join(', ') || '—';
const ratingText = (avg, n) => (avg == null ? 'No ratings' : `${avg} / 5 (${n})`);

/** Admin list of engineers. With `pending` it is the engineer approval queue. */
export default function Engineers({ pending = false }) {
  const toast = useToast();
  const [dialog, setDialog] = useState(null); // { row, action: 'suspend' | 'reject' }
  const [version, setVersion] = useState(0);
  const [changesFor, setChangesFor] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [holdsFor, setHoldsFor] = useState(null);
  const bump = () => setVersion((v) => v + 1);

  const setStatus = async (row, status, reason) => {
    await api(`/engineers/${row._id}/status`, { method: 'PATCH', body: { status, reason } });
    toast.success(row.status === 'banned' && status === 'approved' ? `${row.name} is unbanned` : `${row.name} is now ${status}`);
    bump();
  };
  const run = (fn) => fn().catch((e) => toast.error(e.message));

  const columns = pending
    ? [
      { key: 'name', label: 'Engineer' },
      { key: 'phone', label: 'Phone' },
      { key: 'engineerType', label: 'Type', render: (r) => <Badge tone="blue">{humanize(r.engineerType)}</Badge> },
      { key: 'companyName', label: 'Company', render: (r) => r.companyName || 'Independent' },
      { key: 'city', label: 'City' },
      { key: 'certifications', label: 'Brand certifications', render: brands },
      { key: 'kyc', label: 'KYC docs', render: (r) => r.kyc?.length || 0 },
      { key: 'createdAt', label: 'Applied', render: (r) => fmtDate(r.createdAt) },
    ]
    : [
      { key: 'name', label: 'Engineer' },
      { key: 'phone', label: 'Phone' },
      { key: 'companyName', label: 'Company', render: (r) => r.companyName || 'Independent' },
      { key: 'city', label: 'City' },
      { key: 'completedCalls', label: 'Jobs done', render: (r) => <span>{r.completedCalls}{r.openCalls > 0 && <span className="block text-[11px] text-neutral-500">{r.openCalls} open</span>}</span>, csv: (r) => r.completedCalls },
      { key: 'earnings', label: 'Earnings', render: (r) => <span>{inr(r.earnings)}{r.pendingEarnings > 0 && <span className="block text-[11px] text-neutral-500">+{inr(r.pendingEarnings)} pending</span>}</span>, csv: (r) => r.earnings },
      { key: 'cashCollected', label: 'Cash collected', render: (r) => inr(r.cashCollected), csv: (r) => r.cashCollected },
      {
        key: 'cashHeld', label: 'Cash in hand / limit', csv: (r) => `${r.cashHeld} / ${r.cashLimit}`,
        render: (r) => <span className={r.overCashLimit ? 'font-semibold text-red-600' : ''}>{inr(r.cashHeld)} <span className="text-neutral-400">/ {r.cashLimit ? inr(r.cashLimit) : '—'}</span>{r.overCashLimit && <span className="block text-[11px]">Over limit · no new jobs</span>}</span>,
      },
      {
        key: 'holdAmount', label: 'Urgent hold', csv: (r) => r.holdAmount,
        render: (r) => (
          <button type="button" onClick={() => setHoldsFor(r)} className="text-left hover:underline" title="See holds and mark them returned">
            <span className={r.holdAmount > 0 ? 'font-semibold text-amber-700' : 'text-neutral-500'}>{inr(r.holdAmount)}</span>
            {r.holdCount > 0 && <span className="block text-[11px] text-neutral-500">{r.holdCount} to return</span>}
          </button>
        ),
      },
      { key: 'customerRating', label: 'Customer rating', render: (r) => <Stars avg={r.customerRating} n={r.customerRatings} />, csv: (r) => r.customerRating ?? '' },
      { key: 'vendorRating', label: 'Company rating', render: (r) => (r.engineerType === 'independent' ? '—' : <Stars avg={r.vendorRating} n={r.vendorRatings} />), csv: (r) => r.vendorRating ?? '' },
      { key: 'available', label: 'Availability', render: (r) => <Badge tone={r.available ? 'green' : 'gray'}>{r.available ? 'Available' : 'Off duty'}</Badge> },
      { key: 'status', label: 'Status', render: (r) => <span className="flex flex-col items-start gap-1"><Badge tone={r.status === 'banned' ? 'red' : undefined}>{humanize(r.status)}</Badge><ChangesBadge row={r} /></span> },
    ];

  return (
    <>
      <ResourcePage
        key={String(pending)}
        eyebrow="Engineers"
        title={pending ? 'Engineer approvals' : 'Engineers'}
        endpoint="/engineers"
        {...(pending
          ? {
            params: { status: 'pending' },
            filters: [{ key: 'engineerType', label: 'All types', options: [{ value: 'company', label: 'Company' }, { value: 'independent', label: 'Independent' }] }],
          }
          : {
            filters: [
              { key: 'status', label: 'All statuses', options: STATUSES },
              { key: 'engineerType', label: 'All types', options: [{ value: 'company', label: 'Company' }, { value: 'independent', label: 'Independent' }] },
            ],
          })}
        refreshKey={version}
        columns={columns}
        rowActions={({ row }) => (pending ? (
          <>
            <Button size="sm" variant="outline" aria-label="View details" title="View details" onClick={() => setViewing(row)}><Eye className="h-4 w-4" /></Button>
            <Button size="sm" onClick={() => run(() => setStatus(row, 'approved'))}>Approve</Button>
            <Button size="sm" variant="outline" className="text-red-600" onClick={() => setDialog({ row, action: 'reject' })}>Reject</Button>
          </>
        ) : (
          <>
            <Button size="sm" variant="outline" aria-label="View details" title="View details" onClick={() => setViewing(row)}><Eye className="h-4 w-4" /></Button>
            {row.pendingChanges && <Button size="sm" variant="secondary" onClick={() => setChangesFor(row)}>Review change</Button>}
            {['pending', 'suspended', 'rejected'].includes(row.status) && <Button size="sm" onClick={() => run(() => setStatus(row, 'approved'))}>{row.status === 'pending' ? 'Approve' : 'Reactivate'}</Button>}
            {row.status === 'approved' && <Button size="sm" variant="outline" className="text-red-600" onClick={() => setDialog({ row, action: 'suspend' })}>Suspend</Button>}
            {['approved', 'suspended'].includes(row.status) && <Button size="sm" variant="destructive" onClick={() => setDialog({ row, action: 'ban' })}>Ban</Button>}
            {row.status === 'banned' && <Button size="sm" onClick={() => run(() => setStatus(row, 'approved'))}>Unban</Button>}
          </>
        ))}
      />
      <ApplicantDialog
        open={!!viewing} onClose={() => setViewing(null)} title={viewing?.name} status={viewing?.status} kyc={viewing?.kyc || []}
        fields={viewing ? [
          ['Phone', viewing.phone], ['Email', viewing.email], ['Type', humanize(viewing.engineerType)], ['Company', viewing.companyName || 'Independent'],
          ['City', viewing.city], ['Brand certifications', (viewing.certifications || []).map((c) => c.brand).filter(Boolean)],
          ['Skills', viewing.skills], ['Service territories', viewing.serviceTerritories], ['Status reason', viewing.statusReason], ['Applied', fmtDate(viewing.createdAt)],
          ...(viewing.status === 'pending' ? [] : [
            ['Jobs done', viewing.completedCalls], ['Open jobs', viewing.openCalls],
            ['Earnings (approved)', inr(viewing.earnings)], ['Earnings pending approval', inr(viewing.pendingEarnings)],
            ['Cash collected (lifetime)', inr(viewing.cashCollected)], ['Cash in hand', `${inr(viewing.cashHeld)} of ${viewing.cashLimit ? inr(viewing.cashLimit) : 'no'} limit`],
            ['Urgent hold to return', inr(viewing.holdAmount)],
            ['Customer rating', ratingText(viewing.customerRating, viewing.customerRatings)],
            ...(viewing.engineerType === 'independent' ? [] : [['Service company rating', ratingText(viewing.vendorRating, viewing.vendorRatings)]]),
          ]),
        ] : []}
        actions={viewing?.status === 'pending' && (
          <>
            <Button variant="outline" className="text-red-600" onClick={() => { setDialog({ row: viewing, action: 'reject' }); setViewing(null); }}>Reject</Button>
            <Button onClick={() => run(async () => { await setStatus(viewing, 'approved'); setViewing(null); })}>Approve</Button>
          </>
        )}
      />
      <ChangesDialog engineer={changesFor} onClose={() => setChangesFor(null)} onDone={bump} />
      <HoldsDialog engineer={holdsFor} onClose={() => setHoldsFor(null)} onChanged={bump} />
      <PromptDialog
        open={!!dialog} onOpenChange={(o) => !o && setDialog(null)} title={`${ACTIONS[dialog?.action]?.title || ''} ${dialog?.row?.name || ''}`}
        description={ACTIONS[dialog?.action]?.description}
        label="Reason" required destructive confirmLabel={ACTIONS[dialog?.action]?.title}
        onConfirm={(reason) => setStatus(dialog.row, ACTIONS[dialog.action].status, reason)}
      />
    </>
  );
}
