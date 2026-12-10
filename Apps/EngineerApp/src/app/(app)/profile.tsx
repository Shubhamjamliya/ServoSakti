import { useEffect, useState } from 'react';
import { Linking, Modal, Pressable, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { Image } from 'expo-image';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import { AlertTriangle, BadgeCheck, Bell, Briefcase, Building2, Camera, CheckCircle2, ChevronRight, Clock, Edit2, Lock, LogOut, Mail, MapPin, Phone, Plus, Smartphone, Trash2, Upload, Wallet, Wrench, X } from 'lucide-react-native';
import ZonePicker, { saveCoverage } from '@aftenza/shared/components/ZonePicker';
import { api, uploadFiles } from '@aftenza/shared/lib/api';
import { useApi } from '@aftenza/shared/lib/useApi';
import { useAuth } from '@aftenza/shared/context/AuthContext';
import { useToast } from '@aftenza/shared/context/ToastContext';
import { pickDocument, pickImages, takePhoto } from '@aftenza/shared/lib/pickers';
import { fmtDateTime, humanize } from '@aftenza/shared/lib/format';
import { cn, initials, inr } from '@aftenza/shared/lib/utils';
import { Button, C, Field, Input, Note, Page, Panel, Screen, Section, Sheet, Skeleton, Text, type IconType } from '@aftenza/shared/ui';
import { stopDutyTracking } from '@/features/backgroundLocation';
import { DutySwitch, useDuty } from '@/features/duty';
import { updateLabel } from '@aftenza/shared/lib/updates';

const list = (s: string) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean);
const certNames = (certs: any[]) => (certs || []).map((c) => c.brand).join(', ');

const NeedsApproval = () => (
  <View className="flex-row items-center gap-0.5 rounded-full bg-amber-50 px-1.5 py-0.5"><Lock size={10} color="#b45309" /><Text className="text-[9.5px] font-bold text-amber-700">Needs approval</Text></View>
);
const ApprovalLabel = ({ children }: { children: string }) => (
  <View className="flex-row items-center gap-1.5"><Text className="text-[10.5px] font-bold uppercase tracking-wider text-[#475467]">{children}</Text><NeedsApproval /></View>
);

const InfoRow = ({ icon: Icon, label, children, pending, first }: { icon: IconType; label: string; children?: string; pending?: string; first?: boolean }) => (
  <View className={cn('flex-row items-start gap-3 px-3.5 py-3', !first && 'border-t border-[#f0f4fa]')}>
    <View className="h-8 w-8 items-center justify-center rounded-xl bg-[#f1f4f9]"><Icon size={16} color={C.muted} /></View>
    <View className="min-w-0 flex-1">
      <Text className="text-[11px] font-medium text-[#8a93a5]">{label}</Text>
      <Text className="text-[13px] font-semibold">{children || '—'}</Text>
      {pending ? <View className="mt-0.5 flex-row items-center gap-1"><Clock size={12} color="#b45309" /><Text className="text-[11.5px] font-semibold text-amber-700">Requested: {pending}</Text></View> : null}
    </View>
  </View>
);

const MenuRow = ({ href, icon: Icon, label, first }: { href: Href; icon: IconType; label: string; first?: boolean }) => (
  <Pressable onPress={() => router.push(href)} className={cn('flex-row items-center justify-between px-3.5 py-3 active:bg-[#fafbfd]', !first && 'border-t border-[#f0f4fa]')}>
    <View className="flex-row items-center gap-3">
      <View className="h-8 w-8 items-center justify-center rounded-xl bg-[#e9f0fe]"><Icon size={16} color={C.primary} /></View>
      <Text className="text-[13.5px] font-semibold">{label}</Text>
    </View>
    <ChevronRight size={16} color={C.icon} />
  </Pressable>
);

