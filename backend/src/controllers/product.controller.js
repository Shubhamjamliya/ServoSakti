const Product = require('../models/Product');
const ProductPassport = require('../models/ProductPassport');
const Oem = require('../models/Oem');
const Customer = require('../models/Customer');
const Subtype = require('../models/Subtype');
const ServiceRequest = require('../models/ServiceRequest');
const FieldReport = require('../models/FieldReport');
const Engineer = require('../models/Engineer');
const { ApiError, asyncHandler, paginate, warrantyStatus, warrantyDaysLeft, ci } = require('../utils/helpers');
const { warrantyClaimable } = require('../services/pricing.service');
const plans = require('../services/plan.service');
const { notify, notifyAdmins, audit } = require('../services/realtime');

/* ---- product catalog (OEM-owned) ---- */
exports.listProducts = asyncHandler(async (req, res) => {
  const filter = req.user.role === 'oem' ? { oemId: req.user.companyId } : {};
  res.json(await paginate(Product, filter, req, { search: ['brand', 'model', 'category'], filters: ['brand', 'category'] }));
});

exports.createProduct = asyncHandler(async (req, res) => {
  const oemId = req.user.role === 'admin' ? req.body.oemId : req.user.companyId;
  const { brand, model, category, warrantyMonths, subtypeId } = req.body;
  if (!brand || !model) throw new ApiError(400, 'Brand and model are required');
  res.status(201).json(await Product.create({ oemId, brand, model, category, warrantyMonths, subtypeId: subtypeId || undefined }));
});

exports.updateProduct = asyncHandler(async (req, res) => {
  const filter = { _id: req.params.id, ...(req.user.role === 'oem' && { oemId: req.user.companyId }) };
  // only catalogue fields; the owner OEM never changes
  const body = Object.fromEntries(['brand', 'model', 'category', 'warrantyMonths', 'subtypeId'].filter((k) => k in req.body).map((k) => [k, req.body[k] === '' ? null : req.body[k]]));
  const doc = await Product.findOneAndUpdate(filter, body, { new: true, runValidators: true });
  if (!doc) throw new ApiError(404, 'Product not found');
  res.json(doc);
});

exports.deleteProduct = asyncHandler(async (req, res) => {
  const filter = { _id: req.params.id, ...(req.user.role === 'oem' && { oemId: req.user.companyId }) };
  if (!(await Product.findOneAndDelete(filter))) throw new ApiError(404, 'Product not found');
  res.json({ ok: true });
});

/* ---- product passports / warranty records ---- */
const withStatus = (p) => ({
  ...p, warrantyStatus: warrantyStatus(p.warrantyEnd), warrantyDaysLeft: warrantyDaysLeft(p.warrantyEnd),
  warrantyClaimable: !!p.warrantyEnd && new Date(p.warrantyEnd) >= new Date() && warrantyClaimable(p),
});

/** Customers register with 10 digits; keep passport phones in the same form so the login match works. */
const tenDigits = (v) => String(v || '').replace(/\D/g, '').slice(-10);

async function passportScope(req) {
  if (req.user.role === 'admin') return {};
  if (req.user.role === 'customer') return { $or: [{ customerId: req.customer._id }, { customerPhone: req.customer.phone }, { 'authorizedUsers.phone': req.customer.phone }] };
  if (req.user.role === 'oem') {
    const co = await Oem.findById(req.user.companyId).lean();
    const ids = (await Product.find({ oemId: req.user.companyId }).select('_id').lean()).map((p) => p._id);
    return { $or: [{ productId: { $in: ids } }, { brand: { $in: (co?.authorizedBrands || []).map(ci) } }] };
  }
  return { _id: null };
}

