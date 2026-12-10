import { forwardRef, useState, type ComponentType, type ReactNode } from 'react';
import { ActivityIndicator, Modal, Pressable, RefreshControl, ScrollView, TextInput, View, type TextInputInstance, type TextInputProps } from 'react-native';
import { router, type Href } from 'expo-router';
import { Check, ChevronDown, ChevronLeft, ChevronRight, Inbox, X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { humanize } from '../lib/format';
import { cn } from '../lib/utils';
import { Text } from './Text';

// Phone-screen building blocks in the apps' look (Plus Jakarta Sans, white rounded cards, #1456d8 accents).
// Ported from frontend/src/shared/components/Mobile.jsx, which was written to map 1:1 onto these.

export { Text, FONTS } from './Text';

export const C = {
  primary: '#1456d8',
  ink: '#0b1324',
  body: '#4a5263',
  muted: '#5d667a',
  faint: '#8a93a5',
  icon: '#9aa5b8',
  border: '#e6ebf3',
  bg: '#f7f9fd',
  danger: '#dc2626',
  success: '#16a34a',
  amber: '#b45309',
};

export type IconType = ComponentType<{ size?: number; color?: string; strokeWidth?: number; fill?: string }>;

const CARD = 'rounded-[18px] border border-[#e6ebf3] bg-white shadow-[0_2px_10px_rgba(15,35,80,0.04)]';

/** Scrollable page body. Every route screen renders one; pull-to-refresh when `onRefresh` is given. */
export function Page({ children, onRefresh, refreshing = false, className }: { children: ReactNode; onRefresh?: () => void; refreshing?: boolean; className?: string }) {
  return (
    <ScrollView
      className="flex-1 bg-[#f7f9fd]"
      contentContainerClassName={cn('gap-4 px-4 pb-28 pt-2', className)}
      keyboardShouldPersistTaps="handled"
      refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={C.primary} colors={[C.primary]} /> : undefined}
    >
      {children}
    </ScrollView>
  );
}

/** Back to the previous screen, or to `to` when the screen was opened directly (deep link, notification). */
export function goBack(to: Href = '/') {
  if (router.canGoBack()) router.back();
  else router.replace(to);
}

export function BackButton({ to = '/', onPress, className }: { to?: Href; onPress?: () => void; className?: string }) {
  return (
    <Pressable onPress={onPress || (() => goBack(to))} accessibilityLabel="Back" className={cn('h-9 w-9 items-center justify-center rounded-xl border border-[#e2e8f0] bg-white active:bg-[#f8fafc]', className)}>
      <ChevronLeft size={20} color={C.muted} />
    </Pressable>
  );
}

/** Title row of a screen. `back`: a fallback route, or a function for in-page sub-screens. Omit it on tab screens. */
export function Screen({ title, subtitle, action, back, children }: { title: string; subtitle?: string; action?: ReactNode; back?: Href | (() => void); children?: ReactNode }) {
  return (
    <View className="gap-4">
      <View className="flex-row items-start justify-between gap-3">
        <View className="min-w-0 flex-1 flex-row items-center gap-2.5">
          {back && <BackButton {...(typeof back === 'function' ? { onPress: back } : { to: back })} />}
          <View className="min-w-0 flex-1">
            <Text className="truncate text-[22px] font-bold leading-tight">{title}</Text>
            {subtitle ? <Text className="text-[13.5px] text-[#5d667a]">{subtitle}</Text> : null}
          </View>
        </View>
        {action}
      </View>
      {children}
    </View>
  );
}

export function Section({ title, action, children, className }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <View className={cn('gap-2.5', className)}>
      {title ? (
        <View className="flex-row items-center justify-between gap-2">
          <Text className="text-[17px] font-bold">{title}</Text>
          {action}
        </View>
      ) : null}
      {children}
    </View>
  );
}

export function Panel({ className, children }: { className?: string; children: ReactNode }) {
  return <View className={cn(CARD, 'p-4', className)}>{children}</View>;
}

/** A card that navigates (or runs onPress) when tapped. */
export function CardLink({ href, onPress, className, children }: { href?: Href; onPress?: () => void; className?: string; children: ReactNode }) {
  return (
    <Pressable onPress={onPress || (() => href && router.push(href))} className={cn(CARD, 'active:opacity-80', className)}>
      {children}
    </Pressable>
  );
}

