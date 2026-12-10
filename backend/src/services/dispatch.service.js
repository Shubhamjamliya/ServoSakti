const Engineer = require('../models/Engineer');
const Vendor = require('../models/Vendor');
const Authorization = require('../models/Authorization');
const ServiceRequest = require('../models/ServiceRequest');
const DispatchLog = require('../models/DispatchLog');
const DayLog = require('../models/DayLog');
const Setting = require('../models/Setting');
const Subtype = require('../models/Subtype');
const Zone = require('../models/Zone');
const Wallet = require('../models/Wallet');
const { ApiError, ci, istDate, haversineKm } = require('../utils/helpers');
const { notify, notifyAdmins, notifyCompany, audit, emit } = require('./realtime');
const holds = require('./hold.service');
const push = require('./push.service');

const OPEN = ['assigned', 'in_progress', 'under_review'];
const TAKEN = 'Accepted by another partner';

/**
 * Broadcast dispatch. Once a request is released (approved by its OEM, or straight away when no OEM makes the
 * product), every eligible service company and independent engineer is offered it at the same time. The first to
 * accept gets it: the claim is a single conditional update on the request, so two accepts at the same moment can
 * never both win. Everyone else's offer closes and disappears from their app.
 */

/** Product category of the request (Subtype.category), or null for brand-only requests. */
async function categoryOf(sr) {
  if (!sr.subtypeId) return null;
  return (await Subtype.findById(sr.subtypeId).select('category').lean())?.category || null;
}

/** Service companies and independent engineers who may be offered this request now. */
async function findCandidates(sr, settings) {
  const zone = sr.zoneId ? await Zone.findById(sr.zoneId).lean() : null;
  const maxKm = zone?.maxRadiusKm || settings.maxRadiusKm;
  const inZone = (zones) => (zones || []).some((z) => String(z) === String(sr.zoneId));
  const cityIn = (city, areas = []) => !sr.city || (city && ci(sr.city).test(city)) || areas.some((a) => ci(sr.city).test(a));
  // OEM warranty work goes only to people the OEM trusts: certified engineers, authorized companies
  const oemWarranty = !!sr.oemId && sr.warranty === 'warranty';
  const declined = await DispatchLog.find({ serviceRequestId: sr._id, outcome: { $in: ['rejected', 'timeout'] } }).select('candidateEngineerId candidateCompanyId').lean();
  const skip = new Set(declined.map((d) => String(d.candidateEngineerId || d.candidateCompanyId)));

  // A request already placed with a company (chosen by the OEM / admin) is offered to that company only.
  if (sr.vendorId) {
    const co = await Vendor.findOne({ _id: sr.vendorId, status: 'approved', active: { $ne: false } }).lean();
    return { engineers: [], vendors: co && !skip.has(String(co._id)) ? [co] : [] };
  }

  /* ---- independent engineers ---- */
  let engineers = [];
  if (settings.pricing?.independentEngineers !== false) {
    const loads = await ServiceRequest.aggregate([
      { $match: { status: { $in: OPEN }, engineerId: { $ne: null } } },
      { $group: { _id: '$engineerId', n: { $sum: 1 } } },
    ]);
    const load = new Map(loads.map((l) => [String(l._id), l.n]));
    // engineers holding more customer cash than the limit get no new jobs until they hand it over / deposit it
    const cashLimit = settings.pricing?.cashLimit;
    const overCash = new Set(cashLimit
      ? (await Wallet.find({ ownerType: 'engineer', cashHeld: { $gt: Math.round(cashLimit * 100) } }).select('ownerId').lean()).map((w) => String(w.ownerId))
      : []);
    const areaOk = (e) => (sr.zoneId && e.serviceZones?.length ? inZone(e.serviceZones) : cityIn(e.city, e.serviceTerritories));
    const radiusOk = (e) => { const d = haversineKm(e.location, sr.location); return d === null || d <= maxKm; };
    const brandOk = (e) => !oemWarranty || !sr.brand || e.certifications.some((c) => c.brand && ci(sr.brand).test(c.brand));
    engineers = (await Engineer.find({ status: 'approved', active: true, available: true, engineerType: 'independent' }).lean())
      .filter((e) => areaOk(e) && radiusOk(e) && brandOk(e) && (load.get(String(e._id)) || 0) < settings.maxEngineerLoad && !overCash.has(String(e._id)) && !skip.has(String(e._id)));
  }

  /* ---- service companies whose categories cover the product ---- */
  const category = await categoryOf(sr);
  const categoryOk = (v) => (category
    ? (v.serviceCategories || []).some((c) => ci(category).test(c))
    : !sr.brand || (v.authorizedBrands || []).some((b) => ci(sr.brand).test(b))); // brand-only request: match on brand
  const areaOk = (v) => (sr.zoneId && v.serviceZones?.length ? inZone(v.serviceZones) : cityIn(v.city, v.serviceAreas));
  let vendors = (await Vendor.find({ status: 'approved', active: { $ne: false } }).lean())
    .filter((v) => categoryOk(v) && areaOk(v) && !skip.has(String(v._id)));
  if (oemWarranty) {
    const auths = await Authorization.find({ oemId: sr.oemId, status: 'active' }).lean();
    const authorized = new Set(auths.filter((a) => !sr.brand || a.brands.some((b) => ci(sr.brand).test(b))).map((a) => String(a.vendorId)));
    vendors = vendors.filter((v) => authorized.has(String(v._id)));
  }
  return { engineers, vendors };
}