exports.listPassports = asyncHandler(async (req, res) => {
  const scope = await passportScope(req);
  // unlisted=1: products saved with a typed product type that the admin has not linked to the list yet
  const filter = req.query.unlisted === '1' ? { $and: [scope, { productTypeName: { $nin: [null, ''] }, subtypeId: null }] } : scope;
  const data = await paginate(ProductPassport, filter, req, { search: ['customerName', 'customerPhone', 'brand', 'model', 'serialNumber', 'warrantyNo', 'productTypeName'], filters: ['warrantyVerification', 'area', 'group'] });
  data.items = data.items.map(withStatus);
  // Attach the OEM name (via the catalog product) so customers see who the product belongs to.
  const productIds = [...new Set(data.items.map((p) => p.productId).filter(Boolean).map(String))];
  if (productIds.length) {
    const products = await Product.find({ _id: { $in: productIds } }).select('oemId').lean();
    const oems = await Oem.find({ _id: { $in: products.map((p) => p.oemId).filter(Boolean) } }).select('legalName').lean();
    const oemName = new Map(oems.map((o) => [String(o._id), o.legalName]));
    const oemOf = new Map(products.map((p) => [String(p._id), oemName.get(String(p.oemId))]));
    data.items = data.items.map((p) => ({ ...p, oemName: p.productId ? oemOf.get(String(p.productId)) : undefined }));
  }
  if (req.query.status && req.query.status !== 'all') {
    data.items = data.items.filter((p) => p.warrantyStatus === req.query.status);
  }
  if (req.user.role === 'customer') data.items = data.items.map((p) => forViewer(p, req.customer));
  res.json(data);
});

const PASSPORT_FIELDS = ['productId', 'warrantyNo', 'brand', 'model', 'serialNumber', 'invoiceUrl', 'purchaseDate', 'warrantyStart', 'warrantyEnd', 'images', 'category', 'subtypeId', 'productTypeName', 'area', 'group', 'customerName', 'customerPhone'];
const pickFields = (obj, keys) => Object.fromEntries(Object.entries(obj || {}).filter(([k, v]) => keys.includes(k) && v !== undefined && v !== ''));
const isOwner = (p, customer) => String(p.customerId) === String(customer._id) || p.customerPhone === customer.phone;
/** A number the owner shared this product with: may view it and book service, nothing else. */
const isAuthorized = (p, customer) => (p.authorizedUsers || []).some((u) => u.phone === customer.phone);
const maskPhone = (phone) => (phone ? `••••••${String(phone).slice(-4)}` : '');
const MAX_SHARED = 5;

/** Marks a passport as the customer's own or shared with them; shared viewers never see the owner's number or list. */
function forViewer(p, customer) {
  if (isOwner(p, customer)) return { ...p, access: 'owner' };
  const { authorizedUsers, ownerHistory, transfer, ...rest } = p;
  return { ...rest, access: 'shared', ownerName: p.customerName, customerPhone: maskPhone(p.customerPhone) };
}

/** Sets subtypeName / category / group from the subtype; a typed product type is kept as a note of what was entered. */
async function applySubtype(doc) {
  if (doc.productTypeName !== undefined) doc.productTypeName = String(doc.productTypeName || '').trim().slice(0, 80) || undefined;
  if (!doc.subtypeId) return;
  const subtype = await Subtype.findOne({ _id: doc.subtypeId, active: true }).lean();
  if (!subtype) throw new ApiError(400, 'Choose a valid product type');
  Object.assign(doc, { subtypeName: subtype.name, category: subtype.category, group: subtype.group || doc.group });
}

/** Fills brand / model / type / warranty end from the catalog model and checks the required product fields. */
async function fillProduct(doc, user, { needPurchaseDate = false } = {}) {
  const product = doc.productId ? await Product.findById(doc.productId).lean() : null;
  if (doc.productId && (!product || (user.role === 'oem' && String(product.oemId) !== String(user.companyId)))) throw new ApiError(400, 'Choose a product from the catalog');
  if (product) {
    doc.brand = doc.brand || product.brand;
    doc.model = doc.model || product.model;
    doc.category = doc.category || product.category;
    if (product.subtypeId) doc.subtypeId = product.subtypeId; // the model decides the subtype
  }
  await applySubtype(doc);
  doc.serialNumber = String(doc.serialNumber || '').trim();
  if (!doc.brand || !doc.serialNumber) throw new ApiError(400, 'Brand and serial number are required');
  if (!doc.model && !doc.subtypeId && !doc.productTypeName) throw new ApiError(400, 'Choose the product type (or type it in), or enter the model');
  if (needPurchaseDate && !doc.purchaseDate) throw new ApiError(400, 'Purchase date is required');
  if (doc.purchaseDate) {
    doc.warrantyStart = doc.warrantyStart || doc.purchaseDate;
    if (!doc.warrantyEnd && product?.warrantyMonths) {
      const end = new Date(doc.warrantyStart);
      end.setMonth(end.getMonth() + product.warrantyMonths);
      doc.warrantyEnd = end;
    }
  }
}

