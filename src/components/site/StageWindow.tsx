'use client';
/* eslint-disable @next/next/no-img-element -- 매장 그림 (public/interiors, 미리 줄여 둔 파일) */
// 상담실 무대의 날씨와 「오늘」 코너.
// 무대 양 끝 벽에 같은 창이 하나씩 있고 화면 가장자리에서 1/4쯤 잘려 보인다(방이 화면 밖으로 이어지는 배경).
// 창 너머 하늘은 사는 곳(내 정보 「사는 곳」, 없으면 서울)의 오늘 예보를 따르고, 구름은 옆으로 흐르고 비 · 눈은 떨어진다.
// 유리에는 옅은 서리를 덮어 날씨가 은은하게만 보이게 한다. 밤(19시~6시)에는 하늘을 어둡게 덮는다.
// 장소 · 기온과 오늘의 코디는 왼쪽 벽 앞 바닥의 이젤이 맡는다: 받침대에 폴라로이드를 세우고 스타일리스트의 메모를 꽂는다.
// 폴라로이드를 누르면 오늘 날짜 · 장소 · 날씨를 채운 코디 추천을 맡긴다. 오늘 받은 코디 결과가 있으면 그 사진이 들어간다.
// 예보는 페이지를 막지 않게 따로 받는다. 받기 전이나 찾지 못하면 흐린 하늘만 보이고 메모는 없다.
import { Suspense, use, useSyncExternalStore } from 'react';
import type { SkyNow } from '@/lib/weather';

const ART = '/interiors/';
/** 예보의 하늘 말(src/lib/weather.ts의 skyOf) → 창 너머 모습 */
const SKY: Record<string, 'clear' | 'cloud' | 'rain' | 'snow'> = { 맑음: 'clear', 구름: 'cloud', 안개: 'cloud', 비: 'rain', 뇌우: 'rain', 눈: 'snow' };

/** 한국 시각으로 밤인지 (페이지를 연 때 기준) */
function nightNow(): boolean {
  const h = Number(new Date().toLocaleString('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Seoul' }));
  return h < 6 || h >= 19;
}
const still = () => () => {};

/** 오늘 코너에 넘기는 것: 오늘 받은 코디 사진(없으면 빈 폴라로이드)과 누르면 할 일 */
export type TodayCorner = { pic?: string; onStart: (w: SkyNow | null) => void };

function Scene({ w, today }: { w: SkyNow | null; today?: TodayCorner }) {
  // 서버에서는 낮으로 그리고, 브라우저에서 한국 시각으로 다시 맞춘다
  const night = useSyncExternalStore(still, nightNow, () => false);
  const sky = (w && SKY[w.sky]) || 'cloud';
  const place = w?.place.split(/\s+/)[0];
  const pane = (side: 'l' | 'r') => (
    <div className={`stage-window stage-window-${side}`} data-sky={sky} data-night={night || undefined} aria-hidden="true">
      <span className="stage-window-glass" />
      <img className="stage-window-frame" src={`${ART}consult-window-frame-v3.webp`} alt="" draggable={false} />
    </div>
  );
  const said = w ? `오늘 ${w.place} 날씨: ${w.sky}, ${w.min}~${w.max}도` : '';
  return (
    <>
      {pane('l')}
      {pane('r')}
      <div className="stage-today">
        <img className="stage-today-easel" src={`${ART}consult-today-easel-v1.webp`} alt="" draggable={false} />
        {today ? (
          <button type="button" className="stage-today-photo" onClick={() => today.onStart(w)}
            title="오늘 입을 코디 맡기기" aria-label={`오늘 입을 코디 맡기기${said ? `. ${said}` : ''}`}>
            {today.pic && <img className="stage-today-pic" src={today.pic} alt="" draggable={false} />}
            <img className="stage-today-frame" src={`${ART}consult-window-polaroid-v1.webp`} alt="" draggable={false} />
          </button>
        ) : (
          <span className="stage-today-photo"><img className="stage-today-frame" src={`${ART}consult-window-polaroid-v1.webp`} alt="" draggable={false} /></span>
        )}
        {w && <span className="stage-window-memo" {...(today ? { 'aria-hidden': true } : { role: 'img', 'aria-label': said })}><b>{place}</b>{w.min}~{w.max}°</span>}
      </div>
    </>
  );
}

function Loaded({ weather, today }: { weather: Promise<SkyNow | null>; today?: TodayCorner }) {
  return <Scene w={use(weather)} today={today} />;
}

/** weather: 서버가 넘긴 오늘 예보 (없으면 흐린 하늘만). today: 오늘 코너 (없으면 폴라로이드를 누를 수 없다) */
export function StageWindow({ weather, today }: { weather?: Promise<SkyNow | null>; today?: TodayCorner }) {
  if (!weather) return <Scene w={null} today={today} />;
  return <Suspense fallback={<Scene w={null} today={today} />}><Loaded weather={weather} today={today} /></Suspense>;
}
