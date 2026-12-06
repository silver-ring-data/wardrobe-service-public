'use client';
/* eslint-disable @next/next/no-img-element -- 매장 그림 (public/interiors, 미리 줄여 둔 파일) */
// 상담실 무대 왼쪽 벽의 날씨 창. 창 너머 하늘이 사는 곳(내 정보 「사는 곳」, 없으면 서울)의 오늘 예보에 따라 바뀌고,
// 창틀 오른쪽 아래에 스타일리스트가 장소와 기온을 손글씨로 적은 메모가 꽂혀 있다(말 대신 글로 응대한다는 설정, 이슈 #184).
// 예보는 페이지를 막지 않게 따로 받는다. 받기 전이나 찾지 못하면 흐린 하늘만 보이고 메모는 없다. 밤(19시~6시)에는 하늘을 어둡게 덮는다.
import { Suspense, use, useSyncExternalStore } from 'react';
import type { SkyNow } from '@/lib/weather';

const ART = '/interiors/consult-window-';
/** 예보의 하늘 말(src/lib/weather.ts의 skyOf) → 하늘 그림 */
const SKY: Record<string, 'clear' | 'cloud' | 'rain' | 'snow'> = { 맑음: 'clear', 구름: 'cloud', 안개: 'cloud', 비: 'rain', 뇌우: 'rain', 눈: 'snow' };

/** 한국 시각으로 밤인지 (페이지를 연 때 기준) */
function nightNow(): boolean {
  const h = Number(new Date().toLocaleString('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Seoul' }));
  return h < 6 || h >= 19;
}
const still = () => () => {};

function Pane({ w }: { w: SkyNow | null }) {
  // 서버에서는 낮으로 그리고, 브라우저에서 한국 시각으로 다시 맞춘다
  const night = useSyncExternalStore(still, nightNow, () => false);
  const sky = (w && SKY[w.sky]) || 'cloud';
  const place = w?.place.split(/\s+/)[0];
  return (
    <div className="stage-window" data-sky={sky} data-night={night || undefined}
      {...(w ? { role: 'img', 'aria-label': `오늘 ${w.place} 날씨: ${w.sky}, ${w.min}~${w.max}도` } : { 'aria-hidden': true })}>
      <img className="stage-window-sky" src={`${ART}sky-${sky}-v1.webp`} alt="" draggable={false} />
      <img className="stage-window-frame" src={`${ART}frame-v1.webp`} alt="" draggable={false} />
      {w && <span className="stage-window-memo" aria-hidden="true"><b>{place}</b>{w.min}~{w.max}°</span>}
    </div>
  );
}

function Loaded({ weather }: { weather: Promise<SkyNow | null> }) {
  return <Pane w={use(weather)} />;
}

/** weather: 서버가 넘긴 오늘 예보 (없으면 흐린 하늘만) */
export function StageWindow({ weather }: { weather?: Promise<SkyNow | null> }) {
  if (!weather) return <Pane w={null} />;
  return <Suspense fallback={<Pane w={null} />}><Loaded weather={weather} /></Suspense>;
}
