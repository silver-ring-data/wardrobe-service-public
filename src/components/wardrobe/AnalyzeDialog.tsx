'use client';
import { forwardRef, useRef, useState, type FormEvent } from 'react';
import { registerItem } from '@/app/actions';
import { analyzeItem, judgePurchase } from '@/app/ai-actions';
import type { Analysis, PurchaseJudgement, Thumb } from '@/lib/ai/types';
import { cat, type Item, type Seg } from '@/lib/wardrobe';
import { CategoryFields } from './CategoryFields';
import { shrinkForAi } from './shrink';
import { KEYS, readLS, writeLS } from './storage';

type Source = { kind: 'photo'; file: File; preview: string } | { kind: 'link'; url: string; preview: string };
type AiState = { status: 'idle' | 'busy' | 'error'; message?: string };

const VERDICT_LABEL = { skip: '보류 권장', think: '한 번 더 생각', buy: '구매 추천' } as const;
const IMAGE_TYPE = /^image\/(png|jpeg|webp)$/;

function Thumbs({ items, caption }: { items: (Thumb & { why?: string[] })[]; caption?: (t: Thumb & { why?: string[] }) => string }) {
  return <ul className="ai-thumbs">{items.map(t => (
    <li key={t.id}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {t.src ? <img src={t.src} alt="" loading="lazy" /> : <span className="ai-thumb-empty" aria-hidden="true" />}
      <span>{t.name}</span>{caption && <small>{caption(t)}</small>}
    </li>
  ))}</ul>;
}

const dataUrl = (file: File) => new Promise<string>((resolve, reject) => {
  const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = reject; r.readAsDataURL(file);
});

/**
 * 옷 분석. 사진이나 쇼핑몰 링크를 넣으면 AI가 상품 정보를 채우고,
 * 확인한 뒤 옷장에 추가하거나 살까 말까(내 옷장과 비교)를 본다.
 */