/** Closes every still-open offer on a request and tells those candidates' apps to drop it. */
async function closeOffers(srId, reason, exceptLogId) {
  const open = await DispatchLog.find({ serviceRequestId: srId, outcome: 'pending', ...(exceptLogId ? { _id: { $ne: exceptLogId } } : {}) })
    .select('candidateEngineerId candidateCompanyId').lean();
  if (!open.length) return;
  await DispatchLog.updateMany({ _id: { $in: open.map((o) => o._id) }, outcome: 'pending' }, { outcome: 'override', reason, respondedAt: new Date() });
  emit(open.map((o) => o.candidateEngineerId || o.candidateCompanyId), 'offer:closed', { serviceRequestId: String(srId) });
  // engineer phones with the app closed: take the ringing offer card down too
  push.sendSilentToEngineers(open.map((o) => o.candidateEngineerId), { type: 'offer_closed', serviceRequestId: String(srId) }).catch((e) => console.error('push failed', e.message));
}

/**
 * When nobody is left to answer, the request becomes unassigned for the admin (and its service company) to handle.
 * `quiet` when the caller has already told them why (an engineer rejected a job assigned to them).
 */
async function settleRound(srId, { quiet = false } = {}) {
  if (await DispatchLog.exists({ serviceRequestId: srId, outcome: 'pending' })) return;
  const sr = await ServiceRequest.findOneAndUpdate({ _id: srId, status: 'offered' }, { status: 'unassigned' }, { new: true });
  if (!sr || quiet) return;
  await notifyAdmins('No one accepted', `${sr.srNumber} was not accepted in time. Assign an engineer.`, 'dispatch');
  if (sr.vendorId) await notifyCompany(sr.vendorId, 'Call not accepted', `${sr.srNumber} was not accepted in time. Assign another engineer.`, 'new_call');
}

