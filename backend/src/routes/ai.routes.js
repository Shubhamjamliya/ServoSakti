const router = require('express').Router();
const { protect, allow } = require('../middleware/auth.middleware');
const { upload } = require('../controllers/upload.controller');
const { asyncHandler, ApiError } = require('../utils/helpers');
const ai = require('../services/ai.service');

// Each scan is a paid AI call: a simple per-user daily cap (memory only, resets on restart).
const DAILY_SCANS = 30;
const used = new Map();
const quota = (req, res, next) => {
  const key = `${req.user.id}:${new Date().toISOString().slice(0, 10)}`;
  const n = (used.get(key) || 0) + 1;
  if (n > DAILY_SCANS) return next(new ApiError(429, 'Daily scan limit reached. Please fill the details by hand.'));
  if (used.size > 50000) used.clear();
  used.set(key, n);
  next();
};

router.use(protect);
// photos of the nameplate / sticker / invoice → Add Product fields (nothing is saved)
router.post('/scan-label', allow('customer', 'engineer', 'admin', 'oem', 'vendor_owner'), quota, upload.array('files', 3), asyncHandler(async (req, res) => {
  res.json(await ai.scanLabel(req.files));
}));

module.exports = router;
