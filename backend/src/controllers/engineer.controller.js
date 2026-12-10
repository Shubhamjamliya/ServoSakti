const bcrypt = require('bcryptjs');
const Engineer = require('../models/Engineer');
const { phoneTaken } = require('../models/accounts');
const ServiceRequest = require('../models/ServiceRequest');
const Payout = require('../models/Payout');
const DayLog = require('../models/DayLog');
const Setting = require('../models/Setting');
const DispatchLog = require('../models/DispatchLog');
const EngineerHold = require('../models/EngineerHold');
const Wallet = require('../models/Wallet');
const Notification = require('../models/Notification');
const holds = require('../services/hold.service');
const { ApiError, asyncHandler, paginate, istDate } = require('../utils/helpers');
const { cashHeld } = require('../services/payment.service');
const { notify, notifyAdmins, notifyCompany, audit } = require('../services/realtime');

const scope = (req) => (req.user.role === 'admin' ? {} : { companyId: req.user.companyId });
const EDITABLE = ['name', 'skills', 'certifications', 'city', 'serviceTerritories', 'available', 'active', 'kyc', 'serviceZones'];
const pick = (obj, keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => keys.includes(k)));

exports.list = asyncHandler(async (req, res) => {
  const data = await paginate(Engineer, scope(req), req, { search: ['name', 'phone', 'city'], filters: ['status', 'engineerType', 'companyId'], populate: { path: 'companyId', select: 'legalName' } });
  // live status for tracking: today's Day Start and calls currently open
  const ids = data.items.map((e) => e._id);
  const avg = (sum, n) => (n ? Math.round((sum / n) * 10) / 10 : null);
  const [days, cash, open, jobs, pay, settings, heldHolds] = await Promise.all([
    DayLog.find({ engineerId: { $in: ids }, date: istDate() }).lean(),
    cashHeld(ids), // customer cash collected on site and not yet deposited
    ServiceRequest.aggregate([{ $match: { engineerId: { $in: ids }, status: { $in: ['assigned', 'in_progress', 'under_review'] } } }, { $group: { _id: '$engineerId', n: { $sum: 1 } } }]),
    // completed jobs, lifetime cash collected, and the two ratings (customer per job, service company per job)
    ServiceRequest.aggregate([
      { $match: { engineerId: { $in: ids } } },
      { $group: {
        _id: '$engineerId',
        completed: { $sum: { $cond: [{ $in: ['$status', ['approved', 'closed']] }, 1, 0] } },
        cashCollected: { $sum: { $ifNull: ['$cashCollected', 0] } },
        customerSum: { $sum: { $ifNull: ['$rating', 0] } }, customerN: { $sum: { $cond: [{ $gt: ['$rating', 0] }, 1, 0] } },
        vendorSum: { $sum: { $ifNull: ['$vendorRating', 0] } }, vendorN: { $sum: { $cond: [{ $gt: ['$vendorRating', 0] }, 1, 0] } },
      } },
    ]),
    Payout.aggregate([
      { $match: { engineerId: { $in: ids } } },
      { $group: { _id: '$engineerId', earned: { $sum: { $cond: [{ $eq: ['$approval', 'approved'] }, '$engineerAmount', 0] } }, pending: { $sum: { $cond: [{ $ne: ['$approval', 'approved'] }, { $ifNull: ['$engineerAmount', 0] }, 0] } } } },
    ]),
    Setting.get(),
    holds.heldMap(ids), // urgent-job holds paid and not yet returned
  ]);
  const cashLimit = settings.pricing?.cashLimit || 0;
  const dayMap = new Map(days.map((d) => [String(d.engineerId), d]));
  const openMap = new Map(open.map((o) => [String(o._id), o.n]));
  const jobMap = new Map(jobs.map((j) => [String(j._id), j]));
  const payMap = new Map(pay.map((p) => [String(p._id), p]));
  data.items = data.items.map((e) => {
    const id = String(e._id);
    const day = dayMap.get(id);
    const j = jobMap.get(id) || {};
    const held = cash.get(id) || 0;
    return {
      ...e, companyName: e.companyId?.legalName, companyId: e.companyId?._id, dayStatus: !day ? 'Not started' : day.closedAt ? 'Closed' : 'Started', dayStartedAt: day?.startedAt, openCalls: openMap.get(id) || 0,
      cashHeld: held, cashLimit, overCashLimit: !!cashLimit && held > cashLimit,
      holdAmount: heldHolds.get(id)?.amount || 0, holdCount: heldHolds.get(id)?.count || 0,
      completedCalls: j.completed || 0, cashCollected: j.cashCollected || 0,
      earnings: payMap.get(id)?.earned || 0, pendingEarnings: payMap.get(id)?.pending || 0,
      customerRating: avg(j.customerSum, j.customerN), customerRatings: j.customerN || 0,
      vendorRating: avg(j.vendorSum, j.vendorN), vendorRatings: j.vendorN || 0,
    };
  });
  res.json(data);
});

