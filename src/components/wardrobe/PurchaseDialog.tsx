'use client';
import { forwardRef, useState, type FormEvent } from 'react';
import { judgePurchase } from '@/app/ai-actions';
import type { PurchaseJudgement, Thumb } from '@/lib/ai/types';
import { cat } from '@/lib/wardrobe';
import { shrinkForAi } from './shrink';

const VERDICT_LABEL = { skip: '보류 권장', think: '한 번 더 생각', buy: '구매 추천' } as const;

function Thumbs({ items, caption }: { items: (Thumb & { why?: string[] })[]; caption?: (t: Thumb & { why?: string[] }) => string }) {
  return <ul className="ai-thumbs">{items.map(t => (
    <li key={t.id}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {t.src ? <img src={t.src} alt="" loading="lazy" /> : <span className="ai-thumb-empty" aria-hidden="true" />}
      <span>{t.name}</span>{caption && <small>{caption(t)}</small>}
    </li>
  ))}</ul>;
}

/** 살까 말까: 새 옷(링크·스크린샷·사진)을 내 옷장과 비교한다 */
export const PurchaseDialog = forwardRef<HTMLDialogElement, { onRegister: () => void }>(function PurchaseDialog({ onRegister }, ref) {
  const [tab, setTab] = useState<'url' | 'image'>('url');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState('');
  const [result, setResult] = useState<PurchaseJudgement | null>(null);
  const close = () => (ref as React.RefObject<HTMLDialogElement>).current?.close();

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget), body = new FormData();
    if (tab === 'url') {
      const url = String(d.get('url') || '').trim();
      if (!url) return setError('상품 링크를 붙여 넣어 주세요.');
      body.set('url', url);
    } else {
      const file = d.get('image') as File | null;
      if (!file?.size) return setError('스크린샷이나 사진을 골라 주세요.');
      body.set('image', await shrinkForAi(file, 1280));
    }
    setBusy(true); setError(''); setResult(null);
    try {
      const r = await judgePurchase(body);
      if (r.ok) setResult(r.judgement); else setError(r.error);
    } catch {
      setError('판단하지 못했어요. 잠시 후 다시 시도해 주세요.');
    } finally { setBusy(false); }
  };

  const a = result?.analysis;
  const image = tab === 'image' ? preview : a?.image_url;

  return (
    <dialog ref={ref} id="purchase-dialog" aria-labelledby="purchase-title">
      <div className="dialog-top"><div><span className="eyebrow">BEFORE YOU BUY</span><h2 id="purchase-title">Worth adding?</h2></div>
        <button className="close" aria-label="닫기" onClick={close}>×</button></div>
      <p className="muted" style={{ fontSize: 12 }}>사려는 옷을 내 옷장과 비교해 겹치는 옷과 같이 입을 옷을 알려 드려요.</p>
      <div className="ai-tabs" role="tablist" aria-label="입력 방식">
        <button type="button" role="tab" aria-selected={tab === 'url'} onClick={() => { setTab('url'); setError(''); }}>쇼핑몰 링크</button>
        <button type="button" role="tab" aria-selected={tab === 'image'} onClick={() => { setTab('image'); setError(''); }}>스크린샷 · 사진</button>
      </div>
      <form onSubmit={submit}>
        {tab === 'url'
          ? <label className="field">상품 링크<input id="purchase-url" name="url" type="url" inputMode="url" placeholder="https://…" /></label>
          : <label className="field">스크린샷 또는 사진<input id="purchase-image" name="image" type="file" accept="image/png,image/jpeg,image/webp"
              onChange={e => { const f = e.target.files?.[0]; if (!f) return setPreview(''); const r = new FileReader(); r.onload = () => setPreview(String(r.result)); r.readAsDataURL(f); }} /></label>}
        <button className="button primary" type="submit" disabled={busy}>{busy ? '옷장과 비교하는 중…' : '비교하기'}</button>
      </form>
      {error && <p className="ai-status" data-state="error" role="alert">{error}</p>}
      {result && a && (
        <section className="ai-verdict" data-verdict={result.verdict} aria-live="polite">
          <div className="ai-verdict-head">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {image && <img src={image} alt="비교한 옷" />}
            <div>
              <span className="ai-verdict-tag">{VERDICT_LABEL[result.verdict]}</span>
              <h3>{result.headline}</h3>
              <p className="muted">{a.name} · {cat(a.seg)?.[1]}{a.attrs.subtype ? ' · ' + a.attrs.subtype : ''}</p>
            </div>
          </div>
          <p className="look-reason">{result.reason}</p>
          <h4>겹치는 옷 {result.duplicates.length}벌</h4>
          {result.duplicates.length
            ? <Thumbs items={result.duplicates} caption={t => (t as PurchaseJudgement['duplicates'][number]).level === 'same' ? '거의 같음' : '비슷함'} />
            : <p className="muted">비슷한 옷이 없어요.</p>}
          <h4>같이 입을 수 있는 옷 {result.pairing.total}벌</h4>
          <p className="muted">{result.pairing.byRole.map(r => `${r.label} ${r.count}`).join(' · ')}</p>
          {result.pairing.samples.length > 0 && <Thumbs items={result.pairing.samples} />}
          <div className="button-row">
            <button className="button" onClick={() => { close(); onRegister(); }}>샀어요, 옷장에 등록</button>
          </div>
        </section>
      )}
    </dialog>
  );
});
