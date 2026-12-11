const mongoose = require('mongoose');
const { Schema } = mongoose;
const ref = (r) => ({ type: Schema.Types.ObjectId, ref: r });
const { PRODUCT_AREAS, PRODUCT_GROUPS } = require('../constants');

const schema = new Schema({
  customerId: { ...ref('Customer'), index: true },
  customerName: String, customerPhone: { type: String, index: true },
  productId: ref('Product'),
  warrantyNo: String, brand: String, model: String, serialNumber: { type: String, index: true }, invoiceUrl: String,
  purchaseDate: Date, warrantyStart: Date, warrantyEnd: Date, images: [String], remindersSent: [Number],
  category: String, subtypeId: ref('Subtype'), subtypeName: String,
  area: { type: String, enum: PRODUCT_AREAS }, group: { type: String, enum: PRODUCT_GROUPS },
  productTypeName: String, // typed by hand when the product type is not in the list (subtypeId empty until the admin links one)
  // app = bought through Aftenza · oem_registered = added by OEM/admin · self_added = customer added it · transferred = changed owner · engineer_registered = QR sticker registered on site
  source: { type: String, enum: ['app', 'oem_registered', 'self_added', 'transferred', 'engineer_registered'], default: 'self_added' },
  // set once an engineer has checked the nameplate on site; unverified products must prepay the visit charge
  verified: { type: Boolean, default: false }, verifiedBy: ref('Engineer'), verifiedAt: Date,
  // OEM warranty only counts once approved. Missing (older records) counts as approved.
  warrantyVerification: { type: String, enum: ['none', 'pending', 'approved', 'rejected'] },
  warrantyNote: String,
  inspectedAt: Date, inspectionFee: Number, // last pre-inspection that found the product working (needed before buying a plan)
  blocked: { type: Boolean, default: false }, blockReason: String, // stolen / fraud: bookings refused
  // QR sticker on the device (models/QrTag) and where it is installed, both set when an engineer registers it
  qrCode: { type: String, index: { unique: true, sparse: true } },
  installAddress: { line: String, city: String, pincode: String },
  registeredBy: ref('Engineer'), registeredByName: String,
  // other numbers the owner lets view this product and book service on it (max 5; only the owner manages the list)
  authorizedUsers: [{ phone: String, name: String, addedAt: Date, _id: false }],
  ownerHistory: [{ customerId: ref('Customer'), name: String, phone: String, from: Date, to: Date }],
  transfer: {
    status: { type: String, enum: ['none', 'pending', 'approved', 'rejected'], default: 'none' },
    requestedBy: ref('Customer'), requestedName: String, requestedPhone: String, requestedAt: Date,
    proofUrl: String, decidedBy: Schema.Types.ObjectId, decidedRole: String, decidedAt: Date, note: String,
  },
}, { timestamps: true });
schema.index({ 'authorizedUsers.phone': 1 });

module.exports = mongoose.model('ProductPassport', schema);
