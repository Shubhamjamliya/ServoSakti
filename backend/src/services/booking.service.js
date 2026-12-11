const ServiceRequest = require('../models/ServiceRequest');
const ProductPassport = require('../models/ProductPassport');
const FieldReport = require('../models/FieldReport');
const DispatchLog = require('../models/DispatchLog');
const Payment = require('../models/Payment');
const Payout = require('../models/Payout');
const Setting = require('../models/Setting');
const { ApiError } = require('../utils/helpers');
const { billForState, stateOf, resolveCoverage, money, isQuoteBased } = require('./pricing.service');
const payments = require('./payment.service');
const coupons = require('./coupon.service');
const settlement = require('./settlement.service');
const dispatch = require('./dispatch.service');
const { notify, notifyAdmins, notifyCompany, audit } = require('./realtime');

/**
 * The money side of a job after booking: confirming a paid booking, revised quotes on site, rejection / no-show,
 * cancellation fees and rescheduling. Rule: any increase needs the customer's approval; any decrease is applied
 * and refunded automatically; after a job is closed the price can only go down.
 */

const OPEN_BEFORE_VISIT = ['pending_payment', 'created', 'verified', 'offered', 'unassigned', 'assigned'];

/** A quote still waiting for the admin (above the approval limit) or the customer. Payment and closure wait for it. */
const quoteOpen = (sr) => ['pending', 'admin_review'].includes(sr.quote?.status);
const DAY = 86400000;

/** A prepaid (or partly prepaid) booking was paid: release it to verification and dispatch. */
async function confirmBooking(sr) {
  sr.status = 'created';
  await sr.save();
  if (sr.customerId) await notify([sr.customerId], 'Booking confirmed', `${sr.srNumber}: payment received, we will assign an engineer shortly`, 'service');
  // OEM products wait for the OEM's approval; the rest are dispatched now
  await dispatch.route(sr, { id: sr.customerId, role: 'customer' });
  return sr;
}

/** Puts a new on-site state on the job (subtype, job type, parts, coverage) with its bill. */
function applyState(sr, state, bill) {
  Object.assign(sr, {
    subtypeId: state.subtypeId, subtypeName: state.subtypeName, jobType: state.jobType, coverage: state.coverage, subscriptionId: state.subscriptionId || undefined,
    labour: state.labour || [], parts: state.parts || [], repair: !!state.repair, damage: !!state.damage,
  });
  sr.warranty = state.coverage === 'warranty' ? 'warranty' : 'non_warranty';
  sr.bill = { ...bill, upfront: sr.bill?.upfront };
  sr.markModified('bill');
}

/** Coverage follows the job type: a PM booked under no cover can become a breakdown that IS under warranty, and the reverse. */
async function coverageFor(sr, jobType) {
  if (jobType === sr.jobType) return { coverage: sr.coverage, subscriptionId: sr.subscriptionId };
  const passport = sr.passportId ? await ProductPassport.findById(sr.passportId).lean() : null;
  const at = sr.priceSnapshot?.at ? new Date(sr.priceSnapshot.at) : sr.createdAt;
  const { coverage, subscription } = await resolveCoverage(passport, jobType, at);
  return { coverage, subscriptionId: subscription?._id || null };
}

/** Starts the customer's approval window on a quote and tells them. */
async function sendQuoteToCustomer(sr) {
  const { pricing } = await Setting.get();
  const now = new Date();
  sr.quote = { ...sr.quote, status: 'pending', sentAt: now, expiresAt: new Date(now.getTime() + (pricing.approvalWindowMinutes || 30) * 60000) };
  sr.markModified('quote');
  await sr.save();
  if (sr.customerId) await notify([sr.customerId], 'Approve the quote', `${sr.srNumber}: ₹${sr.quote.oldTotal} → ₹${sr.quote.newTotal} (${sr.quote.reason}). Approve or reject in the app within ${pricing.approvalWindowMinutes || 30} minutes.`, 'quote');
}