/** Vendor owner adds an engineer to their company; it stays pending until admin verifies KYC/certifications. */
exports.create = asyncHandler(async (req, res) => {
  const { name, phone, email, password } = req.body;
  if (!name || !/^\d{10}$/.test(String(phone || ''))) throw new ApiError(400, 'Name and a valid 10-digit phone are required');
  if (await phoneTaken('engineer', phone)) throw new ApiError(409, 'An engineer with this phone number already exists');
  if (!password || password.length < 6) throw new ApiError(400, 'Password must be at least 6 characters');
  const eng = await Engineer.create({
    ...pick(req.body, EDITABLE), name, phone, email, passwordHash: await bcrypt.hash(password, 10),
    companyId: req.user.companyId, engineerType: 'company', status: 'pending',
  });
  notifyAdmins('Engineer awaiting approval', `${name} was added by a service company`, 'approval');
  const { passwordHash, ...out } = eng.toObject();
  res.status(201).json(out);
});

/** `active: false` blocks the engineer's login immediately (the auth middleware re-checks it on every request). */
exports.update = asyncHandler(async (req, res) => {
  const eng = await Engineer.findOneAndUpdate({ _id: req.params.id, ...scope(req) }, pick(req.body, EDITABLE), { new: true, runValidators: true });
  if (!eng) throw new ApiError(404, 'Engineer not found');
  res.json(eng);
});

exports.setStatus = asyncHandler(async (req, res) => {
  const { status, reason } = req.body;
  if (!['pending', 'approved', 'suspended', 'rejected', 'banned'].includes(status)) throw new ApiError(400, 'Invalid status');
  if (status === 'banned' && !reason) throw new ApiError(400, 'Give a reason for the ban');
  const before = await Engineer.findById(req.params.id).select('status').lean();
  if (!before) throw new ApiError(404, 'Engineer not found');
  const eng = await Engineer.findByIdAndUpdate(req.params.id, { status, statusReason: reason }, { new: true });
  // a banned engineer is logged out at once (auth re-checks the status) and loses any offers still waiting for them
  if (status === 'banned') {
    await DispatchLog.updateMany({ candidateEngineerId: eng._id, outcome: 'pending' }, { outcome: 'override', reason: 'Engineer banned', respondedAt: new Date() });
  }
  const unbanned = before.status === 'banned' && status === 'approved';
  const action = unbanned ? 'unbanned' : status;
  audit(req.user, `engineer.${action}`, 'Engineer', eng._id, { reason });
  notify([eng._id], unbanned ? 'Profile restored' : `Profile ${status}`, reason || (unbanned ? 'Your ban was lifted. You can log in and take jobs again.' : `Your engineer profile is now ${status}`), 'approval');
  if (eng.companyId && (status === 'banned' || unbanned)) {
    notifyCompany(eng.companyId, unbanned ? 'Engineer unbanned' : 'Engineer banned', `${eng.name} was ${action} by the admin${reason ? `: ${reason}` : ''}`, 'approval');
  }
  res.json(eng);
});

/** Urgent-job holds (admin): what each engineer paid and whether it was returned. */
exports.holds = asyncHandler(async (req, res) => {
  const filter = req.query.engineerId ? { engineerId: req.query.engineerId } : {};
  res.json(await paginate(EngineerHold, filter, req, { search: ['srNumber', 'engineerName'], filters: ['status'], sort: { createdAt: -1 } }));
});

/** The engineer's own urgent-job holds (paid ones only) and how much is still waiting to come back. */
exports.myHolds = asyncHandler(async (req, res) => {
  const items = await EngineerHold.find({ engineerId: req.engineer._id, status: { $in: ['held', 'returned'] } })
    .select('srNumber amount status won paidAt returnedAt returnNote').sort({ paidAt: -1 }).limit(100).lean();
  const sum = (s) => items.filter((h) => h.status === s).reduce((a, h) => a + h.amount, 0);
  res.json({ items, total: items.length, held: sum('held'), returned: sum('returned') });
});