/**
 * Anyone can add a product wherever it was bought. Warranty belongs to the serial number:
 *   - customer-added with an invoice inside the warranty period → warranty "pending" until admin/OEM approves it
 *   - serial already owned by someone else → an ownership transfer request instead of a duplicate record
 */
exports.createPassport = asyncHandler(async (req, res) => {
  const b = req.body;
  const isCustomer = req.user.role === 'customer';
  const doc = pickFields(b, PASSPORT_FIELDS);
  if (isCustomer) {
    Object.assign(doc, { customerId: req.customer._id, customerName: req.customer.name, customerPhone: req.customer.phone });
  } else {
    doc.customerPhone = tenDigits(b.customerPhone);
    if (doc.customerPhone.length !== 10) throw new ApiError(400, 'Enter a valid 10-digit customer phone number');
    const c = await Customer.findOne({ phone: doc.customerPhone }).lean();
    if (c) { doc.customerId = c._id; doc.customerName = doc.customerName || c.name; }
  }
  await fillProduct(doc, req.user, { needPurchaseDate: !isCustomer });

  // same serial already registered → transfer request (customers) or refuse (OEM/admin)
  const existing = await ProductPassport.findOne({ serialNumber: ci(doc.serialNumber), brand: ci(doc.brand) });
  if (existing) {
    if (isCustomer && isOwner(existing, req.customer)) throw new ApiError(409, 'This product is already in your products');
    if (!isCustomer) throw new ApiError(409, 'This serial number is already registered to another customer');
    if (existing.blocked) throw new ApiError(403, 'This product cannot be added. Please contact support.');
    if (existing.transfer?.status === 'pending') throw new ApiError(409, 'An ownership transfer is already pending for this product');
    existing.transfer = { status: 'pending', requestedBy: req.customer._id, requestedName: req.customer.name, requestedPhone: req.customer.phone, requestedAt: new Date() };
    await existing.save();
    if (existing.customerId) await notify([existing.customerId], 'Ownership transfer request', `${req.customer.name} wants to take over ${existing.brand} ${existing.model || ''} (${existing.serialNumber}). Approve or reject in My Products.`, 'transfer');
    await notifyAdmins('Ownership transfer requested', `${existing.brand} ${existing.serialNumber} → ${req.customer.name}`, 'transfer');
    audit(req.user, 'passport.transfer.request', 'ProductPassport', existing._id);
    return res.status(202).json({
      transferRequested: true, passportId: existing._id,
      message: 'This product is registered to someone else. We have asked the current owner to approve the transfer. If they do not reply in 72 hours, upload a proof of purchase and our team will review it. Until then you can book service as non-warranty.',
    });
  }

  if (isCustomer) {
    const claimsWarranty = doc.warrantyEnd && new Date(doc.warrantyEnd) >= new Date();
    Object.assign(doc, { source: 'self_added', verified: false, warrantyVerification: claimsWarranty && doc.invoiceUrl ? 'pending' : 'none' });
  } else {
    Object.assign(doc, { source: 'oem_registered', verified: !!doc.subtypeId, warrantyVerification: 'approved' });
  }
  const passport = await ProductPassport.create(doc);
  if (passport.warrantyVerification === 'pending') await notifyAdmins('Warranty verification needed', `${passport.brand} ${passport.serialNumber} (${passport.customerName}) — check the invoice`, 'warranty');
  res.status(201).json(withStatus(passport.toObject()));
});

