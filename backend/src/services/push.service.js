const { initializeApp, cert, getApps } = require('firebase-admin/app');
const { getMessaging } = require('firebase-admin/messaging');
const { MODEL_BY_ROLE } = require('../models/accounts');

// Reads the service account from FIREBASE_SERVICE_ACCOUNT (single-line JSON). Push is skipped silently when it is not configured.
let app = null;
function getApp() {
  if (app) return app;
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) return null;
  try {
    app = getApps()[0] || initializeApp({ credential: cert(JSON.parse(raw)) });
  } catch (e) {
    console.error('Firebase init failed:', e.message);
    return null;
  }
  return app;
}

// Where a tapped notification should open, by account role and notification type. Falls back to the role's home.
const HOME = { admin: '/admin', oem: '/oem', vendor_owner: '/vendor', engineer: '/engineer', customer: '/customer' };
const LINKS = {
  offer: { engineer: '/engineer/jobs', vendor_owner: '/vendor/outside-requests' },
  assignment: { engineer: '/engineer/jobs' },
  service: { customer: '/customer/tracking', oem: '/oem/service-requests', admin: '/admin/service-requests', vendor_owner: '/vendor/local-calls' },
  review: { engineer: '/engineer/jobs', oem: '/oem/service-requests', vendor_owner: '/vendor/local-calls', admin: '/admin/service-requests' },
  sla: { oem: '/oem/sla-tat', vendor_owner: '/vendor/local-calls', admin: '/admin/service-requests' },
  payment: { engineer: '/engineer/earnings', vendor_owner: '/vendor/earnings' },
  dispute: { admin: '/admin/disputes', vendor_owner: '/vendor/disputes' },
  incentive: { engineer: '/engineer/earnings', admin: '/admin/incentives' },
  approval: { admin: '/admin/approvals' },
  complaint: { customer: '/customer/complaints', admin: '/admin/service-requests' },
  warranty: { customer: '/customer/product-passport' },
  otp: { customer: '/customer/tracking' },
  dispatch: { admin: '/admin/dispatch' },
  new_call: { vendor_owner: '/vendor/local-calls' },
  quote: { customer: '/customer/tracking', engineer: '/engineer/jobs' },
  refund: { customer: '/customer/wallet', admin: '/admin/refunds' },
  wallet: { engineer: '/engineer/earnings', vendor_owner: '/vendor/wallet', admin: '/admin/wallets' },
  withdrawal: { engineer: '/engineer/earnings', vendor_owner: '/vendor/wallet', admin: '/admin/withdrawals' },
  plan: { customer: '/customer/product-passport' },
  transfer: { customer: '/customer/product-passport', admin: '/admin/product-approvals' },
  claim: { oem: '/oem/warranty-claims', admin: '/admin/warranty-claims' },
};
// these need an answer quickly: the alert stays on screen and vibrates until the user acts
const URGENT = ['offer', 'assignment', 'new_call'];
const linkFor = (role, type) => LINKS[type]?.[role] || HOME[role] || '/';

const strings = (data) => Object.fromEntries(Object.entries(data || {}).map(([k, v]) => [k, String(v)]));
const webAlert = (title, body, type) => ({ title, body, icon: '/favicon.svg', ...(URGENT.includes(type) && { requireInteraction: true, vibrate: [400, 200, 400, 200, 400], tag: `${type}`, renotify: true }) });

/**
 * Engineer job offer. Android: data-only, so the engineer app's background task wakes even when the app was killed
 * and rings + shows the offer card itself (Apps/EngineerApp/src/features/offerAlerts.tsx). The data has no
 * `title` / `body` keys on purpose: with them expo-notifications would also show a plain notification.
 * Web panel and iOS still get a normal alert from their own blocks.
 */
const buildOfferMessage = (tokens, { title, body, data }, role) => ({
  tokens,
  data: { ...strings(data), link: linkFor(role, data?.type), offerTitle: String(title), offerBody: String(body || '') },
  android: { priority: 'high', ttl: 10 * 60 * 1000 },
  apns: { headers: { 'apns-priority': '10' }, payload: { aps: { alert: { title, body }, sound: 'default' } } },
  webpush: { headers: { Urgency: 'high' }, notification: webAlert(title, body, data?.type) },
});

/** FCM message body with per-platform options so Android/iOS/web all show it as a high-priority alert. */
const buildMessage = (tokens, payload, role) => (role === 'engineer' && payload.data?.type === 'offer' ? buildOfferMessage(tokens, payload, role) : buildAlertMessage(tokens, payload, role));

