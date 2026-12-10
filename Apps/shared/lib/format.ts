// Same helpers as frontend/src/shared/lib/format.js (minus the CSV export the apps don't use).

export const humanize = (s: unknown) => String(s ?? '').replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

export const fmtDate = (d?: string | number | Date | null) => (d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
/** "142 days left" / "Expires today" / "Expired 12 days ago" from the API's warrantyDaysLeft. */
export const daysLeftText = (d?: number | null) => {
  if (d == null) return '—';
  if (d === 0) return 'Expires today';
  const n = Math.abs(d);
  const unit = n === 1 ? 'day' : 'days';
  return d > 0 ? `${n} ${unit} left` : `Expired ${n} ${unit} ago`;
};
export const fmtDateTime = (d?: string | number | Date | null) => (d ? new Date(d).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');

export type Option = { value: string; label: string; hint?: string };

export const JOB_TYPES: Option[] = [
  { value: 'pm', label: 'PM (servicing)' },
  { value: 'breakdown', label: 'Breakdown repair' },
  { value: 'installation', label: 'Installation' },
  { value: 'uninstallation', label: 'Uninstallation' },
  { value: 'inspection', label: 'Inspection' },
  { value: 'other', label: 'Other' },
];
export const WARRANTY_TYPES: Option[] = [
  { value: 'warranty', label: 'Warranty' },
  { value: 'non_warranty', label: 'Non-warranty' },
];
export const COVERAGE: Record<string, { label: string; tone: string }> = {
  none: { label: 'Not covered', tone: 'bg-slate-100 text-slate-700' },
  warranty: { label: 'Under OEM warranty', tone: 'bg-emerald-50 text-emerald-700' },
  amc: { label: 'AMC active', tone: 'bg-sky-50 text-sky-700' },
  cmc: { label: 'CMC active', tone: 'bg-violet-50 text-violet-700' },
};
export const SLOTS: Option[] = [
  { value: 'scheduled', label: 'Schedule', hint: 'Tomorrow or later' },
  { value: 'same_day', label: 'Today', hint: 'Same-day slot' },
  { value: 'urgent', label: 'Urgent', hint: 'Within 3 hours' },
];
export const PAYMENT_STATUSES: Option[] = [
  { value: 'not_required', label: 'Nothing to pay' },
  { value: 'pending', label: 'Unpaid' },
  { value: 'partial', label: 'Part paid' },
  { value: 'paid', label: 'Paid' },
];
export const PAYMENT_MODES: Record<string, string> = { prepaid: 'Prepaid (online)', postpaid: 'Pay after service' };
export const QUOTE_STATUSES: Record<string, string> = { pending: 'Waiting for customer', approved: 'Approved by customer', rejected: 'Rejected by customer', expired: 'Expired (no answer)', applied: 'Applied automatically (lower)' };
/** Visit slot in words: "Urgent (within 3 hours)" or the scheduled date and time. */
export const slotText = (r: any) => (r.slot === 'urgent' ? 'Urgent (within 3 hours)' : r.scheduledAt ? `${r.slot === 'same_day' ? 'Today · ' : ''}${fmtDateTime(r.scheduledAt)}` : '—');

export const labelOf = (list: Option[], value: string) => list.find((o) => o.value === value)?.label || humanize(value);
