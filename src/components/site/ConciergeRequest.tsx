'use client';
import { announceJobs } from './ConciergeBell';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { requestCompare, requestOutfit, requestPurchase } from '@/app/ai-job-actions';
import type { Item } from '@/lib/wardrobe';
import { KEYS, readLS } from '@/components/wardrobe/storage';
import { shrinkPhoto } from '@/components/wardrobe/shrink';
import { MAX_CANDIDATES } from '@/lib/candidate';
import { ShotForm } from './LookShot';
import { NAV } from './PageFade';
import { flyToRoom } from './fly';
/** 요청 종류가 도착하는 컨시어지 방 */
const ROOM_OF: Record<RequestKind, string> = { outfit: 'atelier', look: 'studio', purchase: 'private' };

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
  // 다리미 옆모습(뾰족한 바닥판 · 둥근 손잡이 · 뒤쪽 전선). 컨시어지 무대 프레싱 룸 문 표식(consult-room-pressing-*-v3)과 같은 도안이다
  pressing: 'M2 17.5 Q5.3 12 12 11.5 H17.8 L19 18.8 H2 Z M2.8 16.9 H18.5 M8.4 12.1 Q9.5 6 13 5.8 H15 Q17.8 5.8 17.8 11.5 M10.9 11.5 Q11.5 8 13.6 8 H14.6 Q15.7 8 15.7 11.5 M18.5 14.3 C21 14.3 19.3 9.1 22.4 9.1',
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
function OutfitRequest({ byId, onDone }: { byId: Map<number, Item>; onDone: (msg: string, ok?: boolean) => void }) {
  const [text, setText] = useState('');
  const [useBase, setUseBase] = useState(true);
  const [busy, setBusy] = useState(false);
  const baseItems = useSelection(byId);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await requestOutfit(text, useBase ? baseItems.map(it => it.id) : []);
      if (!r.ok) return onDone(r.error, false);
      setText('');
      onDone('요청 잘 받았어요. 제안이 준비되는 대로 스타일링 아틀리에에서 전해 드릴게요.');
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
function ShotRequest({ byId, onDone }: { byId: Map<number, Item>; onDone: (msg: string) => void }) {
  const chosen = useSelection(byId);
  const [title, setTitle] = useState('Styling room 코디');
  const [error, setError] = useState('');
  if (chosen.length < 2) return (
    <div className="letter-compose">
      <span className="eyebrow">LOOK SHOT</span>
      <p className="muted">착샷은 Styling room에 담아 두신 옷으로 촬영해요. 옷장에서 두 벌 이상 담아 주세요.</p>
      <Link transitionTypes={NAV} className="button" href="/wardrobe">옷장으로</Link>
    </div>
  );
  return (
    <div className="letter-compose shot-request">
      <span className="eyebrow">LOOK SHOT</span>
      <label className="field">코디 이름<input value={title} maxLength={40} onChange={e => setTitle(e.target.value)} /></label>
      <SelectionThumbs items={chosen} />
      {error && <p className="ai-status" data-state="error">{error}</p>}
      <ShotForm target={{ title: title.trim() || 'Styling room 코디', item_ids: chosen.map(it => it.id) }} onDone={(m, ok) => { if (ok) onDone(m); else setError(m); }} />
    </div>
  );
}

/** 후보 한 칸: 사진 또는 쇼핑몰 링크, 그리고 가격·특이사항 메모 */
type Slot = { file: File | null; preview: string; link: string; note: string };
const EMPTY_SLOT: Slot = { file: null, preview: '', link: '', note: '' };
const filled = (s: Slot) => !!s.file || /^https:\/\//.test(s.link.trim());
/** 비교 사진의 긴 변. 서버 액션 본문 한도(4MB) 안에 후보 사진이 모두 들어가도록 후보가 많을수록 작게 줄인다 */
const compareSide = (count: number) => (count > 6 ? 1024 : 1280);
/** 한 번에 보내는 사진 합계의 상한. 본문 한도 4MB에서 링크·메모 몫을 남긴다 */
const COMPARE_BYTES = 3.8 * 1024 * 1024;

/**
 * 새 요청 · 살까 말까: 사려는 후보 1~MAX_CANDIDATES개. 처음엔 세 칸이고 「후보 추가」로 늘린다. 후보마다 사진이나 쇼핑몰 링크 하나.
 * 하나면 살지 말지(purchase), 둘 이상이면 그중 무엇을 살지(compare) 요청으로 남긴다. 요청 종류는 서버·작업자 쪽에서 그대로 둘로 나뉜다
 */
function PurchaseRequest({ onDone }: { onDone: (msg: string) => void }) {
  const [slots, setSlots] = useState<Slot[]>([EMPTY_SLOT, EMPTY_SLOT, EMPTY_SLOT]);
  const [memo, setMemo] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (i: number, s: Partial<Slot>) => setSlots(all => all.map((x, j) => (j === i ? { ...x, ...s } : x)));
  const pick = (i: number, f?: File) => {
    if (!f || !/^image\/(png|jpeg|webp)$/.test(f.type)) return;
    set(i, { file: f, preview: URL.createObjectURL(f), link: '' });
  };
  const chosen = slots.filter(filled);
  // 후보 칸을 더하면 줄 끝(새 칸)으로 가로 스크롤한다
  const row = useRef<HTMLDivElement>(null);
  const add = () => {
    setSlots(all => [...all, EMPTY_SLOT]);
    requestAnimationFrame(() => row.current?.scrollTo({ left: row.current.scrollWidth, behavior: 'smooth' }));
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const d = new FormData();
      d.set('memo', memo.trim());
      if (chosen.length === 1) {
        const s = chosen[0];
        if (s.file) d.set('image', await shrinkPhoto(s.file)); else d.set('source_url', s.link.trim());
        d.set('note', s.note.trim());
        const r = await requestPurchase(d);
        if (!r.ok) return setError(r.error);
        return onDone('구매 상담 요청 잘 받았어요. 옷장과 견주어 본 의견을 프라이빗 상담실에서 전해 드릴게요.');
      }
      // 빈 칸은 건너뛰고 채운 후보만 순서대로 보낸다
      let n = 0, bytes = 0;
      for (const s of chosen) {
        if (s.file) { const f = await shrinkPhoto(s.file, compareSide(chosen.length)); bytes += f.size; d.set(`image_${n}`, f); } else d.set(`link_${n}`, s.link.trim());
        d.set(`note_${n}`, s.note.trim());
        n++;
      }
      if (bytes > COMPARE_BYTES) return setError('사진 용량이 커서 한 번에 받기 어려워요. 일부 후보는 사진 대신 쇼핑몰 링크로 넣어 주세요.');
      const r = await requestCompare(d);
      if (!r.ok) return setError(r.error);
      onDone('구매 상담 요청 잘 받았어요. 어떤 후보가 좋을지 이유와 함께 프라이빗 상담실에서 전해 드릴게요.');
    } finally { setBusy(false); }
  };
  return (
    <form className="letter-compose compare-request" onSubmit={submit}>
      <span className="eyebrow">PRIVATE CONSULTATION</span>
      <div className="compare-slots" ref={row}>
        {slots.map((s, i) => (
          <div key={i} className="compare-slot">
            <small>후보 {i + 1}{i > 0 ? ' (선택)' : ''}</small>
            <label className="purchase-photo" data-filled={!!s.preview}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {s.preview ? <img src={s.preview} alt={`후보 ${i + 1}`} /> : <span>＋ 사진</span>}
              <input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={e => pick(i, e.target.files?.[0])} />
            </label>
            <input type="url" inputMode="url" aria-label={`후보 ${i + 1} 쇼핑몰 링크`} placeholder="또는 링크 https://…" value={s.link}
              onChange={e => set(i, { link: e.target.value, file: null, preview: '' })} />
            <input type="text" maxLength={100} aria-label={`후보 ${i + 1} 가격·특이사항`} placeholder="가격·특이사항 (선택)" value={s.note}
              onChange={e => set(i, { note: e.target.value })} />
          </div>
        ))}
        {slots.length < MAX_CANDIDATES && (
          <button type="button" className="compare-add" onClick={add}>＋ 후보 추가<small>최대 {MAX_CANDIDATES}개</small></button>
        )}
      </div>
      <p className="muted compare-hint">{chosen.length > 1 ? `후보 ${chosen.length}개 중 가장 잘 어울릴 하나를 골라 드릴게요.` : '하나만 넣으시면 들일지 말지를, 둘 이상 넣으시면 그중 어느 것이 좋을지 봐 드릴게요.'}</p>
      <label className="field">메모 (선택)
        <textarea rows={2} maxLength={300} value={memo} onChange={e => setMemo(e.target.value)} placeholder="예: 출근용으로 하나만 살 거예요 / 예산은 15만 원이에요" />
      </label>
      {error && <p className="ai-status" data-state="error">{error}</p>}
      <button className="button primary" type="submit" disabled={busy || chosen.length < 1}>{busy ? '남기는 중…' : '요청 남기기'}</button>
    </form>
  );
}

