// Product thumbnail with a fallback picture for known categories (same rules as the web).

const IMG = {
  battery: require('../assets/images/products/battery.svg'),
  dgSet: require('../assets/images/products/dg-set.jpg'),
  ac: require('../assets/images/products/air-conditioner.jpg'),
  inverter: require('../assets/images/products/inverter.jpg'),
  pump: require('../assets/images/products/water-pump.jpg'),
};

/** An expo-image source: the uploaded photo, or a bundled category picture. */
export function resolveProductImage(p: any): any {
  const img = p?.images?.[0];
  if (img && /^(https?:|data:)/.test(img)) return { uri: img };

  const text = `${p?.brand || ''} ${p?.model || ''} ${p?.category || ''}`.toLowerCase();
  if (text.includes('battery') || text.includes(' ah') || text.includes('tubular')) return IMG.battery;
  if (text.includes('generator') || text.includes('dg set') || text.includes('dg-set') || text.includes('dg9') || text.includes('ss-125')) return IMG.dgSet;
  if (text.includes('ac') || text.includes('air conditioner') || text.includes('voltas') || text.includes('split')) return IMG.ac;
  if (text.includes('inverter') || text.includes('zelio') || text.includes('ups') || text.includes('luminous')) return IMG.inverter;
  if (text.includes('pump') || text.includes('kirloskar') || text.includes('motor') || text.includes('monoblock')) return IMG.pump;
  return IMG.dgSet;
}

export const WARRANTY_CONFIG: Record<string, { label: string; pill: string; dot: string }> = {
  'In Warranty': { label: 'Under Warranty', pill: 'bg-[#e8f7ee] text-[#137a43] border border-[#c1e7ce]', dot: 'bg-[#1f9d55]' },
  'Expiring Soon': { label: 'Expiring Soon', pill: 'bg-[#fff8eb] text-[#b45309] border border-[#fde68a]', dot: 'bg-[#d97706]' },
  Expired: { label: 'Warranty Expired', pill: 'bg-[#fef2f2] text-[#b91c1c] border border-[#fecaca]', dot: 'bg-[#dc2626]' },
  Unknown: { label: 'Warranty Unknown', pill: 'bg-slate-50 text-slate-600 border border-slate-200', dot: 'bg-slate-400' },
};
