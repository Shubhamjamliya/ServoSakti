import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, ExternalLink, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Card, CardContent } from '@/shared/components/ui/card';
import { Input, NativeSelect, Textarea } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';
import { PageShell } from '@/shared/components/PageShell';
import Tabs from '@/shared/components/Tabs';
import { api } from '@/shared/lib/api';
import { useApi } from '@/shared/lib/useApi';
import { fmtDateTime } from '@/shared/lib/format';
import { useToast } from '@/shared/context/ToastContext';
import { CONTENT_ICONS } from '@/modules/public/contentPage';

const PAGES = [
  { value: 'privacy-customer', label: 'Customer app privacy', publicUrl: '/customer/privacy' },
  { value: 'privacy-engineer', label: 'Engineer app privacy', publicUrl: '/engineer/privacy' },
];

// bullets are edited one per line as "Label: text" (split at the first colon)
const bulletsToText = (bullets = []) => bullets.map((b) => [b.label, b.text].filter(Boolean).join(' ')).join('\n');
const textToBullets = (text) => text.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
  const i = l.indexOf(':');
  return i > 0 ? { label: l.slice(0, i + 1), text: l.slice(i + 1).trim() } : { label: '', text: l };
});
const toForm = (page) => ({
  title: page.title || '', subtitle: page.subtitle || '',
  sections: (page.sections || []).map((s) => ({ icon: s.icon || 'FileText', title: s.title || '', paras: (s.paras || []).join('\n\n'), bullets: bulletsToText(s.bullets) })),
});
const toBody = (f) => ({
  title: f.title, subtitle: f.subtitle,
  sections: f.sections.map((s) => ({ icon: s.icon, title: s.title, paras: s.paras.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean), bullets: textToBullets(s.bullets) })),
});

/**
 * Privacy policies shown in the apps and on aftenza.com (models/ContentPage). Saved text is live at once in both
 * apps and on the website — no app update needed.
 */
export default function LegalPages() {
  const toast = useToast();
  const [tab, setTab] = useState(PAGES[0].value);
  const { data, loading, reload } = useApi(`/content/${tab}`);
  const [f, setF] = useState(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => { setF(data ? toForm(data) : null); }, [data]);

  const setSection = (i, patch) => setF((x) => ({ ...x, sections: x.sections.map((s, j) => (j === i ? { ...s, ...patch } : s)) }));
  const move = (i, d) => setF((x) => {
    const sections = [...x.sections];
    const j = i + d;
    if (j < 0 || j >= sections.length) return x;
    [sections[i], sections[j]] = [sections[j], sections[i]];
    return { ...x, sections };
  });
  const remove = (i) => window.confirm('Remove this section?') && setF((x) => ({ ...x, sections: x.sections.filter((_, j) => j !== i) }));
  const add = () => setF((x) => ({ ...x, sections: [...x.sections, { icon: 'FileText', title: '', paras: '', bullets: '' }] }));
  const save = async () => {
    setSaving(true);
    try {
      await api(`/content/${tab}`, { method: 'PUT', body: toBody(f) });
      toast.success('Saved — live in the app and on the website');
      reload();
    } catch (e) { toast.error(e.message); } finally { setSaving(false); }
  };
  const page = PAGES.find((p) => p.value === tab);

  return (
    <PageShell
      eyebrow="System" title="Legal Pages"
      actions={(
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => window.open(page.publicUrl, '_blank')}><ExternalLink className="mr-1.5 h-4 w-4" />View public page</Button>
          <Button onClick={save} disabled={saving || !f}>{saving ? 'Saving...' : 'Save changes'}</Button>
        </div>
      )}
    >
      <div className="space-y-4">
        <Tabs tabs={PAGES} value={tab} onChange={setTab} />
        {loading || !f ? <p className="text-sm text-neutral-500">Loading...</p> : (
          <>
            <Card>
              <CardContent className="grid gap-3 pt-4 sm:grid-cols-2">
                <div className="space-y-1.5"><Label>Page title</Label><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
                <div className="space-y-1.5"><Label>Subtitle</Label><Input value={f.subtitle} onChange={(e) => setF({ ...f, subtitle: e.target.value })} /></div>
                <p className="text-xs text-neutral-500 sm:col-span-2">
                  Last saved {fmtDateTime(data.updatedAt)} — this date is shown to users as "updated". Sections are numbered automatically.
                  Paragraphs: separate with a blank line. Points: one per line, as <b>Label: text</b>.
                </p>
              </CardContent>
            </Card>
            {f.sections.map((s, i) => (
              <Card key={i}>
                <CardContent className="space-y-3 pt-4">
                  <div className="flex flex-wrap items-end gap-2">
                    <span className="pb-2 text-sm font-bold text-neutral-500">{i + 1}.</span>
                    <div className="min-w-48 flex-1 space-y-1.5"><Label>Section title</Label><Input value={s.title} onChange={(e) => setSection(i, { title: e.target.value })} /></div>
                    <div className="w-40 space-y-1.5">
                      <Label>Icon</Label>
                      <NativeSelect value={s.icon} onChange={(e) => setSection(i, { icon: e.target.value })}>
                        {Object.keys(CONTENT_ICONS).map((k) => <option key={k} value={k}>{k}</option>)}
                      </NativeSelect>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up"><ArrowUp className="h-4 w-4" /></Button>
                    <Button size="sm" variant="outline" onClick={() => move(i, 1)} disabled={i === f.sections.length - 1} aria-label="Move down"><ArrowDown className="h-4 w-4" /></Button>
                    <Button size="sm" variant="ghost" className="text-red-700" onClick={() => remove(i)} aria-label="Remove section"><Trash2 className="h-4 w-4" /></Button>
                  </div>
                  <div className="space-y-1.5"><Label>Paragraphs</Label><Textarea rows={3} value={s.paras} onChange={(e) => setSection(i, { paras: e.target.value })} /></div>
                  <div className="space-y-1.5"><Label>Points (one per line, Label: text)</Label><Textarea rows={Math.max(3, s.bullets.split('\n').length + 1)} value={s.bullets} onChange={(e) => setSection(i, { bullets: e.target.value })} /></div>
                </CardContent>
              </Card>
            ))}
            <Button variant="outline" onClick={add}><Plus className="mr-1.5 h-4 w-4" />Add section</Button>
          </>
        )}
      </div>
    </PageShell>
  );
}
