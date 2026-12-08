import { useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Building2,
  CheckCircle2,
  ClipboardList,
  Loader2,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  User,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '@/shared/context/AuthContext';
import { api } from '@/shared/lib/api';
import { cn } from '@/shared/lib/utils';
import SignupDocs, { VENDOR_DOCS, missingDocs } from '@/shared/components/SignupDocs';
import CategoryPicker from '@/shared/components/CategoryPicker';

const OTP_LENGTH = 4;
const list = (s) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean);

const CAPABILITIES = [
  { icon: ClipboardList, label: 'Smart Dispatch', detail: 'Assign calls to field engineers' },
  { icon: Users, label: 'Team Roster', detail: 'Track live engineer availability' },
  { icon: Wallet, label: 'Clean Payouts', detail: 'Transparent ledger & settlements' },
];

const inputWrap =
  'flex h-11 sm:h-12 items-center rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 transition focus-within:border-[#0066ff] focus-within:bg-white focus-within:ring-4 focus-within:ring-[#0066ff]/10';
const primaryBtn =
  'flex h-11 sm:h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0066ff] text-[14.5px] sm:text-[15px] font-bold text-white shadow-lg shadow-[#0066ff]/25 transition hover:bg-[#0052cc] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-55';

function Field({ icon: Icon, label, required, className, ...props }) {
  return (
    <div className={className}>
      <label className="mb-1 block text-[10.5px] font-bold uppercase tracking-wider text-slate-600">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      <div className={inputWrap}>
        <Icon className="h-4 w-4 shrink-0 text-slate-400" />
        <input
          required={required}
          className="w-full bg-transparent pl-2.5 text-[13.5px] font-medium text-slate-900 placeholder:text-slate-400 outline-none"
          {...props}
        />
      </div>
    </div>
  );
}