/** Metric tile. `accent` tints the icon square. */
export function StatTile({ label, value, helper, icon: Icon, accent = 'bg-sky-100', href, className }: { label: string; value: ReactNode; helper?: string; icon?: IconType; accent?: string; href?: Href; className?: string }) {
  const body = (
    <>
      {Icon && <View className={cn('h-10 w-10 items-center justify-center rounded-xl', accent)}><Icon size={20} color={C.ink} strokeWidth={1.9} /></View>}
      <View className="min-w-0 flex-1">
        <Text className="text-[19px] font-bold leading-tight">{value}</Text>
        <Text className="truncate text-[11.5px] font-semibold text-[#4a5263]">{label}</Text>
        {helper ? <Text className="truncate text-[10.5px] text-[#8a93a5]">{helper}</Text> : null}
      </View>
    </>
  );
  const cls = cn(CARD, 'flex-row items-center gap-3 p-3', className);
  return href ? <Pressable onPress={() => router.push(href)} className={cn(cls, 'active:opacity-80')}>{body}</Pressable> : <View className={cls}>{body}</View>;
}

export function Empty({ children, icon: Icon = Inbox, cta, onCta }: { children: ReactNode; icon?: IconType; cta?: string; onCta?: () => void }) {
  return (
    <View className="items-center rounded-[18px] border border-dashed border-[#d7deea] bg-white px-4 py-8">
      <Icon size={32} color={C.icon} strokeWidth={1.6} />
      <Text className="mt-2 text-center text-[13px] text-[#5d667a]">{children}</Text>
      {cta ? <Pressable onPress={onCta}><Text className="mt-2 text-[13px] font-semibold text-[#1456d8]">{cta}</Text></Pressable> : null}
    </View>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <View className={cn('rounded-[18px] bg-[#e8eef8]', className)} />;
}

export function Loading({ className }: { className?: string }) {
  return <View className={cn('items-center py-10', className)}><ActivityIndicator color={C.primary} /></View>;
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <View className="gap-1">
      <Text className="text-[10.5px] font-bold uppercase tracking-wider text-[#475467]">{label}</Text>
      {children}
      {hint ? <Text className="text-[11px] text-[#8a93a5]">{hint}</Text> : null}
    </View>
  );
}

export function KeyValue({ label, children, last }: { label: string; children?: ReactNode; last?: boolean }) {
  return (
    <View className={cn('flex-row justify-between gap-3 py-2', !last && 'border-b border-[#eef1f6]')}>
      <Text className="text-[13px] text-[#5d667a]">{label}</Text>
      {typeof children === 'string' || typeof children === 'number' || children == null
        ? <Text className="flex-1 text-right text-[13px] font-semibold">{children ?? '—'}</Text>
        : <View className="flex-1 items-end">{children}</View>}
    </View>
  );
}

// Status words → pill label and colour (service request, payout and incentive statuses).
const PILL: Record<string, [string, string]> = {
  pending_payment: ['Awaiting Payment', 'bg-amber-50 text-amber-700'],
  created: ['New', 'bg-amber-50 text-amber-700'],
  verified: ['Verified', 'bg-sky-50 text-sky-700'],
  offered: ['Offered', 'bg-sky-50 text-sky-700'],
  unassigned: ['Unassigned', 'bg-red-50 text-red-700'],
  assigned: ['Assigned', 'bg-[#e9f0fe] text-[#1456d8]'],
  in_progress: ['In Progress', 'bg-[#e9f0fe] text-[#1456d8]'],
  under_review: ['Under Review', 'bg-violet-50 text-violet-700'],
  approved: ['Approved', 'bg-emerald-50 text-emerald-700'],
  closed: ['Closed', 'bg-emerald-50 text-emerald-700'],
  cancelled: ['Cancelled', 'bg-slate-100 text-slate-600'],
  failed: ['Not Completed', 'bg-red-50 text-red-700'],
  paid: ['Paid', 'bg-emerald-50 text-emerald-700'],
  credited: ['In Wallet', 'bg-emerald-50 text-emerald-700'],
  pending: ['Pending', 'bg-amber-50 text-amber-700'],
  held: ['Held', 'bg-amber-50 text-amber-700'],
  eligible: ['Eligible', 'bg-emerald-50 text-emerald-700'],
  issued: ['Issued', 'bg-sky-50 text-sky-700'],
  'in progress': ['In Progress', 'bg-[#e9f0fe] text-[#1456d8]'],
};

/** Coloured pill with a dot. `tone` is "bg-… text-…"; the text colour also colours the dot. */
export function Pill({ label, tone, className, dot = true }: { label: string; tone: string; className?: string; dot?: boolean }) {
  const bg = tone.split(' ').filter((c) => c.startsWith('bg-')).join(' ');
  const fg = tone.split(' ').filter((c) => c.startsWith('text-')).join(' ');
  const dotBg = fg.replace(/text-/g, 'bg-');
  return (
    <View className={cn('flex-row items-center gap-1.5 self-start rounded-lg px-2 py-0.5', bg, className)}>
      {dot && <View className={cn('h-1.5 w-1.5 rounded-full', dotBg)} />}
      <Text className={cn('text-[11.5px] font-semibold', fg)} numberOfLines={1}>{label}</Text>
    </View>
  );
}

