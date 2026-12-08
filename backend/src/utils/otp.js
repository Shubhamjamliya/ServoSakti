const crypto = require('crypto');
const Otp = require('../models/Otp');
const { ApiError } = require('./helpers');
const { sendOtpSms } = require('./sms');

const useDefaultOtp = () => process.env.USE_DEFAULT_OTP === 'true';
const hashOtp = (code) => crypto.createHash('sha256').update(String(code)).digest('hex');

/**
 * STATIC_OTP_PHONE + STATIC_OTP_CODE: one number (e.g. for app-store review or demos) that always signs in with a fixed
 * code, even while live SMS OTP is on. No SMS is sent and it is not rate limited. Works for every OTP flow.
 */
function staticOtpFor(phone) {
  const number = String(process.env.STATIC_OTP_PHONE || '').trim();
  const code = String(process.env.STATIC_OTP_CODE || '').trim();
  return number && /^\d{4}$/.test(code) && number === phone ? code : null;
}

/**
 * Texts a 4-digit code to `phone` through SMS India Hub (always 1234 while USE_DEFAULT_OTP=true).
 * `role` + `key` identify the code: `key` defaults to the phone, but a flow can scope it further (e.g. one QR sticker).
 */
async function issueOtp(role, phone, key = phone) {
  const fixed = staticOtpFor(phone) || (useDefaultOtp() ? '1234' : null);
  if (!fixed) {
    const windowMs = (Number(process.env.OTP_RATE_WINDOW) || 600) * 1000;
    const recent = await Otp.countDocuments({ role, phone: key, createdAt: { $gt: new Date(Date.now() - windowMs) } });
    if (recent >= (Number(process.env.OTP_RATE_LIMIT) || 3)) throw new ApiError(429, 'Too many OTP requests. Try again in a few minutes.');
  }
  const code = fixed || String(crypto.randomInt(1000, 10000));
  const ttlMs = (Number(process.env.OTP_EXPIRY_SECONDS) || (Number(process.env.OTP_EXPIRY_MINUTES) || 5) * 60) * 1000;
  await Otp.create({ role, phone: key, codeHash: hashOtp(code), expiresAt: new Date(Date.now() + ttlMs) });
  if (!fixed) {
    try { await sendOtpSms(phone, code); } catch (e) { console.error('[SMS]', e.message); throw new ApiError(502, 'Could not send the OTP. Please try again.'); }
  }
  return { expiresInSeconds: ttlMs / 1000 };
}

/** Checks the latest code for role + key; throws on expired / wrong / too many attempts, and uses it up on success. */
async function checkOtp(role, key, code) {
  const otp = await Otp.findOne({ role, phone: key }).sort({ createdAt: -1 });
  if (!otp || otp.expiresAt < new Date()) throw new ApiError(400, 'OTP expired. Request a new one.');
  if (otp.attempts >= (Number(process.env.OTP_MAX_ATTEMPTS) || 3)) throw new ApiError(429, 'Too many wrong attempts. Request a new OTP.');
  if (otp.codeHash !== hashOtp(String(code || '').trim())) {
    await Otp.updateOne({ _id: otp._id }, { $inc: { attempts: 1 } });
    throw new ApiError(401, 'Incorrect OTP');
  }
  await Otp.deleteMany({ role, phone: key });
}

module.exports = { hashOtp, issueOtp, checkOtp };
