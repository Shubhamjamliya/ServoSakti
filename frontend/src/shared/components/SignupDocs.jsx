import { useRef, useState } from 'react';
import { CheckCircle2, FileText, Loader2, Upload, X } from 'lucide-react';
import { uploadSignupFiles } from '@/shared/lib/api';
import { cn } from '@/shared/lib/utils';

// Keep in sync with ENGINEER_KYC / VENDOR_KYC in backend/src/constants.
export const ENGINEER_DOCS = [
  { type: 'Aadhaar card', required: true, hint: 'Front and back' },
  { type: 'Driving licence', required: true },
  { type: 'ITI certificate', group: 'qualification' },
  { type: 'Experience letter', group: 'qualification' },
];
export const VENDOR_DOCS = [
  { type: 'PAN card', required: true },
  { type: 'GST certificate' },
  { type: 'Company registration' },
  { type: 'Address proof' },
  { type: 'Authorization letter', hint: 'From an OEM, if you have one' },
];

export const isPdf = (url) => /\.pdf($|\?)/i.test(url || '');

/** Returns an error message for missing required documents (and an empty "one of" group), or ''. */
export function missingDocs(defs, value) {
  const has = (t) => value.some((d) => d.docType === t);
  const missing = defs.filter((d) => d.required && !has(d.type)).map((d) => d.type);
  if (missing.length) return `Please upload: ${missing.join(', ')}`;
  const groups = [...new Set(defs.filter((d) => d.group).map((d) => d.group))];
  for (const g of groups) {
    const types = defs.filter((d) => d.group === g).map((d) => d.type);
    if (!types.some(has)) return `Please upload your ${types.join(' or ')}`;
  }
  return '';
}

/**
 * One upload slot per document type. `value` is the KYC array [{ docType, url }] sent to the register endpoint.
 * A slot can hold several files (e.g. both sides of an Aadhaar card).
 */
export default function SignupDocs({ defs, value, onChange, signupToken, accent = '#1456d8' }) {
  const inputRef = useRef(null);
  const [target, setTarget] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const groupTypes = defs.filter((d) => d.group).map((d) => d.type);

  const pick = (type) => { setTarget(type); setError(''); inputRef.current?.click(); };
  const onFiles = async (files) => {
    if (!files?.length || !target) return;
    setBusy(target);
    try {
      const urls = await uploadSignupFiles(files, signupToken);
      onChange([...value, ...urls.map((url) => ({ docType: target, url }))]);
    } catch (err) { setError(err.message); } finally { setBusy(''); }
  };
  const remove = (url) => onChange(value.filter((d) => d.url !== url));

  return (
    <div className="space-y-2.5">
      <input
        ref={inputRef} type="file" multiple accept="image/*,.pdf" className="hidden"
        onChange={(e) => { onFiles(e.target.files); e.target.value = ''; }}
      />
      {defs.map((d, i) => {
        const files = value.filter((v) => v.docType === d.type);
        const firstOfGroup = d.group && groupTypes[0] === d.type;
        return (
          <div key={d.type}>
            {firstOfGroup && <p className="mb-1.5 mt-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">Upload any one <span className="text-red-500">*</span></p>}
            <div className={cn('rounded-xl border bg-white p-3', files.length ? 'border-emerald-200 bg-emerald-50/40' : 'border-slate-200')}>
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-[13px] font-bold text-slate-900">
                    {files.length ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" /> : <FileText className="h-4 w-4 shrink-0 text-slate-400" />}
                    {d.type} {d.required && <span className="text-red-500">*</span>}
                  </p>
                  {d.hint && <p className="ml-[22px] text-[11px] text-slate-500">{d.hint}</p>}
                </div>
                <button
                  type="button" disabled={!!busy} onClick={() => pick(d.type)}
                  className="flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[12px] font-bold disabled:opacity-50"
                  style={{ color: accent, borderColor: `${accent}40` }}
                >
                  {busy === d.type ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                  {files.length ? 'Add' : 'Upload'}
                </button>
              </div>
              {!!files.length && (
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {files.map((f) => (
                    <div key={f.url} className="relative">
                      <a href={f.url} target="_blank" rel="noreferrer" className="block h-14 w-14 overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                        {isPdf(f.url)
                          ? <span className="flex h-full w-full flex-col items-center justify-center text-[10px] font-bold text-slate-500"><FileText className="h-5 w-5" />PDF</span>
                          : <img src={f.url} alt={d.type} className="h-full w-full object-cover" />}
                      </a>
                      <button type="button" onClick={() => remove(f.url)} aria-label={`Remove ${d.type}`} className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-slate-800 text-white">
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            {d.group && i < defs.length - 1 && defs[i + 1].group === d.group && <p className="py-1 text-center text-[11px] font-bold text-slate-400">OR</p>}
          </div>
        );
      })}
      {error && <p className="text-[12px] font-medium text-red-600">{error}</p>}
      <p className="text-[11px] text-slate-500">Photos or PDF, up to 10 MB each.</p>
    </div>
  );
}
