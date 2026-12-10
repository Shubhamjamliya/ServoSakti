import { Linking, Pressable, View } from 'react-native';
import { Check, ChevronRight, Phone, UserRound, XCircle } from 'lucide-react-native';
import { cn, initials } from '@aftenza/shared/lib/utils';
import { C, Pill, Text } from '@aftenza/shared/ui';
import { STEPS, isDone, pillOf, stepIndex, stepNote } from './srStatus';

export function SrPill({ status }: { status: string }) {
  const [label, tone] = pillOf(status);
  return <Pill label={label} tone={tone} />;
}

/** Engineer row inside a request card. */
export function EngineerRow({ r, chevron = true, call = false }: { r: any; chevron?: boolean; call?: boolean }) {
  return (
    <View className="flex-row items-center gap-2.5">
      {r.engineerName
        ? <View className="h-9 w-9 items-center justify-center rounded-full bg-[#1d2848]"><Text className="text-[12px] font-bold text-white">{initials(r.engineerName)}</Text></View>
        : <View className="h-9 w-9 items-center justify-center rounded-full bg-[#f1f4f9]"><UserRound size={18} color={C.icon} /></View>}
      <View className="min-w-0 flex-1">
        <Text className={cn('truncate text-[13.5px] font-semibold', r.engineerName ? 'text-[#0b1324]' : 'text-[#5d667a]')}>{r.engineerName || 'Engineer will be assigned soon'}</Text>
        <Text className="truncate text-[11.5px] text-[#5d667a]">{r.engineerName ? 'Assigned Engineer' : 'We are matching the best engineer near you'}</Text>
      </View>
      {call && r.engineerPhone ? (
        <Pressable onPress={() => Linking.openURL(`tel:${r.engineerPhone}`)} accessibilityLabel="Call engineer" className="h-9 w-9 items-center justify-center rounded-full bg-[#e9f0fe]">
          <Phone size={16} color={C.primary} />
        </Pressable>
      ) : null}
      {chevron && <ChevronRight size={16} color={C.icon} />}
    </View>
  );
}

/** Compact horizontal progress for cards. */
export function StepBar({ status }: { status: string }) {
  const at = stepIndex(status);
  const done = isDone(status);
  return (
    <View className="flex-row">
      {STEPS.map((s, n) => {
        const complete = n < at || (done && n === at);
        const current = n === at && !done;
        return (
          <View key={s.key} className="relative flex-1 items-center">
            {n > 0 && <View className={cn('absolute right-1/2 top-[9px] h-[2px] w-full', n <= at ? 'bg-[#1456d8]' : 'bg-[#e1e6ef]')} />}
            <View className={cn('h-5 w-5 items-center justify-center rounded-full',
              complete ? 'bg-[#1456d8]' : current ? 'border-2 border-[#1456d8] bg-white' : 'border-2 border-[#d6dce7] bg-white')}>
              {complete ? <Check size={12} color="#fff" strokeWidth={3.2} /> : current ? <View className="h-1.5 w-1.5 rounded-full bg-[#1456d8]" /> : null}
            </View>
            <Text className={cn('mt-1.5 text-[10.5px]', n <= at ? 'font-semibold text-[#0b1324]' : 'text-[#8a93a5]')} numberOfLines={1}>{s.label}</Text>
          </View>
        );
      })}
    </View>
  );
}

/** Vertical timeline with a detail line per step, for the tracking screen. */
export function Timeline({ r }: { r: any }) {
  const at = stepIndex(r.status);
  const done = isDone(r.status);
  return (
    <View>
      {STEPS.map((s, n) => {
        const complete = n < at || (done && n === at);
        const current = n === at && !done;
        const note = stepNote(s, r);
        const last = n === STEPS.length - 1;
        return (
          <View key={s.key} className={cn('relative flex-row gap-3', !last && 'pb-4')}>
            {!last && <View className={cn('absolute bottom-0 left-[11px] top-6 w-[2px]', n < at ? 'bg-[#1456d8]' : 'bg-[#e1e6ef]')} />}
            <View className={cn('h-6 w-6 items-center justify-center rounded-full',
              complete ? 'bg-[#1456d8]' : current ? 'border-2 border-[#1456d8] bg-white' : 'border-2 border-[#d6dce7] bg-white')}>
              {complete ? <Check size={14} color="#fff" strokeWidth={3} /> : current ? <View className="h-2 w-2 rounded-full bg-[#1456d8]" /> : null}
            </View>
            <View className="min-w-0 flex-1 pt-0.5">
              <Text className={cn('text-[14px] leading-tight', n <= at ? 'font-semibold text-[#0b1324]' : 'text-[#8a93a5]')}>{s.title}</Text>
              {note ? <Text className="mt-0.5 text-[12px] text-[#5d667a]">{note}</Text> : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** Replaces the progress bar for cancelled / failed requests. */
export function EndedNote({ r }: { r: any }) {
  const failed = r.status === 'failed';
  return (
    <View className={cn('flex-row items-start gap-2 rounded-xl px-3 py-2.5', failed ? 'bg-red-50' : 'bg-slate-100')}>
      <XCircle size={16} color={failed ? '#991b1b' : '#334155'} />
      <Text className={cn('flex-1 text-[12.5px]', failed ? 'text-red-800' : 'text-slate-700')}>
        {failed ? `Service could not be completed${r.failReason ? `: ${r.failReason}` : '.'}` : 'This request was cancelled.'}
      </Text>
    </View>
  );
}
