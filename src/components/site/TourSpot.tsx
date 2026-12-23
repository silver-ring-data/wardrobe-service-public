'use client';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';

/** 화면 소개 한 장면: 밝힐 곳(at)과 설명. 화면에 없는 곳은 건너뛴다. at이 없으면 화면 가운데에 설명만 보인다 */
export type Spot = { /** 카드 머리에 적을 곳. 없으면 그 장의 이름 */ place?: string; at?: string; /** at과 함께 한 덩어리로 밝힐 곳들 */ and?: string; /** 설명 창을 이곳 옆에 둔다. 넓게 밝힌 곳의 빈 벽에 둘 때 쓴다 */ near?: string; /** *별표*로 감싼 기능 이름은 강조한다 */ title: string; body: string; list?: [string, string][] };
type Box = { x: number; y: number; w: number; h: number };
const PAD = 8, GAP = 18, EDGE = 16;

const shownAt = (s: Spot) => !s.at ? undefined : [...document.querySelectorAll<HTMLElement>(s.at)].find(el => el.checkVisibility() && el.getBoundingClientRect().width > 0);
const boxOf = (el: HTMLElement, and?: string): Box => {
  const all = [el, ...(and ? document.querySelectorAll<HTMLElement>(and) : [])].filter(e => e.checkVisibility()).map(e => e.getBoundingClientRect());
  const r = { left: Math.min(...all.map(b => b.left)), top: Math.min(...all.map(b => b.top)), right: Math.max(...all.map(b => b.right)), bottom: Math.max(...all.map(b => b.bottom)) };
  const x = Math.max(4, r.left - PAD), y = Math.max(4, r.top - PAD);
  return { x, y, w: Math.min(innerWidth - 4, r.right + PAD) - x, h: Math.min(innerHeight - 4, r.bottom + PAD) - y };
};
/** 카드를 밝힌 곳 옆(아래 · 왼쪽 · 오른쪽 · 위 순)의 들어가는 자리에 둔다. 모두 좁으면 화면 아래 가운데 */
const placeOf = (b: Box, w: number, h: number) => {
  const cx = Math.min(innerWidth - w - EDGE, Math.max(EDGE, b.x + b.w / 2 - w / 2)), cy = Math.min(innerHeight - h - EDGE, Math.max(EDGE, b.y + b.h / 2 - h / 2));
  if (b.y + b.h + GAP + h + EDGE <= innerHeight) return { left: cx, top: b.y + b.h + GAP };
  if (b.x - GAP - w >= EDGE) return { left: b.x - GAP - w, top: cy };
  if (b.x + b.w + GAP + w + EDGE <= innerWidth) return { left: b.x + b.w + GAP, top: cy };
  if (b.y - GAP - h >= EDGE) return { left: cx, top: b.y - GAP - h };
  return { left: innerWidth / 2 - w / 2, top: innerHeight - h - EDGE };
};

/** 작은 그림 버튼. 이름은 마우스를 올리거나 키보드로 고르면 아래에 보인다(tour.css). word: 그림만으로 뜻이 모자랄 때 앞에 적는 짧은 말 */
export const TourIcon = ({ label, d, word, onClick }: { label: string; d: string; word?: string; onClick: () => void }) => (
  <button type="button" className="tour-icon" aria-label={label} onClick={onClick}>
    {word && <span>{word}</span>}
    <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
  </button>
);

/** 화면 소개: 둘레를 어둡게 덮고 한 곳씩 밝혀 설명한다. 모달 창이라 소개하는 동안 뒤의 화면은 눌리지 않는다.
 * close: ×의 이름. onLeave: 끝까지 보지 않고 닫았을 때 (없으면 onEnd와 같다) */
