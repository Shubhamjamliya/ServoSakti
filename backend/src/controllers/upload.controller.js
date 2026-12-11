const path = require('path');
const multer = require('multer');
const jwt = require('jsonwebtoken');
const { ApiError, asyncHandler } = require('../utils/helpers');
const { uploadImageBuffer, uploadFileBuffer, uploadRoot } = require('../services/storage.service');

const IMAGE = ['.jpg', '.jpeg', '.png', '.webp', '.heic', '.heif', '.avif', '.gif', '.bmp', '.tif', '.tiff', '.ico'];
const ALLOWED = [...IMAGE, '.pdf'];
const extOf = (file) => path.extname(file.originalname || '').toLowerCase();
// Phone cameras may send a name without an extension (or a .jpg name on HEIC bytes): the mimetype decides then.
const isImage = (file) => IMAGE.includes(extOf(file)) || /^image\//.test(file.mimetype || '');
const isAllowed = (file) => ALLOWED.includes(extOf(file)) || isImage(file) || file.mimetype === 'application/pdf';

// Memory storage: the storage service resizes images and sends them to the active provider.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => (isAllowed(file) ? cb(null, true) : cb(new ApiError(400, 'Only images and PDF files are allowed'))),
});

/** Stores one multer file; images follow the Developer Settings provider, PDFs stay local. */
const storeFile = (file, dims) =>
  isImage(file) && extOf(file) !== '.ico' && file.mimetype !== 'image/x-icon' && file.mimetype !== 'image/vnd.microsoft.icon'
    ? uploadImageBuffer(file.buffer, dims)
    : uploadFileBuffer(file.buffer, file.originalname);

exports.upload = upload;
exports.storeFile = storeFile;
exports.middleware = upload.array('files', 10);
exports.handler = asyncHandler(async (req, res) => {
  const stored = await Promise.all((req.files || []).map((f) => storeFile(f)));
  res.status(201).json({ urls: stored.map((s) => s.url), files: stored });
});
/** Lets a phone-verified applicant (engineer / service company) upload KYC before an account exists. */
exports.signupGuard = (req, res, next) => {
  try {
    const t = jwt.verify(req.get('x-signup-token') || '', process.env.JWT_SECRET);
    if (t.purpose === 'signup' && ['engineer', 'vendor_owner'].includes(t.role)) return next();
  } catch { /* fall through */ }
  next(new ApiError(401, 'Phone verification expired. Please log in again.'));
};
exports.dir = uploadRoot;
