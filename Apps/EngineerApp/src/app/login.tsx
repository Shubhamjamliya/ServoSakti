import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View, type TextInputInstance } from 'react-native';
import { Redirect, router } from 'expo-router';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { AlertCircle, ArrowLeft, ArrowRight, BadgeCheck, CheckCircle2, Headset, Mail, MapPin, Phone, User, Wrench, X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@aftenza/shared/context/AuthContext';
import { api } from '@aftenza/shared/lib/api';
import { useBranding } from '@aftenza/shared/lib/useBranding';
import { cn } from '@aftenza/shared/lib/utils';
import { Button, C, Field, Input, Text } from '@aftenza/shared/ui';
import SignupDocs, { ENGINEER_DOCS, missingDocs, type KycDoc } from '@/features/SignupDocs';

const OTP_LENGTH = 4;
const LOGO = require('@aftenza/shared/assets/images/aftenza-logo-dark.png');
const BANNER = require('@aftenza/shared/assets/images/customer/login-equipment-banner.png');
const list = (s: string) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean);

const ErrorLine = ({ children }: { children?: string }) => (children ? (
  <View className="flex-row items-center gap-1"><AlertCircle size={14} color="#dc2626" /><Text className="flex-1 text-[11.5px] font-medium text-red-600">{children}</Text></View>
) : null);

const StepLabel = ({ children }: { children: string }) => <Text className="text-[10.5px] font-bold uppercase tracking-wider text-[#1456d8]">{children}</Text>;

/**
 * Engineer sign-in: mobile number → 4-digit OTP → (new number) onboarding form → KYC documents.
 * New engineers wait for admin approval before they can sign in.
 */
