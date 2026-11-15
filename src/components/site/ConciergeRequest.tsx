'use client';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { saveLook } from '@/app/actions';
import { requestCompare, requestOutfit, requestPurchase } from '@/app/ai-job-actions';
import type { Item } from '@/lib/wardrobe';
import { KEYS, readLS } from '@/components/wardrobe/storage';
import { shrinkPhoto } from '@/components/wardrobe/shrink';
import { ShotForm, type ShotTarget } from './LookShot';

// 컨시어지 새 요청 (코디 추천 · 착샷 · 살까 말까 · 비교). 컨시어지 페이지와 Styling room이 같은 창을 연다.
// 요청과 결과는 모두 컨시어지에 모이고, Styling room에서는 담은 옷으로 바로 부탁할 수 있다.

// 종류마다 다른 그림: 코디 추천(옷걸이), 착샷(카메라), 살까 말까(쇼핑백), 비교(나란히 선 행택 둘), 질문(말풍선), 매장 모델 얼굴(얼굴)
export const KIND_ICON = {
  outfit: 'M12 6a2 2 0 1 1 2 2c-1 .4-2 1-2 2v1M12 11 3.5 17.5c-.6.5-.3 1.5.5 1.5h16c.8 0 1.1-1 .5-1.5L12 11Z',
  look_image: 'M4 8h3l2-2.5h6L17 8h3v11H4V8Zm8 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
  purchase: 'M5 8h14l-1 12H6L5 8Zm4 0V6a3 3 0 0 1 6 0v2',
  compare: 'M3 9l3-3h5v13H3V9Zm10 0 3-3h5v13h-8V9ZM6.5 9.5h.01M16.5 9.5h.01',
  question: 'M4 5h16v11h-9l-4 3.5V16H4V5Zm5 5h.01M12 10h.01M15 10h.01',
  model_samples: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8c0-3.3 3.1-6 7-6s7 2.7 7 6',
} as const;
export const KindIcon = ({ kind }: { kind: keyof typeof KIND_ICON }) => (
  <svg className="kind-icon" viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path d={KIND_ICON[kind]} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round" /></svg>
);

/** Styling room에 담아 둔 옷 (브라우저 저장). 새 요청의 기준 옷이 된다 */
function useSelection(byId: Map<number, Item>) {
  const [ids, setIds] = useState<number[]>([]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- 마운트 후 브라우저에 담아 둔 옷을 읽는다
  useEffect(() => { setIds(readLS<number[]>(KEYS.selection, []).filter(id => byId.has(id))); }, [byId]);
  return ids.map(id => byId.get(id)).filter((x): x is Item => !!x);
}

/** 새 요청 · 코디 추천: 어떤 하루인지 적고, Styling room에 담은 옷을 함께 맡긴다 */
function OutfitRequest({ byId, onDone }: { byId: Map<number, Item>; onDone: (msg: string) => void }) {
  const [text, setText] = useState('');
  const [useBase, setUseBase] = useState(true);
  const [busy, setBusy] = useState(false);
  const baseItems = useSelection(byId);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await requestOutfit(text, useBase ? baseItems.map(it => it.id) : []);
      if (!r.ok) return onDone(r.error);
      setText('');
      onDone('요청을 남겼어요. 제안이 준비되면 「받은 제안」에 도착해요.');
    } finally { setBusy(false); }
  };
  return (
    <form className="letter-compose" onSubmit={submit}>
      <span className="eyebrow">NEW REQUEST</span>
      <label className="field">컨시어지에게 · 어떤 하루를 준비하고 있나요?
        <textarea rows={3} maxLength={300} value={text} onChange={e => setText(e.target.value)} placeholder="예: 주말 전시회에 갈 거예요. 단정하지만 편안한 코디를 부탁해요." />
      </label>
      {baseItems.length > 0 && (
        <label className="letter-enclosed">
          <input type="checkbox" checked={useBase} onChange={e => setUseBase(e.target.checked)} />
          함께 맡김: Styling room에 담은 {baseItems.length}벌을 꼭 넣기
        </label>
      )}
      {baseItems.length > 0 && <SelectionThumbs items={baseItems} />}
      <button className="button primary" type="submit" disabled={busy || (!text.trim() && !(useBase && baseItems.length))}>{busy ? '남기는 중…' : '요청 남기기'}</button>
    </form>
  );
}

function SelectionThumbs({ items }: { items: Item[] }) {
  return <ul className="tag-items" aria-label="Styling room에 담은 옷">{items.slice(0, 12).map(it => (
    // eslint-disable-next-line @next/next/no-img-element
    <li key={it.id} title={it.name}><span>{it.src ? <img src={it.src} alt="" loading="lazy" /> : <span className="ai-thumb-empty" />}</span></li>
  ))}</ul>;
}

