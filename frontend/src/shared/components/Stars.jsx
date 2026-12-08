import { Star } from 'lucide-react';

/** Average rating as "★ 4.3 (12)", or a dash when nobody has rated yet. */
export default function Stars({ avg, n }) {
  if (avg == null) return <span className="text-neutral-400">—</span>;
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
      <b>{avg}</b>
      <span className="text-[11px] text-neutral-500">({n})</span>
    </span>
  );
}
