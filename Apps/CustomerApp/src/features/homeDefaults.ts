import type { Href } from 'expo-router';

// Defaults for the customer home screen. Admin → Customer App overrides any of these.
export const DEFAULT_SUBTITLE = 'Manage your products, raise service requests and track them in real time.';

export const DEFAULT_BANNERS = [
  { image: 'https://res.cloudinary.com/l9shqktb/image/upload/v1793634278/aftenza/banners/banner_service.jpg' },
  { image: 'https://res.cloudinary.com/l9shqktb/image/upload/v1793634280/aftenza/banners/banner_parts.jpg' },
  { image: 'https://res.cloudinary.com/l9shqktb/image/upload/v1793634283/aftenza/banners/banner_tracking.jpg' },
];

type Quick = { key: string; label: string; image: any; href: Href; tile: string };

// `image` is a bundled asset (number) or, once the admin uploads one, a URL string.
export const QUICK_ACTIONS: Quick[] = [
  { key: 'request', label: 'Raise a Service Request', image: require('@aftenza/shared/assets/images/customer/action-request.svg'), href: { pathname: '/service-requests', params: { new: 'true' } }, tile: '#eef4ff' },
  { key: 'product', label: 'Register Your Product', image: require('@aftenza/shared/assets/images/customer/action-product.svg'), href: '/products', tile: '#ebf8f2' },
  { key: 'warranty', label: 'Check Warranty', image: require('@aftenza/shared/assets/images/customer/action-warranty.svg'), href: '/products', tile: '#fff3ea' },
  { key: 'history', label: 'My Service History', image: require('@aftenza/shared/assets/images/customer/action-history.svg'), href: '/history', tile: '#f2eefd' },
];

/** Defaults merged with what the admin saved (blank fields fall back to the default). */
export function resolveHome(saved: any) {
  const banners: { image: string }[] = (saved?.banners?.length ? saved.banners : DEFAULT_BANNERS)
    .map((b: any, i: number) => ({ ...b, image: b.image || DEFAULT_BANNERS[i % DEFAULT_BANNERS.length].image }));
  const quick = QUICK_ACTIONS.map((q) => {
    const s = (saved?.quickActions || []).find((x: any) => x.key === q.key) || {};
    // admin images are web paths or URLs; relative /images/... paths only exist on the website
    const image = s.image && /^https?:/.test(s.image) ? { uri: s.image } : q.image;
    return { ...q, label: s.label || q.label, image };
  });
  return { subtitle: saved?.subtitle || DEFAULT_SUBTITLE, banners, quick };
}