/** Offers the request to every eligible candidate at once. */
async function startDispatch(sr, actorId) {
  const settings = await Setting.get();
  const { engineers, vendors } = await findCandidates(sr, settings);
  sr.dispatch.round = (sr.dispatch.round || 0) + 1;
  const round = sr.dispatch.round;
  audit(actorId, 'dispatch.start', 'ServiceRequest', sr._id, { round, engineers: engineers.length, companies: vendors.length });
  if (!engineers.length && !vendors.length) {
    sr.status = 'unassigned';
    await sr.save();
    await notifyAdmins('No engineer available', `${sr.srNumber}: no service company or engineer covers this request`, 'dispatch');
    return null;
  }
  sr.status = 'offered';
  await sr.save();

  const now = new Date();
  const base = { serviceRequestId: sr._id, srNumber: sr.srNumber, round, offeredAt: now, expiresAt: new Date(now.getTime() + settings.acceptanceWindowMinutes * 60000), outcome: 'pending' };
  await DispatchLog.insertMany([
    ...engineers.map((e) => ({ ...base, candidateEngineerId: e._id, candidateName: e.name, priority: 2 })),
    ...vendors.map((v) => ({ ...base, candidateCompanyId: v._id, candidateName: v.legalName, priority: 3 })),
  ]);
  const what = `${sr.srNumber} · ${[sr.subtypeName || sr.brand, sr.city].filter(Boolean).join(' · ')}`;
  await notify([...engineers.map((e) => e._id), ...vendors.map((v) => v._id)], 'New service request', `${what} — first to accept gets it (${settings.acceptanceWindowMinutes} min)`, 'offer');
  return { round, offered: engineers.length + vendors.length };
}

/** Request approved (by its OEM / admin) or needing no approval: mark it verified and start dispatch. */
async function release(sr, user, patch = {}) {
  const settings = await Setting.get();
  ['warranty', 'priority', 'jobType'].forEach((k) => patch[k] && (sr[k] = patch[k]));
  if (patch.vendorId) sr.vendorId = patch.vendorId;
  sr.status = 'verified';
  await sr.save();
  audit(user, 'sr.verify', 'ServiceRequest', sr._id, { vendorId: sr.vendorId });
  if (sr.customerId) await notify([sr.customerId], 'Request confirmed', `${sr.srNumber} is confirmed. We are finding a technician near you.`, 'service');
  if (sr.vendorId) await notifyCompany(sr.vendorId, 'New call', `${sr.srNumber} · ${sr.brand} ${sr.model || ''} (${sr.city || '—'}) is with your company`, 'new_call');
  if (settings.autoDispatch) await startDispatch(sr, user?.id);
  return sr;
}

/** A new request from a customer: OEM products wait for the OEM's approval, everything else is dispatched now. */
async function route(sr, user) {
  if (!sr.oemId) return release(sr, user);
  await notifyCompany(sr.oemId, 'Approve service request', `${sr.srNumber} · ${sr.brand} ${sr.model || ''} (${sr.city || '—'}) is waiting for your approval`, 'service');
  await notifyAdmins('New service request', `${sr.srNumber} is waiting for OEM approval`, 'service');
  if (sr.customerId) await notify([sr.customerId], 'Sent for approval', `${sr.srNumber} was sent to ${sr.brand} for approval. We will assign a technician once approved.`, 'service');
  return sr;
}

/** Everyone hears who took the job: the engineer, the admin, the service company and the customer. */
async function announce(sr, eng, user) {
  await notify([eng._id], 'Job confirmed', `${sr.srNumber} · ${sr.brand || ''} ${sr.city || ''} is yours`, 'assignment');
  await notifyAdmins('Job accepted', `${eng.name} accepted ${sr.srNumber}`, 'dispatch');
  // the company is told unless it accepted the call itself
  if (sr.vendorId && !(user?.role === 'vendor_owner' && String(user.companyId) === String(sr.vendorId))) {
    await notifyCompany(sr.vendorId, 'Job accepted', `${eng.name} accepted ${sr.srNumber}`, 'new_call');
  }
  if (sr.customerId) await notify([sr.customerId], 'Engineer assigned', `${eng.name} accepted ${sr.srNumber} and will attend your service`, 'service');
}