exports.updatePassport = asyncHandler(async (req, res) => {
  const scope = await passportScope(req);
  const doc = await ProductPassport.findOne({ _id: req.params.id, ...scope });
  if (!doc) throw new ApiError(404, 'Passport not found');
  if (req.user.role === 'customer' && !isOwner(doc, req.customer)) throw new ApiError(403, 'Only the owner can change this product');
  if (req.user.role === 'customer') {
    // customers keep their records tidy but cannot change what the warranty or the price depends on once verified
    const patch = pickFields(req.body, ['images', 'invoiceUrl', 'purchaseDate', 'warrantyNo', 'area', ...(doc.verified ? [] : ['subtypeId', 'productTypeName', 'group', 'model'])]);
    await applySubtype(patch);
    if ((patch.invoiceUrl || patch.purchaseDate) && doc.warrantyVerification !== 'approved') patch.warrantyVerification = doc.warrantyEnd && (patch.invoiceUrl || doc.invoiceUrl) ? 'pending' : doc.warrantyVerification;
    doc.set(patch);
  } else {
    const patch = pickFields(req.body, PASSPORT_FIELDS.filter((k) => !['customerPhone'].includes(k)));
    await applySubtype(patch);
    doc.set(patch);
  }
  await doc.save();
  res.json(withStatus(doc.toObject()));
});

/** Admin / OEM checks the invoice of a customer-added product and approves or rejects its warranty. */
exports.verifyWarranty = asyncHandler(async (req, res) => {
  const { decision, warrantyEnd, note } = req.body;
  if (!['approve', 'reject'].includes(decision)) throw new ApiError(400, 'decision must be approve or reject');
  const doc = await ProductPassport.findOne({ _id: req.params.id, ...(await passportScope(req)) });
  if (!doc) throw new ApiError(404, 'Passport not found');
  doc.warrantyVerification = decision === 'approve' ? 'approved' : 'rejected';
  doc.warrantyNote = note;
  if (decision === 'approve' && warrantyEnd) doc.warrantyEnd = warrantyEnd;
  await doc.save();
  audit(req.user, `passport.warranty.${decision}`, 'ProductPassport', doc._id, { note });
  if (doc.customerId) await notify([doc.customerId], decision === 'approve' ? 'Warranty approved' : 'Warranty not approved', `${doc.brand} ${doc.model || ''} (${doc.serialNumber})${note ? `: ${note}` : ''}`, 'warranty');
  res.json(withStatus(doc.toObject()));
});

/** Admin blocks a product (reported stolen, fraud). Bookings and plans are refused while blocked. */
exports.blockPassport = asyncHandler(async (req, res) => {
  const doc = await ProductPassport.findByIdAndUpdate(req.params.id, { blocked: !!req.body.blocked, blockReason: req.body.reason }, { new: true });
  if (!doc) throw new ApiError(404, 'Passport not found');
  audit(req.user, req.body.blocked ? 'passport.block' : 'passport.unblock', 'ProductPassport', doc._id, { reason: req.body.reason });
  res.json(withStatus(doc.toObject()));
});

/* ---- ownership transfer ---- */
exports.listTransfers = asyncHandler(async (req, res) => {
  const filter = req.user.role === 'admin'
    ? { 'transfer.status': req.query.status && req.query.status !== 'all' ? req.query.status : 'pending' }
    : { 'transfer.status': { $ne: 'none' }, $or: [{ customerId: req.customer._id }, { 'transfer.requestedBy': req.customer._id }] };
  const items = await ProductPassport.find(filter).sort({ 'transfer.requestedAt': -1 }).limit(200).lean();
  res.json({
    items: items.map((p) => ({
      _id: p._id, brand: p.brand, model: p.model, serialNumber: p.serialNumber, ownerName: p.customerName, ownerPhone: p.customerPhone, transfer: p.transfer,
      role: req.user.role === 'customer' ? (String(p.transfer?.requestedBy) === String(req.customer._id) ? 'requester' : 'owner') : undefined,
      canAdminApprove: !!p.transfer?.proofUrl || (p.transfer?.requestedAt && Date.now() - new Date(p.transfer.requestedAt) > 72 * 3600000),
    })),
    total: items.length,
  });
});

/** Requester uploads proof of purchase so the admin can approve when the old owner does not respond. */
exports.transferProof = asyncHandler(async (req, res) => {
  const doc = await ProductPassport.findOne({ _id: req.params.id, 'transfer.status': 'pending', 'transfer.requestedBy': req.customer._id });
  if (!doc) throw new ApiError(404, 'Transfer request not found');
  if (!req.body.proofUrl) throw new ApiError(400, 'Upload the invoice or sale note');
  doc.transfer.proofUrl = req.body.proofUrl;
  await doc.save();
  await notifyAdmins('Transfer proof uploaded', `${doc.brand} ${doc.serialNumber}: review the proof`, 'transfer');
  res.json({ ok: true });
});

