import { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Calendar, X } from 'lucide-react-native';
import { fmtDate } from '../lib/format';
import { cn } from '../lib/utils';
import { Text } from './Text';

const toIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Date input. `value` / `onChange` use "YYYY-MM-DD" strings like the web form's <input type="date">. */
export function DateField({ value, onChange, placeholder = 'Choose date', min, max, mode = 'date', className }: {
  value?: string;
  onChange: (v: string) => void;
  placeholder?: string;
  min?: Date;
  max?: Date;
  mode?: 'date' | 'datetime';
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<'date' | 'time'>('date');
  const current = value ? new Date(value) : new Date();

  return (
    <View>
      <Pressable onPress={() => { setStep('date'); setOpen(true); }} className={cn('h-11 flex-row items-center gap-2 rounded-xl border border-[#d8e0ed] bg-white px-3', className)}>
        <Calendar size={16} color="#8a94a6" />
        <Text className={cn('flex-1 text-[14px]', value ? 'text-[#0b1324]' : 'text-[#94a3b8]')}>
          {value ? (mode === 'datetime' ? new Date(value).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : fmtDate(value)) : placeholder}
        </Text>
        {value ? <Pressable hitSlop={8} onPress={() => onChange('')}><X size={15} color="#94a3b8" /></Pressable> : null}
      </Pressable>
      {open && (
        <DateTimePicker
          value={current}
          mode={step}
          minimumDate={min}
          maximumDate={max}
          display={Platform.OS === 'ios' ? 'inline' : 'default'}
          onChange={(e, d) => {
            if (e.type === 'dismissed' || !d) { setOpen(false); return; }
            if (mode === 'datetime' && step === 'date') {
              // Android shows date and time as two dialogs
              onChange(new Date(d).toISOString());
              if (Platform.OS === 'android') { setStep('time'); return; }
            }
            setOpen(Platform.OS === 'ios' && mode === 'datetime' && step === 'date');
            onChange(mode === 'datetime' ? d.toISOString() : toIso(d));
          }}
        />
      )}
    </View>
  );
}
