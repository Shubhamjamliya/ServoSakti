import { api } from './api';

// Native Razorpay SDK (Apps/STORE_SUBMISSION_GUIDELINES.md §5: no WebView checkout on native, so UPI apps open).
// It is a native module: present in development / preview / store builds, absent in Expo Go.

export type ServerPayment = {
  paymentId: string;
  mock?: boolean;
  keyId: string;
  orderId: string;
  amount: number;
  currency: string;
  name?: string;
  description?: string;
  prefill?: { name?: string; email?: string; contact?: string };
};

function loadSdk() {
  try {
    // required lazily: importing it in Expo Go (no native module) would crash at startup
    return require('react-native-razorpay').default as { open: (o: object) => Promise<any> };
  } catch {
    return null;
  }
}

/**
 * Opens Razorpay Checkout for a payment the server created and confirms it with the server.
 * When the server runs without Razorpay keys (development) it returns `mock: true` and the payment is confirmed directly.
 * `verifyPath`: where the server confirms it (customer payments by default; engineers' urgent-job holds elsewhere).
 */
export async function payWith(payment: ServerPayment, verifyPath = '/payments/verify') {
  if (payment.mock) return api(verifyPath, { method: 'POST', body: { paymentId: payment.paymentId } });
  const sdk = loadSdk();
  if (!sdk) throw new Error('Online payment needs the installed Aftenza app (it is not available in Expo Go).');
  let res: any;
  try {
    res = await sdk.open({
      key: payment.keyId,
      order_id: payment.orderId,
      amount: payment.amount,
      currency: payment.currency,
      name: payment.name,
      description: payment.description,
      prefill: payment.prefill,
      theme: { color: '#1456d8' },
    });
  } catch (e: any) {
    // code 2 / "cancelled": the user closed the sheet
    const msg = e?.description || e?.error?.description;
    throw new Error(msg && !/cancel/i.test(msg) ? msg : 'Payment was not completed');
  }
  return api(verifyPath, { method: 'POST', body: { paymentId: payment.paymentId, ...res } });
}