/**
 * The engineer reported new facts or quoted work. The system re-prices: lower → applied and refunded at once; higher →
 * a quote the customer must approve before work continues. A quote above Settings → quoteApprovalLimit goes to the
 * admin first.
 */
async function proposeChange(sr, next, { reason, changes = [], actor }) {
  if (!sr.bill) throw new ApiError(409, 'This job has no customer price to revise');
  if (sr.quote?.status === 'pending') throw new ApiError(409, 'A revised price is already waiting for the customer');
  if (sr.quote?.status === 'admin_review') throw new ApiError(409, 'Your quote is waiting for the admin\'s approval');
  const base = stateOf(sr);
  const cover = next.jobType && next.jobType !== sr.jobType ? await coverageFor(sr, next.jobType) : {};
  const state = { ...base, ...cover, ...next };
  const { bill } = await billForState(sr, state);
  await payments.syncBill(sr);
  const oldTotal = sr.bill.total;
  const now = new Date();
  if (bill.total > oldTotal) {
    const { pricing } = await Setting.get();
    sr.quote = { status: 'pending', reason, changes, state, bill, oldTotal, newTotal: bill.total, createdAt: now, by: actor?.id };
    const limit = Number(pricing.quoteApprovalLimit) || 0;
    if (limit > 0 && bill.total > limit) {
      sr.quote.status = 'admin_review';
      sr.markModified('quote');
      await sr.save();
      audit(actor, 'sr.quote.create', 'ServiceRequest', sr._id, { oldTotal, newTotal: bill.total, reason, adminReview: true });
      await notifyAdmins('Quote needs approval', `${sr.srNumber}: ₹${bill.total} quote is above the ₹${limit} limit (${reason})`, 'quote');
      if (sr.engineerId) await notify([sr.engineerId], 'Quote sent to admin', `${sr.srNumber}: ₹${bill.total} is above ₹${limit}, so the admin approves it before the customer sees it`, 'quote');
      return { applied: false, quote: sr.quote };
    }
    await sendQuoteToCustomer(sr);
    audit(actor, 'sr.quote.create', 'ServiceRequest', sr._id, { oldTotal, newTotal: bill.total, reason });
    return { applied: false, quote: sr.quote };
  }
  applyState(sr, state, bill);
  sr.quote = { status: 'applied', reason, changes, oldTotal, newTotal: bill.total, createdAt: now };
  sr.markModified('quote');
  await payments.settleExcess(sr, 'Price lower after the on-site check');
  await sr.save();
  audit(actor, 'sr.quote.apply', 'ServiceRequest', sr._id, { oldTotal, newTotal: bill.total, reason });
  if (bill.total < oldTotal && sr.customerId) await notify([sr.customerId], 'Price reduced', `${sr.srNumber}: ₹${oldTotal} → ₹${bill.total} (${reason})`, 'quote');
  return { applied: true };
}

/** Customer approves or rejects the revised price. Rejecting ends the job with only the visit charge. */
async function respondQuote(sr, decision, actor) {
  if (sr.quote?.status !== 'pending') throw new ApiError(409, 'There is no revised price waiting for you');
  if (new Date(sr.quote.expiresAt) < new Date()) throw new ApiError(409, 'This revised price has expired');
  const quote = { ...sr.quote, respondedAt: new Date() };
  if (decision === 'approve') {
    applyState(sr, quote.state, quote.bill);
    sr.quote = { ...quote, status: 'approved' };
    sr.markModified('quote');
    await payments.syncBill(sr);
    await sr.save();
    audit(actor, 'sr.quote.approve', 'ServiceRequest', sr._id, { newTotal: quote.newTotal });
    if (sr.engineerId) await notify([sr.engineerId], 'Customer approved', `${sr.srNumber}: revised price ₹${quote.newTotal} approved, continue the work`, 'quote');
    return sr;
  }
  if (decision !== 'reject') throw new ApiError(400, 'decision must be approve or reject');
  sr.quote = { ...quote, status: 'rejected' };
  sr.markModified('quote');
  audit(actor, 'sr.quote.reject', 'ServiceRequest', sr._id, { newTotal: quote.newTotal });
  await failWithVisitCharge(sr, 'Customer rejected the quote', actor);
  await afterQuoteLost(sr);
  return sr;
}

