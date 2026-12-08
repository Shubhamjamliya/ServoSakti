import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { api } from '@/shared/lib/api';
import { cn } from '@/shared/lib/utils';

/**
 * Tap-to-select chips for the product categories a service company services. New requests are offered to a
 * company only when the product's category is one of these. Categories come from the admin's product catalogue.
 */
export default function CategoryPicker({ value = [], onChange, accent = '#0066ff' }) {
  const [options, setOptions] = useState(null);
  useEffect(() => {
    api('/auth/service-categories').then((d) => setOptions(d.items || [])).catch(() => setOptions([]));
  }, []);
  // keep any saved category the catalogue no longer lists, so it can still be removed
  const all = [...new Set([...(options || []), ...value])];
  const toggle = (c) => onChange(value.includes(c) ? value.filter((x) => x !== c) : [...value, c]);

  if (!options) return <p className="text-[12px] text-slate-500">Loading categories...</p>;
  if (!all.length) return <p className="text-[12px] text-slate-500">No product categories are set up yet.</p>;
  return (
    <div className="flex flex-wrap gap-2">
      {all.map((c) => {
        const on = value.includes(c);
        return (
          <button
            key={c} type="button" onClick={() => toggle(c)} aria-pressed={on}
            className={cn('inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-[12.5px] font-semibold transition', on ? 'text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300')}
            style={on ? { background: accent, borderColor: accent } : undefined}
          >
            {on && <Check className="h-3.5 w-3.5" />}{c}
          </button>
        );
      })}
    </div>
  );
}
