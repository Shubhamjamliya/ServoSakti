import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { Image } from 'expo-image';
import {
  AlertTriangle, Bell, Camera, ChevronRight, ClipboardList, Edit2, Eye, FileText, HelpCircle, Lock, LogOut, Mail, MapPin,
  Package, Phone, ShieldCheck, Sparkles, Trash2, Upload, Wallet as WalletIcon, Wrench,
} from 'lucide-react-native';
import { api, uploadFiles } from '@aftenza/shared/lib/api';
import { useApi } from '@aftenza/shared/lib/useApi';
import { useAuth } from '@aftenza/shared/context/AuthContext';
import { useToast } from '@aftenza/shared/context/ToastContext';
import { pickImages, takePhoto } from '@aftenza/shared/lib/pickers';
import { cn, initials } from '@aftenza/shared/lib/utils';
import { Button, C, Field, Input, Page, Sheet, Skeleton, Text, type IconType } from '@aftenza/shared/ui';
import { updateLabel } from '@aftenza/shared/lib/updates';

function MenuRow({ href, icon: Icon, tone, title, subtitle, right, first }: { href: Href; icon: IconType; tone: [string, string]; title: string; subtitle: string; right?: React.ReactNode; first?: boolean }) {
  return (
    <Pressable onPress={() => router.push(href)} className={cn('flex-row items-center justify-between p-3.5 active:bg-[#fafbfd]', !first && 'border-t border-[#f0f4fa]')}>
      <View className="flex-1 flex-row items-center gap-3">
        <View className={cn('h-9 w-9 items-center justify-center rounded-xl', tone[0])}><Icon size={16} color={tone[1]} /></View>
        <View className="flex-1">
          <Text className="text-[13px] font-semibold">{title}</Text>
          <Text className="text-[11.5px] text-[#5d667a]">{subtitle}</Text>
        </View>
      </View>
      <View className="flex-row items-center gap-1.5">{right}<ChevronRight size={16} color="#8a94a6" /></View>
    </Pressable>
  );
}

function SheetOption({ icon: Icon, tone, title, subtitle, onPress, danger }: { icon: IconType; tone: [string, string]; title: string; subtitle: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable onPress={onPress} className={cn('flex-row items-center gap-3.5 rounded-xl border p-3 active:opacity-80', danger ? 'border-red-100 bg-red-50/40' : 'border-[#e5ebf5] bg-white')}>
      <View className={cn('h-10 w-10 items-center justify-center rounded-xl', tone[0])}><Icon size={20} color={tone[1]} /></View>
      <View className="min-w-0 flex-1">
        <Text className={cn('text-[13.5px] font-semibold', danger && 'text-red-600')}>{title}</Text>
        <Text className={cn('text-[11.5px]', danger ? 'text-red-400' : 'text-[#5d667a]')}>{subtitle}</Text>
      </View>
    </Pressable>
  );
}

const Stat = ({ href, icon: Icon, tone, value, label }: { href: Href; icon: IconType; tone: [string, string]; value: number; label: string }) => (
  <Pressable onPress={() => router.navigate(href)} className="flex-1 items-center rounded-2xl border border-[#e5ebf5] bg-white p-2.5 active:opacity-80">
    <View className={cn('h-8 w-8 items-center justify-center rounded-xl', tone[0])}><Icon size={16} color={tone[1]} /></View>
    <Text className="mt-1.5 text-[16px] font-bold leading-tight">{value}</Text>
    <Text className="mt-0.5 text-center text-[10.5px] font-medium text-[#5d667a]">{label}</Text>
  </Pressable>
);