/** Admin approves a quote above the limit (it then goes to the customer) or sends it back to the engineer. */
async function reviewQuote(sr, decision, actor, note) {
  if (sr.quote?.status !== 'admin_review') throw new ApiError(409, 'There is no quote waiting for the admin');
  audit(actor, `sr.quote.admin_${decision}`, 'ServiceRequest', sr._id, { newTotal: sr.quote.newTotal, note });
  if (decision === 'approve') {
    sr.quote = { ...sr.quote, adminApprovedBy: actor?.id, adminNote: note };
    await sendQuoteToCustomer(sr);
    if (sr.engineerId) await notify([sr.engineerId], 'Quote approved by admin', `${sr.srNumber}: sent to the customer for approval`, 'quote');
    return sr;
  }
  if (decision !== 'reject') throw new ApiError(400, 'decision must be approve or reject');
  sr.quote = { ...sr.quote, status: 'admin_rejected', adminNote: note, respondedAt: new Date() };
  sr.markModified('quote');
  await sr.save();
  if (sr.engineerId) await notify([sr.engineerId], 'Quote not approved', `${sr.srNumber}: ${note || 'the admin did not approve this quote'}. Send a revised quote.`, 'quote');
  return sr;
}

/**
 * Quotes nobody answered in time. On a visit + quote job still at the visit charge the visit ends with only that charge
 * (as if rejected); otherwise only the work already agreed is done at the agreed price.
 */
async function expireQuotes() {
  const list = await ServiceRequest.find({ 'quote.status': 'pending', 'quote.expiresAt': { $lt: new Date() } });
  for (const sr of list) {
    sr.quote = { ...sr.quote, status: 'expired' };
    sr.markModified('quote');
    const agreedWork = (sr.bill?.lines || []).some((l) => ['labour', 'part', 'service'].includes(l.kind));
    if (isQuoteBased(sr) && !agreedWork) {
      await failWithVisitCharge(sr, 'Customer did not answer the quote in time', { id: null, role: 'system' });
      await afterQuoteLost(sr);
      continue;
    }
    await sr.save();
    if (sr.engineerId) await notify([sr.engineerId], 'Revised price not approved', `${sr.srNumber}: the customer did not respond. Do only the agreed work and offer a follow-up visit.`, 'quote');
  }
  return list.length;
}

/**
 * A quote was rejected or left unanswered. The customer is asked whether anyone offered to do the work outside the app,
 * and the admin hears about engineers who lose many quotes.
 */
async function afterQuoteLost(sr) {
  sr.offAppCheck = { askedAt: new Date() };
  await sr.save();
  if (sr.customerId) await notify([sr.customerId], 'Quick check', `${sr.srNumber}: did anyone offer to do this work outside the Aftenza app? Tell us in the app — it keeps your repair covered.`, 'offapp');
  if (!sr.engineerId) return;
  const { rejectedQuoteAlert = 5 } = (await Setting.get()).pricing || {};
  const lost = await ServiceRequest.countDocuments({ engineerId: sr.engineerId, 'quote.status': { $in: ['rejected', 'expired'] }, updatedAt: { $gte: new Date(Date.now() - 30 * DAY) } });
  if (rejectedQuoteAlert > 0 && lost >= rejectedQuoteAlert && lost % rejectedQuoteAlert === 0) {
    await notifyAdmins('Many rejected quotes', `An engineer has ${lost} rejected / unanswered quotes in 30 days (latest ${sr.srNumber}). Check for work done outside the app.`, 'fraud');
  }
}