export function StatusPill({ status, className }: { status?: string; className?: string }) {
  const [label, tone] = PILL[String(status || '').toLowerCase()] || [humanize(status), 'bg-slate-100 text-slate-600'];
  return <Pill label={label} tone={tone} className={className} />;
}

/** A tappable list row that navigates. */
export function RowLink({ href, onPress, title, meta, right }: { href?: Href; onPress?: () => void; title: string; meta?: string; right?: ReactNode }) {
  return (
    <CardLink href={href} onPress={onPress} className="flex-row items-center justify-between gap-3 p-3.5">
      <View className="min-w-0 flex-1">
        <Text className="truncate text-[14.5px] font-bold">{title}</Text>
        {meta ? <Text className="truncate text-[12px] text-[#5d667a]">{meta}</Text> : null}
      </View>
      <View className="flex-row items-center gap-2">{right}<ChevronRight size={16} color={C.icon} /></View>
    </CardLink>
  );
}

export function ErrorNote({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return <View className="rounded-xl border border-red-200 bg-red-50 px-3 py-2"><Text className="text-[13px] text-red-700">{children}</Text></View>;
}

export function Note({ children, tone = 'bg-amber-50 text-amber-800', className }: { children: ReactNode; tone?: string; className?: string }) {
  const bg = tone.split(' ').filter((c) => c.startsWith('bg-') || c.startsWith('border')).join(' ');
  const fg = tone.split(' ').filter((c) => c.startsWith('text-')).join(' ');
  return <View className={cn('rounded-xl px-3 py-2', bg, className)}><Text className={cn('text-[12.5px]', fg)}>{children}</Text></View>;
}

type ButtonProps = {
  children: ReactNode;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  disabled?: boolean;
  loading?: boolean;
  icon?: IconType;
  iconRight?: IconType;
  className?: string;
  textClassName?: string;
  size?: 'md' | 'sm';
};

const BTN = {
  primary: ['bg-[#1456d8] shadow-md shadow-[#1456d8]/20 active:bg-[#1149b8]', 'text-white', '#ffffff'],
  secondary: ['border border-[#d0d5dd] bg-white active:bg-[#f8fafc]', 'text-[#344054]', '#344054'],
  danger: ['border border-red-200 bg-white active:bg-red-50', 'text-red-600', C.danger],
  ghost: ['bg-transparent active:bg-[#eef3fc]', 'text-[#1456d8]', C.primary],
} as const;

export function Button({ children, onPress, variant = 'primary', disabled, loading, icon: Icon, iconRight: IconRight, className, textClassName, size = 'md' }: ButtonProps) {
  const [box, text, color] = BTN[variant];
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      className={cn('flex-row items-center justify-center gap-2 rounded-xl', size === 'md' ? 'h-11 px-4' : 'h-9 px-3', box, (disabled || loading) && 'opacity-50', className)}
    >
      {loading ? <ActivityIndicator size="small" color={color} /> : Icon ? <Icon size={size === 'md' ? 17 : 15} color={color} /> : null}
      {typeof children === 'string' ? <Text className={cn(size === 'md' ? 'text-[14px]' : 'text-[12.5px]', 'font-bold', text, textClassName)}>{children}</Text> : children}
      {IconRight && !loading ? <IconRight size={16} color={color} strokeWidth={2.2} /> : null}
    </Pressable>
  );
}

/** Small text link-button ("View all", "Change"). */
export function LinkText({ children, onPress, href, className }: { children: ReactNode; onPress?: () => void; href?: Href; className?: string }) {
  return (
    <Pressable onPress={onPress || (() => href && router.push(href))} hitSlop={8}>
      <Text className={cn('text-[13px] font-semibold text-[#1456d8]', className)}>{children}</Text>
    </Pressable>
  );
}

export const Input = forwardRef<TextInputInstance, TextInputProps & { className?: string; icon?: IconType }>(function Input({ className, icon: Icon, style, ...props }, ref) {
  const input = (
    <TextInput
      ref={ref}
      placeholderTextColor="#94a3b8"
      {...props}
      className={cn(!Icon && 'h-11 rounded-xl border border-[#d8e0ed] bg-white px-3', 'text-[14px] text-[#0b1324]', props.multiline && 'h-auto min-h-[84px] py-2.5', Icon && 'h-full flex-1', !Icon && className)}
      style={[{ fontFamily: 'PlusJakartaSans_500Medium', textAlignVertical: props.multiline ? 'top' : 'center' }, style]}
    />
  );
  if (!Icon) return input;
  return (
    <View className={cn('h-11 flex-row items-center gap-2 rounded-xl border border-[#d8e0ed] bg-white px-3', className)}>
      <Icon size={16} color="#8a94a6" />
      {input}
    </View>
  );
});

