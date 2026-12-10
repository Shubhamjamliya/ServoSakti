import { api } from '@aftenza/shared/lib/api';
import { payWith } from '@aftenza/shared/lib/razorpay';

/**
 * Accepts or rejects a job offer. An urgent job first needs the hold paid through Razorpay; this pays it (when not
 * paid yet) and then accepts, so the engineer taps once. Throws with the server's message on failure.
 */
export async function respondToOffer(offer: any, accept: boolean, reason?: string) {
  if (!accept) return api(`/dispatch/offers/${offer._id}/reject`, { method: 'POST', body: { reason: reason || 'Declined by engineer' } });
  if (offer.hold?.amount > 0 && !offer.hold.paid) {
    const checkout = await api(`/dispatch/offers/${offer._id}/hold`, { method: 'POST' });
    await payWith(checkout, '/dispatch/holds/verify');
  }
  return api(`/dispatch/offers/${offer._id}/accept`, { method: 'POST', body: {} });
}

/** Label for the accept button: urgent jobs show what will be paid first. */
export const acceptLabel = (offer: any) => (offer.hold?.amount > 0 && !offer.hold.paid ? `Pay ₹${offer.hold.amount} & accept` : 'Accept');