/** Customer's answer to the off-app check. "Yes" holds the visit payout and alerts the admin. */
async function answerOffAppCheck(sr, answer, note, actor) {
  if (!sr.offAppCheck?.askedAt) throw new ApiError(409, 'Nothing to answer on this request');
  if (sr.offAppCheck.answer) throw new ApiError(409, 'Already answered, thank you');
  if (!['yes', 'no'].includes(answer)) throw new ApiError(400, 'answer must be yes or no');
  sr.offAppCheck = { ...(sr.offAppCheck.toObject ? sr.offAppCheck.toObject() : sr.offAppCheck), answer, note, answeredAt: new Date() };
  if (answer === 'yes') {
    sr.flags = [...new Set([...(sr.flags || []), 'Customer reports an offer to do the work outside the app'])];
    await Payout.updateMany({ serviceRequestId: sr._id, approval: { $ne: 'approved' } }, { approval: 'held', holdReason: 'Customer reports an offer to do the work outside the app' });
    await notifyAdmins('Work offered outside the app', `${sr.srNumber}: the customer says they were offered the work outside the app${note ? ` — "${note}"` : ''}`, 'fraud');
  }
  await sr.save();
  audit(actor, 'sr.offapp', 'ServiceRequest', sr._id, { answer });
  return sr;
}

/** A new booking for a product whose quote was rejected days ago: possibly the job moved outside the app. */
async function checkRebooking(sr) {
  const match = [sr.passportId && { passportId: sr.passportId }, sr.serialNumber && { serialNumber: sr.serialNumber }].filter(Boolean);
  if (!match.length) return;
  const prev = await ServiceRequest.findOne({ _id: { $ne: sr._id }, $or: match, status: 'failed', 'quote.status': { $in: ['rejected', 'expired'] }, updatedAt: { $gte: new Date(Date.now() - 7 * DAY) } }).select('srNumber').lean();
  if (prev) await notifyAdmins('Booked again after a rejected quote', `${sr.srNumber} is for the same product as ${prev.srNumber}, whose quote was rejected in the last 7 days`, 'fraud');
}

/**
 * The engineer gives back an accepted job before reaching the site. It goes back to the service company (company
 * engineer) or to dispatch (independent), and the admin hears about engineers who do this often.
 */
async function releaseJob(sr, engineer, reason) {
  if (sr.status !== 'assigned') throw new ApiError(409, 'A job can be given back only before you check in at the site');
  if (!String(reason || '').trim()) throw new ApiError(400, 'Tell us why you are giving the job back');
  sr.releases = [...(sr.releases || []), { engineerId: engineer._id, at: new Date(), reason }];
  sr.engineerId = undefined;
  const companyJob = engineer.engineerType !== 'independent' && sr.vendorId;
  sr.status = companyJob ? 'unassigned' : 'verified';
  await sr.save();
  audit({ id: engineer._id, role: 'engineer' }, 'sr.release', 'ServiceRequest', sr._id, { reason });
  if (companyJob) await notifyCompany(sr.vendorId, 'Job given back', `${engineer.name} gave back ${sr.srNumber}: ${reason}. Assign another engineer.`, 'new_call');
  else await dispatch.startDispatch(sr, engineer._id);
  if (sr.customerId) await notify([sr.customerId], 'Finding another engineer', `${sr.srNumber}: we are assigning another engineer to your request`, 'service');
  const { releaseAlert = 3 } = (await Setting.get()).pricing || {};
  const count = await ServiceRequest.countDocuments({ releases: { $elemMatch: { engineerId: engineer._id, at: { $gte: new Date(Date.now() - 30 * DAY) } } } });
  if (releaseAlert > 0 && count >= releaseAlert) await notifyAdmins('Jobs given back often', `${engineer.name} has given back ${count} accepted jobs in 30 days (latest ${sr.srNumber}): ${reason}`, 'fraud');
  return sr;
}

