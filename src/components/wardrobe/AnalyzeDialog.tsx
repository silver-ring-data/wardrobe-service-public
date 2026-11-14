'use client';
import { forwardRef, useRef, useState, type FormEvent } from 'react';
import { registerItem } from '@/app/actions';
import { requestPurchase } from '@/app/ai-job-actions';
import { judgePurchase, readLink as readLinkInfo } from '@/app/ai-actions';
import type { Analysis, PurchaseJudgement, Thumb } from '@/lib/ai/types';
import { cat, type Item, type Seg } from '@/lib/wardrobe';
import { CategoryFields } from './CategoryFields';
import { shrinkPhoto } from './shrink';
import { KEYS, readLS, writeLS } from './storage';

type Source = { kind: 'photo'; file: File; preview: string } | { kind: 'link'; url: string; preview: string };
type LinkState = { status: 'idle' | 'busy' | 'error'; message?: string };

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
 * 새 옷 넣기. 사진이나 쇼핑몰 링크를 넣으면 상품컷 대기열에 올리고,
 * PC 자동 등록이 규칙대로 상품컷을 만들고 분류해 진열장에 건다.
 * 살까 말까는 컨시어지에 요청을 넣고, PC 작업자가 내 옷장과 비교해 결과를 남긴다.
 * (Supabase 없이 브라우저에만 저장하는 모드에서는 화면에서 고른 분류로 규칙 비교만 한다)
 */
