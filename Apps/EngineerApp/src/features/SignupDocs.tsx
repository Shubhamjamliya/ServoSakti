import { useState } from 'react';
import { ActivityIndicator, Linking, Pressable, View } from 'react-native';
import { Image } from 'expo-image';
import { CheckCircle2, FileText, Upload, X } from 'lucide-react-native';
import { uploadSignupFiles } from '@aftenza/shared/lib/api';
import { pickDocument } from '@aftenza/shared/lib/pickers';
import { cn } from '@aftenza/shared/lib/utils';
import { C, Text } from '@aftenza/shared/ui';

// Keep in sync with ENGINEER_KYC in backend/src/constants.
export const ENGINEER_DOCS = [
  { type: 'Aadhaar card', required: true, hint: 'Front and back' },
  { type: 'Driving licence', required: true },
  { type: 'ITI certificate', group: 'qualification' },
  { type: 'Experience letter', group: 'qualification' },
] as { type: string; required?: boolean; hint?: string; group?: string }[];

export type KycDoc = { docType: string; url: string };
export const isPdf = (url: string) => /\.pdf($|\?)/i.test(url || '');

/** Returns an error message for missing required documents (and an empty "one of" group), or ''. */
export function missingDocs(defs: typeof ENGINEER_DOCS, value: KycDoc[]) {
  const has = (t: string) => value.some((d) => d.docType === t);
  const missing = defs.filter((d) => d.required && !has(d.type)).map((d) => d.type);
  if (missing.length) return `Please upload: ${missing.join(', ')}`;
  const groups = [...new Set(defs.filter((d) => d.group).map((d) => d.group))];
  for (const g of groups) {
    const types = defs.filter((d) => d.group === g).map((d) => d.type);
    if (!types.some(has)) return `Please upload your ${types.join(' or ')}`;
  }
  return '';
}

/** One upload slot per document type. A slot can hold several files (e.g. both sides of an Aadhaar card). */
export default function SignupDocs({ defs, value, onChange, signupToken }: { defs: typeof ENGINEER_DOCS; value: KycDoc[]; onChange: (v: KycDoc[]) => void; signupToken: string }) {
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const groupTypes = defs.filter((d) => d.group).map((d) => d.type);

  const pick = async (type: string) => {
    setError('');
    try {
      const files = await pickDocument();
      if (!files.length) return;
      setBusy(type);
      const urls = await uploadSignupFiles(files, signupToken);
      onChange([...value, ...urls.map((url) => ({ docType: type, url }))]);
    } catch (e: any) { setError(e.message); } finally { setBusy(''); }
  };

  return (
    <View className="gap-2.5">
      {defs.map((d, i) => {
        const files = value.filter((v) => v.docType === d.type);
        const firstOfGroup = d.group && groupTypes[0] === d.type;
        return (
          <View key={d.type}>
            {firstOfGroup && <Text className="mb-1.5 mt-1 text-[11px] font-bold uppercase tracking-wider text-slate-500">Upload any one <Text className="text-[11px] text-red-500">*</Text></Text>}
            <View className={cn('rounded-xl border p-3', files.length ? 'border-emerald-200 bg-emerald-50/40' : 'border-slate-200 bg-white')}>
              <View className="flex-row items-center justify-between gap-2">
                <View className="min-w-0 flex-1">
                  <View className="flex-row items-center gap-1.5">
                    {files.length ? <CheckCircle2 size={16} color="#059669" /> : <FileText size={16} color="#94a3b8" />}
                    <Text className="text-[13px] font-bold text-slate-900">{d.type} {d.required ? <Text className="text-[13px] text-red-500">*</Text> : null}</Text>
                  </View>
                  {d.hint ? <Text className="ml-[22px] text-[11px] text-slate-500">{d.hint}</Text> : null}
                </View>
                <Pressable disabled={!!busy} onPress={() => pick(d.type)} className={cn('flex-row items-center gap-1 rounded-lg border border-[#1456d8]/25 px-2.5 py-1.5', busy && 'opacity-50')}>
                  {busy === d.type ? <ActivityIndicator size="small" color={C.primary} /> : <Upload size={14} color={C.primary} />}
                  <Text className="text-[12px] font-bold text-[#1456d8]">{files.length ? 'Add' : 'Upload'}</Text>
                </Pressable>
              </View>
              {files.length > 0 && (
                <View className="mt-2.5 flex-row flex-wrap gap-2">
                  {files.map((f) => (
                    <View key={f.url} className="relative">
                      <Pressable onPress={() => Linking.openURL(f.url)} className="h-14 w-14 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                        {isPdf(f.url) ? <><FileText size={20} color="#64748b" /><Text className="text-[10px] font-bold text-slate-500">PDF</Text></> : <Image source={{ uri: f.url }} contentFit="cover" style={{ width: '100%', height: '100%' }} />}
                      </Pressable>
                      <Pressable onPress={() => onChange(value.filter((x) => x.url !== f.url))} accessibilityLabel={`Remove ${d.type}`} className="absolute -right-1.5 -top-1.5 h-5 w-5 items-center justify-center rounded-full bg-slate-800">
                        <X size={12} color="#fff" />
                      </Pressable>
                    </View>
                  ))}
                </View>
              )}
            </View>
            {d.group && i < defs.length - 1 && defs[i + 1].group === d.group && <Text className="py-1 text-center text-[11px] font-bold text-slate-400">OR</Text>}
          </View>
        );
      })}
      {error ? <Text className="text-[12px] font-medium text-red-600">{error}</Text> : null}
      <Text className="text-[11px] text-slate-500">Photos or PDF, up to 10 MB each.</Text>
    </View>
  );
}
