import { useState } from 'react';
import { View } from 'react-native';
import { Bot, Mic, Plus } from 'lucide-react-native';
import { api } from '@aftenza/shared/lib/api';
import { useApi } from '@aftenza/shared/lib/useApi';
import { useToast } from '@aftenza/shared/context/ToastContext';
import { fmtDate } from '@aftenza/shared/lib/format';
import { useVoiceInput } from '@/features/useVoiceInput';
import { Button, C, Checkbox, Empty, ErrorNote, Field, Input, KeyValue, Page, Panel, Screen, Select, StatusPill, Text } from '@aftenza/shared/ui';

/**
 * Phase 1B: AI-assisted complaint intake.
 * Step 1 describe (text or voice) -> step 2 confirm the AI summary -> the platform
 * queues the call to the brand's customer care.
 */
export default function Complaints() {
  const toast = useToast();
  const { data, reload } = useApi('/complaints?limit=50');
  const { data: passports } = useApi('/products/passports?limit=100');
  const [step, setStep] = useState<'list' | 'describe' | 'confirm'>('list');
  const [passportId, setPassportId] = useState('');
  const [text, setText] = useState('');
  const [draft, setDraft] = useState<any>(null);
  const [summary, setSummary] = useState('');
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<'text' | 'voice'>('text');
  const voice = useVoiceInput((said) => { setText((t) => `${t} ${said}`.trim()); setMode('voice'); });

  const create = async () => {
    if (!passportId || !text.trim()) return setError('Choose the product and describe the problem');
    setError('');
    setBusy(true);
    try {
      const c = await api('/complaints', { method: 'POST', body: { passportId, transcript: text, inputMode: mode } });
      setDraft(c);
      setSummary(c.summary);
      setStep('confirm');
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  const submit = async () => {
    setBusy(true);
    try {
      await api(`/complaints/${draft._id}/confirm`, { method: 'PATCH', body: { summary, consent } });
      toast.success('Complaint submitted — we will register it with the brand');
      setStep('list'); setText(''); setDraft(null); setConsent(false); setMode('text');
      reload();
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  if (step === 'describe') {
    return (
      <Page>
        <Screen back={() => setStep('list')} title="Describe the problem" subtitle="Speak or type — our assistant summarises it for you">
          <Panel className="gap-3">
            <Field label="Product">
              <Select value={passportId} onChange={setPassportId} placeholder="Select product..." options={(passports?.items || []).map((p: any) => ({ value: p._id, label: `${p.brand} ${p.model || ''} · ${p.serialNumber}` }))} />
            </Field>
            <Field label="What is happening?">
              <Input multiline value={text} onChangeText={setText} className="min-h-32" placeholder="For example: the AC trips after 10 minutes and shows E4" />
            </Field>
            {voice.available ? (
              <Button variant={voice.listening ? 'danger' : 'secondary'} icon={Mic} onPress={voice.toggle}>{voice.listening ? 'Listening... tap to stop' : 'Speak instead'}</Button>
            ) : (
              <View className="flex-row items-center gap-2 rounded-xl bg-[#f4f7fc] px-3 py-2">
                <Mic size={14} color={C.muted} />
                <Text className="flex-1 text-[11.5px] text-[#5d667a]">Prefer to speak? Tap the microphone on your keyboard.</Text>
              </View>
            )}
            {voice.error ? <Text className="text-[12px] text-amber-700">{voice.error}</Text> : null}
          </Panel>
          <ErrorNote>{error}</ErrorNote>
          <View className="flex-row gap-2">
            <Button variant="secondary" className="flex-1" onPress={() => setStep('list')}>Cancel</Button>
            <Button className="flex-1" loading={busy} onPress={create}>Summarise</Button>
          </View>
        </Screen>
      </Page>
    );
  }

  if (step === 'confirm') {
    return (
      <Page>
        <Screen back={() => setStep('describe')} title="Confirm summary" subtitle="Check what we will tell the brand's customer care">
          <Panel className="gap-3">
            <Field label="Complaint summary"><Input multiline value={summary} onChangeText={setSummary} className="min-h-28" /></Field>
            <Checkbox checked={consent} onChange={setConsent}>I agree to the call being recorded and transcribed for this complaint.</Checkbox>
            <Text className="text-[11.5px] text-neutral-400">AI calling and call recording depend on the telephony provider and applicable law. If the call fails, a human operator will follow up.</Text>
          </Panel>
          <ErrorNote>{error}</ErrorNote>
          <View className="flex-row gap-2">
            <Button variant="secondary" className="flex-1" onPress={() => setStep('describe')}>Back</Button>
            <Button className="flex-1" loading={busy} onPress={submit}>Confirm & submit</Button>
          </View>
        </Screen>
      </Page>
    );
  }

  return (
    <Page onRefresh={reload}>
      <Screen back="/" title="AI complaint assistant" subtitle="Register a complaint with the brand's customer care" action={<Button size="sm" icon={Plus} onPress={() => setStep('describe')}>New</Button>}>
        {!data?.items?.length && <Empty icon={Bot}>No complaints yet. Tell us the problem and we'll raise it with the brand.</Empty>}
        {(data?.items || []).map((c: any) => (
          <Panel key={c._id}>
            <View className="mb-1 flex-row items-start justify-between gap-2">
              <Text className="flex-1 font-semibold">{c.brand} {c.model}</Text>
              <StatusPill status={c.status} />
            </View>
            <Text className="mb-2 text-[13.5px] text-neutral-600">{c.summary}</Text>
            <KeyValue label="Submitted">{fmtDate(c.createdAt)}</KeyValue>
            <KeyValue label="Brand SR number">{c.call?.srNumber}</KeyValue>
            <KeyValue label="Expected turnaround">{c.call?.expectedTat}</KeyValue>
            <KeyValue label="Call status" last><StatusPill status={c.call?.status || 'not_started'} /></KeyValue>
          </Panel>
        ))}
      </Screen>
    </Page>
  );
}