export const AnalyzeDialog = forwardRef<HTMLDialogElement, { dataMode: 'supabase' | 'local'; onAdded: (it: Item) => void; toast: (m: string) => void }>(
  function AnalyzeDialog({ dataMode, onAdded, toast }, ref) {
    const [source, setSource] = useState<Source | null>(null);
    const [link, setLink] = useState('');
    const [drag, setDrag] = useState(false);
    const [name, setName] = useState('');
    const [option, setOption] = useState('');
    const [memo, setMemo] = useState('');
    const [linkState, setLinkState] = useState<LinkState>({ status: 'idle' });
    const [categoryVersion, resetCategory] = useState(0);
    const [busy, setBusy] = useState(false);
    const [judging, setJudging] = useState(false);
    const [verdict, setVerdict] = useState<PurchaseJudgement | null>(null);
    const request = useRef(0);
    const fileInput = useRef<HTMLInputElement>(null);
    const form = useRef<HTMLFormElement>(null);
    const close = () => (ref as React.RefObject<HTMLDialogElement>).current?.close();
    const reading = linkState.status === 'busy';

    const reset = () => {
      setSource(null); setLink(''); setName(''); setOption(''); setMemo(''); setVerdict(null);
      setLinkState({ status: 'idle' }); request.current++; resetCategory(v => v + 1);
      if (fileInput.current) fileInput.current.value = '';
    };

    const pickFile = (file?: File) => {
      if (!file) return;
      if (!IMAGE_TYPE.test(file.type)) return toast('PNG·JPG·WebP 사진만 넣을 수 있어요.');
      request.current++;
      setSource({ kind: 'photo', file, preview: URL.createObjectURL(file) }); setLink(''); setVerdict(null); setLinkState({ status: 'idle' });
    };

    // 링크에서 상품명과 대표 사진만 읽는다. 더 새로운 요청이 시작되면 이전 결과는 버린다.
    const readLink = async () => {
      const url = link.trim();
      if (!url) return;
      const id = ++request.current;
      setSource(null); setVerdict(null); setLinkState({ status: 'busy' });
      try {
        const r = await readLinkInfo(url);
        if (id !== request.current) return;
        if (!r.ok) return setLinkState({ status: 'error', message: r.error });
        setSource({ kind: 'link', url: r.info.source_url || url, preview: r.info.image_url || '' });
        setName(current => current.trim() ? current : r.info.name);
        setLinkState({ status: 'idle' });
      } catch {
        if (id === request.current) setLinkState({ status: 'error', message: '링크를 읽지 못했어요. 상품 사진으로 넣어 주세요.' });
      }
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
      const base = { seg: v.seg, name: v.name || '상품컷 대기 중인 옷', option: v.option, attrs: { subtype: v.subtype, ...(memo.trim() ? { notes: memo.trim() } : {}) } };
      setBusy(true);
      try {
        if (dataMode === 'supabase') {
          const d = new FormData();
          if (source.kind === 'photo') d.set('image', await shrinkPhoto(source.file));
          else { d.set('image_url', source.preview); d.set('source_url', source.url); }
          d.set('name', v.name); d.set('seg', v.seg); d.set('subtype', v.subtype); d.set('option', v.option); d.set('memo', memo.trim());
          const r = await registerItem(d);
          if (!r.ok) return toast(r.error || '등록하지 못했어요.');
          onAdded(blank({ ...base, id: r.id!, image: r.path!, prepared: false, src: source.preview, ...(source.kind === 'link' ? { source: 'link' as const, source_url: source.url } : {}) }));
        } else {
          if (!v.name) return toast('이름을 입력해 주세요.');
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
        reset(); close();
        toast(dataMode === 'supabase' ? '대기함에 넣었어요. PC 자동 등록이 상품컷을 만들면 진열장에 걸려요.' : '내 옷장에 추가했어요.');
      } finally { setBusy(false); }
    };

    // 살까 말까: 컨시어지에 요청을 넣는다. 제안은 컨시어지의 받은 제안에서 본다.
    const askAi = async () => {
      if (!source) return toast('사진이나 링크를 먼저 넣어 주세요.');
      if (source.kind === 'link' && !source.preview) return toast('링크에서 상품 사진을 찾지 못했어요. 사진으로 넣어 주세요.');
      setJudging(true);
      try {
        const d = new FormData();
        if (source.kind === 'photo') d.set('image', await shrinkPhoto(source.file));
        else { d.set('image_url', source.preview); d.set('source_url', source.url); }
        d.set('name', name.trim()); d.set('memo', memo.trim());
        const r = await requestPurchase(d);
        if (!r.ok) return toast(r.error);
        reset(); close(); toast('컨시어지에 요청했어요. 제안은 컨시어지의 「받은 제안」에서 볼 수 있어요.');
      } catch {
        toast('요청을 넣지 못했어요. 잠시 후 다시 시도해 주세요.');
      } finally { setJudging(false); }
    };

    // 브라우저 저장 모드의 살까 말까: 화면에서 고른 분류로 내 옷장과 비교한다.
    const judge = async () => {
      if (dataMode === 'supabase') return askAi();
      const v = values();
      if (!v.name) return toast('이름을 입력해 주세요.');
      const merged: Analysis = {
        seg: v.seg, name: v.name, option: v.option, attrs: { subtype: v.subtype },
        ...(source?.kind === 'link' ? { source_url: source.url, image_url: source.preview || undefined } : {}),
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

    const status = reading ? '링크를 읽고 있어요…'
      : linkState.status === 'error' ? linkState.message
      : dataMode === 'supabase' ? '사진이나 링크를 넣으면 PC 자동 등록이 상품컷을 만들고 분류해요. 이름과 분류는 비워 두거나 대략 골라도 돼요.'
      : '사진이나 링크를 넣고 이름과 분류를 골라 주세요.';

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
              {reading && <span className="analyze-busy">읽는 중…</span>}
            </div>
            <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={e => pickFile(e.target.files?.[0])} />
            <div className="analyze-link">
              <input type="url" inputMode="url" aria-label="쇼핑몰 상품 링크" placeholder="또는 쇼핑몰 링크  https://…" value={link}
                onChange={e => setLink(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); readLink(); } }} />
              <button type="button" className="button" disabled={!link.trim() || reading} onClick={readLink}>읽기</button>
            </div>
          </div>
          <div className="analyze-info">
            <p className="ai-status" role="status" aria-live="polite" data-state={linkState.status}>{status}</p>
            <label className="field">이름<input name="name" maxLength={100} placeholder="예: 아이보리 리브 니트" value={name} onChange={e => setName(e.target.value)} /></label>
            <div className="form-grid">
              <CategoryFields key={categoryVersion} />
              <label className="field">색상 · 사이즈<input name="option" maxLength={100} placeholder="예: 아이보리 / FREE" value={option} onChange={e => setOption(e.target.value)} /></label>
            </div>
            {dataMode === 'supabase' && (
              <label className="field">메모 (선택)
                <textarea name="memo" maxLength={300} rows={2} placeholder="예: 셋업 상하의 / 언밸런스 아님, 걸어서 처져 보임" value={memo} onChange={e => setMemo(e.target.value)} />
              </label>
            )}
          </div>
          <div className="analyze-actions">
            <p className="prototype-note">{dataMode === 'supabase' ? '상품컷이 만들어지기 전까지는 목록 보기에만 보여요.' : '지금은 이 브라우저에만 저장돼요.'}</p>
            <button className="button primary" type="submit" disabled={busy || reading}>{busy ? '올리는 중…' : dataMode === 'supabase' ? '대기함에 넣기' : '옷장에 추가'}</button>
            <button className="button" type="button" disabled={judging || reading} onClick={judge}>{judging ? (dataMode === 'supabase' ? '요청을 넣는 중…' : '옷장과 비교하는 중…') : dataMode === 'supabase' ? '살까 말까 (AI에게)' : '살까 말까'}</button>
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
            <p className="prototype-note">사기로 했다면 위의 ‘{dataMode === 'supabase' ? '대기함에 넣기' : '옷장에 추가'}’를 눌러 주세요.</p>
          </section>
        )}
      </dialog>
    );
  });

const blank = (p: Partial<Item> & Pick<Item, 'id' | 'seg' | 'name' | 'option'>): Item => ({
  shop: '내 옷', bought_at: null, source: 'photo', source_url: null, prepared: true, image: null, thumb_url: null,
  original: null, bounds: null, fit: null, attrs: {}, hidden: false, ...p,
});
