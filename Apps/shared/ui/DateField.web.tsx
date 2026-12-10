import { createElement } from 'react';
import { cn } from '../lib/utils';

const toLocalInput = (iso: string) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

/** Web: the browser's own date input, same as the web panels. */
export function DateField({ value, onChange, min, max, mode = 'date', className }: {
  value?: string;
  onChange: (v: string) => void;
  placeholder?: string;
  min?: Date;
  max?: Date;
  mode?: 'date' | 'datetime';
  className?: string;
}) {
  const dt = mode === 'datetime';
  const fmt = (d?: Date) => (d ? (dt ? toLocalInput(d.toISOString()) : d.toISOString().slice(0, 10)) : undefined);
  return createElement('input', {
    type: dt ? 'datetime-local' : 'date',
    value: value ? (dt ? toLocalInput(value) : value.slice(0, 10)) : '',
    min: fmt(min),
    max: fmt(max),
    onChange: (e: any) => onChange(dt && e.target.value ? new Date(e.target.value).toISOString() : e.target.value),
    className: cn('h-11 w-full rounded-xl border border-[#d8e0ed] bg-white px-3 text-[14px] text-[#0b1324] outline-none', className),
    style: { fontFamily: 'PlusJakartaSans_500Medium' },
  });
}