export function Checkbox({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children?: ReactNode }) {
  return (
    <Pressable onPress={() => onChange(!checked)} className="flex-row items-start gap-2.5" accessibilityRole="checkbox" accessibilityState={{ checked }}>
      <View className={cn('mt-0.5 h-[18px] w-[18px] items-center justify-center rounded-[5px] border', checked ? 'border-[#1456d8] bg-[#1456d8]' : 'border-[#cbd5e1] bg-white')}>
        {checked && <Check size={12} color="#fff" strokeWidth={3} />}
      </View>
      <View className="flex-1">{typeof children === 'string' ? <Text className="text-[12.5px] text-[#0b1324]">{children}</Text> : children}</View>
    </Pressable>
  );
}

/** Row of choice chips (single select). */
export function Segmented<T extends string>({ options, value, onChange, className }: { options: { value: T; label: string; hint?: string }[]; value: T; onChange: (v: T) => void; className?: string }) {
  return (
    <View className={cn('flex-row gap-2', className)}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} className={cn('flex-1 items-center rounded-xl border px-2 py-2', on ? 'border-[#1456d8] bg-[#e9f0fe]' : 'border-[#e6ebf3] bg-white')}>
            <Text className={cn('text-[13px] font-semibold', on ? 'text-[#1456d8]' : 'text-[#0b1324]')}>{o.label}</Text>
            {o.hint ? <Text className="text-[10.5px] text-[#5d667a]">{o.hint}</Text> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** Bottom sheet modal. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title?: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable className="flex-1 bg-black/40" onPress={onClose} />
      <View className="max-h-[88%] rounded-t-[24px] bg-white" style={{ paddingBottom: Math.max(insets.bottom, 12) }}>
        <View className="flex-row items-center justify-between border-b border-[#eef1f6] px-4 py-3">
          <Text className="flex-1 text-[16px] font-bold">{title || ''}</Text>
          <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close"><X size={20} color={C.muted} /></Pressable>
        </View>
        <ScrollView contentContainerClassName="gap-3 p-4" keyboardShouldPersistTaps="handled">{children}</ScrollView>
      </View>
    </Modal>
  );
}

/** Dropdown replacement: a field that opens a sheet with the options. */
export function Select<T extends string>({ value, options, onChange, placeholder = 'Select', title }: { value?: T | ''; options: ({ value: T; label: string } | T)[]; onChange: (v: T) => void; placeholder?: string; title?: string }) {
  const [open, setOpen] = useState(false);
  const opts = options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o));
  const current = opts.find((o) => o.value === value);
  return (
    <>
      <Pressable onPress={() => setOpen(true)} className="h-11 flex-row items-center justify-between rounded-xl border border-[#d8e0ed] bg-white px-3">
        <Text className={cn('flex-1 text-[14px]', current ? 'text-[#0b1324]' : 'text-[#94a3b8]')} numberOfLines={1}>{current?.label || placeholder}</Text>
        <ChevronDown size={16} color={C.muted} />
      </Pressable>
      <Sheet open={open} onClose={() => setOpen(false)} title={title || placeholder}>
        {opts.map((o) => (
          <Pressable key={o.value} onPress={() => { onChange(o.value); setOpen(false); }} className={cn('flex-row items-center justify-between rounded-xl border px-3 py-3', o.value === value ? 'border-[#1456d8] bg-[#e9f0fe]' : 'border-[#e6ebf3]')}>
            <Text className={cn('text-[14px]', o.value === value && 'font-semibold text-[#1456d8]')}>{o.label}</Text>
            {o.value === value && <Check size={16} color={C.primary} />}
          </Pressable>
        ))}
      </Sheet>
    </>
  );
}

/** Round icon button used in headers. */
export function IconButton({ icon: Icon, onPress, label, badge, className }: { icon: IconType; onPress: () => void; label: string; badge?: boolean; className?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityLabel={label} className={cn('h-11 w-11 items-center justify-center rounded-2xl border border-[#eef1f6] bg-white shadow-[0_4px_14px_rgba(15,35,80,0.08)] active:opacity-80', className)}>
      <Icon size={20} color={C.ink} strokeWidth={2.2} />
      {badge && <View className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#ef3b3b]" />}
    </Pressable>
  );
}