/** Ends a job billing only the visit charge (rejected quote, customer not available). */
async function failWithVisitCharge(sr, reason, actor, { chargeVisit = false, noCharge = false } = {}) {
  if (sr.bill) {
    const { bill } = await billForState(sr, stateOf(sr), { visitOnly: true, chargeVisit });
    const zero = { lines: [], subtotal: 0, discount: 0, taxable: 0, gstPercent: bill.gstPercent, gst: 0, total: 0 };
    sr.bill = { ...(noCharge ? zero : bill), upfront: sr.bill.upfront };
    sr.markModified('bill');
  }
  sr.status = 'failed';
  sr.failReason = reason;
  if (sr.bill) await payments.settleExcess(sr, reason);
  await sr.save();
  const report = await FieldReport.findOne({ serviceRequestId: sr._id });
  await settlement.createPayout(sr, report, actor?.id, { failed: true });
  audit(actor, 'sr.fail', 'ServiceRequest', sr._id, { reason });
  if (sr.engineerId) await notify([sr.engineerId], 'Job ended', `${sr.srNumber}: ${reason}${sr.bill?.due ? `. Collect ₹${sr.bill.due}` : ''}`, 'service');
  if (sr.customerId) await notify([sr.customerId], 'Service visit ended', `${sr.srNumber}: ${reason}${sr.bill?.due ? `. Visit charge due: ₹${sr.bill.due}` : ''}`, 'service');
  return sr;
}

/** The urgent slot was missed (engineer arrived late): the surcharge is dropped and refunded. */
async function waiveSurcharge(sr, reason) {
  if (!sr.bill || !sr.priceSnapshot?.surcharge) return sr;
  sr.priceSnapshot = { ...sr.priceSnapshot, surcharge: null, surchargeWaived: reason };
  sr.markModified('priceSnapshot');
  const { bill } = await billForState(sr, stateOf(sr));
  applyState(sr, stateOf(sr), bill);
  await payments.settleExcess(sr, reason);
  await sr.save();
  if (sr.customerId) await notify([sr.customerId], 'Surcharge refunded', `${sr.srNumber}: ${reason}`, 'payment');
  return sr;
}

/**
 * Cancels before the visit. Customers pay a fee only when an engineer is already assigned and the slot is less than
 * the free window away (or the slot was urgent). An engineer running late makes the cancellation free.
 */
async function cancelBooking(sr, user, reason) {
  if (!OPEN_BEFORE_VISIT.includes(sr.status)) throw new ApiError(409, 'Cannot cancel at this stage');
  const { pricing } = await Setting.get();
  const now = Date.now();
  let fee = 0;
  if (user.role === 'customer' && sr.status === 'assigned' && sr.bill) {
    const at = sr.scheduledAt ? new Date(sr.scheduledAt).getTime() : now;
    const late = now > at + (pricing.lateArrivalMinutes || 60) * 60000;
    const inside = sr.slot === 'urgent' || at - now < (pricing.cancellationFreeHours ?? 2) * 3600000;
    if (inside && !late) fee = pricing.cancellationFee || 0;
  }
  sr.status = 'cancelled';
  sr.reviewNote = reason;
  sr.cancellation = { by: user.role, at: new Date(), fee, reason };
  if (sr.bill) {
    const gstPercent = sr.bill.gstPercent || 0;
    const lines = fee > 0 ? [{ code: 'cancellation', kind: 'cancellation', label: 'Late cancellation fee', qty: 1, unitPrice: fee, listAmount: fee, amount: fee, covered: false }] : [];
    const gst = money((fee * gstPercent) / 100);
    sr.bill = { lines, subtotal: fee, discount: 0, taxable: fee, gstPercent, gst, total: Math.round(fee + gst), upfront: sr.bill.upfront };
    sr.markModified('bill');
    await payments.settleExcess(sr, 'Booking cancelled');
  }
  await sr.save();
  await Payment.updateMany({ serviceRequestId: sr._id, status: 'created' }, { status: 'expired' });
  await dispatch.closeOffers(sr._id, 'Request cancelled');
  await coupons.release(sr._id); // cancelled before the visit: the coupon use goes back
  if (fee > 0 && sr.engineerId) {
    const engineerAmount = money((fee * (pricing.cancellationEngineerShare || 0)) / 100);
    await Payout.create({
      serviceRequestId: sr._id, srNumber: sr.srNumber, oemId: sr.oemId, vendorId: sr.vendorId, engineerId: sr.engineerId, brand: sr.brand, jobType: sr.jobType,
      engineerAmount, platformFee: money(fee - engineerAmount), netPayable: engineerAmount, history: [{ status: 'created', at: new Date(), by: user.id, note: 'Late cancellation fee share' }],
    });
  }
  audit(user, 'sr.cancel', 'ServiceRequest', sr._id, { reason, fee });
  if (sr.engineerId) await notify([sr.engineerId], 'Job cancelled', `${sr.srNumber} was cancelled by the ${user.role}`, 'service');
  return sr;
}

