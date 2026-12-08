import { ExternalLink, FileText } from 'lucide-react';
import { Badge } from '@/shared/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/components/ui/dialog';
import { isPdf } from '@/shared/components/SignupDocs';
import { humanize } from '@/shared/lib/format';

/**
 * Full profile of an engineer / company for the admin approval lists: every detail plus the KYC files.
 * `fields` is [label, value][]; empty values are skipped. `actions` renders in the footer (Approve / Reject).
 */
export default function ApplicantDialog({ open, onClose, title, status, fields = [], kyc = [], actions }) {
  const rows = fields.filter(([, v]) => v !== undefined && v !== null && v !== '' && !(Array.isArray(v) && !v.length));
  const byType = kyc.reduce((m, d) => ({ ...m, [d.docType || 'Document']: [...(m[d.docType || 'Document'] || []), d] }), {});

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">{title} {status && <Badge>{humanize(status)}</Badge>}</DialogTitle>
          <DialogDescription>Applicant details and uploaded documents</DialogDescription>
        </DialogHeader>

        <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
          {rows.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">{label}</dt>
              <dd className="break-words text-sm text-neutral-900">{Array.isArray(value) ? value.join(', ') : value}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-5">
          <h3 className="mb-2 text-sm font-semibold">KYC documents ({kyc.length})</h3>
          {!kyc.length && <p className="text-sm text-neutral-500">No documents uploaded.</p>}
          <div className="space-y-3">
            {Object.entries(byType).map(([type, docs]) => (
              <div key={type}>
                <p className="mb-1.5 text-xs font-medium text-neutral-600">{type}</p>
                <div className="flex flex-wrap gap-2">
                  {docs.map((d) => (
                    <a key={d.url} href={d.url} target="_blank" rel="noreferrer" title={`Open ${type}`} className="group relative block h-24 w-24 overflow-hidden rounded-lg border border-neutral-200 bg-neutral-50">
                      {isPdf(d.url)
                        ? <span className="flex h-full w-full flex-col items-center justify-center gap-1 text-xs font-semibold text-neutral-500"><FileText className="h-7 w-7" />PDF</span>
                        : <img src={d.url} alt={type} className="h-full w-full object-cover" />}
                      <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-white opacity-0 transition group-hover:opacity-100"><ExternalLink className="h-5 w-5" /></span>
                    </a>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {actions && <div className="mt-6 flex justify-end gap-2 border-t border-neutral-100 pt-4">{actions}</div>}
      </DialogContent>
    </Dialog>
  );
}
