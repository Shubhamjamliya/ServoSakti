const ServiceRequest = require('../models/ServiceRequest');
const DispatchLog = require('../models/DispatchLog');
const Engineer = require('../models/Engineer');
const Vendor = require('../models/Vendor');
const Authorization = require('../models/Authorization');
const Setting = require('../models/Setting');
const { ApiError, asyncHandler, paginate, haversineKm } = require('../utils/helpers');
const dispatch = require('../services/dispatch.service');
const holds = require('../services/hold.service');
const { scopeFor } = require('./serviceRequest.controller');
const { notifyCompany, audit } = require('../services/realtime');

const logScope = async (req) => {
  const { role } = req.user;
  if (role === 'admin') return {};
  const ids = (await ServiceRequest.find(scopeFor(req)).select('_id').lean()).map((s) => s._id);
  return { serviceRequestId: { $in: ids } };
};

/** Admin/OEM manually (re)starts automatic dispatch, e.g. after the queue was exhausted. */
exports.start = asyncHandler(async (req, res) => {
  const sr = await ServiceRequest.findOne({ _id: req.params.srId, ...scopeFor(req) });
  if (!sr) throw new ApiError(404, 'Service request not found');
  if (!['verified', 'unassigned'].includes(sr.status)) throw new ApiError(409, `Cannot dispatch a request that is ${sr.status}`);
  const offer = await dispatch.startDispatch(sr, req.user.id);
  res.json({ status: sr.status, offer });
});

exports.logs = asyncHandler(async (req, res) => {
  res.json(await paginate(DispatchLog, await logScope(req), req, { search: ['srNumber', 'candidateName', 'reason'], filters: ['outcome', 'priority'], sort: { createdAt: -1 } }));
});

/** Pending offers addressed to the caller (engineer) or their company (vendor owner). */
exports.myOffers = asyncHandler(async (req, res) => {
  const filter = { outcome: 'pending', expiresAt: { $gt: new Date() } };
  if (req.user.role === 'engineer') filter.candidateEngineerId = req.engineer._id;
  else filter.candidateCompanyId = req.user.companyId;
  const offers = await DispatchLog.find(filter).sort({ offeredAt: -1 }).lean();
  // only requests still up for grabs: once someone accepts, the offer is gone for everyone else
  const srs = await ServiceRequest.find({ _id: { $in: offers.map((o) => o.serviceRequestId) }, status: 'offered', engineerId: null })
    .select('srNumber brand model city address zoneName location jobType priority issue warranty slot scheduledAt subtypeName coverage customerName dispatch.round').lean();
  const map = new Map(srs.map((s) => [String(s._id), s]));
  const items = [];
  for (const o of offers) {
    const sr = map.get(String(o.serviceRequestId));
    if (!sr || (o.round != null && sr.dispatch?.round !== o.round)) continue; // superseded by a newer assignment
    const { dispatch: _d, location, customerName, ...detail } = sr;
    const item = { ...o, assignedByName: o.priority === 0 ? (o.reason || 'Assigned to you') : undefined, sr: { ...detail, customerFirstName: (customerName || '').split(' ')[0] || undefined } };
    if (req.user.role === 'engineer') {
      item.distanceKm = haversineKm(req.engineer.location, location);
      item.hold = await holds.holdFor(sr, req.engineer._id); // urgent job: amount to pay before accepting
    }
    items.push(item);
  }
  res.json({ items, total: items.length });
});

/** Engineer starts paying the urgent-job hold for an offer: returns the Razorpay checkout. */
exports.startHold = asyncHandler(async (req, res) => {
  const log = await DispatchLog.findOne({ _id: req.params.logId, candidateEngineerId: req.engineer._id, outcome: 'pending' });
  if (!log) throw new ApiError(404, 'Offer not found or no longer open');
  const sr = await ServiceRequest.findById(log.serviceRequestId).lean();
  if (!sr || sr.status !== 'offered' || sr.engineerId) throw new ApiError(409, 'Someone else already accepted this request');
  res.json(await holds.startHold(sr, log, req.engineer));
});