/**
 * Admin or service company assigns a request to one engineer. It is an offer, not a done deal: the engineer gets an
 * accept / reject pop-up with a timer. Any other open offers on the request close, and a previous engineer is released.
 */
async function offerTo(sr, eng, { actor, reason }) {
  const settings = await Setting.get();
  await closeOffers(sr._id, 'Superseded by manual assignment');
  const previous = sr.engineerId && String(sr.engineerId) !== String(eng._id) ? sr.engineerId : null;
  sr.engineerId = undefined;
  sr.status = 'offered';
  sr.dispatch.round = (sr.dispatch.round || 0) + 1;
  await sr.save();
  const now = new Date();
  const log = await DispatchLog.create({
    serviceRequestId: sr._id, srNumber: sr.srNumber, candidateEngineerId: eng._id, candidateName: eng.name, priority: 0, round: sr.dispatch.round,
    offeredAt: now, expiresAt: new Date(now.getTime() + settings.acceptanceWindowMinutes * 60000), outcome: 'pending', actorId: actor.id, reason,
  });
  if (previous) await notify([previous], 'Job reassigned', `${sr.srNumber} was moved to another engineer`, 'service');
  const by = actor.role === 'admin' ? 'the admin' : 'your service company';
  await notify([eng._id], 'Job assigned to you', `${sr.srNumber} · ${[sr.subtypeName || sr.brand, sr.city].filter(Boolean).join(' · ')} — assigned by ${by}. Accept or reject within ${settings.acceptanceWindowMinutes} min.`, 'offer');
  audit(actor, actor.role === 'admin' ? 'dispatch.override' : 'dispatch.assign', 'ServiceRequest', sr._id, { engineerId: String(eng._id) });
  return log;
}

async function acceptOffer(log, user, engineer, body = {}) {
  if (log.outcome !== 'pending') throw new ApiError(409, log.reason === TAKEN ? 'Someone else already accepted this request' : 'This request is no longer available');
  if (log.expiresAt < new Date()) throw new ApiError(409, 'This offer has expired');
  const sr = await ServiceRequest.findById(log.serviceRequestId).lean();
  if (!sr) throw new ApiError(404, 'Service request not found');

  let eng;
  let origin = sr.dispatch?.outsourced ? 'outsourced' : 'platform';
  if (log.candidateEngineerId) {
    if (!engineer || String(engineer._id) !== String(log.candidateEngineerId)) throw new ApiError(403, 'Not your offer');
    const day = await DayLog.findOne({ engineerId: engineer._id, date: istDate(), closedAt: null });
    if (!day) throw new ApiError(400, 'Day Start is required before accepting calls');
    // urgent job: the engineer must have paid the hold first
    const hold = await holds.holdFor(sr, engineer._id);
    if (!hold.paid) throw new ApiError(402, `Pay the ₹${hold.amount} urgent-job hold to accept this request`);
    eng = engineer;
    if (eng.companyId && String(eng.companyId) === String(sr.vendorId)) origin = 'own';
  } else {
    if (user.role !== 'vendor_owner' || String(user.companyId) !== String(log.candidateCompanyId)) throw new ApiError(403, 'Not your offer');
    eng = await Engineer.findOne({ _id: body.engineerId, companyId: user.companyId, status: 'approved', active: true });
    if (!eng) throw new ApiError(400, 'Choose one of your approved engineers');
    if (!sr.dispatch?.outsourced) origin = String(sr.vendorId) === String(user.companyId) ? 'own' : 'platform';
  }

  // The claim: only a request still on offer, without an engineer, and still in the round this offer belongs to can
  // be taken. MongoDB applies the filter-and-update atomically, so of two simultaneous accepts exactly one matches.
  // Every reassignment starts a new round, so an older offer can never win against a newer assignment.
  const filter = { _id: sr._id, status: 'offered', engineerId: null, ...(log.round != null && { 'dispatch.round': log.round }) };
  const update = log.candidateEngineerId
    ? { $set: { status: 'assigned', engineerId: eng._id, origin, ...(eng.companyId && { vendorId: eng.companyId }) } }
    // a company accepted: the request is now its call, and the engineer it chose confirms in their own app
    : { $set: { vendorId: user.companyId, origin } };
  const claimed = await ServiceRequest.findOneAndUpdate(filter, update, { new: true });
  const now = new Date();
  if (!claimed) {
    await DispatchLog.updateOne({ _id: log._id, outcome: 'pending' }, { outcome: 'override', reason: TAKEN, respondedAt: now });
    if (log.candidateEngineerId) await holds.settleAfterAccept(sr, eng._id, false);
    throw new ApiError(409, 'Someone else already accepted this request');
  }
  await DispatchLog.updateOne({ _id: log._id }, { outcome: 'accepted', respondedAt: now, actorId: user.id });
  await closeOffers(claimed._id, TAKEN, log._id);
  audit(user, 'dispatch.accept', 'ServiceRequest', claimed._id, { engineer: String(eng._id), round: log.round });

  if (!log.candidateEngineerId) {
    await notifyAdmins('Accepted by service company', `${user.name} accepted ${claimed.srNumber} and assigned ${eng.name}`, 'dispatch');
    await offerTo(claimed, eng, { actor: user, reason: 'Accepted by service company' });
    return claimed;
  }
  await holds.settleAfterAccept(claimed, eng._id, true);
  await announce(claimed, eng, user);
  return claimed;
}

