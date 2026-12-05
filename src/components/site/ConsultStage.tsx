'use client';
/* eslint-disable @next/next/no-img-element -- 매장 그림 (public/interiors, 미리 줄여 둔 파일) */
// 컨시어지 상단의 상담실 무대: 화면 폭 전체에 걸친 띠. 작업실 넷의 문과 가운데 담당 스타일리스트.
// 벽은 룩북 벽 그림(salon-wall-tile)이고, 위 몰딩은 가로 반복 타일이다. 방 · 의자는 투명 조각으로 얹는다.
// 아래 내용 칸이 책상 위다. 무대 아래는 책상 먼 모서리, 그 뒤로 바닥이 보이고 방 문은 바닥에 선다. 스타일리스트는 책상 뒤에 앉아 앞발을 책상에 올린다.
// 그 작업실에 준비 중인 일이 있으면 문이 열리고, 누르면 그 일로 간다.
import { useEffect, useState, type ReactNode } from 'react';
import { DEPTS, type Dept } from './ConsultParts';

const ART = '/interiors/';
/** 방 자리: 무대 가운데에서 방 가운데까지 (px). 방 그림은 consult-room-<부서>-{closed,open}-v1 */
const DOORS: [Dept, number][] = [['pressing', -330], ['atelier', -185], ['studio', 185], ['private', 330]];
/** 눈 깜빡임: 뜬 눈 → 반쯤 → 감은 눈 → 반쯤 → 뜬 눈 */
const BLINK: [number, number][] = [[1, 0], [2, 55], [1, 130], [0, 185]];

/** stylist · onHome: 상담 안에서만. 스타일리스트를 누르면 담당 카드(card)를 무대 아래 가운데에 열고, 왼쪽 벽 문패는 처음 화면으로 간다 */
export function ConsultStage({ busy, onOpen, onHome, stylist }: { busy: Partial<Record<Dept, boolean>>; onOpen: (dept: Dept) => void; onHome?: () => void; stylist?: { open: boolean; toggle: () => void; card: ReactNode } }) {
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
      <div className="stage-crown" />
      {onHome && <button type="button" className="stage-home" onClick={onHome}>처음 화면</button>}
      <div className="stage-floor" />
      <div className="stage-desk" />
      {DOORS.map(([d, x]) => {
        const open = !!busy[d];
        const style = { ['--x' as string]: `${x}px` };
        const img = <img src={`${ART}consult-room-${d}-${open ? 'open' : 'closed'}-v1.webp`} alt="" draggable={false} />;
        return open
          ? <button key={d} type="button" className="stage-door" style={style} title={`${DEPTS[d].ko}에서 준비하고 있어요`} aria-label={`${DEPTS[d].ko}: 준비 중인 일로 가기`} onClick={() => onOpen(d)}>{img}</button>
          : <span key={d} className="stage-door" style={style} title={DEPTS[d].ko}>{img}</span>;
      })}
      <img className="stage-vase" src={`${ART}salon-objet-vase-v2.webp`} alt="" draggable={false} />
      <img className="stage-chair" src={`${ART}consult-stage-chair-v3.webp`} alt="" draggable={false} />
      {(() => {
        const frames = [0, 1, 2].map(k => <img key={k} className="stage-stylist" src={`${ART}consult-stylist-rabbit-${k}-v3.webp`} alt={k === 0 && !stylist ? '담당 스타일리스트' : ''} hidden={frame !== k} draggable={false} />);
        return stylist
          ? <button type="button" className="stage-stylist-btn" aria-label="담당 스타일리스트" title="담당 스타일리스트 바꾸기" aria-expanded={stylist.open} onClick={stylist.toggle}>{frames}</button>
          : frames;
      })()}
      {stylist?.open && stylist.card}
    </section>
  );
}