exports.verifyHold = asyncHandler(async (req, res) => res.json(await holds.verifyHold(req.body, req.engineer)));

exports.accept = asyncHandler(async (req, res) => {
  const log = await DispatchLog.findById(req.params.logId);
  if (!log) throw new ApiError(404, 'Offer not found');
  res.json(await dispatch.acceptOffer(log, req.user, req.engineer, req.body));
});

exports.reject = asyncHandler(async (req, res) => {
  const log = await DispatchLog.findById(req.params.logId);
  if (!log) throw new ApiError(404, 'Offer not found');
  res.json(await dispatch.rejectOffer(log, req.user, req.engineer, req.body.reason));
});

/** Vendor owner assigns one of their own engineers (own-company call) — or admin/OEM override. */
exports.assign = asyncHandler(async (req, res) => {
  const sr = await ServiceRequest.findOne({ _id: req.params.srId, ...scopeFor(req) });
  if (!sr) throw new ApiError(404, 'Service request not found');
  if (!['verified', 'offered', 'unassigned', 'assigned'].includes(sr.status)) throw new ApiError(409, `Cannot assign a request that is ${sr.status}`);
  const eng = await Engineer.findOne({ _id: req.body.engineerId, status: 'approved', active: true });
  if (!eng) throw new ApiError(400, 'Engineer not found or not approved');
  if (eng.engineerType === 'independent' && (await Setting.get()).pricing?.independentEngineers === false) throw new ApiError(409, 'Independent engineers are turned off in Settings');
  const isAdmin = req.user.role === 'admin';
  if (!isAdmin && String(eng.companyId) !== req.user.companyId) throw new ApiError(403, 'You can only assign your own engineers');
  // the engineer gets an accept / reject pop-up; the job is theirs only once they accept
  await dispatch.offerTo(sr, eng, { actor: req.user, reason: req.body.reason || (isAdmin ? 'Assigned by admin' : 'Assigned by service company') });
  res.json(sr);
});

/** Vendor owner asks an outside-location partner company to take the call. */
exports.outsource = asyncHandler(async (req, res) => {
  const sr = await ServiceRequest.findOne({ _id: req.params.srId, ...scopeFor(req) });
  if (!sr) throw new ApiError(404, 'Service request not found');
  if (!['verified', 'offered', 'unassigned'].includes(sr.status)) throw new ApiError(409, `Cannot outsource a request that is ${sr.status}`);
  const partner = await Vendor.findOne({ _id: req.body.companyId, status: 'approved' });
  if (!partner) throw new ApiError(400, 'Partner company not found');
  if (!(await Authorization.exists({ oemId: sr.oemId, vendorId: partner._id, status: 'active' }))) throw new ApiError(400, 'Partner is not authorized by this OEM');
  const settings = await Setting.get();
  const now = new Date();
  sr.dispatch.outsourced = true;
  sr.outsourcedBy = req.user.companyId;
  sr.status = 'offered';
  sr.dispatch.round = (sr.dispatch.round || 0) + 1; // older offers can no longer win
  await sr.save();
  await dispatch.closeOffers(sr._id, 'Outsourced to partner');
  const log = await DispatchLog.create({
    serviceRequestId: sr._id, srNumber: sr.srNumber, candidateCompanyId: partner._id, candidateName: partner.legalName, priority: 3, round: sr.dispatch.round,
    offeredAt: now, expiresAt: new Date(now.getTime() + settings.acceptanceWindowMinutes * 60000), outcome: 'pending', actorId: req.user.id, reason: req.body.reason,
  });
  await notifyCompany(partner._id, 'Partner job request', `${sr.srNumber} · ${sr.brand || ''} ${sr.city || ''} needs coverage`, 'offer');
  audit(req.user, 'dispatch.outsource', 'ServiceRequest', sr._id, { partner: String(partner._id) });
  res.status(201).json(log);
});
