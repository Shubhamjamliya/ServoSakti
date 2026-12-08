const EngineerHold = require('../models/EngineerHold');
const Setting = require('../models/Setting');
const { ApiError, money } = require('../utils/helpers');
const payments = require('./payment.service');
const { notifyAdmins, audit } = require('./realtime');

/**
 * Urgent-job hold. Before an engineer accepts an urgent request they pay a fixed amount (Admin → Settings) through
 * Razorpay. The platform keeps it; the admin later pays it back outside the app and marks it "returned" here.
 */

const isUrgent = (sr) => sr?.slot === 'urgent' || sr?.priority === 'Urgent';
const holdAmount = async () => money((await Setting.get()).pricing?.urgentHoldAmount || 0);

/** Amount this engineer must hold for this request (0 = none), and whether it is already paid. */
async function holdFor(sr, engineerId) {
  const amount = isUrgent(sr) ? await holdAmount() : 0;
  if (!amount) return { amount: 0, paid: true };
  const paid = await EngineerHold.exists({ engineerId, serviceRequestId: sr._id, status: { $in: ['held', 'returned'] } });
  return { amount, paid: !!paid };
}

/** Razorpay order for the hold. Reuses an unpaid order for the same request so a retry does not stack orders. */
async function startHold(sr, log, engineer) {
  const { amount, paid } = await holdFor(sr, engineer._id);
  if (!amount) throw new ApiError(400, 'This request does not need a hold');
  if (paid) throw new ApiError(409, 'You have already paid the hold for this request');
  let hold = await EngineerHold.findOne({ engineerId: engineer._id, serviceRequestId: sr._id, status: 'created', amount });
  if (!hold) {
    hold = new EngineerHold({ engineerId: engineer._id, engineerName: engineer.name, serviceRequestId: sr._id, srNumber: sr.srNumber, logId: log._id, amount, provider: payments.live() ? 'razorpay' : 'mock' });
    const order = await payments.createRawOrder({ amount, receipt: hold._id, notes: { purpose: 'urgent_hold', serviceRequestId: String(sr._id), engineerId: String(engineer._id) } });
    Object.assign(hold, order);
    await hold.save();
  }
  const { businessSetup } = await Setting.get();
  return {
    paymentId: hold._id, orderId: hold.orderId, amount: Math.round(amount * 100), currency: 'INR', mock: hold.provider === 'mock',
    keyId: hold.provider === 'razorpay' ? payments.keys().id : undefined,
    name: businessSetup?.companyName || 'Aftenza', description: `Urgent job hold · ${sr.srNumber}`,
    prefill: { name: engineer.name, contact: engineer.phone, email: engineer.email },
  };
}

/** Paid → held. Atomic, so the Checkout callback and the webhook can never both confirm it. */
async function markHeld(holdId, rzpPaymentId) {
  const hold = await EngineerHold.findOneAndUpdate({ _id: holdId, status: 'created' }, { status: 'held', paidAt: new Date(), paymentId: rzpPaymentId }, { new: true });
  return hold || EngineerHold.findById(holdId);
}

const markHeldByOrder = async (orderId, rzpPaymentId) => {
  const hold = await EngineerHold.findOne({ orderId, status: 'created' }).select('_id').lean();
  return hold ? markHeld(hold._id, rzpPaymentId) : null;
};

/** Checkout success callback from the engineer app. */
async function verifyHold({ paymentId, razorpay_order_id: orderId, razorpay_payment_id: rzpPaymentId, razorpay_signature: signature }, engineer) {
  const hold = await EngineerHold.findOne({ _id: paymentId, engineerId: engineer._id });
  if (!hold) throw new ApiError(404, 'Hold payment not found');
  if (hold.status !== 'created') return hold;
  if (hold.provider === 'razorpay' && (orderId !== hold.orderId || !payments.signatureOk(orderId, rzpPaymentId, signature))) throw new ApiError(400, 'Payment could not be verified');
  return markHeld(hold._id, rzpPaymentId || `mock_pay_${hold._id}`);
}

/** After the claim: did this engineer's hold buy the job? A hold paid for a job someone else took must be returned. */
async function settleAfterAccept(sr, engineerId, won) {
  const hold = await EngineerHold.findOneAndUpdate({ engineerId, serviceRequestId: sr._id, status: 'held' }, { won }, { new: true });
  if (hold && !won) await notifyAdmins('Hold to return', `${hold.engineerName} paid ₹${hold.amount} for ${sr.srNumber} but someone else accepted first. Return it from Engineers.`, 'approval');
  return hold;
}

/** Admin paid the hold back outside the app: only the status changes, no money moves. */
async function markReturned(id, user, note) {
  const hold = await EngineerHold.findOneAndUpdate({ _id: id, status: 'held' }, { status: 'returned', returnedAt: new Date(), returnedBy: user.id, returnNote: note }, { new: true });
  if (!hold) throw new ApiError(409, 'Only a held amount can be marked returned');
  audit(user, 'hold.returned', 'EngineerHold', hold._id, { amount: hold.amount, note });
  return hold;
}

/** ₹ currently held (paid, not yet returned) per engineer. */
async function heldMap(engineerIds) {
  const rows = await EngineerHold.aggregate([
    { $match: { engineerId: { $in: engineerIds }, status: 'held' } },
    { $group: { _id: '$engineerId', amount: { $sum: '$amount' }, n: { $sum: 1 } } },
  ]);
  return new Map(rows.map((r) => [String(r._id), { amount: money(r.amount), count: r.n }]));
}

module.exports = { isUrgent, holdFor, startHold, verifyHold, markHeld, markHeldByOrder, settleAfterAccept, markReturned, heldMap };
