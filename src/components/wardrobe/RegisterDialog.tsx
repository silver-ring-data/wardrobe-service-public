'use client';
import { forwardRef, useRef, useState, type FormEvent } from 'react';
import { registerItem } from '@/app/actions';
import { analyzeItem } from '@/app/ai-actions';
import type { Analysis } from '@/lib/ai/types';
import { type Item, type Seg } from '@/lib/wardrobe';
import { CategoryFields } from './CategoryFields';
import { shrinkForAi } from './shrink';
import { KEYS, readLS, writeLS } from './storage';

/** 옷 등록. 사진을 고르면 AI가 분류·속성을 미리 채우고, 확인 후 저장한다 */
export const RegisterDialog = forwardRef<HTMLDialogElement, { dataMode: 'supabase' | 'local'; onAdded: (it: Item) => void; toast: (m: string) => void }>(
  function RegisterDialog({ dataMode, onAdded, toast }, ref) {
    const [preview, setPreview] = useState('');
    const [categoryVersion, resetCategory] = useState(0);
    const [busy, setBusy] = useState(false);
    const [name, setName] = useState('');
    const [option, setOption] = useState('');
    const [analysis, setAnalysis] = useState<Analysis | null>(null);
    const [aiState, setAiState] = useState<{ status: 'idle' | 'busy' | 'error'; message?: string }>({ status: 'idle' });
    const request = useRef(0);
    const close = () => (ref as React.RefObject<HTMLDialogElement>).current?.close();

    const reset = () => {
      setPreview(''); setName(''); setOption(''); setAnalysis(null); setAiState({ status: 'idle' });
      request.current++; resetCategory(version => version + 1);
    };

    const analyzePhoto = async (file: File) => {
      const id = ++request.current;
      setAiState({ status: 'busy' });
      try {
        const d = new FormData();
        d.set('image', await shrinkForAi(file));
        const r = await analyzeItem(d);
        if (id !== request.current) return;
        if (!r.ok) return setAiState({ status: 'error', message: r.error });
        setAnalysis(r.analysis);
        setName(current => current.trim() ? current : r.analysis.name);
        setOption(current => current.trim() ? current : r.analysis.option);
        resetCategory(version => version + 1);
        setAiState({ status: 'idle' });
      } catch {
        if (id === request.current) setAiState({ status: 'error', message: '사진을 분석하지 못했어요. 직접 입력해 주세요.' });
      }
    };

    const submit = async (e: FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const form = e.currentTarget, d = new FormData(form), file = d.get('image') as File;
      if (!file?.size) return toast('사진을 먼저 골라 주세요.');
      const attrs = { ...(analysis?.attrs || {}), subtype: String(d.get('subtype') || '') };
      const base = { seg: String(d.get('seg')) as Seg, name: String(d.get('name')).trim(), option: String(d.get('option') || '').trim(), attrs };
      setBusy(true);
      try {
        if (dataMode === 'supabase') {
          d.set('attrs', JSON.stringify(analysis?.attrs || {}));
          const r = await registerItem(d);
          if (!r.ok) return toast(r.error || '등록하지 못했어요.');
          onAdded(blank({ ...base, id: r.id!, image: r.path!, src: preview }));
        } else {
          if (file.size > 2 * 1024 * 1024) return toast('브라우저 저장은 2MB 이하 사진만 돼요.');
          const it = blank({ ...base, id: Date.now(), src: preview });
          const list = readLS<Item[]>(KEYS.userItems, []);
          if (!writeLS(KEYS.userItems, [...list, it])) return toast('저장 공간이 부족해요. 사진 용량을 줄여 주세요.');
          onAdded(it);
        }
        form.reset(); reset(); close(); toast('내 옷장에 추가했어요.');
      } finally { setBusy(false); }
    };

    const a = analysis?.attrs;
    const facts = a ? [['색', [a.color, a.point].filter(Boolean).join(' · ')], ['계절', a.season], ['용도', a.tpo], ['분위기', a.mood], ['소재', a.material], ['기장', a.length], ['핏', a.fit]].filter(([, v]) => v) : [];

    return (
      <dialog ref={ref} id="register-dialog" aria-labelledby="register-title">
        <div className="dialog-top"><div><span className="eyebrow">NEW ARRIVAL</span><h2 id="register-title">Add to your collection</h2></div>
          <button className="close" aria-label="닫기" onClick={close}>×</button></div>
        <p className="muted" style={{ fontSize: 12 }}>사진을 고르면 AI가 분류와 코디 정보를 채워요. 저장 전에 확인하고 고칠 수 있어요.</p>
        <form onSubmit={submit}>
          <label className="field">상품 사진<input type="file" name="image" accept="image/png,image/jpeg,image/webp" required
            onChange={e => {
              const f = e.target.files?.[0];
              setAnalysis(null);
              if (!f) { setPreview(''); request.current++; return setAiState({ status: 'idle' }); }
              const r = new FileReader(); r.onload = () => setPreview(String(r.result)); r.readAsDataURL(f);
              analyzePhoto(f);
            }} /></label>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {preview && <img className="upload-preview" src={preview} alt="등록할 옷 사진" />}
          <p className="ai-status" role="status" aria-live="polite" data-state={aiState.status}>
            {aiState.status === 'busy' ? 'AI가 사진을 분석하고 있어요…' : aiState.status === 'error' ? aiState.message : analysis ? 'AI가 채운 값이에요. 맞는지 확인해 주세요.' : ''}
          </p>
          {facts.length > 0 && <dl className="ai-facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
          {a?.notes && <p className="ai-note">확인 필요: {a.notes}</p>}
          <label className="field">이름<input name="name" required maxLength={100} placeholder="예: 아이보리 리브 니트" value={name} onChange={e => setName(e.target.value)} /></label>
          <div className="form-grid">
            <CategoryFields key={categoryVersion} initialSeg={analysis?.seg} initialSubtype={analysis?.attrs.subtype} />
            <label className="field">색상 · 사이즈<input name="option" maxLength={100} placeholder="예: 아이보리 / FREE" value={option} onChange={e => setOption(e.target.value)} /></label>
          </div>
          <p className="prototype-note">{dataMode === 'supabase' ? '옷장 DB에 저장돼요.' : '지금은 이 브라우저에만 저장돼요.'} 누끼·상품컷 가공은 다음 단계에서 연결돼요.</p>
          <button className="button primary" type="submit" disabled={busy || aiState.status === 'busy'}>{busy ? '올리는 중…' : '옷장에 추가'}</button>
        </form>
      </dialog>
    );
  });

const blank = (p: Partial<Item> & Pick<Item, 'id' | 'seg' | 'name' | 'option'>): Item => ({
  shop: '내 옷', bought_at: null, source: 'photo', source_url: null, prepared: true, image: null, thumb_url: null,
  original: null, bounds: null, fit: null, attrs: {}, hidden: false, ...p,
});