/** 새 요청 · 착샷: Styling room에 담은 옷으로 모델·얼굴·헤어를 골라 착샷을 부탁한다 */
function ShotRequest({ byId, onDone, prepare }: { byId: Map<number, Item>; onDone: (msg: string) => void; prepare: (t: ShotTarget) => Promise<string | null> }) {
  const chosen = useSelection(byId);
  const [title, setTitle] = useState('Styling room 코디');
  const [error, setError] = useState('');
  if (chosen.length < 2) return (
    <div className="letter-compose">
      <span className="eyebrow">LOOK SHOT</span>
      <p className="muted">착샷은 Styling room에 담은 옷으로 만들어요. 옷장에서 두 벌 이상 담아 주세요.</p>
      <Link className="button" href="/wardrobe">옷장으로</Link>
    </div>
  );
  return (
    <div className="letter-compose shot-request">
      <span className="eyebrow">LOOK SHOT</span>
      <label className="field">코디 이름<input value={title} maxLength={40} onChange={e => setTitle(e.target.value)} /></label>
      <SelectionThumbs items={chosen} />
      {error && <p className="ai-status" data-state="error">{error}</p>}
      <ShotForm target={{ title: title.trim() || 'Styling room 코디', item_ids: chosen.map(it => it.id) }} prepare={prepare} onDone={(m, ok) => { if (ok) onDone(m); else setError(m); }} />
    </div>
  );
}

/** 새 요청 · 살까 말까: 사려는 옷의 사진이나 쇼핑몰 링크와 메모 */
function PurchaseRequest({ onDone }: { onDone: (msg: string) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [link, setLink] = useState('');
  const [memo, setMemo] = useState('');
  const [busy, setBusy] = useState(false);
  const pick = (f?: File) => {
    if (!f || !/^image\/(png|jpeg|webp)$/.test(f.type)) return;
    setFile(f); setPreview(URL.createObjectURL(f)); setLink('');
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const d = new FormData();
      if (file) d.set('image', await shrinkPhoto(file)); else d.set('source_url', link.trim());
      d.set('memo', memo.trim());
      const r = await requestPurchase(d);
      if (!r.ok) return onDone(r.error);
      setFile(null); setPreview(''); setLink(''); setMemo('');
      onDone('살까 말까를 요청했어요. 내 옷장과 비교한 제안이 「받은 제안」에 도착해요.');
    } finally { setBusy(false); }
  };
  return (
    <form className="letter-compose purchase-request" onSubmit={submit}>
      <span className="eyebrow">SHOULD I BUY IT?</span>
      <div className="purchase-pick">
        <label className="purchase-photo" data-filled={!!preview}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {preview ? <img src={preview} alt="사려는 옷" /> : <span>＋ 사진</span>}
          <input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={e => pick(e.target.files?.[0])} />
        </label>
        <label className="field">또는 쇼핑몰 링크
          <input type="url" inputMode="url" placeholder="https://…" value={link} onChange={e => { setLink(e.target.value); setFile(null); setPreview(''); }} />
        </label>
      </div>
      <label className="field">메모 (선택)
        <textarea rows={2} maxLength={300} value={memo} onChange={e => setMemo(e.target.value)} placeholder="예: 검정 스커트만 보고 판단해 주세요 / 출근용으로 고민 중이에요" />
      </label>
      <button className="button primary" type="submit" disabled={busy || (!file && !/^https:\/\//.test(link.trim()))}>{busy ? '남기는 중…' : '요청 남기기'}</button>
    </form>
  );
}

/** 비교 후보 한 칸: 사진 또는 쇼핑몰 링크 */
type Slot = { file: File | null; preview: string; link: string };
const EMPTY_SLOT: Slot = { file: null, preview: '', link: '' };
const filled = (s: Slot) => !!s.file || /^https:\/\//.test(s.link.trim());

/** 새 요청 · 비교: 후보 2~3개 중 하나를 고른다. 후보마다 사진이나 쇼핑몰 링크 하나 */
function CompareRequest({ onDone }: { onDone: (msg: string) => void }) {
  const [slots, setSlots] = useState<Slot[]>([EMPTY_SLOT, EMPTY_SLOT, EMPTY_SLOT]);
  const [memo, setMemo] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (i: number, s: Partial<Slot>) => setSlots(all => all.map((x, j) => (j === i ? { ...x, ...s } : x)));
  const pick = (i: number, f?: File) => {
    if (!f || !/^image\/(png|jpeg|webp)$/.test(f.type)) return;
    set(i, { file: f, preview: URL.createObjectURL(f), link: '' });
  };
  const count = slots.filter(filled).length;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const d = new FormData();
      // 빈 칸은 건너뛰고 채운 후보만 순서대로 보낸다
      let n = 0;
      for (const s of slots.filter(filled)) {
        if (s.file) d.set(`image_${n}`, await shrinkPhoto(s.file)); else d.set(`link_${n}`, s.link.trim());
        n++;
      }
      d.set('memo', memo.trim());
      const r = await requestCompare(d);
      if (!r.ok) return setError(r.error);
      onDone('비교를 요청했어요. 고른 후보와 이유가 「받은 제안」에 도착해요.');
    } finally { setBusy(false); }
  };
  return (
    <form className="letter-compose compare-request" onSubmit={submit}>
      <span className="eyebrow">WHICH ONE?</span>
      <div className="compare-slots">
        {slots.map((s, i) => (
          <div key={i} className="compare-slot">
            <small>후보 {i + 1}{i === 2 ? ' (선택)' : ''}</small>
            <label className="purchase-photo" data-filled={!!s.preview}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {s.preview ? <img src={s.preview} alt={`후보 ${i + 1}`} /> : <span>＋ 사진</span>}
              <input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={e => pick(i, e.target.files?.[0])} />
            </label>
            <input type="url" inputMode="url" aria-label={`후보 ${i + 1} 쇼핑몰 링크`} placeholder="또는 링크 https://…" value={s.link}
              onChange={e => set(i, { link: e.target.value, file: null, preview: '' })} />
          </div>
        ))}
      </div>
      <label className="field">메모 (선택)
        <textarea rows={2} maxLength={300} value={memo} onChange={e => setMemo(e.target.value)} placeholder="예: 출근용으로 하나만 살 거예요" />
      </label>
      {error && <p className="ai-status" data-state="error">{error}</p>}
      <button className="button primary" type="submit" disabled={busy || count < 2}>{busy ? '남기는 중…' : '요청 남기기'}</button>
    </form>
  );
}