export const AnalyzeDialog = forwardRef<HTMLDialogElement, { dataMode: 'supabase' | 'local'; onAdded: (it: Item) => void; toast: (m: string) => void }>(
  function AnalyzeDialog({ dataMode, onAdded, toast }, ref) {
    const [source, setSource] = useState<Source | null>(null);
    const [link, setLink] = useState('');
    const [drag, setDrag] = useState(false);
    const [name, setName] = useState('');
    const [option, setOption] = useState('');
    const [analysis, setAnalysis] = useState<Analysis | null>(null);
    const [aiState, setAiState] = useState<AiState>({ status: 'idle' });
    const [categoryVersion, resetCategory] = useState(0);
    const [busy, setBusy] = useState(false);
    const [judging, setJudging] = useState(false);
    const [verdict, setVerdict] = useState<PurchaseJudgement | null>(null);
    const request = useRef(0);
    const fileInput = useRef<HTMLInputElement>(null);
    const form = useRef<HTMLFormElement>(null);
    const close = () => (ref as React.RefObject<HTMLDialogElement>).current?.close();
    const analyzing = aiState.status === 'busy';

    const reset = () => {
      setSource(null); setLink(''); setName(''); setOption(''); setAnalysis(null); setVerdict(null);
      setAiState({ status: 'idle' }); request.current++; resetCategory(v => v + 1);
      if (fileInput.current) fileInput.current.value = '';
    };

    // 분석 요청. 더 새로운 요청이 시작되면 이전 결과는 버린다.
    const run = async (d: FormData, failMessage: string) => {
      const id = ++request.current;
      setAiState({ status: 'busy' }); setVerdict(null); setAnalysis(null);
      try {
        const r = await analyzeItem(d);
        if (id !== request.current) return null;
        if (!r.ok) { setAiState({ status: 'error', message: r.error }); return null; }
        setAnalysis(r.analysis);
        setName(current => current.trim() ? current : r.analysis.name);
        setOption(current => current.trim() ? current : r.analysis.option);
        resetCategory(v => v + 1);
        setAiState({ status: 'idle' });
        return r.analysis;
      } catch {
        if (id === request.current) setAiState({ status: 'error', message: failMessage });
        return null;
      }
    };

    const pickFile = async (file?: File) => {
      if (!file) return;
      if (!IMAGE_TYPE.test(file.type)) return toast('PNG·JPG·WebP 사진만 넣을 수 있어요.');
      setSource({ kind: 'photo', file, preview: URL.createObjectURL(file) }); setLink('');
      const d = new FormData();
      d.set('image', await shrinkForAi(file));
      await run(d, '사진을 분석하지 못했어요. 직접 입력해 주세요.');
    };

    const readLink = async () => {
      const url = link.trim();
      if (!url) return;
      setSource(null);
      const d = new FormData();
      d.set('url', url);
      const a = await run(d, '링크를 분석하지 못했어요. 상품 사진으로 시도해 주세요.');
      if (a) setSource({ kind: 'link', url: a.source_url || url, preview: a.image_url || '' });
    };

    const values = () => {
      const d = new FormData(form.current!);
      return { seg: String(d.get('seg')) as Seg, subtype: String(d.get('subtype') || ''), name: name.trim(), option: option.trim() };
    };

    const save = async (e: FormEvent) => {
      e.preventDefault();
      if (!source) return toast('사진이나 링크를 먼저 넣어 주세요.');
      if (source.kind === 'link' && !source.preview) return toast('링크에서 상품 사진을 찾지 못했어요. 사진으로 등록해 주세요.');
      const v = values();
      if (!v.name) return toast('이름을 입력해 주세요.');
      const base = { seg: v.seg, name: v.name, option: v.option, attrs: { ...(analysis?.attrs || {}), subtype: v.subtype } };
      setBusy(true);
      try {
        if (dataMode === 'supabase') {
          const d = new FormData();
          if (source.kind === 'photo') d.set('image', source.file);
          else { d.set('image_url', source.preview); d.set('source_url', source.url); }
          d.set('name', v.name); d.set('seg', v.seg); d.set('subtype', v.subtype); d.set('option', v.option);
          d.set('attrs', JSON.stringify(analysis?.attrs || {}));
          const r = await registerItem(d);
          if (!r.ok) return toast(r.error || '등록하지 못했어요.');
          onAdded(blank({ ...base, id: r.id!, image: r.path!, src: source.preview, ...(source.kind === 'link' ? { source: 'link' as const, source_url: source.url } : {}) }));
        } else {
          let src = source.preview;
          if (source.kind === 'photo') {
            if (source.file.size > 2 * 1024 * 1024) return toast('브라우저 저장은 2MB 이하 사진만 돼요.');
            src = await dataUrl(source.file);
          }
          const it = blank({ ...base, id: Date.now(), src, ...(source.kind === 'link' ? { source: 'link' as const, source_url: source.url } : {}) });
          const list = readLS<Item[]>(KEYS.userItems, []);
          if (!writeLS(KEYS.userItems, [...list, it])) return toast('저장 공간이 부족해요. 사진 용량을 줄여 주세요.');
          onAdded(it);
        }
        reset(); close(); toast('내 옷장에 추가했어요.');
      } finally { setBusy(false); }
    };

    // 살까 말까: 이미 분석한 값(직접 고친 값 포함)을 넘겨 다시 분석하지 않는다.
    const judge = async () => {
      const v = values();
      if (!analysis && !v.name) return toast('사진이나 링크를 넣거나 이름을 입력해 주세요.');
      const merged: Analysis = {
        ...(analysis || { attrs: {} }), seg: v.seg, name: v.name || analysis?.name || '', option: v.option,
        attrs: { ...(analysis?.attrs || {}), subtype: v.subtype },
      };
      setJudging(true); setVerdict(null);
      try {
        const d = new FormData();
        d.set('analysis', JSON.stringify(merged));
        const r = await judgePurchase(d);
        if (r.ok) setVerdict(r.judgement); else toast(r.error);
      } catch {
        toast('판단하지 못했어요. 잠시 후 다시 시도해 주세요.');
      } finally { setJudging(false); }
    };

    const a = analysis?.attrs;
    const facts = a ? [['색', [a.color, a.point].filter(Boolean).join(' · ')], ['계절', a.season], ['용도', a.tpo], ['분위기', a.mood], ['소재', a.material], ['기장', a.length], ['핏', a.fit]].filter(([, x]) => x) : [];
    const status = analyzing ? 'AI가 분석하고 있어요…'
      : aiState.status === 'error' ? aiState.message
      : analysis ? 'AI가 채운 값이에요. 맞는지 확인해 주세요.'
      : '사진이나 링크를 넣으면 AI가 상품 정보를 채워요. 직접 입력해도 돼요.';

    return (
      <dialog ref={ref} id="analyze-dialog" aria-labelledby="analyze-title">
        <div className="dialog-top"><div><span className="eyebrow">NEW PIECE</span><h2 id="analyze-title">Read a piece</h2></div>
          <button className="close" aria-label="닫기" onClick={close}>×</button></div>
        <form ref={form} className="analyze-grid" onSubmit={save}>
          <div className="analyze-media">
            <div className="analyze-drop" role="button" tabIndex={0} aria-label="상품 사진 넣기" data-drag={drag} data-filled={!!source?.preview}
              onClick={() => fileInput.current?.click()}
              onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.current?.click(); } }}
              onDragOver={e => { e.preventDefault(); setDrag(true); }}
              onDragLeave={() => setDrag(false)}
              onDrop={e => { e.preventDefault(); setDrag(false); pickFile(e.dataTransfer.files[0]); }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {source?.preview ? <img src={source.preview} alt="분석할 옷 사진" />
                : <span className="analyze-drop-hint"><b aria-hidden="true">＋</b>사진 넣기<small>끌어다 놓거나 눌러서 고르기</small></span>}
              {analyzing && <span className="analyze-busy">분석 중…</span>}
            </div>
            <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={e => pickFile(e.target.files?.[0])} />
            <div className="analyze-link">
              <input type="url" inputMode="url" aria-label="쇼핑몰 상품 링크" placeholder="또는 쇼핑몰 링크  https://…" value={link}
                onChange={e => setLink(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); readLink(); } }} />
              <button type="button" className="button" disabled={!link.trim() || analyzing} onClick={readLink}>읽기</button>
            </div>
          </div>
          <div className="analyze-info">
            <p className="ai-status" role="status" aria-live="polite" data-state={aiState.status}>{status}</p>
            <label className="field">이름<input name="name" maxLength={100} placeholder="예: 아이보리 리브 니트" value={name} onChange={e => setName(e.target.value)} /></label>
            <div className="form-grid">
              <CategoryFields key={categoryVersion} initialSeg={analysis?.seg} initialSubtype={analysis?.attrs.subtype} />
              <label className="field">색상 · 사이즈<input name="option" maxLength={100} placeholder="예: 아이보리 / FREE" value={option} onChange={e => setOption(e.target.value)} /></label>
            </div>
            {facts.length > 0 && <dl className="ai-facts">{facts.map(([k, x]) => <div key={k}><dt>{k}</dt><dd>{x}</dd></div>)}</dl>}
            {a?.notes && <p className="ai-note">확인 필요: {a.notes}</p>}
          </div>
          <div className="analyze-actions">
            <p className="prototype-note">{dataMode === 'supabase' ? '옷장 DB에 저장돼요.' : '지금은 이 브라우저에만 저장돼요.'}</p>
            <button className="button primary" type="submit" disabled={busy || analyzing}>{busy ? '올리는 중…' : '옷장에 추가'}</button>
            <button className="button" type="button" disabled={judging || analyzing} onClick={judge}>{judging ? '옷장과 비교하는 중…' : '살까 말까'}</button>
          </div>
        </form>
        {verdict && (
          <section className="ai-verdict" data-verdict={verdict.verdict} aria-live="polite">
            <div className="ai-verdict-head">
              <div>
                <span className="ai-verdict-tag">{VERDICT_LABEL[verdict.verdict]}</span>
                <h3>{verdict.headline}</h3>
                <p className="muted">{verdict.analysis.name} · {cat(verdict.analysis.seg)?.[1]}{verdict.analysis.attrs.subtype ? ' · ' + verdict.analysis.attrs.subtype : ''}</p>
              </div>
            </div>
            <p className="look-reason">{verdict.reason}</p>
            <h4>겹치는 옷 {verdict.duplicates.length}벌</h4>
            {verdict.duplicates.length
              ? <Thumbs items={verdict.duplicates} caption={t => (t as PurchaseJudgement['duplicates'][number]).level === 'same' ? '거의 같음' : '비슷함'} />
              : <p className="muted">비슷한 옷이 없어요.</p>}
            <h4>같이 입을 수 있는 옷 {verdict.pairing.total}벌</h4>
            <p className="muted">{verdict.pairing.byRole.map(r => `${r.label} ${r.count}`).join(' · ')}</p>
            {verdict.pairing.samples.length > 0 && <Thumbs items={verdict.pairing.samples} />}
            <p className="prototype-note">사기로 했다면 위의 ‘옷장에 추가’를 눌러 주세요.</p>
          </section>
        )}
      </dialog>
    );
  });

const blank = (p: Partial<Item> & Pick<Item, 'id' | 'seg' | 'name' | 'option'>): Item => ({
  shop: '내 옷', bought_at: null, source: 'photo', source_url: null, prepared: true, image: null, thumb_url: null,
  original: null, bounds: null, fit: null, attrs: {}, hidden: false, ...p,
});