export default function VendorLogin() {
  const { user, verifyOtp } = useAuth();
  const nav = useNavigate();

  // step: 'phone' | 'otp' | 'onboarding' | 'documents' | 'done'
  const [step, setStep] = useState('phone');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState(Array(OTP_LENGTH).fill(''));
  const [signupToken, setSignupToken] = useState(null);
  const [resendTimer, setResendTimer] = useState(30);

  // Onboarding state
  const [form, setForm] = useState({
    legalName: '',
    name: '',
    email: '',
    city: '',
    gstin: '',
    address: '',
    brands: '',
    areas: '',
  });
  const [kyc, setKyc] = useState([]);
  const [categories, setCategories] = useState([]);
  const [doneMessage, setDoneMessage] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const otpRefs = useRef([]);

  useEffect(() => {
    if (step !== 'otp' || resendTimer <= 0) return undefined;
    const t = setInterval(() => setResendTimer((s) => s - 1), 1000);
    return () => clearInterval(t);
  }, [step, resendTimer]);

  if (user?.role === 'vendor_owner') {
    return <Navigate to="/vendor" replace />;
  }

  const setField = (key) => (e) => {
    setError('');
    setForm((prev) => ({ ...prev, [key]: e.target.value }));
  };

  const requestOtp = async (e) => {
    e?.preventDefault();
    const clean = phone.replace(/\D/g, '');
    if (clean.length !== 10) {
      setError('Enter a valid 10-digit mobile number');
      return;
    }
    setError('');
    setLoading(true);
    try {
      await api('/auth/send-otp', {
        method: 'POST',
        body: { role: 'vendor_owner', phone: clean },
      });
      setOtp(Array(OTP_LENGTH).fill(''));
      setResendTimer(30);
      setStep('otp');
      setTimeout(() => otpRefs.current[0]?.focus(), 120);
    } catch (err) {
      setError(err.message || 'Failed to send OTP. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const verifyCode = async (codeOverride) => {
    const code = codeOverride || otp.join('');
    if (code.length !== OTP_LENGTH) {
      setError(`Enter the ${OTP_LENGTH}-digit OTP`);
      return;
    }
    setError('');
    setLoading(true);
    try {
      const res = await verifyOtp('vendor_owner', phone, code);
      if (res?.isNew) {
        setSignupToken(res.signupToken);
        setStep('onboarding');
      } else {
        nav('/vendor', { replace: true });
      }
    } catch (err) {
      setError(err.message || 'Invalid OTP. Please try again.');
      setOtp(Array(OTP_LENGTH).fill(''));
      otpRefs.current[0]?.focus();
    } finally {
      setLoading(false);
    }
  };

  const onOtpChange = (index, val) => {
    const clean = val.replace(/\D/g, '');
    setError('');
    const next = [...otp];
    if (clean.length > 1) {
      clean
        .slice(0, OTP_LENGTH)
        .split('')
        .forEach((c, i) => {
          next[i] = c;
        });
      setOtp(next);
      otpRefs.current[Math.min(clean.length, OTP_LENGTH - 1)]?.focus();
      if (next.every(Boolean)) verifyCode(next.join(''));
      return;
    }
    next[index] = clean;
    setOtp(next);
    if (clean && index < OTP_LENGTH - 1) otpRefs.current[index + 1]?.focus();
    if (next.every(Boolean)) verifyCode(next.join(''));
  };

  const toDocuments = (e) => {
    e.preventDefault();
    if (!form.legalName.trim() || !form.name.trim() || !form.city.trim() || !list(form.brands).length) {
      setError('Company name, owner name, city, and at least one brand are required');
      return;
    }
    if (!categories.length) {
      setError('Choose at least one service category');
      return;
    }
    setError('');
    setStep('documents');
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    const missing = missingDocs(VENDOR_DOCS, kyc);
    if (missing) {
      setError(missing);
      return;
    }
    setError('');
    setLoading(true);
    try {
      const res = await api('/auth/register-company', {
        method: 'POST',
        body: {
          type: 'vendor',
          owner: {
            name: form.name.trim(),
            phone,
            email: form.email.trim() || undefined,
            signupToken,
          },
          company: {
            legalName: form.legalName.trim(),
            city: form.city.trim(),
            address: form.address.trim() || undefined,
            gstin: form.gstin.trim() || undefined,
            phone,
            email: form.email.trim() || undefined,
            authorizedBrands: list(form.brands),
            serviceAreas: list(form.areas),
            serviceCategories: categories,
          },
          kyc,
        },
      });
      setDoneMessage(res.message || 'Registration received. You can log in after admin approval.');
      setStep('done');
    } catch (err) {
      setError(err.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  const resetToPhone = () => {
    setStep('phone');
    setOtp(Array(OTP_LENGTH).fill(''));
    setKyc([]);
    setError('');
  };

  return (
    <div className="min-h-screen w-full bg-[#f1f5f9] lg:grid lg:grid-cols-12 font-['Plus_Jakarta_Sans','Inter',sans-serif]">
      {/* Left Editorial Hero Panel (Desktop) */}
      <div className="relative hidden overflow-hidden bg-[#071124] lg:col-span-7 lg:flex lg:flex-col lg:justify-between p-10 xl:p-14">
        <img
          src="/images/vendor-login-hero.jpg"
          alt="Aftenza service company dispatch and field operations team"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-55 scale-[1.02]"
        />
        <div className="absolute inset-0 bg-gradient-to-tr from-[#050d1d] via-[#081734]/80 to-[#0044b8]/35" />
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full opacity-25 blur-3xl"
          style={{ background: 'radial-gradient(circle, #3b82f6 0%, transparent 70%)' }}
        />

        {/* Top Brand Header */}
        <div className="relative z-10 flex items-center justify-between">
          <img
            src="/images/aftenza-logo-white.png"
            alt="Aftenza"
            className="h-9 w-auto object-contain"
          />
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-white/90 backdrop-blur-md">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Service Partner
          </span>
        </div>

        {/* Bottom Copy & Capability Cards */}
        <div className="relative z-10 max-w-xl">
          <p className="mb-3 text-xs font-bold uppercase tracking-[0.2em] text-sky-300">
            Service Company Console
          </p>
          <h1 className="text-4xl font-extrabold leading-[1.12] tracking-tight text-white xl:text-[44px]">
            Calls, engineers and earnings
            <span className="block text-sky-400">in one place.</span>
          </h1>
          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-slate-300">
            Accept OEM service dispatches, manage your field engineers, track job closures, and monitor settlements effortlessly.
          </p>

          <div className="mt-8 grid grid-cols-3 gap-3.5">
            {CAPABILITIES.map(({ icon: Icon, label, detail }) => (
              <div
                key={label}
                className="rounded-2xl border border-white/12 bg-white/[0.07] p-3.5 backdrop-blur-md"
              >
                <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-lg bg-[#0066ff]/25 text-sky-300">
                  <Icon className="h-4 w-4" />
                </div>
                <div className="text-[13px] font-bold text-white">{label}</div>
                <div className="mt-0.5 text-[11px] leading-snug text-slate-300/85">{detail}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right Authentication Panel */}
      <div className="relative flex min-h-screen flex-col justify-center bg-gradient-to-b from-[#f4f8ff] via-[#f8fafc] to-[#eef4ff] px-5 py-8 sm:px-8 lg:col-span-5 lg:px-10 xl:px-12">
        <div className={cn('mx-auto w-full', ['onboarding', 'documents'].includes(step) ? 'max-w-[480px]' : 'max-w-[420px]')}>
          {/* Same Aftenza logo used in Customer, Engineer, Admin & OEM login */}
          <div className="mb-6 flex flex-col items-center text-center">
            <img
              src="/images/aftenza-logo-dark.png"
              alt="Aftenza"
              className="h-auto w-[210px] object-contain sm:w-[230px]"
            />
            <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#e8f0fe] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-[#0066ff]">
              <Building2 className="h-3.5 w-3.5" /> Service Company Portal
            </span>
          </div>

          <div className="sf-rise rounded-[24px] border border-slate-200/80 bg-white p-6 shadow-[0_20px_50px_-12px_rgba(15,23,42,0.08)] sm:p-8">
            {/* STEP 1: Mobile Number */}
            {step === 'phone' && (
              <form onSubmit={requestOtp} className="space-y-4">
                <div>
                  <h2 className="text-[22px] font-extrabold tracking-tight text-slate-900">
                    Partner Sign in
                  </h2>
                  <p className="mt-1 text-[13px] text-slate-500">
                    Sign in with your mobile number. New here? We&apos;ll set up your service company after verifying it.
                  </p>
                </div>

                <div>
                  <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    Mobile Number
                  </label>
                  <div className={inputWrap}>
                    <Phone className="h-4 w-4 shrink-0 text-slate-400" />
                    <span className="pl-2.5 text-[14px] font-bold text-slate-600">+91</span>
                    <input
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      maxLength={10}
                      autoFocus
                      placeholder="10-digit mobile number"
                      value={phone}
                      onChange={(e) => {
                        setError('');
                        setPhone(e.target.value.replace(/\D/g, '').slice(0, 10));
                      }}
                      className="w-full bg-transparent pl-2 text-[14.5px] font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-400 outline-none"
                    />
                    {phone && (
                      <button
                        type="button"
                        onClick={() => setPhone('')}
                        aria-label="Clear phone"
                        className="text-slate-400 hover:text-slate-700"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                {error && (
                  <p className="flex items-center gap-1.5 text-[12.5px] font-medium text-red-600">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </p>
                )}

                <button type="submit" disabled={phone.length !== 10 || loading} className={primaryBtn}>
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Sending OTP...
                    </>
                  ) : (
                    <>
                      Get OTP <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>

                <div className="flex items-center justify-center gap-1.5 pt-1 text-[11.5px] text-slate-500">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#0066ff]" />
                  <span>We&apos;ll send a 4-digit one-time password to verify it&apos;s you</span>
                </div>
              </form>
            )}

            {/* STEP 2: 4-Digit OTP Verification */}
            {step === 'otp' && (
              <div className="space-y-4">
                <button
                  type="button"
                  onClick={resetToPhone}
                  className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#0066ff] hover:underline"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> Change mobile number
                </button>

                <div>
                  <h2 className="text-[22px] font-extrabold tracking-tight text-slate-900">
                    Verify OTP
                  </h2>
                  <p className="mt-1 text-[13px] text-slate-500">
                    Enter the {OTP_LENGTH}-digit code sent to{' '}
                    <span className="font-bold text-slate-900">+91 {phone}</span>
                  </p>
                </div>

                <div className="grid grid-cols-4 gap-3 pt-1">
                  {otp.map((digit, index) => (
                    <input
                      key={index}
                      ref={(el) => {
                        otpRefs.current[index] = el;
                      }}
                      type="tel"
                      inputMode="numeric"
                      maxLength={OTP_LENGTH}
                      value={digit}
                      disabled={loading}
                      autoComplete={index === 0 ? 'one-time-code' : 'off'}
                      aria-label={`OTP digit ${index + 1}`}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => onOtpChange(index, e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Backspace' && !otp[index] && index > 0) {
                          otpRefs.current[index - 1]?.focus();
                        }
                      }}
                      className={cn(
                        'h-14 w-full rounded-xl border-2 bg-slate-50 text-center text-xl font-bold text-slate-900 outline-none transition',
                        'focus:border-[#0066ff] focus:bg-white focus:ring-4 focus:ring-[#0066ff]/10 disabled:opacity-60',
                        digit ? 'border-[#0066ff] bg-white text-[#0066ff]' : 'border-slate-200'
                      )}
                    />
                  ))}
                </div>

                {error && (
                  <p className="flex items-center gap-1.5 text-[12.5px] font-medium text-red-600">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </p>
                )}

                <button
                  type="button"
                  onClick={() => verifyCode()}
                  disabled={otp.some((d) => !d) || loading}
                  className={primaryBtn}
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Verifying...
                    </>
                  ) : (
                    <>
                      Verify &amp; Continue <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>

                <div className="flex items-center justify-between pt-1 text-[12px]">
                  <span className="text-slate-500">Didn&apos;t receive the code?</span>
                  {resendTimer > 0 ? (
                    <span className="font-semibold text-slate-400">Resend in {resendTimer}s</span>
                  ) : (
                    <button
                      type="button"
                      onClick={requestOtp}
                      disabled={loading}
                      className="font-bold text-[#0066ff] hover:underline"
                    >
                      Resend OTP
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* STEP 3: New Service Company Onboarding */}
            {step === 'onboarding' && (
              <form onSubmit={toDocuments} className="space-y-3.5">
                <button
                  type="button"
                  onClick={resetToPhone}
                  className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#0066ff] hover:underline"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> Use a different number
                </button>

                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#0066ff]">Step 1 of 2 · Company details</p>
                  <h2 className="text-[21px] font-extrabold tracking-tight text-slate-900">
                    Service Company Onboarding
                  </h2>
                  <p className="mt-0.5 text-[12.5px] text-slate-500">
                    Complete your company details. Accounts activate after KYC verification.
                  </p>
                </div>

                <div className="flex h-10 items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-semibold text-slate-700">
                  <span>+91 {phone}</span>
                  <span className="flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Verified
                  </span>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <Field
                    className="sm:col-span-2"
                    icon={Building2}
                    label="Company / Legal Name"
                    required
                    autoFocus
                    placeholder="e.g. Apex Power Services Pvt Ltd"
                    value={form.legalName}
                    onChange={setField('legalName')}
                  />
                  <Field
                    icon={User}
                    label="Owner Name"
                    required
                    placeholder="e.g. Suresh Kulkarni"
                    value={form.name}
                    onChange={setField('name')}
                  />
                  <Field
                    icon={Mail}
                    label="Email"
                    type="email"
                    placeholder="ops@company.com"
                    value={form.email}
                    onChange={setField('email')}
                  />
                  <Field
                    icon={MapPin}
                    label="City"
                    required
                    placeholder="e.g. Indore"
                    value={form.city}
                    onChange={setField('city')}
                  />
                  <Field
                    icon={ShieldCheck}
                    label="GSTIN"
                    placeholder="Optional"
                    value={form.gstin}
                    onChange={setField('gstin')}
                  />
                  <Field
                    className="sm:col-span-2"
                    icon={MapPin}
                    label="Address"
                    placeholder="Registered office address"
                    value={form.address}
                    onChange={setField('address')}
                  />
                  <Field
                    className="sm:col-span-2"
                    icon={BadgeCheck}
                    label="Brands Certified For (comma separated)"
                    required
                    placeholder="e.g. Voltas, Kirloskar, APC"
                    value={form.brands}
                    onChange={setField('brands')}
                  />
                  <Field
                    className="sm:col-span-2"
                    icon={MapPin}
                    label="Service Cities / Territories (comma separated)"
                    placeholder="e.g. Indore, Ujjain, Dewas"
                    value={form.areas}
                    onChange={setField('areas')}
                  />
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[10.5px] font-bold uppercase tracking-wider text-slate-600">
                      Service categories <span className="text-red-500">*</span>
                    </label>
                    <p className="mb-2 text-[11.5px] text-slate-500">You will get customer requests for products in these categories.</p>
                    <CategoryPicker
                      value={categories}
                      onChange={(v) => {
                        setError('');
                        setCategories(v);
                      }}
                    />
                  </div>
                </div>

                {error && (
                  <p className="flex items-center gap-1.5 text-[12.5px] font-medium text-red-600">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </p>
                )}

                <button type="submit" className={primaryBtn}>
                  Next: Documents <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            )}

            {/* STEP 4: KYC Documents */}
            {step === 'documents' && (
              <form onSubmit={handleRegister} className="space-y-3.5">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setStep('onboarding');
                  }}
                  className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#0066ff] hover:underline"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> Back to company details
                </button>

                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#0066ff]">Step 2 of 2 · KYC documents</p>
                  <h2 className="text-[21px] font-extrabold tracking-tight text-slate-900">Upload documents</h2>
                  <p className="mt-0.5 text-[12.5px] text-slate-500">
                    PAN card is required. Add any other documents you have to speed up verification.
                  </p>
                </div>

                <SignupDocs
                  defs={VENDOR_DOCS}
                  value={kyc}
                  onChange={(v) => {
                    setError('');
                    setKyc(v);
                  }}
                  signupToken={signupToken}
                  accent="#0066ff"
                />

                {error && (
                  <p className="flex items-center gap-1.5 text-[12.5px] font-medium text-red-600">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </p>
                )}

                <button type="submit" disabled={loading} className={primaryBtn}>
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Creating account...
                    </>
                  ) : (
                    <>
                      Submit for Approval <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </button>
              </form>
            )}

            {/* STEP 5: Registration Submitted */}
            {step === 'done' && (
              <div className="space-y-4 py-3 text-center">
                <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                  <CheckCircle2 className="h-8 w-8" />
                </span>
                <h2 className="text-[21px] font-extrabold tracking-tight text-slate-900">
                  Application Received
                </h2>
                <p className="text-[13.5px] leading-relaxed text-slate-600">{doneMessage}</p>
                <button type="button" onClick={resetToPhone} className={primaryBtn}>
                  Back to Login
                </button>
              </div>
            )}
          </div>

          <p className="mt-6 text-center text-[11.5px] text-slate-400">
            Aftenza Service Partner Network · Verified operations access
          </p>
        </div>
      </div>
    </div>
  );
}