export default function EngineerLogin() {
  const { user, sendOtp, verifyOtp } = useAuth();
  const insets = useSafeAreaInsets();
  const branding = useBranding();
  const [step, setStep] = useState<'phone' | 'otp' | 'onboarding' | 'documents' | 'closed' | 'done'>('phone');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [signupToken, setSignupToken] = useState('');
  const [f, setF] = useState({ name: '', email: '', city: '', brands: '', areas: '', skills: '' });
  const [kyc, setKyc] = useState<KycDoc[]>([]);
  const [done, setDone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [resendTimer, setResendTimer] = useState(30);
  const otpRef = useRef<TextInputInstance>(null);

  useEffect(() => {
    if (step !== 'otp' || resendTimer <= 0) return undefined;
    const t = setInterval(() => setResendTimer((s) => s - 1), 1000);
    return () => clearInterval(t);
  }, [step, resendTimer]);

  if (user?.role === 'engineer') return <Redirect href="/" />;

  const set = (k: keyof typeof f) => (v: string) => setF((s) => ({ ...s, [k]: v }));

  const requestOtp = async () => {
    if (phone.length !== 10) return setError('Please enter a valid 10-digit mobile number');
    setLoading(true);
    setError('');
    try {
      await sendOtp(phone);
      setOtp('');
      setStep('otp');
      setResendTimer(30);
      setTimeout(() => otpRef.current?.focus(), 150);
    } catch (e: any) { setError(e.message || 'Failed to send OTP. Please try again.'); } finally { setLoading(false); }
  };

  const verify = async (code = otp) => {
    if (code.length !== OTP_LENGTH) return setError(`Please enter the complete ${OTP_LENGTH}-digit code`);
    setLoading(true);
    setError('');
    try {
      const res = await verifyOtp(phone, code);
      if ('isNew' in res) { setSignupToken(res.signupToken); setStep(branding?.rules?.independentEngineers === false ? 'closed' : 'onboarding'); } else router.replace('/');
    } catch (e: any) {
      setError(e.message || 'Invalid code. Please try again.');
      setOtp('');
      otpRef.current?.focus();
    } finally { setLoading(false); }
  };

  const onOtpChange = (v: string) => {
    const clean = v.replace(/\D/g, '').slice(0, OTP_LENGTH);
    setError('');
    setOtp(clean);
    if (clean.length === OTP_LENGTH) verify(clean);
  };

  const toDocuments = () => {
    if (!f.name.trim() || !f.city.trim() || !list(f.brands).length) return setError('Name, city and at least one brand are required');
    setError('');
    setStep('documents');
  };

  const register = async () => {
    const missing = missingDocs(ENGINEER_DOCS, kyc);
    if (missing) return setError(missing);
    setLoading(true);
    setError('');
    try {
      const res = await api('/auth/register-engineer', {
        method: 'POST',
        body: {
          name: f.name.trim(), phone, email: f.email.trim() || undefined, signupToken, city: f.city.trim(),
          skills: list(f.skills), certifications: list(f.brands).map((brand) => ({ brand })), serviceTerritories: list(f.areas), kyc,
        },
      });
      setDone(res.message || 'Registration received. You can sign in after admin approval.');
      setStep('done');
    } catch (e: any) { setError(e.message || 'Registration failed'); } finally { setLoading(false); }
  };

  const restart = () => { setStep('phone'); setOtp(''); setKyc([]); setError(''); };

  return (
    <LinearGradient colors={['#f2f7ff', '#f8faff', '#e4effc']} style={{ flex: 1 }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 16 }} keyboardShouldPersistTaps="handled">
          <View className="w-full max-w-[440px] items-center self-center px-5">
            <Image source={LOGO} contentFit="contain" style={{ width: 215, height: 66 }} />
            <View className="mb-2 mt-2 flex-row items-center gap-1.5 rounded-full bg-[#e9f0fe] px-3 py-1">
              <Wrench size={14} color={C.primary} />
              <Text className="text-[11px] font-bold uppercase tracking-[2px] text-[#1456d8]">Engineer App</Text>
            </View>
            <Text className="text-center text-[24px] font-extrabold leading-[30px] text-[#0f172a]">
              Your Calls.{'\n'}<Text className="text-[24px] font-extrabold text-[#1456d8]">Your Earnings.</Text>
            </Text>
            <Text className="mt-1.5 max-w-[290px] text-center text-[12.5px] leading-[18px] text-[#64748b]">Accept jobs near you, guide each visit step by step and track every payout.</Text>

            <View className="mt-4 w-full gap-3 rounded-[22px] border border-white bg-white p-5 shadow-[0_10px_30px_rgba(20,86,216,0.06)]">
              {step === 'phone' && (
                <>
                  <View>
                    <Text className="text-[22px] font-extrabold text-[#0f172a]">Login</Text>
                    <Text className="mt-0.5 text-[12px] text-[#64748b]">Enter your registered mobile number.</Text>
                  </View>
                  <View className="h-12 flex-row items-center rounded-xl border border-[#e2e8f0] bg-white px-3.5">
                    <Phone size={16} color="#8a94a6" strokeWidth={1.8} />
                    <Text className="pl-2.5 text-[14px] font-semibold text-[#475467]">+91</Text>
                    <TextInput
                      keyboardType="number-pad" maxLength={10} autoFocus placeholder="Mobile Number" placeholderTextColor="#94a3b8" value={phone}
                      onChangeText={(v) => { setError(''); setPhone(v.replace(/\D/g, '').slice(0, 10)); }} onSubmitEditing={requestOtp}
                      className="h-full flex-1 pl-2 text-[15px] text-[#0f172a]" style={{ fontFamily: 'PlusJakartaSans_600SemiBold' }}
                    />
                    {phone ? <Pressable onPress={() => setPhone('')} hitSlop={8} accessibilityLabel="Clear phone"><X size={16} color="#94a3b8" /></Pressable> : null}
                  </View>
                  <ErrorLine>{error}</ErrorLine>
                  <Button onPress={requestOtp} disabled={phone.length !== 10} loading={loading} iconRight={ArrowRight} className="h-12">{loading ? 'Sending OTP...' : 'Get OTP'}</Button>
                  <Text className="text-[11.5px] leading-[16px] text-[#64748b]">
                    New engineer? Verify your number and we'll set up your profile. By continuing you agree to our{' '}
                    <Text className="text-[11.5px] font-semibold text-[#1456d8]" onPress={() => router.push('/terms')}>Terms</Text> and{' '}
                    <Text className="text-[11.5px] font-semibold text-[#1456d8]" onPress={() => router.push('/privacy')}>Privacy Policy</Text>.
                  </Text>
                </>
              )}

              {step === 'otp' && (
                <>
                  <Pressable onPress={restart} className="flex-row items-center gap-1.5 self-start"><ArrowLeft size={12} color={C.primary} /><Text className="text-[11.5px] font-semibold text-[#1456d8]">Change mobile number</Text></Pressable>
                  <View>
                    <Text className="text-[22px] font-extrabold text-[#0f172a]">Verify OTP</Text>
                    <Text className="mt-0.5 text-[12px] text-[#64748b]">Enter the {OTP_LENGTH}-digit code sent to <Text className="text-[12px] font-bold">+91 {phone}</Text></Text>
                  </View>
                  <Pressable onPress={() => otpRef.current?.focus()} className="flex-row justify-between gap-2">
                    {Array.from({ length: OTP_LENGTH }, (_, i) => (
                      <View key={i} className={cn('h-14 flex-1 items-center justify-center rounded-xl border-2', otp[i] ? 'border-[#1456d8] bg-white' : otp.length === i ? 'border-[#1456d8]/50 bg-white' : 'border-[#d8e0ed] bg-[#f8fafc]')}>
                        <Text className={cn('text-[22px] font-bold', otp[i] ? 'text-[#1456d8]' : 'text-[#0f172a]')}>{otp[i] || ''}</Text>
                      </View>
                    ))}
                  </Pressable>
                  <TextInput ref={otpRef} value={otp} onChangeText={onOtpChange} keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="sms-otp" maxLength={OTP_LENGTH} editable={!loading} caretHidden style={{ position: 'absolute', opacity: 0, height: 1, width: 1 }} />
                  <ErrorLine>{error}</ErrorLine>
                  <Button onPress={() => verify()} disabled={otp.length !== OTP_LENGTH} loading={loading} iconRight={ArrowRight} className="h-12">{loading ? 'Verifying...' : 'Verify & Continue'}</Button>
                  <View className="flex-row items-center justify-between">
                    <Text className="text-[11.5px] text-[#64748b]">Didn't receive code?</Text>
                    {resendTimer > 0
                      ? <Text className="text-[11.5px] font-semibold text-[#8a94a6]">Resend in {resendTimer}s</Text>
                      : <Pressable onPress={requestOtp} disabled={loading}><Text className="text-[11.5px] font-bold text-[#1456d8]">Resend OTP</Text></Pressable>}
                  </View>
                </>
              )}

              {step === 'onboarding' && (
                <>
                  <View>
                    <StepLabel>Step 1 of 2 · Details</StepLabel>
                    <Text className="text-[22px] font-extrabold text-[#0f172a]">Join as Engineer</Text>
                    <Text className="mt-0.5 text-[12px] text-[#64748b]">Tell us about your work. We verify every profile before you get jobs.</Text>
                  </View>
                  <Field label="Full name *"><Input icon={User} autoFocus placeholder="e.g. Rahul Sharma" value={f.name} onChangeText={set('name')} /></Field>
                  <View className="h-11 flex-row items-center justify-between rounded-xl border border-[#e2e8f0] bg-neutral-100 px-3">
                    <Text className="text-[13px] font-semibold text-[#475467]">+91 {phone}</Text>
                    <View className="flex-row items-center gap-1"><CheckCircle2 size={14} color="#047857" /><Text className="text-[11px] font-bold text-emerald-700">Verified</Text></View>
                  </View>
                  <Field label="Email (optional)"><Input icon={Mail} keyboardType="email-address" autoCapitalize="none" placeholder="name@example.com" value={f.email} onChangeText={set('email')} /></Field>
                  <Field label="City *"><Input icon={MapPin} placeholder="e.g. Indore" value={f.city} onChangeText={set('city')} /></Field>
                  <Field label="Brands you are certified for *"><Input icon={BadgeCheck} placeholder="e.g. Voltas, LG (comma separated)" value={f.brands} onChangeText={set('brands')} /></Field>
                  <Field label="Areas you can travel to"><Input icon={MapPin} placeholder="e.g. Indore, Dewas" value={f.areas} onChangeText={set('areas')} /></Field>
                  <Field label="Skills"><Input icon={Wrench} placeholder="e.g. AC, DG sets, UPS" value={f.skills} onChangeText={set('skills')} /></Field>
                  <ErrorLine>{error}</ErrorLine>
                  <Button onPress={toDocuments} iconRight={ArrowRight} className="h-12">Next: Documents</Button>
                  <Pressable onPress={restart}><Text className="text-center text-[12px] font-semibold text-[#1456d8]">Use a different number</Text></Pressable>
                </>
              )}

              {step === 'documents' && (
                <>
                  <Pressable onPress={() => { setError(''); setStep('onboarding'); }} className="flex-row items-center gap-1.5 self-start"><ArrowLeft size={12} color={C.primary} /><Text className="text-[11.5px] font-semibold text-[#1456d8]">Back to details</Text></Pressable>
                  <View>
                    <StepLabel>Step 2 of 2 · Documents</StepLabel>
                    <Text className="text-[22px] font-extrabold text-[#0f172a]">Upload documents</Text>
                    <Text className="mt-0.5 text-[12px] text-[#64748b]">Aadhaar and driving licence, plus your ITI certificate or an experience letter.</Text>
                  </View>
                  <SignupDocs defs={ENGINEER_DOCS} value={kyc} onChange={(v) => { setError(''); setKyc(v); }} signupToken={signupToken} />
                  <ErrorLine>{error}</ErrorLine>
                  <Button onPress={register} loading={loading} iconRight={ArrowRight} className="h-12">{loading ? 'Creating profile...' : 'Submit for approval'}</Button>
                </>
              )}

              {step === 'closed' && (
                <View className="gap-3 py-2">
                  <Text className="text-center text-[19px] font-extrabold text-[#0f172a]">Number not registered</Text>
                  <Text className="text-center text-[12.5px] text-[#475467]">+91 {phone} is not linked to any engineer profile. Ask your service company to add you from their panel, then log in with this number.</Text>
                  <Pressable onPress={restart}><Text className="text-center text-[12.5px] font-semibold text-[#1456d8]">Use a different number</Text></Pressable>
                </View>
              )}

              {step === 'done' && (
                <View className="items-center gap-3 py-2">
                  <View className="h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50"><CheckCircle2 size={32} color="#059669" /></View>
                  <Text className="text-[20px] font-extrabold text-[#0f172a]">Profile submitted</Text>
                  <Text className="text-center text-[12.5px] text-[#64748b]">{done} We'll notify you once it is approved.</Text>
                  <Button className="self-stretch" onPress={restart}>Back to login</Button>
                </View>
              )}
            </View>

            <View className="mt-4 flex-row items-center justify-center gap-2">
              <Headset size={16} color={C.primary} />
              <Text className="text-[13px] font-semibold">Need Help?</Text>
              <Text className="text-[13px] text-[#cbd5e1]">|</Text>
              <Pressable onPress={() => router.push('/support')} className="flex-row items-center gap-1">
                <Text className="text-[13px] font-bold text-[#1456d8]">Support</Text>
                <ArrowRight size={14} color={C.primary} strokeWidth={2.2} />
              </Pressable>
            </View>
          </View>
          <View className="mt-auto pt-4">
            <Image source={BANNER} contentFit="cover" contentPosition="top" style={{ width: '100%', height: 140 }} />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </LinearGradient>
  );
}