function Avatar({ e, size = 60 }: { e: any; size?: number }) {
  return (
    <View className="items-center justify-center overflow-hidden rounded-2xl border-2 border-white bg-[#1456d8]" style={{ width: size, height: size }}>
      {e.avatar ? <Image source={{ uri: e.avatar }} contentFit="cover" style={{ width: '100%', height: '100%' }} /> : <Text className="text-[18px] font-extrabold text-white">{initials(e.name || 'Engineer')}</Text>}
    </View>
  );
}

/**
 * Edit profile. Photo, email, skills and travel areas save at once. Name, base city and brand certifications change
 * which calls the engineer is trusted with, so they go to the service company (or admin) for approval.
 */
function EditProfile({ e, onDone, onCancel }: { e: any; onDone: () => void; onCancel: () => void }) {
  const toast = useToast();
  const p = e.pendingChanges || {};
  const [f, setF] = useState({
    avatar: e.avatar || '', email: e.email || '', skills: (e.skills || []).join(', '), serviceTerritories: (e.serviceTerritories || []).join(', '),
    name: p.name ?? e.name ?? '', city: p.city ?? e.city ?? '', certifications: (p.certifications || e.certifications || []).map((c: any) => ({ ...c })) as any[], note: '',
  });
  const [newBrand, setNewBrand] = useState('');
  const [busy, setBusy] = useState('');
  const set = (k: string) => (t: string) => setF((s) => ({ ...s, [k]: t }));

  const changePhoto = async (source: 'camera' | 'gallery') => {
    try {
      const files = source === 'camera' ? await takePhoto({ front: true }) : await pickImages();
      if (!files.length) return;
      setBusy('photo');
      const [url] = await uploadFiles(files);
      setF((s) => ({ ...s, avatar: url }));
    } catch (err: any) { toast.error(err.message); } finally { setBusy(''); }
  };
  const uploadCert = async (i: number) => {
    try {
      const files = await pickDocument();
      if (!files.length) return;
      setBusy(`cert${i}`);
      const [url] = await uploadFiles(files);
      setF((s) => ({ ...s, certifications: s.certifications.map((c, j) => (j === i ? { ...c, docUrl: url } : c)) }));
    } catch (err: any) { toast.error(err.message); } finally { setBusy(''); }
  };
  const addBrand = () => {
    const b = newBrand.trim();
    if (!b || f.certifications.some((c) => c.brand.toLowerCase() === b.toLowerCase())) return;
    setF((s) => ({ ...s, certifications: [...s.certifications, { brand: b }] }));
    setNewBrand('');
  };

  const save = async () => {
    setBusy('save');
    try {
      const res = await api('/engineers/me', {
        method: 'PATCH',
        body: {
          avatar: f.avatar || undefined, email: f.email, skills: list(f.skills), serviceTerritories: list(f.serviceTerritories),
          name: f.name, city: f.city, certifications: f.certifications, note: f.note || undefined,
        },
      });
      toast.success(res.approvalRequested?.length ? 'Saved. Name / city / brand changes were sent for approval.' : 'Profile updated');
      onDone();
    } catch (err: any) { toast.error(err.message); } finally { setBusy(''); }
  };

  return (
    <Page>
      <Screen title="Edit profile" subtitle="Some details need approval before they change" back={onCancel}>
        <Panel className="flex-row items-center gap-4">
          <Avatar e={{ ...e, avatar: f.avatar }} size={64} />
          <View className="gap-1.5">
            <Pressable onPress={() => changePhoto('camera')} disabled={!!busy} className="flex-row items-center gap-1.5"><Camera size={16} color={C.primary} /><Text className="text-[13px] font-bold text-[#1456d8]">{busy === 'photo' ? 'Uploading...' : 'Take selfie'}</Text></Pressable>
            <Pressable onPress={() => changePhoto('gallery')} disabled={!!busy} className="flex-row items-center gap-1.5"><Upload size={16} color={C.primary} /><Text className="text-[13px] font-bold text-[#1456d8]">Choose photo</Text></Pressable>
            {f.avatar ? <Pressable onPress={() => setF((s) => ({ ...s, avatar: '' }))}><Text className="text-[12px] font-semibold text-red-600">Remove photo</Text></Pressable> : null}
          </View>
        </Panel>

        <Section title="Saved instantly">
          <Panel className="gap-3">
            <Field label="Mobile number">
              <View className="h-11 flex-row items-center justify-between rounded-xl border border-[#e2e8f0] bg-neutral-100 px-3">
                <Text className="text-[13px] font-semibold text-[#475467]">+91 {e.phone}</Text>
                <View className="flex-row items-center gap-1"><Lock size={12} color="#8a93a5" /><Text className="text-[10.5px] text-[#8a93a5]">Login ID</Text></View>
              </View>
            </Field>
            <Field label="Email"><Input keyboardType="email-address" autoCapitalize="none" value={f.email} onChangeText={set('email')} placeholder="name@example.com" /></Field>
            <Field label="Skills (comma separated)"><Input value={f.skills} onChangeText={set('skills')} placeholder="e.g. AC, DG sets, UPS" /></Field>
            <Field label="Areas you travel to (comma separated)"><Input value={f.serviceTerritories} onChangeText={set('serviceTerritories')} placeholder="e.g. Indore, Dewas" /></Field>
          </Panel>
        </Section>

        <Section title="Needs approval">
          <Panel className="gap-3">
            <Note>These decide which calls you are offered. Your {e.engineerType === 'independent' ? 'admin' : 'service company'} approves them; until then your current details stay.</Note>
            <View className="gap-1"><ApprovalLabel>Full name</ApprovalLabel><Input value={f.name} onChangeText={set('name')} /></View>
            <View className="gap-1"><ApprovalLabel>Base city</ApprovalLabel><Input value={f.city} onChangeText={set('city')} /></View>
            <View className="gap-2">
              <ApprovalLabel>Brand certifications</ApprovalLabel>
              {f.certifications.map((c, i) => (
                <View key={c.brand} className="flex-row items-center gap-2 rounded-xl border border-[#e6ebf3] bg-white px-3 py-2">
                  <BadgeCheck size={16} color={C.primary} />
                  <Text className="min-w-0 flex-1 truncate text-[13px] font-semibold">{c.brand}</Text>
                  {c.docUrl
                    ? <Pressable onPress={() => Linking.openURL(c.docUrl)}><Text className="text-[11.5px] font-semibold text-emerald-700">Certificate ✓</Text></Pressable>
                    : <Pressable onPress={() => uploadCert(i)} disabled={!!busy} className="flex-row items-center gap-1"><Upload size={14} color={C.primary} /><Text className="text-[11.5px] font-semibold text-[#1456d8]">{busy === `cert${i}` ? 'Uploading...' : 'Certificate'}</Text></Pressable>}
                  <Pressable onPress={() => setF((s) => ({ ...s, certifications: s.certifications.filter((_, j) => j !== i) }))} accessibilityLabel={`Remove ${c.brand}`} hitSlop={6}><Trash2 size={16} color={C.icon} /></Pressable>
                </View>
              ))}
              <View className="flex-row gap-2">
                <View className="flex-1"><Input value={newBrand} onChangeText={setNewBrand} onSubmitEditing={addBrand} placeholder="Add a brand, e.g. Daikin" /></View>
                <Button variant="secondary" icon={Plus} onPress={addBrand}>Add</Button>
              </View>
            </View>
            <Field label="Note for the approver (optional)"><Input multiline value={f.note} onChangeText={set('note')} placeholder="e.g. Completed Daikin VRV training in May" /></Field>
          </Panel>
        </Section>

        <View className="flex-row gap-2">
          <Button variant="secondary" className="flex-1" onPress={onCancel}>Cancel</Button>
          <Button className="flex-1" loading={busy === 'save'} disabled={!!busy && busy !== 'save'} onPress={save}>Save</Button>
        </View>
      </Screen>
    </Page>
  );
}

