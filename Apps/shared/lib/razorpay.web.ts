import { api } from './api';
import type { ServerPayment } from './razorpay';

export type { ServerPayment } from './razorpay';

let loading: Promise<void> | null = null;
const loadCheckout = () => {
  if ((window as any).Razorpay) return Promise.resolve();
  loading ||= new Promise<void>((resolve, reject) => {
    const s = Object.assign(document.createElement('script'), { src: 'https://checkout.razorpay.com/v1/checkout.js', async: true });
    s.onload = () => resolve();
    s.onerror = () => { loading = null; reject(new Error('Could not load Razorpay. Check your connection and try again.')); };
    document.body.appendChild(s);
  });
  return loading;
};

/** Web: Razorpay checkout.js, same as the web panels. */
export async function payWith(payment: ServerPayment, verifyPath = '/payments/verify') {
  if (payment.mock) return api(verifyPath, { method: 'POST', body: { paymentId: payment.paymentId } });
  await loadCheckout();
  return new Promise((resolve, reject) => {
    const rzp = new (window as any).Razorpay({
      key: payment.keyId,
      order_id: payment.orderId,
      amount: payment.amount,
      currency: payment.currency,
      name: payment.name,
      description: payment.description,
      prefill: payment.prefill,
      theme: { color: '#1456d8' },
      handler: (res: any) => api(verifyPath, { method: 'POST', body: { paymentId: payment.paymentId, ...res } }).then(resolve, reject),
      modal: { ondismiss: () => reject(new Error('Payment was not completed')) },
    });
    rzp.on('payment.failed', (r: any) => reject(new Error(r.error?.description || 'Payment failed')));
    rzp.open();
  });
}
