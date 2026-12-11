const Subtype = require('../models/Subtype');
const { ApiError } = require('../utils/helpers');
const { normalise } = require('./storage.service');
const { PRODUCT_GROUPS } = require('../constants');

/**
 * Reads a product's nameplate / sticker / purchase invoice photos with Google Gemini (key: AI_API, model: AI_MODEL)
 * and returns the fields of the Add Product form. The app shows them for the user to check before saving — nothing is
 * saved here.
 */

const NONE = 'NONE'; // "no list entry fits" in enums (empty strings are not allowed there)
const endpoint = () => `https://generativelanguage.googleapis.com/v1beta/models/${process.env.AI_MODEL || 'gemini-2.5-flash'}:generateContent`;

const SYSTEM = `You read photos of appliance and equipment nameplates, rating stickers and purchase invoices for an Indian after-sales service app.
Extract only what is printed in the photos. Copy the serial number and model number character by character exactly as printed; if a serial number is not clearly visible, return an empty string rather than guessing — a wrong serial number causes warranty problems.
Return empty strings for anything you cannot read.`;

const str = (description) => ({ type: 'STRING', ...(description ? { description } : {}) });
const schemaFor = (types) => ({
  type: 'OBJECT',
  required: ['readable', 'brand', 'model', 'serialNumber', 'productType', 'productTypeMatch', 'group', 'capacity', 'purchaseDate'],
  properties: {
    readable: { type: 'BOOLEAN', description: 'false when the photos show no readable product label or invoice' },
    brand: str(),
    model: str('model number as printed'),
    serialNumber: str('serial number exactly as printed, or empty'),
    productType: str('what the product is, in plain words, e.g. "Split AC 1.5 Ton", "Washing machine 7 kg"'),
    productTypeMatch: { type: 'STRING', enum: [...types, NONE], description: `the closest entry of the product type list, or ${NONE} when none fits` },
    group: { type: 'STRING', enum: [...PRODUCT_GROUPS, NONE] },
    capacity: str('capacity / rating such as 1.5 Ton, 7 kg, 5 HP, or empty'),
    purchaseDate: str('invoice date as YYYY-MM-DD, or empty'),
  },
});

async function ask(images, types) {
  if (!process.env.AI_API) throw new ApiError(503, 'Product scanning is not available right now. Please fill the details by hand.');
  let res;
  try {
    res = await fetch(endpoint(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.AI_API },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM }] },
        contents: [{ role: 'user', parts: [...images.map((data) => ({ inlineData: { mimeType: 'image/webp', data } })), { text: 'Read the product details from these photos.' }] }],
        generationConfig: { responseMimeType: 'application/json', responseSchema: schemaFor(types), temperature: 0 },
      }),
      signal: AbortSignal.timeout(60000),
    });
  } catch (e) {
    console.error('[ai.scanLabel]', e.message);
    throw new ApiError(502, 'Could not read the photo right now. Please fill the details by hand.');
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 429) throw new ApiError(429, 'Too many scans right now. Please try again in a minute.');
  if (!res.ok) {
    console.error('[ai.scanLabel]', res.status, data.error?.message);
    throw new ApiError(502, 'Could not read the photo right now. Please fill the details by hand.');
  }
  const candidate = data.candidates?.[0];
  if (!candidate || candidate.finishReason === 'SAFETY' || data.promptFeedback?.blockReason) throw new ApiError(422, 'Could not read this photo. Please fill the details by hand.');
  try {
    return JSON.parse((candidate.content?.parts || []).map((p) => p.text || '').join(''));
  } catch {
    throw new ApiError(502, 'Could not read the photo. Please try again or fill the details by hand.');
  }
}

/** files: multer image files (1–3). */
async function scanLabel(files) {
  if (!files?.length) throw new ApiError(400, 'Take or upload a photo of the product label');
  const subtypes = await Subtype.find({ active: true }).select('group category name').lean();
  const label = (s) => `${s.category} · ${s.name}`;
  const byLabel = new Map(subtypes.map((s) => [label(s), s]));

  const images = await Promise.all(files.slice(0, 3).map(async (f) => (await normalise(f.buffer, { width: 1568, height: 1568, quality: 85 })).toString('base64')));
  const out = await ask(images, [...byLabel.keys()]);
  if (!out.readable) throw new ApiError(422, 'No product label found in the photo. Take a clear photo of the nameplate / sticker.');

  const text = (v) => (typeof v === 'string' ? v.trim() : '');
  const matched = byLabel.get(out.productTypeMatch);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(out.purchaseDate) && new Date(out.purchaseDate) <= new Date() ? out.purchaseDate : '';
  const group = PRODUCT_GROUPS.includes(out.group) ? out.group : null;
  return {
    brand: text(out.brand),
    model: text(out.model),
    serialNumber: text(out.serialNumber).replace(/\s+/g, '').toUpperCase(),
    capacity: text(out.capacity),
    purchaseDate: date,
    subtypeId: matched?._id || null,
    subtypeName: matched?.name || null,
    group: matched?.group || group,
    // no list entry fits: the app offers "Other" with this name filled in
    productTypeName: matched ? null : text(out.productType) || null,
  };
}

module.exports = { scanLabel };
