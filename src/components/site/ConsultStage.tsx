'use client';
/* eslint-disable @next/next/no-img-element -- 매장 그림 (public/interiors, 미리 줄여 둔 파일) */
// 컨시어지 상단의 상담실 무대: 화면 폭 전체에 걸친 띠. 작업실 넷의 문과 가운데 담당 스타일리스트.
// 방 그림 한 장(원래 구도)을 가운데에 두고, 양옆은 같은 벽(가로 반복)으로 잇는다. 높이는 고정이다.
// 그 작업실에 준비 중인 일이 있으면 문이 열리고, 누르면 그 일로 간다.
import { useEffect, useState, type ReactNode } from 'react';
import { DEPTS, type Dept } from './ConsultParts';

const ART = '/interiors/';
/** 문 자리: 방 그림(consult-stage-room-v2, 양끝 기둥까지 2086×366) 안의 왼쪽 끝 (%). 폭은 모두 10.78% */
const DOORS: [Dept, number][] = [['pressing', 4.4], ['atelier', 22.15], ['studio', 67.6], ['private', 85.39]];
/** 눈 깜빡임: 뜬 눈 → 반쯤 → 감은 눈 → 반쯤 → 뜬 눈 */
const BLINK: [number, number][] = [[1, 0], [2, 55], [1, 130], [0, 185]];

/** stylist: 상담 안에서만. 스타일리스트를 누르면 담당 카드(card)를 무대 아래 가운데에 연다 */
export function ConsultStage({ busy, onOpen, stylist }: { busy: Partial<Record<Dept, boolean>>; onOpen: (dept: Dept) => void; stylist?: { open: boolean; toggle: () => void; card: ReactNode } }) {
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timers: number[] = [];
    const blink = () => {
      for (const [f, at] of BLINK) timers.push(window.setTimeout(() => setFrame(f), at));
      timers.push(window.setTimeout(blink, 4300 + Math.random() * 2200));
    };
    timers.push(window.setTimeout(blink, 3000));
    return () => timers.forEach(t => window.clearTimeout(t));
  }, []);
  return (
    <section className="consult-stage" aria-label="스타일리스트 상담실">
      <div className="stage-room">
        <img src={`${ART}consult-stage-room-v2.webp`} alt="" draggable={false} />
        {DOORS.map(([d, left]) => {
          const open = !!busy[d];
          const img = <img src={`${ART}consult-door-${d}-${open ? 'open' : 'closed'}-v2.webp`} alt="" draggable={false} />;
          return open
            ? <button key={d} type="button" className="stage-door" style={{ left: `${left}%` }} title={`${DEPTS[d].ko}에서 준비하고 있어요`} aria-label={`${DEPTS[d].ko}: 준비 중인 일로 가기`} onClick={() => onOpen(d)}>{img}</button>
            : <span key={d} className="stage-door" style={{ left: `${left}%` }} title={DEPTS[d].ko}>{img}</span>;
        })}
      </div>
      <img className="stage-chair" src={`${ART}consult-stage-chair-v2.webp`} alt="" draggable={false} />
      {(() => {
        const frames = [0, 1, 2].map(k => <img key={k} className="stage-stylist" src={`${ART}consult-stylist-rabbit-${k}-v2.webp`} alt={k === 0 && !stylist ? '담당 스타일리스트' : ''} hidden={frame !== k} draggable={false} />);
        return stylist
          ? <button type="button" className="stage-stylist-btn" aria-label="담당 스타일리스트" title="담당 스타일리스트 바꾸기" aria-expanded={stylist.open} onClick={stylist.toggle}>{frames}</button>
          : frames;
      })()}
      {stylist?.open && stylist.card}
    </section>
  );
}