// The recharge pop-up shows once a day when the engineer opens Profile (remembered on this device only).
const PROMO_KEY = 'sf:recharge-promo-seen';
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

function RechargePromo({ open, onClose }: { open: number; onClose: () => void }) {
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable onPress={onClose} className="flex-1 items-center justify-end bg-black/45 p-4">
        <Pressable className="w-full max-w-[380px] overflow-hidden rounded-3xl bg-white">
          <LinearGradient colors={['#1456d8', '#3b82f6']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ alignItems: 'center', paddingHorizontal: 24, paddingTop: 32, paddingBottom: 24 }}>
            <Pressable onPress={onClose} accessibilityLabel="Close" className="absolute right-3 top-3 rounded-full bg-white/80 p-1.5"><X size={16} color={C.muted} /></Pressable>
            <View className="h-16 w-16 items-center justify-center rounded-2xl bg-white/15"><Smartphone size={36} color="#fff" /></View>
            <Text className="mt-3 text-[11px] font-bold uppercase tracking-[3px] text-white/80">Monthly reward</Text>
            <Text className="mt-1 text-center text-[22px] font-extrabold leading-tight text-white">1 month mobile recharge FREE</Text>
          </LinearGradient>
          <View className="gap-4 px-6 py-5">
            <Text className="text-center text-[14px] font-semibold leading-snug">Complete all the requests you have accepted and get one month of mobile recharge free!</Text>
            {open > 0
              ? <Note>You have {open} accepted {open === 1 ? 'job' : 'jobs'} to complete.</Note>
              : <Note tone="bg-emerald-50 text-emerald-700">All caught up. Keep accepting and completing jobs!</Note>}
            <Button onPress={onClose}>Got it</Button>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export default function Profile() {
  const { logout } = useAuth();
  const toast = useToast();
  const duty = useDuty();
  const e = duty.me;
  const { data: jobs } = useApi('/service-requests?limit=100');
  const { data: pay } = useApi('/settlements/payouts?limit=200');
  const [editing, setEditing] = useState(false);
  const [promo, setPromo] = useState(false);
  const [sheet, setSheet] = useState<'' | 'logout' | 'delete'>('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => { AsyncStorage.getItem(PROMO_KEY).then((v) => setPromo(v !== today())).catch(() => {}); }, []);
  const closePromo = () => { AsyncStorage.setItem(PROMO_KEY, today()).catch(() => {}); setPromo(false); };

  if (!e) return <Page><Skeleton className="h-24" /><Skeleton className="h-20" /><Skeleton className="h-44" /></Page>;
  if (editing) return <EditProfile e={e} onCancel={() => setEditing(false)} onDone={() => { setEditing(false); duty.reloadMe(); }} />;

  const all: any[] = jobs?.items || [];
  const open = all.filter((j) => ['assigned', 'in_progress', 'under_review'].includes(j.status)).length;
  const completed = all.filter((j) => ['approved', 'closed'].includes(j.status)).length;
  const earned = (pay?.items || []).reduce((a: number, p: any) => a + (p.engineerAmount || 0), 0);
  const approved = e.status === 'approved';
  const p = e.pendingChanges;

  const withdraw = async () => {
    try { await api('/engineers/me/changes', { method: 'DELETE' }); toast.success('Request withdrawn'); duty.reloadMe(); } catch (err: any) { toast.error(err.message); }
  };
  const doLogout = async () => { setSheet(''); await stopDutyTracking(); await logout(); router.replace('/login'); };
  // Required by both stores: in-app account deletion (STORE_SUBMISSION_GUIDELINES.md §4)
  const deleteAccount = async () => {
    setDeleting(true);
    try {
      await api('/engineers/me', { method: 'DELETE' });
      toast.success('Your account has been deleted');
      await stopDutyTracking();
      setSheet('');
      await logout();
      router.replace('/login');
    } catch (err: any) { toast.error(err.message); } finally { setDeleting(false); }
  };

  const stats: [Href, IconType, string | number, string, string, string][] = [
    ['/jobs', Briefcase, open, 'Open calls', 'bg-blue-50', C.primary],
    ['/jobs', CheckCircle2, completed, 'Completed', 'bg-emerald-50', '#047857'],
    ['/earnings', Wallet, inr(earned), 'Earned', 'bg-amber-50', '#b45309'],
  ];

  return (
    <Page onRefresh={duty.reloadMe}>
      {promo && approved && jobs && <RechargePromo open={open} onClose={closePromo} />}

      <Panel className="flex-row items-center gap-3.5">
        <Avatar e={e} />
        <View className="min-w-0 flex-1">
          <View className="flex-row items-center gap-2">
            <Text className="flex-shrink truncate text-[17px] font-bold">{e.name}</Text>
            <View className={cn('flex-row items-center gap-0.5 rounded-full px-2', approved ? 'bg-emerald-50' : 'bg-amber-50')}>
              <BadgeCheck size={12} color={approved ? '#047857' : '#b45309'} />
              <Text className={cn('text-[10px] font-semibold', approved ? 'text-emerald-700' : 'text-amber-700')}>{approved ? 'Verified' : humanize(e.status)}</Text>
            </View>
          </View>
          <View className="mt-0.5 flex-row items-center gap-1.5"><Phone size={12} color="#8a94a6" /><Text className="text-[12.5px] font-medium text-[#5d667a]">+91 {e.phone}</Text></View>
          {e.email ? <View className="flex-row items-center gap-1.5"><Mail size={12} color="#8a94a6" /><Text className="flex-1 truncate text-[12px] text-[#5d667a]">{e.email}</Text></View> : null}
          <View className="flex-row items-center gap-1.5"><Building2 size={12} color="#8a94a6" /><Text className="text-[12px] text-[#5d667a]">{e.engineerType === 'independent' ? 'Independent engineer' : 'Company engineer'}</Text></View>
        </View>
        <Pressable onPress={() => setEditing(true)} accessibilityLabel="Edit profile" className="h-8 w-8 items-center justify-center self-start rounded-xl border border-[#e2e8f0]"><Edit2 size={14} color={C.muted} /></Pressable>
      </Panel>

      {p && (
        <View className="flex-row items-start gap-3 rounded-[18px] border border-amber-200 bg-amber-50 p-3.5">
          <Clock size={16} color="#b45309" />
          <View className="min-w-0 flex-1">
            <Text className="text-[12.5px] font-bold text-amber-900">Change waiting for approval</Text>
            <Text className="text-[12.5px] text-amber-900">Sent {fmtDateTime(p.requestedAt)} to your {e.engineerType === 'independent' ? 'admin' : 'service company'}. Your current details stay until it is approved.</Text>
          </View>
          <Pressable onPress={withdraw} accessibilityLabel="Withdraw request" hitSlop={6}><X size={16} color="#b45309" /></Pressable>
        </View>
      )}

      <Panel className="flex-row items-center justify-between gap-3">
        <View className="min-w-0 flex-1">
          <Text className="text-[14.5px] font-bold">{duty.online ? "You're online" : "You're offline"}</Text>
          <Text className="text-[12px] text-[#5d667a]">{duty.dayClosed && !duty.online ? 'Your day is closed. Go online again tomorrow.' : duty.online ? 'New calls near you can reach you.' : 'Go online to receive new calls.'}</Text>
        </View>
        <DutySwitch />
      </Panel>

      <View className="flex-row gap-2">
        {stats.map(([href, Icon, value, label, bg, color]) => (
          <Pressable key={label} onPress={() => router.navigate(href)} className="flex-1 items-center rounded-2xl border border-[#e5ebf5] bg-white p-2.5 active:opacity-80">
            <View className={cn('h-8 w-8 items-center justify-center rounded-xl', bg)}><Icon size={16} color={color} /></View>
            <Text className="mt-1.5 text-[16px] font-bold leading-tight">{value}</Text>
            <Text className="mt-0.5 text-[10.5px] font-medium text-[#5d667a]">{label}</Text>
          </Pressable>
        ))}
      </View>

      <Section title="Work details" action={<Pressable onPress={() => setEditing(true)} className="flex-row items-center gap-1"><Edit2 size={14} color={C.primary} /><Text className="text-[13px] font-semibold text-[#1456d8]">Edit</Text></Pressable>}>
        <View className="overflow-hidden rounded-2xl border border-[#e5ebf5] bg-white">
          <InfoRow first icon={MapPin} label="Base city" pending={p?.city}>{e.city}</InfoRow>
          <InfoRow icon={BadgeCheck} label="Brand certifications" pending={p?.certifications && certNames(p.certifications)}>{certNames(e.certifications)}</InfoRow>
          <InfoRow icon={Wrench} label="Skills">{(e.skills || []).join(', ')}</InfoRow>
          <InfoRow icon={MapPin} label="Areas you travel to">{(e.serviceTerritories || []).join(', ')}</InfoRow>
          {p?.name ? <InfoRow icon={Edit2} label="Name" pending={p.name}>{e.name}</InfoRow> : null}
        </View>
      </Section>

      <Section title="My service zones">
        <Panel>
          <ZonePicker selected={e.serviceZones || []} onSave={async (ids) => { await saveCoverage(ids); duty.reloadMe(); }} hint="Choose the zones you can travel to. Jobs in other zones will not be offered to you." />
        </Panel>
      </Section>

      <View className="overflow-hidden rounded-2xl border border-[#e5ebf5] bg-white">
        <MenuRow first href="/notifications" icon={Bell} label="Notifications" />
        <MenuRow href="/earnings" icon={Wallet} label="Earnings & incentive" />
      </View>

      <View className="flex-row gap-2.5">
        <Button variant="secondary" icon={LogOut} className="flex-1" onPress={() => setSheet('logout')}>Log Out</Button>
        <Button variant="danger" icon={Trash2} className="flex-1" onPress={() => setSheet('delete')}>Delete Account</Button>
      </View>
      <Text className="text-center text-[11px] text-[#8a94a6]">Aftenza Engineer • Version 1.0.0{updateLabel() ? ` • ${updateLabel()}` : ''}</Text>

      <Sheet open={sheet === 'logout'} onClose={() => setSheet('')} title="Log out?">
        <Text className="text-[13px] text-[#5d667a]">You will go offline and stop receiving calls on this phone.</Text>
        <View className="flex-row gap-2 pt-1">
          <Button variant="secondary" className="flex-1" onPress={() => setSheet('')}>Cancel</Button>
          <Button className="flex-1" icon={LogOut} onPress={doLogout}>Log Out</Button>
        </View>
      </Sheet>

      <Sheet open={sheet === 'delete'} onClose={() => !deleting && setSheet('')} title="Delete your account?">
        <View className="flex-row gap-3 rounded-xl border border-red-200 bg-red-50 p-3">
          <AlertTriangle size={20} color={C.danger} />
          <Text className="flex-1 text-[12.5px] text-red-800">
            Your profile, documents and login are removed. Complete or hand back your open jobs and withdraw your wallet balance first — money still owed to you is settled by the admin before the account is closed.
          </Text>
        </View>
        <View className="flex-row gap-2 pt-1">
          <Button variant="secondary" className="flex-1" onPress={() => setSheet('')}>Keep Account</Button>
          <Button variant="danger" className="flex-1" icon={Trash2} loading={deleting} onPress={deleteAccount}>Delete</Button>
        </View>
      </Sheet>
    </Page>
  );
}
