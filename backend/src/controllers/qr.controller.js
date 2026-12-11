const crypto = require('crypto');
const QrTag = require('../models/QrTag');
const ProductPassport = require('../models/ProductPassport');
const Customer = require('../models/Customer');
const Counter = require('../models/Counter');
const { ApiError, asyncHandler, paginate, ci } = require('../utils/helpers');
const { issueOtp, checkOtp } = require('../utils/otp');
const { notify, notifyAdmins, audit } = require('../services/realtime');
const { passportDetail, fillProduct, withStatus, isOwner, isAuthorized, tenDigits } = require('./product.controller');

// No 0/O/1/I/L so a code read off a worn sticker is never ambiguous.
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const CODE_LENGTH = 8;
const MAX_BATCH = 500;
const newCode = () => Array.from(crypto.randomBytes(CODE_LENGTH), (b) => ALPHABET[b % ALPHABET.length]).join('');
const normCode = (v) => String(v || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
const otpKey = (code, phone) => `${code}:${phone}`;
const maskPhone = (phone) => (phone ? `••••••${String(phone).slice(-4)}` : '');

async function findTag(code) {
  const tag = await QrTag.findOne({ code: normCode(code) });
  if (!tag) throw new ApiError(404, 'This QR code is not one of ours');
  return tag;
}

/* ---- admin: generate, list, disable ---- */

exports.createBatch = asyncHandler(async (req, res) => {
  const count = Math.floor(Number(req.body.count));
  if (!(count >= 1 && count <= MAX_BATCH)) throw new ApiError(400, `Generate between 1 and ${MAX_BATCH} codes at a time`);
  const batch = `B-${await Counter.next('qrBatch')}`;
  let made = 0;
  // random codes can collide with older ones: unordered insert skips the duplicates, then top up
  for (let round = 0; made < count && round < 5; round += 1) {
    const docs = Array.from({ length: count - made }, () => ({ code: newCode(), batch, createdBy: req.user.id }));
    try {
      made += (await QrTag.insertMany(docs, { ordered: false })).length;
    } catch (e) {
      if (!e.insertedDocs && !e.result) throw e;
      made += e.insertedDocs?.length ?? e.result?.insertedCount ?? 0;
    }
  }
  audit(req.user, 'qr.batch.create', 'QrTag', null, { batch, count: made });
  res.status(201).json({ batch, count: made });
});

exports.listTags = asyncHandler(async (req, res) => {
  res.json(await paginate(QrTag, {}, req, { search: ['code', 'batch', 'productLabel', 'customerName', 'customerPhone'], filters: ['status', 'batch'] }));
});

exports.listBatches = asyncHandler(async (req, res) => {
  const rows = await QrTag.aggregate([
    { $group: { _id: '$batch', total: { $sum: 1 }, assigned: { $sum: { $cond: [{ $eq: ['$status', 'assigned'] }, 1, 0] } }, createdAt: { $min: '$createdAt' } } },
    { $sort: { createdAt: -1 } }, { $limit: 200 },
  ]);
  res.json({ items: rows.map((r) => ({ batch: r._id, total: r.total, assigned: r.assigned, createdAt: r.createdAt })) });
});

/** Lost or damaged sticker: the code stops working and the product is free to get a new sticker. */
exports.disableTag = asyncHandler(async (req, res) => {
  const tag = await QrTag.findById(req.params.id);
  if (!tag) throw new ApiError(404, 'QR code not found');
  if (tag.passportId) await ProductPassport.updateOne({ _id: tag.passportId, qrCode: tag.code }, { $unset: { qrCode: 1 } });
  tag.status = 'disabled';
  await tag.save();
  audit(req.user, 'qr.disable', 'QrTag', tag._id, { code: tag.code });
  res.json(tag);
});

/* ---- engineer: scan, then register the product with the customer's OTP ---- */

exports.scan = asyncHandler(async (req, res) => {
  const tag = await findTag(req.params.code);
  if (tag.status !== 'assigned') return res.json({ status: tag.status, code: tag.code });
  const p = await ProductPassport.findById(tag.passportId).lean();
  if (!p) return res.json({ status: 'unassigned', code: tag.code });
  res.json({ status: 'assigned', code: tag.code, passport: await passportDetail(p, req) });
});

const PRODUCT_FIELDS = ['productId', 'subtypeId', 'productTypeName', 'area', 'group', 'brand', 'model', 'serialNumber', 'purchaseDate', 'warrantyEnd', 'warrantyNo', 'invoiceUrl', 'images'];

/** Checks everything except the OTP, so a typo in the product never burns the customer's code. */
async function prepareRegistration(tag, b, user) {
  if (tag.status !== 'unassigned') throw new ApiError(409, tag.status === 'assigned' ? 'This QR code is already registered to a product' : 'This QR code has been disabled');
  const customerPhone = tenDigits(b.customerPhone);
  if (customerPhone.length !== 10) throw new ApiError(400, 'Enter the customer\'s 10-digit mobile number');
  const customerName = String(b.customerName || '').trim();
  if (!customerName) throw new ApiError(400, 'Enter the customer\'s name');
  const doc = Object.fromEntries(PRODUCT_FIELDS.filter((k) => b[k] !== undefined && b[k] !== '').map((k) => [k, b[k]]));
  await fillProduct(doc, user);
  const existing = await ProductPassport.findOne({ serialNumber: ci(doc.serialNumber), brand: ci(doc.brand) });
  if (existing?.qrCode) throw new ApiError(409, `This product already has QR sticker ${existing.qrCode}`);
  if (existing && existing.customerPhone !== customerPhone) throw new ApiError(409, 'This serial number is registered to another customer');
  if (existing?.blocked) throw new ApiError(403, 'This product is blocked. Please contact support.');
  const a = b.installAddress || {};
  const installAddress = { line: String(a.line || '').trim(), city: String(a.city || '').trim(), pincode: String(a.pincode || '').trim() };
  return { doc, existing, customerPhone, customerName, installAddress };
}

/** Texts the customer an OTP; they read it out to the engineer to confirm the product goes on their number. */
exports.sendRegisterOtp = asyncHandler(async (req, res) => {
  const tag = await findTag(req.params.code);
  const { customerPhone } = await prepareRegistration(tag, req.body, req.user);
  const { expiresInSeconds } = await issueOtp('qr_register', customerPhone, otpKey(tag.code, customerPhone));
  res.json({ message: `OTP sent to ${maskPhone(customerPhone)}`, expiresInSeconds });
});

exports.register = asyncHandler(async (req, res) => {
  const tag = await findTag(req.params.code);
  const { doc, existing, customerPhone, customerName, installAddress } = await prepareRegistration(tag, req.body, req.user);
  await checkOtp('qr_register', otpKey(tag.code, customerPhone), req.body.otp);

  // claim the sticker first so two engineers scanning the same code cannot both register it
  const claimed = await QrTag.findOneAndUpdate({ _id: tag._id, status: 'unassigned' }, { status: 'assigned' }, { new: true });
  if (!claimed) throw new ApiError(409, 'This QR code was just registered by someone else');

  const engineer = req.engineer;
  const stamp = { qrCode: tag.code, installAddress, registeredBy: engineer._id, registeredByName: engineer.name };
  const verify = (p) => (p.subtypeId ? { verified: true, verifiedBy: engineer._id, verifiedAt: new Date() } : {});
  let passport;
  try {
    if (existing) {
      // already on file for this customer (added by them or the brand): just attach the sticker
      existing.set({ ...stamp, ...verify(existing) });
      passport = await existing.save();
    } else {
      const customer = await Customer.findOne({ phone: customerPhone }).select('_id name').lean();
      const claimsWarranty = doc.warrantyEnd && new Date(doc.warrantyEnd) >= new Date();
      passport = await ProductPassport.create({
        ...doc, ...stamp, ...verify(doc),
        customerPhone, customerName: customer?.name || customerName, customerId: customer?._id,
        source: 'engineer_registered', warrantyVerification: claimsWarranty && doc.invoiceUrl ? 'pending' : 'none',
      });
    }
  } catch (e) {
    await QrTag.updateOne({ _id: tag._id }, { status: 'unassigned' });
    throw e;
  }

  await QrTag.updateOne({ _id: tag._id }, {
    passportId: passport._id, productLabel: [passport.brand, passport.model || passport.subtypeName].filter(Boolean).join(' '),
    customerName: passport.customerName, customerPhone, assignedBy: engineer._id, assignedByName: engineer.name, assignedAt: new Date(),
  });
  audit(req.user, 'qr.register', 'ProductPassport', passport._id, { code: tag.code });
  if (passport.customerId) await notify([passport.customerId], 'Product registered', `${passport.brand} ${passport.model || ''} is now in your products. Scan its QR sticker any time to book a service.`, 'product');
  if (passport.warrantyVerification === 'pending') await notifyAdmins('Warranty verification needed', `${passport.brand} ${passport.serialNumber} (${passport.customerName}) — check the invoice`, 'warranty');
  res.status(201).json({ code: tag.code, passport: withStatus(passport.toObject()) });
});

/* ---- customer: open a scanned sticker ---- */

/** Tells the customer app where a scanned sticker leads. Only the owner and shared numbers get the product id. */
exports.open = asyncHandler(async (req, res) => {
  const tag = await QrTag.findOne({ code: normCode(req.params.code) }).lean();
  if (!tag) return res.json({ status: 'invalid' });
  if (tag.status === 'disabled') return res.json({ status: 'disabled' });
  const p = tag.passportId && (await ProductPassport.findById(tag.passportId).select('customerId customerPhone authorizedUsers').lean());
  if (!p) return res.json({ status: 'unregistered' });
  if (isOwner(p, req.customer) || isAuthorized(p, req.customer)) return res.json({ status: 'ok', passportId: p._id });
  res.json({ status: 'denied', owner: maskPhone(p.customerPhone) });
});
