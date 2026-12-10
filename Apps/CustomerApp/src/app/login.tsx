import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View, type TextInputInstance } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { AlertCircle, ArrowLeft, ArrowRight, CheckCircle2, Headset, Mail, Phone, User, X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@aftenza/shared/context/AuthContext';
import { api } from '@aftenza/shared/lib/api';
import { cn } from '@aftenza/shared/lib/utils';
import { Button, Checkbox, Field, Input, Text } from '@aftenza/shared/ui';

const OTP_LENGTH = 4;
const LOGO = require('@aftenza/shared/assets/images/aftenza-logo-dark.png');
const BANNER = require('@aftenza/shared/assets/images/customer/login-equipment-banner.png');

const ErrorLine = ({ children }: { children: string }) => (
  <View className="flex-row items-center gap-1">
    <AlertCircle size={14} color="#dc2626" />
    <Text className="flex-1 text-[11.5px] font-medium text-red-600">{children}</Text>
  </View>
);

export default function CustomerLogin() {
  const { user, sendOtp, verifyOtp, signIn } = useAuth();
  const insets = useSafeAreaInsets();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const home = next?.startsWith('/') ? next : '/'; // e.g. back to a scanned QR product

  const [step, setStep] = useState<'phone' | 'otp' | 'onboarding'>('phone');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [agreed, setAgreed] = useState(true);
  const [signupToken, setSignupToken] = useState<string | null>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [resendTimer, setResendTimer] = useState(30);
  const otpRef = useRef<TextInputInstance>(null);

  useEffect(() => {
    if (step !== 'otp' || resendTimer <= 0) return undefined;
    const t = setInterval(() => setResendTimer((s) => s - 1), 1000);
    return () => clearInterval(t);
  }, [step, resendTimer]);

  if (user?.role === 'customer') return <Redirect href={home as any} />;

  const requestOtp = async () => {
    setError('');
    if (!agreed) return setError('Please agree to the Terms of Service and Privacy Policy to continue');
    if (phone.length !== 10) return setError('Please enter a valid 10-digit mobile number');
    setLoading(true);
    try {
      await sendOtp(phone);
      setOtp('');
      setStep('otp');
      setResendTimer(30);
      setTimeout(() => otpRef.current?.focus(), 150);
    } catch (e: any) {
      setError(e.message || 'Failed to send OTP. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const verifyCode = async (code = otp) => {
    if (code.length !== OTP_LENGTH) return setError(`Please enter the complete ${OTP_LENGTH}-digit code`);
    setLoading(true);
    setError('');
    try {
      const res = await verifyOtp(phone, code);
      if ('isNew' in res) {
        setSignupToken(res.signupToken);
        setStep('onboarding');
      } else {
        router.replace(home as any);
      }
    } catch (e: any) {
      setError(e.message || 'Invalid verification code. Please try again.');
      setOtp('');
      otpRef.current?.focus();
    } finally {
      setLoading(false);
    }
  };

  const onOtpChange = (v: string) => {
    const clean = v.replace(/\D/g, '').slice(0, OTP_LENGTH);
    setError('');
    setOtp(clean);
    if (clean.length === OTP_LENGTH) verifyCode(clean);
  };

  const register = async () => {
    if (!fullName.trim()) return setError('Please enter your full name');
    setLoading(true);
    setError('');
    try {
      const { token, user: newUser } = await api('/auth/register-customer', {
        method: 'POST',
        body: { name: fullName.trim(), phone, email: email.trim() || undefined, signupToken },
      });
      await signIn(token, newUser);
      router.replace(home as any);
    } catch (e: any) {
      setError(e.message || 'Registration failed');
      setLoading(false);
    }
  };

  return (
    <LinearGradient colors={['#f2f7ff', '#f8faff', '#e4effc']} style={{ flex: 1 }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 16 }} keyboardShouldPersistTaps="handled">
          <View className="w-full max-w-[440px] items-center self-center px-5">
            <Image source={LOGO} contentFit="contain" style={{ width: 225, height: 70 }} />
            <Text className="mt-3 text-center text-[24px] font-extrabold leading-[30px] text-[#0f172a]">
              Your Equipment.{'\n'}<Text className="text-[24px] font-extrabold text-[#0066ff]">Our Priority.</Text>
            </Text>
            <Text className="mt-1.5 max-w-[290px] text-center text-[12.5px] leading-[18px] text-[#64748b]">
              Get reliable service, track your requests and stay updated — all in one place.
            </Text>

            <View className="mt-4 w-full gap-3 rounded-[22px] border border-white bg-white p-5 shadow-[0_10px_30px_rgba(20,86,216,0.06)]">
              {step === 'phone' && (
                <>
                  <View>
                    <Text className="text-[22px] font-extrabold text-[#0f172a]">Login</Text>
                    <Text className="mt-0.5 text-[12px] text-[#64748b]">Enter your mobile number to continue.</Text>
                  </View>
                  <View className="h-12 flex-row items-center rounded-xl border border-[#e2e8f0] bg-white px-3.5">
                    <Phone size={18} color="#8a94a6" strokeWidth={1.8} />
                    <TextInput
                      keyboardType="number-pad"
                      maxLength={10}
                      autoFocus
                      placeholder="Mobile Number"
                      placeholderTextColor="#94a3b8"
                      value={phone}
                      onChangeText={(v) => { setError(''); setPhone(v.replace(/\D/g, '').slice(0, 10)); }}
                      onSubmitEditing={requestOtp}
                      className="h-full flex-1 pl-2.5 text-[15px] text-[#0f172a]"
                      style={{ fontFamily: 'PlusJakartaSans_600SemiBold' }}
                    />
                    {phone ? <Pressable onPress={() => setPhone('')} hitSlop={8} accessibilityLabel="Clear phone"><X size={16} color="#94a3b8" /></Pressable> : null}
                  </View>
                  {error ? <ErrorLine>{error}</ErrorLine> : null}
                  <Button onPress={requestOtp} disabled={phone.length !== 10} loading={loading} iconRight={ArrowRight} className="h-12 bg-[#0066ff]">
                    {loading ? 'Sending OTP...' : 'Get OTP'}
                  </Button>
                  <Checkbox checked={agreed} onChange={setAgreed}>
                    <Text className="text-[11.5px] leading-[16px] text-[#64748b]">
                      By continuing, you agree to our{' '}
                      <Text className="text-[11.5px] font-semibold text-[#0066ff]" onPress={() => router.push('/terms')}>Terms of Service</Text>
                      {' '}and{' '}
                      <Text className="text-[11.5px] font-semibold text-[#0066ff]" onPress={() => router.push('/privacy')}>Privacy Policy</Text>.
                    </Text>
                  </Checkbox>
                </>
              )}

              {step === 'otp' && (
                <>
                  <Pressable onPress={() => { setStep('phone'); setOtp(''); setError(''); }} className="flex-row items-center gap-1.5 self-start">
                    <ArrowLeft size={12} color="#0066ff" />
                    <Text className="text-[11.5px] font-semibold text-[#0066ff]">Change mobile number</Text>
                  </Pressable>
                  <View>
                    <Text className="text-[22px] font-extrabold text-[#0f172a]">Verify OTP</Text>
                    <Text className="mt-0.5 text-[12px] text-[#64748b]">
                      Enter the 4-digit code sent to <Text className="text-[12px] font-bold">+91 {phone}</Text>
                    </Text>
                  </View>
                  {/* one hidden input drives the four boxes, so paste and SMS autofill work */}
                  <Pressable onPress={() => otpRef.current?.focus()} className="flex-row justify-between gap-2">
                    {Array.from({ length: OTP_LENGTH }, (_, i) => (
                      <View key={i} className={cn('h-14 flex-1 items-center justify-center rounded-xl border-2', otp[i] ? 'border-[#0066ff] bg-white' : otp.length === i ? 'border-[#0066ff]/50 bg-white' : 'border-[#d8e0ed] bg-[#f8fafc]')}>
                        <Text className={cn('text-[22px] font-bold', otp[i] ? 'text-[#0066ff]' : 'text-[#0f172a]')}>{otp[i] || ''}</Text>
                      </View>
                    ))}
                  </Pressable>
                  <TextInput
                    ref={otpRef}
                    value={otp}
                    onChangeText={onOtpChange}
                    keyboardType="number-pad"
                    textContentType="oneTimeCode"
                    autoComplete="sms-otp"
                    maxLength={OTP_LENGTH}
                    editable={!loading}
                    caretHidden
                    style={{ position: 'absolute', opacity: 0, height: 1, width: 1 }}
                  />
                  {error ? <ErrorLine>{error}</ErrorLine> : null}
                  <Button onPress={() => verifyCode()} disabled={otp.length !== OTP_LENGTH} loading={loading} iconRight={ArrowRight} className="h-12 bg-[#0066ff]">
                    {loading ? 'Verifying...' : 'Verify & Continue'}
                  </Button>
                  <View className="flex-row items-center justify-between">
                    <Text className="text-[11.5px] text-[#64748b]">Didn't receive code?</Text>
                    {resendTimer > 0
                      ? <Text className="text-[11.5px] font-semibold text-[#8a94a6]">Resend in {resendTimer}s</Text>
                      : <Pressable onPress={requestOtp} disabled={loading}><Text className="text-[11.5px] font-bold text-[#0066ff]">Resend OTP</Text></Pressable>}
                  </View>
                </>
              )}

              {step === 'onboarding' && (
                <>
                  <View>
                    <Text className="text-[22px] font-extrabold text-[#0f172a]">Complete Profile</Text>
                    <Text className="mt-0.5 text-[12px] text-[#64748b]">Welcome! Enter your details to create your warranty passport account.</Text>
                  </View>
                  <Field label="Full Name *">
                    <Input icon={User} autoFocus placeholder="e.g. Rahul Sharma" value={fullName} onChangeText={setFullName} />
                  </Field>
                  <Field label="Email Address (Optional)">
                    <Input icon={Mail} keyboardType="email-address" autoCapitalize="none" placeholder="name@example.com" value={email} onChangeText={setEmail} />
                  </Field>
                  <Field label="Mobile Number">
                    <View className="h-11 flex-row items-center justify-between rounded-xl border border-[#e2e8f0] bg-neutral-100 px-3">
                      <Text className="text-[13px] font-semibold text-[#475467]">+91 {phone}</Text>
                      <View className="flex-row items-center gap-1">
                        <CheckCircle2 size={14} color="#047857" />
                        <Text className="text-[11px] font-bold text-emerald-700">Verified</Text>
                      </View>
                    </View>
                  </Field>
                  {error ? <ErrorLine>{error}</ErrorLine> : null}
                  <Button onPress={register} disabled={!fullName.trim()} loading={loading} iconRight={ArrowRight} className="h-12 bg-[#0066ff]">
                    {loading ? 'Creating Profile...' : 'Complete & Get Started'}
                  </Button>
                </>
              )}
            </View>

            <View className="mt-4 flex-row items-center justify-center gap-2">
              <Headset size={16} color="#0066ff" />
              <Text className="text-[13px] font-semibold">Need Help?</Text>
              <Text className="text-[13px] text-[#cbd5e1]">|</Text>
              <Pressable onPress={() => router.push('/support')} className="flex-row items-center gap-1">
                <Text className="text-[13px] font-bold text-[#0066ff]">Support</Text>
                <ArrowRight size={14} color="#0066ff" strokeWidth={2.2} />
              </Pressable>
            </View>
          </View>
          <View className="mt-auto pt-4">
            <Image source={BANNER} contentFit="cover" contentPosition="top" style={{ width: '100%', height: 150 }} />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </LinearGradient>
  );
}