export type RequestKind = 'outfit' | 'look' | 'purchase' | 'compare';
export const REQUEST_KINDS: { key: RequestKind; label: string; note: string; icon: keyof typeof KIND_ICON }[] = [
  { key: 'outfit', label: '코디 추천', note: '내 옷장으로 하루의 코디', icon: 'outfit' },
  { key: 'look', label: '착샷', note: '담은 옷을 모델이 입은 사진', icon: 'look_image' },
  { key: 'purchase', label: '살까 말까', note: '사기 전에 옷장과 비교', icon: 'purchase' },
  { key: 'compare', label: '비교', note: '후보 중 하나 고르기', icon: 'compare' },
];

/** 룩북에 없는 코디로 착샷을 만들 때는 룩북에 먼저 저장해 착샷을 그 코디에 붙인다 */
export async function prepareShot(t: ShotTarget) {
  const r = await saveLook({ title: t.title, item_ids: t.item_ids, reason: '', mood: '' });
  return r.ok && 'id' in r && r.id ? r.id : null;
}

/**
 * 새 요청 창. open(종류)로 연다. 열 때마다 입력 칸을 새로 그려 Styling room에 지금 담긴 옷을 읽는다.
 * onSent: 요청을 남긴 뒤 알림 문구를 받는다 (창은 알아서 닫힌다)
 */
export function useConciergeRequest(items: Item[], onSent: (msg: string) => void) {
  const ref = useRef<HTMLDialogElement>(null);
  const [kind, setKind] = useState<RequestKind>('outfit');
  const [session, setSession] = useState(0);
  const byId = useMemo(() => new Map(items.map(it => [it.id, it])), [items]);
  const now = REQUEST_KINDS.find(k => k.key === kind)!;
  const open = (k: RequestKind) => { setKind(k); setSession(n => n + 1); requestAnimationFrame(() => ref.current?.showModal()); };
  const close = () => ref.current?.close();
  const done = (m: string) => { close(); onSent(m); };
  const dialog = (
    <dialog ref={ref} className="compose-dialog" data-kind={kind} aria-labelledby="compose-title" onClick={e => { if (e.target === e.currentTarget) close(); }}>
      <div className="dialog-top">
        <h2 id="compose-title" className="compose-title">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d={KIND_ICON[now.icon]} fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" strokeLinecap="round" /></svg>
          {now.label}<small>{now.note}</small>
        </h2>
        <button type="button" className="close" aria-label="닫기" onClick={close}>×</button>
      </div>
      {session > 0 && kind === 'outfit' && <OutfitRequest key={session} byId={byId} onDone={done} />}
      {session > 0 && kind === 'look' && <ShotRequest key={session} byId={byId} onDone={done} prepare={prepareShot} />}
      {session > 0 && kind === 'purchase' && <PurchaseRequest key={session} onDone={done} />}
      {session > 0 && kind === 'compare' && <CompareRequest key={session} onDone={done} />}
      <p className="muted post-hint">요청과 제안은 컨시어지에 모여요. 새 옷 등록은 옷장의 「새 옷 넣기」에서 해요.</p>
    </dialog>
  );
  return { open, dialog };
}