export type RequestKind = 'outfit' | 'look' | 'purchase';
export const REQUEST_KINDS: { key: RequestKind; label: string; cta: string; note: string; icon: keyof typeof KIND_ICON }[] = [
  { key: 'outfit', label: '코디 추천', cta: '코디 추천 받기', note: '내 옷장으로 오늘의 코디를 제안해 드려요', icon: 'outfit' },
  { key: 'look', label: '착샷', cta: '착샷 맡기기', note: '담으신 옷을 매장 모델이 입고 촬영해요', icon: 'look_image' },
  { key: 'purchase', label: '구매 상담', cta: '구매 상담 받기', note: `후보 1~${MAX_CANDIDATES}개를 옷장과 견주어 상담해 드려요`, icon: 'purchase' },
];

/**
 * 새 요청 창. open(종류)로 연다. 열 때마다 입력 칸을 새로 그려 Styling room에 지금 담긴 옷을 읽는다.
 * onSent: 요청을 남긴 뒤 알림 문구를 받는다 (창은 알아서 닫힌다)
 */
/** fly: 맡기면 요청 창이 그 방의 대기 줄로 날아간다 (컨시어지 화면에서만. 대기 줄이 있는 곳) */
export function useConciergeRequest(items: Item[], onSent: (msg: string) => void, { fly = false }: { fly?: boolean } = {}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [kind, setKind] = useState<RequestKind>('outfit');
  const [session, setSession] = useState(0);
  const byId = useMemo(() => new Map(items.map(it => [it.id, it])), [items]);
  const now = REQUEST_KINDS.find(k => k.key === kind)!;
  const open = (k: RequestKind) => { setKind(k); setSession(n => n + 1); requestAnimationFrame(() => ref.current?.showModal()); };
  const close = () => ref.current?.close();
  const done = (m: string, ok = true) => {
    const from = fly && ok ? ref.current?.getBoundingClientRect() : null;
    close(); onSent(m); announceJobs();
    if (from) flyToRoom(from, ROOM_OF[kind]);
  };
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
      {session > 0 && kind === 'look' && <ShotRequest key={session} byId={byId} onDone={done} />}
      {session > 0 && kind === 'purchase' && <PurchaseRequest key={session} onDone={done} />}
      <p className="muted post-hint">요청과 제안은 컨시어지에서 모아 보실 수 있어요. 새 옷은 옷장의 「새 옷 넣기」에서 맡겨 주세요.</p>
    </dialog>
  );
  return { open, dialog };
}