/** The current owner (or the admin, with proof or after 72 hours) decides the transfer. */
exports.decideTransfer = asyncHandler(async (req, res) => {
  const { decision, note } = req.body;
  if (!['approve', 'reject'].includes(decision)) throw new ApiError(400, 'decision must be approve or reject');
  const doc = await ProductPassport.findOne({ _id: req.params.id, 'transfer.status': 'pending' });
  if (!doc) throw new ApiError(404, 'Transfer request not found');
  if (req.user.role === 'customer' && !isOwner(doc, req.customer)) throw new ApiError(403, 'Only the current owner can decide');
  if (req.user.role === 'admin' && decision === 'approve' && !doc.transfer.proofUrl) throw new ApiError(409, 'Approve only after the requester uploads a proof of purchase');
  const requester = await Customer.findById(doc.transfer.requestedBy).lean();
  doc.transfer.decidedBy = req.user.id;
  doc.transfer.decidedRole = req.user.role;
  doc.transfer.decidedAt = new Date();
  doc.transfer.note = note;
  if (decision === 'reject') {
    doc.transfer.status = 'rejected';
    await doc.save();
    if (requester) await notify([requester._id], 'Transfer not approved', `${doc.brand} ${doc.serialNumber}${note ? `: ${note}` : ''}`, 'transfer');
    return res.json({ ok: true, status: 'rejected' });
  }
  if (!requester) throw new ApiError(409, 'The requesting customer no longer exists');
  const previous = doc.ownerHistory.at(-1)?.to || doc.createdAt;
  doc.ownerHistory.push({ customerId: doc.customerId, name: doc.customerName, phone: doc.customerPhone, from: previous, to: new Date() });
  const oldOwner = doc.customerId;
  Object.assign(doc, { customerId: requester._id, customerName: requester.name, customerPhone: requester.phone, source: 'transferred' });
  doc.authorizedUsers = []; // the new owner decides who else may use it
  doc.transfer.status = 'approved';
  // OEM warranty moves with the product only if the brand allows it
  const product = doc.productId ? await Product.findById(doc.productId).lean() : null;
  const oem = product?.oemId ? await Oem.findById(product.oemId).lean() : await Oem.findOne({ authorizedBrands: ci(doc.brand) }).lean();
  if (oem?.warrantyTransferable === false && doc.warrantyEnd && new Date(doc.warrantyEnd) >= new Date()) {
    doc.warrantyVerification = 'rejected';
    doc.warrantyNote = `${oem.legalName} warranty does not transfer to a new owner`;
  }
  await doc.save();
  await plans.transferPlans(doc, requester._id);
  audit(req.user, 'passport.transfer.approve', 'ProductPassport', doc._id, { from: oldOwner, to: requester._id });
  await notify([requester._id], 'Product transferred to you', `${doc.brand} ${doc.model || ''} (${doc.serialNumber}) is now in your products`, 'transfer');
  if (oldOwner && req.user.role !== 'customer') await notify([oldOwner], 'Product transferred', `${doc.brand} ${doc.serialNumber} was moved to its new owner`, 'transfer');
  res.json({ ok: true, status: 'approved' });
});

/* ---- product details, service history and shared access ---- */

/** Every service on the product, newest first, whoever booked it (owner or a shared number). */
async function passportHistory(passportId) {
  const srs = await ServiceRequest.find({ passportId, status: { $ne: 'pending_payment' } }).sort({ createdAt: -1 }).limit(100)
    .select('srNumber jobType status issue customerName createdAt scheduledAt completedAt approvedAt closedAt engineerId parts warranty rating').lean();
  const [engineers, reports] = await Promise.all([
    Engineer.find({ _id: { $in: srs.map((s) => s.engineerId).filter(Boolean) } }).select('name').lean(),
    FieldReport.find({ serviceRequestId: { $in: srs.map((s) => s._id) } }).select('serviceRequestId workDone remarks').lean(),
  ]);
  const engineerName = new Map(engineers.map((e) => [String(e._id), e.name]));
  const report = new Map(reports.map((r) => [String(r.serviceRequestId), r]));
  return srs.map((s) => ({
    _id: s._id, srNumber: s.srNumber, jobType: s.jobType, status: s.status, issue: s.issue, warranty: s.warranty, rating: s.rating,
    bookedBy: s.customerName, createdAt: s.createdAt, scheduledAt: s.scheduledAt, doneAt: s.closedAt || s.approvedAt || s.completedAt,
    engineerName: engineerName.get(String(s.engineerId)), workDone: report.get(String(s._id))?.workDone, remarks: report.get(String(s._id))?.remarks,
    parts: (s.parts || []).map((x) => ({ name: x.name, qty: x.qty })),
  }));
}

