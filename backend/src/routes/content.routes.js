const router = require('express').Router();
const ContentPage = require('../models/ContentPage');
const DEFAULTS = require('../data/contentDefaults');
const { protect, allow } = require('../middleware/auth.middleware');
const { ApiError, asyncHandler } = require('../utils/helpers');
const { audit } = require('../services/realtime');

/** The page, created from its seed text the first time it is asked for. */
async function pageFor(key) {
  const page = await ContentPage.findOne({ key }).lean();
  if (page) return page;
  if (!DEFAULTS[key]) throw new ApiError(404, 'Page not found');
  return (await ContentPage.findOneAndUpdate({ key }, { $setOnInsert: DEFAULTS[key] }, { upsert: true, new: true })).toObject();
}

const str = (v, max) => String(v ?? '').trim().slice(0, max);
/** Keeps only the known fields, trimmed; drops empty lines. */
function clean(body) {
  const title = str(body.title, 120);
  if (!title) throw new ApiError(400, 'Title is required');
  const sections = (Array.isArray(body.sections) ? body.sections : []).slice(0, 40).map((s) => ({
    icon: str(s.icon, 40) || undefined,
    title: str(s.title, 160),
    paras: (s.paras || []).map((p) => str(p, 3000)).filter(Boolean).slice(0, 20),
    bullets: (s.bullets || []).map((x) => ({ label: str(x.label, 200), text: str(x.text, 2000) })).filter((x) => x.label || x.text).slice(0, 40),
  }));
  if (!sections.length || sections.some((s) => !s.title)) throw new ApiError(400, 'Every section needs a title');
  return { title, subtitle: str(body.subtitle, 300) || undefined, sections };
}

// public: the apps and aftenza.com show these before login
router.get('/:key', asyncHandler(async (req, res) => res.json(await pageFor(req.params.key))));

router.get('/', protect, allow('admin'), asyncHandler(async (req, res) => {
  res.json({ items: await Promise.all(Object.keys(DEFAULTS).map(pageFor)) });
}));

router.put('/:key', protect, allow('admin'), asyncHandler(async (req, res) => {
  if (!DEFAULTS[req.params.key]) throw new ApiError(404, 'Page not found');
  const page = await ContentPage.findOneAndUpdate({ key: req.params.key }, { ...clean(req.body), updatedBy: req.user.id }, { upsert: true, new: true });
  audit(req.user, 'content.update', 'ContentPage', page._id, { key: page.key });
  res.json(page);
}));

module.exports = router;
