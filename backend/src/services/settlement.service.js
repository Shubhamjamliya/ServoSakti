const Payout = require('../models/Payout');
const Incentive = require('../models/Incentive');
const Engineer = require('../models/Engineer');
const Setting = require('../models/Setting');
const { istMonth, money: round2 } = require('../utils/helpers');
const { notify } = require('./realtime');

/**
 * Creates the payout for a finished call (approved, or failed with only the visit charge). One rule for every job:
 * Aftenza keeps a commission % of the job's value and the rest goes to the independent engineer, or to the service
 * company (which pays its own engineers). The job's value is its list price — what the customer pays plus what
 * warranty / AMC / CMC covered, so OEM and plan jobs earn the same as paid ones (the OEM pays Aftenza through its
 * monthly claim). Parts are passed on at the listed price, less the parts commission %. Coupons and the prepaid
 * discount are Aftenza's and never reduce the earning.
 */
async function createPayout(sr, report, actorId, { failed = false } = {}) {
  const settings = await Setting.get();
  if (failed && settings.failedCallPayout === 'none') return null;
  const engineer = sr.engineerId ? await Engineer.findById(sr.engineerId).lean() : null;
  const distanceKm = report?.checkIn?.distanceKm ?? null;
  const vendorId = engineer?.engineerType === 'independent' ? null : sr.vendorId || engineer?.companyId;

  const payout = {
    serviceRequestId: sr._id, srNumber: sr.srNumber, oemId: sr.oemId, vendorId, engineerId: sr.engineerId,
    engineerType: engineer?.engineerType, brand: sr.brand, jobType: sr.jobType, warranty: sr.warranty, coverage: sr.coverage, distanceKm,
    cashCollected: sr.cashCollected || 0,
    history: [{ status: 'created', at: new Date(), by: actorId, note: failed ? 'Call failed' : 'Call approved' }],
  };

  if (sr.bill) {
    const c = settings.pricing?.commission || {};
    const percent = vendorId ? c.vendorPercent ?? 15 : c.independentPercent ?? 20;
    const partsPercent = c.partsPercent ?? 0;
    const lines = (sr.bill.lines || []).filter((l) => l.kind !== 'cancellation');
    const value = (kinds, not) => round2(lines.filter((l) => (not ? !kinds.includes(l.kind) : kinds.includes(l.kind))).reduce((a, l) => a + (l.listAmount ?? l.amount ?? 0), 0));
    const labourBase = value(['part'], true);
    const partsBase = value(['part']);
    const earning = round2((labourBase * (100 - percent)) / 100 + (partsBase * (100 - partsPercent)) / 100);
    payout.commission = { percent, partsPercent, labourBase, partsBase };
    payout.platformFee = round2(labourBase + partsBase - earning);
    payout.vendorAmount = vendorId ? earning : 0;
    payout.engineerAmount = vendorId ? 0 : earning;
    payout.tax = round2((payout.vendorAmount * settings.gstPercent) / 100);
  } else {
    payout.rateMissing = true; // an old request booked without a price: the admin settles it by hand
  }
  payout.netPayable = round2((payout.vendorAmount || 0) + (payout.engineerAmount || 0) - payout.cashCollected);

  if (failed && settings.failedCallPayout === 'hold') {
    payout.approval = 'held';
    payout.holdReason = 'Failed call — held per payment policy';
  }
  // Repeat visits follow a separately configured rule.
  if (!failed && sr.repeatOf && settings.repeatCallPayout === 'hold') {
    payout.approval = 'held';
    payout.holdReason = 'Repeat call — held per payment policy';
  }
  if (sr.flags?.length) {
    payout.approval = 'held';
    payout.holdReason = `Flagged for review: ${sr.flags.join('; ')}`;
  }
  // Warranty jobs are billed to the OEM in the monthly claim: the list value of every line warranty covered.
  if (!failed && sr.coverage === 'warranty') {
    const covered = (sr.bill?.lines || []).filter((l) => l.covered).reduce((a, l) => a + (l.listAmount || 0), 0);
    sr.oemClaim = { status: 'pending', amount: round2(covered) };
    await sr.save();
  }
  return Payout.create(payout);
}

/** Counts an approved call toward the engineer's monthly threshold and flags recharge eligibility. */
async function recordApprovedCall(sr) {
  if (!sr.engineerId) return null;
  const settings = await Setting.get();
  const engineer = await Engineer.findById(sr.engineerId).lean();
  const inc = await Incentive.findOneAndUpdate(
    { engineerId: sr.engineerId, month: istMonth() },
    { $inc: { approvedCalls: 1 }, $setOnInsert: { engineerName: engineer?.name, rechargeDays: settings.rechargeDays } },
    { upsert: true, new: true }
  );
  const blocked = engineer?.active === false && settings.inactiveMonthRecharge === 'ineligible'; // inactive-month rule (client to confirm)
  if (!inc.rechargeEligible && !blocked && inc.approvedCalls >= settings.minApprovedCallsForRecharge) {
    inc.rechargeEligible = true;
    await inc.save();
    await notify([engineer?._id], 'Recharge unlocked', `You completed ${inc.approvedCalls} approved calls this month`, 'incentive');
  }
  return inc;
}

module.exports = { createPayout, recordApprovedCall };