/** Full product page data: warranty status, manufacturer, service history; trimmed to what the viewer may see. */
async function passportDetail(p, req) {
  const product = p.productId ? await Product.findById(p.productId).select('oemId').lean() : null;
  const oem = product?.oemId ? await Oem.findById(product.oemId).select('legalName').lean() : null;
  let out = { ...withStatus(p), oemName: oem?.legalName, history: await passportHistory(p._id) };
  out.servicesDone = out.history.filter((h) => ['approved', 'closed'].includes(h.status)).length;
  if (req.user.role === 'customer') out = forViewer(out, req.customer);
  if (req.user.role === 'engineer') {
    const { authorizedUsers, ownerHistory, transfer, ...rest } = out;
    out = { ...rest, customerPhone: maskPhone(p.customerPhone) };
  }
  return out;
}

exports.getPassport = asyncHandler(async (req, res) => {
  const p = await ProductPassport.findOne({ _id: req.params.id, ...(await passportScope(req)) }).lean();
  if (!p) throw new ApiError(404, 'Product not found');
  res.json(await passportDetail(p, req));
});

/** Owner only: let another number view this product and book service on it. */
exports.addAccess = asyncHandler(async (req, res) => {
  const doc = await ProductPassport.findById(req.params.id);
  if (!doc || !(isOwner(doc, req.customer) || isAuthorized(doc, req.customer))) throw new ApiError(404, 'Product not found');
  if (!isOwner(doc, req.customer)) throw new ApiError(403, 'Only the owner can add numbers');
  const phone = tenDigits(req.body.phone);
  if (phone.length !== 10) throw new ApiError(400, 'Enter a valid 10-digit mobile number');
  if (phone === doc.customerPhone) throw new ApiError(400, 'That is your own number');
  if (doc.authorizedUsers.some((u) => u.phone === phone)) throw new ApiError(409, 'This number already has access');
  if (doc.authorizedUsers.length >= MAX_SHARED) throw new ApiError(400, `You can add up to ${MAX_SHARED} numbers per product`);
  doc.authorizedUsers.push({ phone, name: String(req.body.name || '').trim().slice(0, 60), addedAt: new Date() });
  await doc.save();
  const member = await Customer.findOne({ phone }).select('_id').lean();
  if (member) await notify([member._id], 'Product shared with you', `${doc.customerName} added you to ${doc.brand} ${doc.model || ''}. You can now book service for it.`, 'product');
  audit(req.user, 'passport.access.add', 'ProductPassport', doc._id, { phone });
  res.json({ authorizedUsers: doc.authorizedUsers });
});

/** Owner removes a number; a shared number may also remove itself. */
exports.removeAccess = asyncHandler(async (req, res) => {
  const doc = await ProductPassport.findById(req.params.id);
  const phone = req.params.phone === 'me' ? req.customer.phone : tenDigits(req.params.phone);
  if (!doc || !(isOwner(doc, req.customer) || isAuthorized(doc, req.customer))) throw new ApiError(404, 'Product not found');
  if (!isOwner(doc, req.customer) && phone !== req.customer.phone) throw new ApiError(403, 'Only the owner can remove numbers');
  doc.authorizedUsers = doc.authorizedUsers.filter((u) => u.phone !== phone);
  await doc.save();
  audit(req.user, 'passport.access.remove', 'ProductPassport', doc._id, { phone });
  res.json({ authorizedUsers: doc.authorizedUsers });
});

exports.passportScope = passportScope;
exports.passportDetail = passportDetail;
exports.fillProduct = fillProduct;
exports.withStatus = withStatus;
exports.isOwner = isOwner;
exports.isAuthorized = isAuthorized;
exports.tenDigits = tenDigits;