export function TourSpot({ spots, place: where, go = '직접 해 보기', close = '소개 건너뛰기', onEnd, onLeave = onEnd }: { spots: Spot[]; place: string; go?: string; close?: string; onEnd: () => void; onLeave?: () => void }) {
  const ref = useRef<HTMLDialogElement>(null), card = useRef<HTMLDivElement>(null);
  const [list, setList] = useState<Spot[]>([]);
  const [at, setAt] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [place, setPlace] = useState<{ left: number; top: number } | null>(null);
  const end = useRef(onEnd), done = useRef(false);
  useEffect(() => { end.current = onEnd; }, [onEnd]);
  // 화면이 다 그려져 첫 장면이 보일 때까지 기다렸다 연다. 끝내 보이지 않으면 소개 없이 넘어간다
  useEffect(() => {
    let left = 40;
    const timer = setInterval(() => {
      const ready = (x: Spot) => !x.at || !!shownAt(x), found = ready(spots[0]);
      if (!found && --left > 0) return;
      clearInterval(timer);
      const here = spots.filter(ready);
      if (here.length) setList(here); else end.current();
    }, 150);
    return () => clearInterval(timer);
  }, [spots]);
  const s = list[at];
  useLayoutEffect(() => {
    if (!s) return;
    const d = ref.current!;
    if (!d.open) d.showModal();
    // 상담이 길어져 화면 밖으로 밀려난 곳은 보이는 자리로 데려온다
    const seen = shownAt(s)?.getBoundingClientRect();
    if (seen && (seen.bottom < 80 || seen.top > innerHeight - 80)) shownAt(s)!.scrollIntoView({ block: 'center' });
    const measure = () => {
      const el = shownAt(s);
      if (!card.current || (s.at && !el)) return;
      if (!el) {
        const w = card.current.offsetWidth, h = card.current.offsetHeight;
        // 구멍은 카드 뒤에 숨긴다: 둘레의 그림자만 쓴다
        setBox({ x: innerWidth / 2, y: innerHeight / 2, w: 0, h: 0 }); setPlace({ left: (innerWidth - w) / 2, top: (innerHeight - h) / 2 });
        return;
      }
      const b = boxOf(el, s.and);
      const by = s.near && document.querySelector<HTMLElement>(s.near);
      setBox(b); setPlace(placeOf(by && by.checkVisibility() ? boxOf(by) : b, card.current.offsetWidth, card.current.offsetHeight));
    };
    measure();
    // 서랍 · 글꼴처럼 늦게 자리를 잡는 것이 있어 짧게 몇 번 더 잰다
    const again = [200, 600].map(ms => setTimeout(measure, ms));
    window.addEventListener('resize', measure);
    return () => { again.forEach(clearTimeout); window.removeEventListener('resize', measure); };
  }, [s]);
  if (!s) return null;
  const last = at === list.length - 1;
  return (
    <dialog ref={ref} className="tour-spot" aria-label="화면 소개" onClose={() => (done.current ? onEnd() : onLeave())}
      onKeyDown={e => { if (e.key === 'ArrowRight' && !last) setAt(at + 1); if (e.key === 'ArrowLeft' && at) setAt(at - 1); }}>
      {box && <span className="tour-hole" aria-hidden style={{ left: box.x, top: box.y, width: box.w, height: box.h }} />}
      <div ref={card} className="tour-spot-card" data-wide={!s.at || undefined} style={(place ?? { visibility: 'hidden' }) as CSSProperties}>
        {!last && <TourIcon label={close} d="M6 6l12 12M18 6L6 18" onClick={() => ref.current?.close()} />}
        <div aria-live="polite">
          <small><span className="tour-mark">Maison Eun</span>{s.at ? `${s.place ?? where} 소개` : where}{list.length > 1 && ` ${at + 1} / ${list.length}`}</small>
          <strong>{s.title.split('*').map((t, i) => (i % 2 ? <em key={i}>{t}</em> : t))}</strong>
          <p>{s.body}</p>
          {s.list && <dl>{s.list.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
        </div>
        <footer>
          {at > 0 && <button type="button" className="button" onClick={() => setAt(at - 1)}>이전</button>}
          <button type="button" className="button primary" autoFocus onClick={() => { if (!last) return setAt(at + 1); done.current = true; ref.current?.close(); }}>{last ? go : '다음'}</button>
        </footer>
      </div>
    </dialog>
  );
}
