// Each app calls configure() once at startup (see src/app/_layout.tsx) with its role and API URL.
// Kept as runtime config rather than process.env so this package works the same from either app.

export type Role = 'customer' | 'engineer';

type Config = { role: Role; apiUrl: string; mapsKey?: string };

let config: Config = { role: 'customer', apiUrl: '' };

export function configure(next: Config) {
  config = { ...next, apiUrl: next.apiUrl.replace(/\/+$/, '') };
}

export const appRole = () => config.role;
/** e.g. https://aftenza.com/api */
export const apiUrl = () => config.apiUrl;
/** Google Maps JavaScript API key, used by the web build's maps only (native maps use the key in app.config). */
export const mapsKey = () => config.mapsKey || '';
/** Socket.io lives on the same host as the API, without the /api suffix. */
export const socketUrl = () => config.apiUrl.replace(/\/api$/, '');