export default function Profile() {
  const { logout } = useAuth();
  const toast = useToast();
  const { data: me, reload: reloadMe, loading: loadingMe } = useApi('/customers/me');
  const { data: passports } = useApi('/products/passports?limit=100');
  const { data: serviceRequests } = useApi('/service-requests?limit=100');
  const { data: notif } = useApi('/notifications');

  const [sheet, setSheet] = useState<'' | 'edit' | 'photo' | 'view' | 'logout' | 'delete'>('');
  const [nameInput, setNameInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [busy, setBusy] = useState('');

  useEffect(() => {
    if (me) { setNameInput(me.name || ''); setEmailInput(me.email || ''); }
  }, [me]);

  const savedAddresses = me?.addresses || [];
  const requests: any[] = serviceRequests?.items || [];
  const activeCount = requests.filter((r) => ['created', 'assigned', 'in_progress', 'under_review'].includes(r.status)).length;
  const completedCount = requests.filter((r) => ['closed', 'approved'].includes(r.status)).length;

  const saveProfile = async () => {
    if (!nameInput.trim()) return toast.error('Name cannot be empty');
    setBusy('profile');
    try {
      await api('/customers/me', { method: 'PATCH', body: { name: nameInput.trim(), email: emailInput.trim() } });
      toast.success('Profile updated successfully');
      setSheet('');
      reloadMe();
    } catch (e: any) { toast.error(e.message || 'Failed to update profile'); } finally { setBusy(''); }
  };

  const setPhoto = async (source: 'camera' | 'gallery') => {
    try {
      const files = source === 'camera' ? await takePhoto({ front: true }) : await pickImages();
      if (!files.length) return;
      setBusy('photo');
      const [url] = await uploadFiles(files);
      await api('/customers/me', { method: 'PATCH', body: { avatar: url } });
      toast.success('Profile photo updated successfully');
      setSheet('');
      reloadMe();
    } catch (e: any) { toast.error(e.message || 'Failed to upload photo'); } finally { setBusy(''); }
  };

  const removePhoto = async () => {
    setBusy('photo');
    try {
      await api('/customers/me', { method: 'PATCH', body: { avatar: '' } });
      toast.success('Profile photo removed');
      setSheet('');
      reloadMe();
    } catch (e: any) { toast.error(e.message || 'Failed to remove photo'); } finally { setBusy(''); }
  };

  const doLogout = async () => { setSheet(''); await logout(); router.replace('/login'); };

  // Required by both stores: in-app account deletion (STORE_SUBMISSION_GUIDELINES.md §4)
  const deleteAccount = async () => {
    setBusy('delete');
    try {
      await api('/customers/me', { method: 'DELETE' });
      toast.success('Your account has been deleted permanently');
      setSheet('');
      await logout();
      router.replace('/login');
    } catch (e: any) { toast.error(e.message || 'Failed to delete account'); } finally { setBusy(''); }
  };

  if (loadingMe && !me) {
    return <Page><Skeleton className="h-24" /><Skeleton className="h-20" /><Skeleton className="h-44" /></Page>;
  }

  return (
    <Page onRefresh={reloadMe}>
      <View className="flex-row items-center justify-between rounded-2xl border border-[#e5ebf5] bg-white p-4">
        <View className="flex-1 flex-row items-center gap-3.5">
          <Pressable onPress={() => setSheet('photo')} accessibilityLabel="Change profile photo" className="relative">
            <View className="h-[60px] w-[60px] items-center justify-center overflow-hidden rounded-2xl border-2 border-white bg-[#1456d8]">
              {me?.avatar ? <Image source={{ uri: me.avatar }} contentFit="cover" style={{ width: '100%', height: '100%' }} /> : <Text className="text-[18px] font-extrabold text-white">{initials(me?.name || 'Customer')}</Text>}
            </View>
            <View className="absolute -bottom-1 -right-1 h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-[#1456d8]"><Camera size={13} color="#fff" /></View>
          </Pressable>
          <View className="min-w-0 flex-1">
            <View className="flex-row items-center gap-2">
              <Text className="flex-shrink truncate text-[17px] font-bold">{me?.name || 'Customer'}</Text>
              <View className="flex-row items-center gap-0.5 rounded-full bg-emerald-50 px-2"><ShieldCheck size={12} color="#047857" /><Text className="text-[10px] font-semibold text-emerald-700">Verified</Text></View>
            </View>
            <View className="mt-0.5 flex-row items-center gap-1.5"><Phone size={12} color="#8a94a6" /><Text className="text-[12.5px] font-medium text-[#5d667a]">+91 {me?.phone}</Text></View>
            {me?.email
              ? <View className="flex-row items-center gap-1.5"><Mail size={12} color="#8a94a6" /><Text className="flex-1 truncate text-[12px] text-[#5d667a]">{me.email}</Text></View>
              : <Pressable onPress={() => setSheet('edit')}><Text className="mt-0.5 text-[11.5px] font-semibold text-[#1456d8]">+ Add Email Address</Text></Pressable>}
          </View>
        </View>
        <Pressable onPress={() => setSheet('edit')} accessibilityLabel="Edit personal details" className="h-8 w-8 items-center justify-center rounded-xl border border-[#e2e8f0]"><Edit2 size={14} color={C.muted} /></Pressable>
      </View>

      <View className="flex-row gap-2">
        <Stat href="/products" icon={Package} tone={['bg-blue-50', C.primary]} value={passports?.items?.length || 0} label="My Products" />
        <Stat href="/service-requests" icon={Wrench} tone={['bg-amber-50', '#b45309']} value={activeCount} label="Active Requests" />
        <Stat href="/history" icon={ClipboardList} tone={['bg-emerald-50', '#047857']} value={completedCount} label="Completed" />
      </View>

      <View className="overflow-hidden rounded-2xl border border-[#e5ebf5] bg-white">
        <MenuRow first href="/wallet" icon={WalletIcon} tone={['bg-emerald-50', '#047857']} title="Wallet & Refunds" subtitle="Balance, refunds and where to send them" />
        <MenuRow href="/addresses" icon={MapPin} tone={['bg-blue-50', C.primary]} title="Saved Service Addresses" subtitle="Manage up to 3 verified map locations"
          right={<View className={cn('rounded-full px-2 py-0.5', savedAddresses.length >= 3 ? 'bg-amber-100' : 'bg-[#eef2f8]')}><Text className={cn('text-[10.5px] font-semibold', savedAddresses.length >= 3 ? 'text-amber-800' : 'text-[#5d667a]')}>{savedAddresses.length} / 3</Text></View>} />
        <MenuRow href="/complaints" icon={Sparkles} tone={['bg-purple-50', '#7e22ce']} title="AI Complaint Assistant" subtitle="Voice & text brand complaint registration" />
        <MenuRow href="/notifications" icon={Bell} tone={['bg-amber-50', '#b45309']} title="Notifications & Updates" subtitle="Service visit alerts & warranty reminders"
          right={notif?.unread > 0 ? <View className="rounded-full bg-red-100 px-2 py-0.5"><Text className="text-[10.5px] font-semibold text-red-700">{notif.unread} new</Text></View> : null} />
      </View>

      <View className="overflow-hidden rounded-2xl border border-[#e5ebf5] bg-white">
        <MenuRow first href="/support" icon={HelpCircle} tone={['bg-slate-100', '#475467']} title="Help & Customer Support" subtitle="FAQs, contact desk & service assistance" />
        <MenuRow href="/terms" icon={FileText} tone={['bg-slate-100', '#475467']} title="Terms & Warranty Conditions" subtitle="SLA windows, warranty eligibility & policies" />
        <MenuRow href="/privacy" icon={ShieldCheck} tone={['bg-slate-100', '#475467']} title="Privacy Policy" subtitle="Data protection & location privacy" />
      </View>

      <View className="items-center pt-2">
        <View className="w-full max-w-[340px] flex-row gap-2.5">
          <Button variant="secondary" icon={LogOut} className="flex-1" onPress={() => setSheet('logout')}>Log Out</Button>
          <Button variant="danger" icon={Trash2} className="flex-1 bg-red-50/60" onPress={() => setSheet('delete')}>Delete Account</Button>
        </View>
        <Text className="pt-3 text-center text-[11px] text-[#8a94a6]">Aftenza FieldForce Network • Version 1.0.0{updateLabel() ? ` • ${updateLabel()}` : ''}</Text>
      </View>

      <Sheet open={sheet === 'edit'} onClose={() => setSheet('')} title="Personal Details">
        <Text className="text-[12.5px] text-[#5d667a]">Update your display name and email address.</Text>
        <Field label="Full Name *"><Input value={nameInput} onChangeText={setNameInput} placeholder="Your full name" /></Field>
        <Field label="Registered Phone Number" hint="Your registered mobile number is your login ID and cannot be changed here.">
          <View className="h-11 flex-row items-center gap-2 rounded-xl border border-[#e2e8f0] bg-neutral-100 px-3">
            <Lock size={14} color="#94a3b8" />
            <Text className="flex-1 text-[13.5px] text-[#64748b]">+91 {me?.phone}</Text>
            <Text className="text-[10.5px] font-semibold text-emerald-700">Verified</Text>
          </View>
        </Field>
        <Field label="Email Address"><Input keyboardType="email-address" autoCapitalize="none" value={emailInput} onChangeText={setEmailInput} placeholder="name@example.com" /></Field>
        <View className="flex-row gap-2 pt-2">
          <Button variant="secondary" className="flex-1" onPress={() => setSheet('')}>Cancel</Button>
          <Button className="flex-1" loading={busy === 'profile'} onPress={saveProfile}>Save Changes</Button>
        </View>
      </Sheet>

      <Sheet open={sheet === 'photo'} onClose={() => !busy && setSheet('')} title="Profile Photo">
        {busy === 'photo' ? (
          <View className="items-center gap-3 py-8">
            <ActivityIndicator color={C.primary} />
            <Text className="text-[13.5px] font-medium text-[#475467]">Updating profile photo...</Text>
          </View>
        ) : (
          <>
            <SheetOption icon={Camera} tone={['bg-blue-50', C.primary]} title="Take Photo" subtitle="Use your device camera" onPress={() => setPhoto('camera')} />
            <SheetOption icon={Upload} tone={['bg-emerald-50', '#059669']} title="Upload from Gallery" subtitle="Choose a photo" onPress={() => setPhoto('gallery')} />
            {me?.avatar ? <SheetOption icon={Eye} tone={['bg-purple-50', '#9333ea']} title="View Full Photo" subtitle="Preview current profile photo" onPress={() => setSheet('view')} /> : null}
            {me?.avatar ? <SheetOption danger icon={Trash2} tone={['bg-red-100', C.danger]} title="Remove Photo" subtitle="Revert to default initials" onPress={removePhoto} /> : null}
          </>
        )}
      </Sheet>

      <Sheet open={sheet === 'view'} onClose={() => setSheet('')} title="Profile Photo">
        {me?.avatar ? <Image source={{ uri: me.avatar }} contentFit="contain" style={{ width: '100%', aspectRatio: 1, borderRadius: 16 }} /> : null}
      </Sheet>

      <Sheet open={sheet === 'logout'} onClose={() => setSheet('')} title="Log out?">
        <Text className="text-[13px] text-[#5d667a]">You will need to verify your mobile number with an OTP to sign in again.</Text>
        <View className="flex-row gap-2 pt-1">
          <Button variant="secondary" className="flex-1" onPress={() => setSheet('')}>Cancel</Button>
          <Button className="flex-1" icon={LogOut} onPress={doLogout}>Log Out</Button>
        </View>
      </Sheet>

      <Sheet open={sheet === 'delete'} onClose={() => !busy && setSheet('')} title="Delete account permanently?">
        <View className="flex-row gap-3 rounded-xl border border-red-200 bg-red-50 p-3">
          <AlertTriangle size={20} color={C.danger} />
          <Text className="flex-1 text-[12.5px] text-red-800">
            This removes your profile, saved addresses and access to your product passports and service history. Active service requests are cancelled. This cannot be undone.
          </Text>
        </View>
        <View className="flex-row gap-2 pt-1">
          <Button variant="secondary" className="flex-1" onPress={() => setSheet('')}>Keep Account</Button>
          <Button variant="danger" className="flex-1" icon={Trash2} loading={busy === 'delete'} onPress={deleteAccount}>Delete</Button>
        </View>
      </Sheet>
    </Page>
  );
}
