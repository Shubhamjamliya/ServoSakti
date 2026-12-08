const mongoose = require('mongoose');
const { Schema } = mongoose;
const ref = (r) => ({ type: Schema.Types.ObjectId, ref: r });

/**
 * Security amount an engineer pays through Razorpay before accepting an urgent job.
 *   created   order made, not paid yet
 *   held      paid; the platform holds it
 *   returned  the admin paid it back outside the app and marked it here (the app never sends money back itself)
 * `won` says whether the engineer actually got the job (false = someone else accepted first).
 */
const schema = new Schema({
  engineerId: { ...ref('Engineer'), index: true }, engineerName: String,
  serviceRequestId: { ...ref('ServiceRequest'), index: true }, srNumber: String,
  logId: ref('DispatchLog'),
  amount: { type: Number, required: true }, // rupees
  provider: { type: String, enum: ['razorpay', 'mock'], required: true },
  orderId: { type: String, index: true }, paymentId: String,
  status: { type: String, enum: ['created', 'held', 'returned', 'failed'], default: 'created', index: true },
  paidAt: Date,
  won: { type: Boolean, default: false },
  returnedAt: Date, returnedBy: Schema.Types.ObjectId, returnNote: String,
}, { timestamps: true });

module.exports = mongoose.model('EngineerHold', schema);
