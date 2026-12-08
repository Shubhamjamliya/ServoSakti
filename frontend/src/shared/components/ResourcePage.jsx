import { useEffect, useMemo, useState } from 'react';
import { Download, Plus, RotateCcw, Search } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Input, NativeSelect, Textarea } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/shared/components/ui/dialog';
import { DataTable, PageShell, PaginationBar } from '@/shared/components/PageShell';
import { api, qs } from '@/shared/lib/api';
import { useApi } from '@/shared/lib/useApi';
import { downloadCsv } from '@/shared/lib/format';
import { useToast } from '@/shared/context/ToastContext';

const optionOf = (o) => (typeof o === 'string' ? { value: o, label: o } : o);

function RemoteOptions({ field }) {
  const { data } = useApi(`${field.endpoint}${qs({ limit: 200, ...field.params })}`);
  return (data?.items || []).map((o) => (
    <option key={o._id} value={o._id}>{field.optionLabel ? field.optionLabel(o) : o.legalName || o.name}</option>
  ));
}

function Field({ field, value, onChange }) {
  const common = { id: field.name, required: field.required !== false, value: value ?? '' };
  if (field.type === 'select' || field.type === 'remote') {
    return (
      <NativeSelect {...common} onChange={(e) => onChange(e.target.value)}>
        <option value="" disabled>Select...</option>
        {field.type === 'remote' ? <RemoteOptions field={field} /> : field.options.map(optionOf).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </NativeSelect>
    );
  }
  if (field.type === 'textarea') return <Textarea {...common} onChange={(e) => onChange(e.target.value)} />;
  return (
    <Input
      {...common}
      type={field.type === 'tags' ? 'text' : field.type || 'text'}
      pattern={field.pattern}
      placeholder={field.placeholder || (field.type === 'tags' ? 'Comma separated' : undefined)}
      onChange={(e) => onChange(field.type === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value)}
    />
  );
}

/**
 * Server-driven list page: debounced search, multi-dropdown filters, optional date range filter,
 * full pagination bar with rows-per-page, CSV export, optional create dialog and per-row actions.
 *
 *   endpoint     GET path (list). POST goes to `createEndpoint || endpoint`.
 *   params       extra fixed query params
 *   filterKey    single dropdown filter key (backward-compatible)
 *   filters      array of { key, label, options } for multi-filter bars
 *   dateFilter   show From / To date inputs (default true)
 *   fields       create-form definition; omit for read-only pages
 *   mapCreate    (form) => request body
 *   rowActions   ({ row, reload }) => ReactNode
 */
export default function ResourcePage({
  eyebrow, title, endpoint, params, columns,
  filterKey, filterLabel = 'All', filterOptions = [],
  filters = [], dateFilter = true,
  fields, createLabel, createEndpoint, mapCreate,
  rowActions, extraActions, header, searchable = true, exportName, refreshKey,
}) {
  const toast = useToast();
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [filterValues, setFilterValues] = useState({});
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);

  const allFilters = useMemo(() => {
    const list = [...filters];
    if (filterKey && !list.some((f) => f.key === filterKey)) {
      list.unshift({ key: filterKey, label: filterLabel, options: filterOptions });
    }
    return list;
  }, [filters, filterKey, filterLabel, filterOptions]);

  useEffect(() => {
    const t = setTimeout(() => { setDebounced(query); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [query]);

  const activeFilterParams = useMemo(
    () => Object.fromEntries(Object.entries(filterValues).filter(([, v]) => v && v !== 'all')),
    [filterValues]
  );

  const path = `${endpoint}${qs({
    ...params,
    q: debounced,
    page,
    limit,
    from: fromDate || undefined,
    to: toDate || undefined,
    ...activeFilterParams,
  })}`;

  const { data, loading, error, reload } = useApi(path);
  useEffect(() => { if (refreshKey) reload(); }, [refreshKey, reload]);
  const rows = data?.items || [];
  const total = data?.total ?? rows.length;

  const hasActiveFilters = Boolean(query.trim() || fromDate || toDate || Object.keys(activeFilterParams).length);
  const resetFilters = () => {
    setQuery('');
    setDebounced('');
    setFilterValues({});
    setFromDate('');
    setToDate('');
    setPage(1);
  };

  const cols = useMemo(
    () => (rowActions ? [...columns, { key: '_actions', label: '', render: (row) => <div className="flex justify-end gap-2">{rowActions({ row, reload })}</div> }] : columns),
    [columns, rowActions, reload]
  );

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const body = Object.fromEntries(fields.map((f) => [f.name, f.type === 'tags' ? String(form[f.name] || '').split(',').map((s) => s.trim()).filter(Boolean) : form[f.name]]));
      await api(createEndpoint || endpoint, { method: 'POST', body: mapCreate ? mapCreate(body) : body });
      toast.success(`${createLabel || 'Record'} saved`);
      setOpen(false);
      setForm({});
      reload();
    } catch (err) { toast.error(err.message); } finally { setSaving(false); }
  };

  const showBar = searchable || allFilters.length > 0 || dateFilter;

  return (
    <PageShell
      eyebrow={eyebrow}
      title={title}
      actions={
        <>
          {extraActions}
          <Button variant="outline" disabled={!rows.length} onClick={() => downloadCsv(exportName || title, columns.filter((c) => c.key !== '_actions'), rows)}>
            <Download className="h-4 w-4" /> Export
          </Button>
          {fields && <Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" /> {createLabel || 'Add'}</Button>}
        </>
      }
    >
      {header}
      {showBar && (
        <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-neutral-200/80 bg-neutral-50/70 p-3">
          {searchable && (
            <div className="relative min-w-[200px] flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
              <Input
                className="h-9 bg-white pl-9 text-sm"
                placeholder={`Search ${title.toLowerCase()}...`}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
          )}

          {allFilters.map((f) => (
            <NativeSelect
              key={f.key}
              className="h-9 w-full bg-white text-sm sm:w-44"
              value={filterValues[f.key] || 'all'}
              onChange={(e) => {
                const val = e.target.value;
                setFilterValues((prev) => ({ ...prev, [f.key]: val }));
                setPage(1);
              }}
              aria-label={f.label}
            >
              <option value="all">{f.label}</option>
              {(f.options || []).map(optionOf).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </NativeSelect>
          ))}

          {dateFilter && (
            <div className="flex items-center gap-1.5">
              <Input
                type="date"
                className="h-9 w-36 bg-white text-xs"
                value={fromDate}
                onChange={(e) => { setFromDate(e.target.value); setPage(1); }}
                aria-label="From date"
                title="From date"
              />
              <span className="text-xs text-neutral-400">–</span>
              <Input
                type="date"
                className="h-9 w-36 bg-white text-xs"
                value={toDate}
                onChange={(e) => { setToDate(e.target.value); setPage(1); }}
                aria-label="To date"
                title="To date"
              />
            </div>
          )}

          {hasActiveFilters && (
            <Button type="button" variant="ghost" size="sm" className="h-9 gap-1.5 text-xs text-neutral-600" onClick={resetFilters}>
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </Button>
          )}
        </div>
      )}

      {error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error} <button className="ml-2 underline" onClick={reload}>Retry</button>
        </div>
      ) : (
        <div className={loading ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
          <DataTable columns={cols} rows={rows} empty={loading ? 'Loading...' : 'No records found'} />
        </div>
      )}

      <PaginationBar
        page={page}
        limit={limit}
        total={total}
        onPageChange={setPage}
        onLimitChange={(l) => { setLimit(l); setPage(1); }}
      />

      {fields && (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent>
            <DialogHeader><DialogTitle>{createLabel || 'Add'}</DialogTitle></DialogHeader>
            <form onSubmit={save} className="space-y-4">
              {fields.map((f) => (
                <div key={f.name} className="space-y-1.5">
                  <Label htmlFor={f.name}>{f.label}</Label>
                  <Field field={f} value={form[f.name]} onChange={(v) => setForm((s) => ({ ...s, [f.name]: v }))} />
                </div>
              ))}
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={saving}>{saving ? 'Saving...' : 'Save'}</Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </PageShell>
  );
}
