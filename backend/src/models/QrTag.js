const mongoose = require('mongoose');
const { Schema } = mongoose;
const ref = (r) => ({ type: Schema.Types.ObjectId, ref: r });

// A printed QR sticker. Admin generates them in batches; they mean nothing until an engineer scans one on site and
// registers the product it is stuck to. The sticker opens <site>/p/<code>.
const schema = new Schema({
  code: { type: String, required: true, unique: true },
  batch: { type: String, index: true },
  status: { type: String, enum: ['unassigned', 'assigned', 'disabled'], default: 'unassigned', index: true },
  passportId: ref('ProductPassport'),
  // copied from the product at registration so the admin list needs no joins
  productLabel: String, customerName: String, customerPhone: String,
  assignedBy: ref('Engineer'), assignedByName: String, assignedAt: Date,
  createdBy: Schema.Types.ObjectId,
}, { timestamps: true });

module.exports = mongoose.model('QrTag', schema);