const buildAlertMessage = (tokens, { title, body, data }, role) => ({
  tokens,
  notification: { title, body },
  data: { ...strings(data), link: linkFor(role, data?.type), title: String(title), body: String(body || '') },
  // Engineer app: assignments go to its 'offers' channel, which rings with the bundled ring.wav (Apps/shared/lib/push.ts)
  android: { priority: 'high', notification: role === 'engineer' && data?.type === 'assignment' ? { channelId: 'offers', sound: 'ring' } : { channelId: 'servoshakti', sound: 'default' } },
  apns: { headers: { 'apns-priority': '10' }, payload: { aps: { sound: 'default' } } },
  webpush: { headers: { Urgency: 'high' }, notification: { icon: '/favicon.svg', ...(URGENT.includes(data?.type) && { requireInteraction: true, vibrate: [400, 200, 400, 200, 400], tag: `${data.type}` , renotify: true }) } },
});

const isUnregistered = (error) => ['messaging/registration-token-not-registered', 'messaging/invalid-registration-token'].includes(error?.code);

// FCM multicast caps at 500 tokens per request.
const FCM_BATCH_SIZE = 500;

/** Sends to a flat token list in batches and returns the tokens FCM rejected as dead (uninstalled app, revoked permission). */
async function sendToTokens(tokens, payload, role) {
  const firebaseApp = getApp();
  if (!firebaseApp || !tokens.length) return [];
  const messaging = getMessaging(firebaseApp);
  const invalid = [];
  for (let i = 0; i < tokens.length; i += FCM_BATCH_SIZE) {
    const batch = tokens.slice(i, i + FCM_BATCH_SIZE);
    const result = await messaging.sendEachForMulticast(buildMessage(batch, payload, role));
    result.responses.forEach((r, idx) => { if (!r.success && isUnregistered(r.error)) invalid.push(batch[idx]); });
  }
  return invalid;
}

/** Pushes to every device of the given accounts (ids may belong to any role collection) and prunes dead tokens. */
async function sendPushToAccounts(accountIds, payload) {
  if (!getApp()) return;
  const ids = [...new Set((accountIds || []).filter(Boolean).map(String))];
  if (!ids.length) return;
  for (const [role, Model] of Object.entries(MODEL_BY_ROLE)) {
    const accounts = await Model.find({ _id: { $in: ids }, fcmTokens: { $exists: true, $ne: [] } }).select('+fcmTokens').lean();
    const tokens = [...new Set(accounts.flatMap((a) => a.fcmTokens))];
    const invalid = await sendToTokens(tokens, payload, role);
    if (invalid.length) await Model.updateMany({ _id: { $in: accounts.map((a) => a._id) } }, { $pullAll: { fcmTokens: invalid } });
  }
}

/**
 * Silent data-only push to engineers' phones (no alert anywhere), e.g. "offer_closed" so a ringing offer card
 * disappears at once when someone else accepted or it expired.
 */
async function sendSilentToEngineers(engineerIds, data) {
  const firebaseApp = getApp();
  const ids = [...new Set((engineerIds || []).filter(Boolean).map(String))];
  if (!firebaseApp || !ids.length) return;
  const Model = MODEL_BY_ROLE.engineer;
  const accounts = await Model.find({ _id: { $in: ids }, fcmTokens: { $exists: true, $ne: [] } }).select('+fcmTokens').lean();
  const tokens = [...new Set(accounts.flatMap((a) => a.fcmTokens))];
  const messaging = getMessaging(firebaseApp);
  for (let i = 0; i < tokens.length; i += FCM_BATCH_SIZE) {
    await messaging.sendEachForMulticast({ tokens: tokens.slice(i, i + FCM_BATCH_SIZE), data: strings(data), android: { priority: 'high', ttl: 5 * 60 * 1000 } });
  }
}

/** Admin broadcast: every active account of the given roles that has a saved token. */
async function sendPushToRoles(roles, payload) {
  if (!getApp()) return;
  for (const role of roles) {
    const Model = MODEL_BY_ROLE[role];
    if (!Model) continue;
    const accounts = await Model.find({ active: { $ne: false }, fcmTokens: { $exists: true, $ne: [] } }).select('+fcmTokens').lean();
    const tokens = [...new Set(accounts.flatMap((a) => a.fcmTokens))];
    const invalid = await sendToTokens(tokens, payload, role);
    if (invalid.length) await Model.updateMany({}, { $pullAll: { fcmTokens: invalid } });
  }
}

async function registerToken(role, accountId, token) {
  const Model = MODEL_BY_ROLE[role];
  if (!Model || !token) return;
  // A device token belongs to one account at a time (shared phone, logout/login as someone else).
  await Promise.all(Object.values(MODEL_BY_ROLE).map((M) => M.updateMany({ fcmTokens: token }, { $pull: { fcmTokens: token } })));
  await Model.findByIdAndUpdate(accountId, { $addToSet: { fcmTokens: token } });
}

async function unregisterToken(role, accountId, token) {
  const Model = MODEL_BY_ROLE[role];
  if (!Model || !token) return;
  await Model.findByIdAndUpdate(accountId, { $pull: { fcmTokens: token } });
}

module.exports = { sendPushToAccounts, sendPushToRoles, sendSilentToEngineers, registerToken, unregisterToken };