/** Customer moves the visit. Price stays as booked. */
async function reschedule(sr, scheduledAt, user) {
  if (!OPEN_BEFORE_VISIT.filter((s) => s !== 'pending_payment').includes(sr.status)) throw new ApiError(409, 'Cannot reschedule at this stage');
  if (sr.slot === 'urgent') throw new ApiError(409, 'Urgent visits cannot be rescheduled; cancel and book again instead');
  const { pricing } = await Setting.get();
  if (sr.reschedules >= (pricing.maxReschedules ?? 2)) throw new ApiError(409, `A visit can be rescheduled at most ${pricing.maxReschedules ?? 2} times`);
  const at = new Date(scheduledAt);
  if (Number.isNaN(at.getTime()) || at <= new Date()) throw new ApiError(400, 'Choose a time in the future');
  if (sr.scheduledAt && new Date(sr.scheduledAt).getTime() - Date.now() < (pricing.cancellationFreeHours ?? 2) * 3600000) {
    throw new ApiError(409, `Visits can be moved only up to ${pricing.cancellationFreeHours ?? 2} hours before the slot`);
  }
  sr.scheduledAt = at;
  sr.reschedules += 1;
  await sr.save();
  audit(user, 'sr.reschedule', 'ServiceRequest', sr._id, { scheduledAt: at });
  if (sr.engineerId) await notify([sr.engineerId], 'Visit rescheduled', `${sr.srNumber} moved to ${at.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}`, 'service');
  return sr;
}

/** Prepaid bookings left unpaid are released after the hold window. */
async function expireUnpaidBookings() {
  const { pricing } = await Setting.get();
  const before = new Date(Date.now() - (pricing.paymentHoldMinutes || 15) * 60000);
  const list = await ServiceRequest.find({ status: 'pending_payment', createdAt: { $lt: before } });
  for (const sr of list) {
    sr.status = 'cancelled';
    sr.cancellation = { by: 'system', at: new Date(), fee: 0, reason: 'Payment not completed' };
    await sr.save();
    await Payment.updateMany({ serviceRequestId: sr._id, status: 'created' }, { status: 'expired' });
    await coupons.release(sr._id);
    // nothing is billed for a booking that never started; anything paid from the wallet towards it is owed back
    if (sr.bill) {
      sr.bill = { lines: [], subtotal: 0, discount: 0, taxable: 0, gstPercent: sr.bill.gstPercent, gst: 0, total: 0, upfront: sr.bill.upfront };
      sr.markModified('bill');
      await payments.settleExcess(sr, 'Booking released before payment completed');
    }
    await sr.save();
    if (sr.customerId) await notify([sr.customerId], 'Booking released', `${sr.srNumber}: payment was not completed in time. Please book again.`, 'service');
  }
  return list.length;
}

module.exports = {
  confirmBooking, proposeChange, respondQuote, reviewQuote, expireQuotes, failWithVisitCharge, waiveSurcharge, cancelBooking, reschedule, expireUnpaidBookings,
  applyState, quoteOpen, answerOffAppCheck, checkRebooking, releaseJob,
};