/** Admin paid a hold back outside the app: mark it returned (no money moves here). */
exports.returnHold = asyncHandler(async (req, res) => {
  const hold = await holds.markReturned(req.params.holdId, req.user, req.body.note);
  notify([hold.engineerId], 'Hold returned', `Your ₹${hold.amount} hold for ${hold.srNumber} was returned`, 'wallet');
  res.json(hold);
});

/** Vendor owner / admin view of one engineer's performance. */
exports.performance = asyncHandler(async (req, res) => {
  const eng = await Engineer.findOne({ _id: req.params.id, ...scope(req) }).lean();
  if (!eng) throw new ApiError(404, 'Engineer not found');
  const [byStatus, earned] = await Promise.all([
    ServiceRequest.aggregate([{ $match: { engineerId: eng._id } }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
    Payout.aggregate([{ $match: { engineerId: eng._id } }, { $group: { _id: null, total: { $sum: '$engineerAmount' } } }]),
  ]);
  res.json({ engineer: eng, byStatus, earnings: earned[0]?.total || 0 });
});

/* ---- the logged-in engineer ---- */
exports.me = asyncHandler(async (req, res) => res.json(req.engineer));

/*
 * Profile editing by the engineer.
 *   saved at once      photo, email, skills, travel areas, service zones (and live location / availability)
 *   needs approval     name, base city, brand certifications — they decide which calls the engineer is trusted with
 * Approval-field edits are parked in `pendingChanges` for the service company (or admin, for independent engineers).
 */
const DIRECT = ['avatar', 'email', 'skills', 'serviceTerritories', 'serviceZones', 'available'];
const NEEDS_APPROVAL = ['name', 'city', 'certifications'];
const clean = (v) => (typeof v === 'string' ? v.trim() : v);
const sameCerts = (a = [], b = []) => JSON.stringify(a.map((c) => [c.brand, c.docUrl || ''])) === JSON.stringify(b.map((c) => [c.brand, c.docUrl || '']));

exports.updateMe = asyncHandler(async (req, res) => {
  const eng = req.engineer;
  const patch = Object.fromEntries(Object.entries(pick(req.body, DIRECT)).map(([k, v]) => [k, clean(v)]));
  if (req.body.location) patch.location = { ...req.body.location, at: new Date() };

  // only real changes to approval fields become a request
  const asked = {};
  for (const k of NEEDS_APPROVAL) {
    if (!(k in req.body)) continue;
    if (k === 'certifications') {
      const certs = (req.body.certifications || []).map((c) => ({ brand: String(c.brand || '').trim(), docUrl: c.docUrl })).filter((c) => c.brand);
      if (!certs.length) throw new ApiError(400, 'Keep at least one brand certification');
      if (!sameCerts(certs, eng.certifications)) asked.certifications = certs;
    } else {
      const v = clean(req.body[k]);
      if (!v) throw new ApiError(400, `${k === 'name' ? 'Name' : 'City'} cannot be empty`);
      if (v !== eng[k]) asked[k] = v;
    }
  }
  if (Object.keys(asked).length) {
    patch.pendingChanges = { ...(eng.pendingChanges || {}), ...asked, requestedAt: new Date(), note: clean(req.body.note) };
    const what = Object.keys(asked).map((k) => ({ name: 'name', city: 'city', certifications: 'brand certifications' }[k])).join(', ');
    const msg = `${eng.name} asked to change ${what}`;
    if (eng.companyId) await notify([eng.companyId], 'Engineer profile change', msg, 'approval');
    else await notifyAdmins('Engineer profile change', msg, 'approval');
    audit(req.user, 'engineer.changes.request', 'Engineer', eng._id, asked);
  }
  const updated = await Engineer.findByIdAndUpdate(eng._id, patch, { new: true });
  res.json({ ...updated.toObject(), approvalRequested: Object.keys(asked) });
});

/** Engineer withdraws their own pending request. */
/*
 * Account deletion from the engineer app (required by Google Play and the App Store).
 * Refused while money or work is still open, so nothing owed is lost. The record is kept (anonymised) because past
 * jobs, payouts and invoices point to it; the phone number is freed so it can sign up again later.
 */
exports.deleteMe = asyncHandler(async (req, res) => {
  const eng = req.engineer;
  const open = await ServiceRequest.countDocuments({
    engineerId: eng._id,
    $or: [{ status: { $in: ['assigned', 'in_progress', 'under_review'] } }, { status: 'failed', 'bill.due': { $gt: 0 } }],
  });
  if (open) throw new ApiError(409, `Finish or hand back your ${open} open job${open > 1 ? 's' : ''} before deleting your account.`);
  const wallet = await Wallet.findOne({ ownerType: 'engineer', ownerId: eng._id }).lean();
  if (wallet && (wallet.balance !== 0 || wallet.cashHeld > 0)) {
    throw new ApiError(409, 'Settle your wallet first: withdraw your balance and hand over any customer cash you hold.');
  }
  if (await EngineerHold.exists({ engineerId: eng._id, status: 'held' })) {
    throw new ApiError(409, 'An urgent-job hold is still to be returned to you. Delete your account after the admin returns it.');
  }

  await Engineer.updateOne({ _id: eng._id }, {
    $set: {
      name: 'Deleted engineer', phone: `deleted-${eng._id}`, status: 'deleted', statusReason: 'Deleted by the engineer',
      available: false, active: false, kyc: [], certifications: [], skills: [], serviceZones: [], serviceTerritories: [], fcmTokens: [], deletedAt: new Date(),
    },
    $unset: { email: 1, avatar: 1, bank: 1, location: 1, pendingChanges: 1 },
  });
  await Notification.deleteMany({ userId: eng._id });
  audit(req.user, 'engineer.delete', 'Engineer', eng._id, {});
  if (eng.companyId) notifyCompany(eng.companyId, 'Engineer account deleted', `${eng.name} deleted their account.`, 'approval');
  res.json({ ok: true, message: 'Your account has been deleted' });
});

exports.cancelChanges = asyncHandler(async (req, res) => {
  res.json(await Engineer.findByIdAndUpdate(req.engineer._id, { $unset: { pendingChanges: 1 } }, { new: true }));
});

/** Service company (its own engineers) or admin approves / rejects a pending profile change. */
exports.decideChanges = asyncHandler(async (req, res) => {
  const { decision, note } = req.body;
  if (!['approve', 'reject'].includes(decision)) throw new ApiError(400, 'decision must be approve or reject');
  const eng = await Engineer.findOne({ _id: req.params.id, ...scope(req) });
  if (!eng) throw new ApiError(404, 'Engineer not found');
  const pending = eng.pendingChanges;
  if (!pending) throw new ApiError(409, 'No profile change is waiting');
  if (decision === 'approve') NEEDS_APPROVAL.forEach((k) => { if (pending[k] !== undefined) eng[k] = pending[k]; });
  eng.pendingChanges = undefined;
  await eng.save();
  audit(req.user, `engineer.changes.${decision}`, 'Engineer', eng._id, { pending, note });
  await notify([eng._id], decision === 'approve' ? 'Profile change approved' : 'Profile change not approved', note || (decision === 'approve' ? 'Your profile is updated.' : 'Contact your service company for details.'), 'approval');
  res.json(eng);
});

/**
 * Online / offline. Going online starts the day (GPS) if it has not started yet and makes the engineer available for
 * dispatch; going offline stops new offers (jobs already accepted stay with them).
 */
exports.setDuty = asyncHandler(async (req, res) => {
  const online = !!req.body.online;
  const eng = req.engineer;
  let day = await DayLog.findOne({ engineerId: eng._id, date: istDate() });
  if (online) {
    const { lat, lng } = req.body;
    if (typeof lat !== 'number' || typeof lng !== 'number') throw new ApiError(400, 'Your location is needed to go online');
    if (day?.closedAt) throw new ApiError(409, 'Your day has been closed. You can go online again tomorrow.');
    if (!day) day = await DayLog.create({ engineerId: eng._id, date: istDate(), startedAt: new Date(), startLocation: { lat, lng } });
    eng.location = { lat, lng, at: new Date() };
  }
  eng.available = online;
  await eng.save();
  audit(req.user, online ? 'engineer.online' : 'engineer.offline', 'Engineer', eng._id);
  res.json({ online, available: eng.available, day });
});
