const mongoose = require('mongoose');
const { Schema } = mongoose;

/**
 * Admin-editable text pages shown in the apps and on aftenza.com without login (privacy policies). Seeded from
 * src/data/contentDefaults.js. `icon` is a lucide icon name the apps map to an icon.
 */
const schema = new Schema({
  key: { type: String, required: true, unique: true, trim: true }, // privacy-customer | privacy-engineer
  title: { type: String, required: true },
  subtitle: String,
  sections: [{
    _id: false,
    icon: String,
    title: { type: String, required: true },
    paras: [String],
    bullets: [{ _id: false, label: String, text: String }],
  }],
  updatedBy: Schema.Types.ObjectId,
}, { timestamps: true });

module.exports = mongoose.model('ContentPage', schema);