async function rejectOffer(log, user, engineer, reason) {
  const mine = log.candidateEngineerId ? engineer && String(engineer._id) === String(log.candidateEngineerId) : String(user.companyId) === String(log.candidateCompanyId);
  if (!mine) throw new ApiError(403, 'Not your offer');
  const why = reason || 'Rejected';
  const updated = await DispatchLog.findOneAndUpdate({ _id: log._id, outcome: 'pending' }, { outcome: 'rejected', reason: why, respondedAt: new Date() }, { new: true });
  if (!updated) throw new ApiError(409, 'This request is no longer available');
  // a job assigned straight to this engineer (priority 0): everyone involved hears it was rejected
  const directed = log.priority === 0;
  const sr = await ServiceRequest.findById(log.serviceRequestId).lean();
  if (directed && sr) {
    const text = `${log.candidateName} rejected ${sr.srNumber}: ${why}. Assign another engineer.`;
    await notifyAdmins('Job rejected', text, 'dispatch');
    if (sr.vendorId) await notifyCompany(sr.vendorId, 'Job rejected', text, 'new_call');
    if (sr.customerId) await notify([sr.customerId], 'Finding another engineer', `The engineer could not take ${sr.srNumber}. We are assigning another one.`, 'service');
  }
  await settleRound(log.serviceRequestId, { quiet: directed });
  return ServiceRequest.findById(log.serviceRequestId).lean();
}

/** Called by the cron job: offers past their window time out; a round nobody accepted goes to the admin. */
async function expireOffers() {
  const expired = await DispatchLog.find({ outcome: 'pending', expiresAt: { $lt: new Date() } }).select('serviceRequestId candidateEngineerId').lean();
  if (!expired.length) return 0;
  await DispatchLog.updateMany({ _id: { $in: expired.map((l) => l._id) }, outcome: 'pending' }, { outcome: 'timeout', reason: 'No response within acceptance window', respondedAt: new Date() });
  push.sendSilentToEngineers(expired.map((l) => l.candidateEngineerId), { type: 'offer_closed' }).catch((e) => console.error('push failed', e.message));
  for (const id of new Set(expired.map((l) => String(l.serviceRequestId)))) await settleRound(id);
  return expired.length;
}

module.exports = { findCandidates, startDispatch, release, route, acceptOffer, rejectOffer, expireOffers, offerTo, closeOffers };
