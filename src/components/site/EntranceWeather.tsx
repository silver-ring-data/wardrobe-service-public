'use client';
// 입구의 공원 시계 · 날씨 안내판 (이슈 #212). 안내판을 누르면 주간 날씨 창을 연다. 지금 날씨는 Open-Meteo에서 받고(src/lib/weather.ts의 nowWeather), 화면 하나에서 한 번만 묻는다.
// 시계 바늘은 브라우저 시각으로 돌린다. 서버에서 그린 화면과 어긋나지 않도록 바늘과 날씨는 화면이 열린 뒤에 그린다.
// 해 질 녘부터 해 뜬 직후까지는 시계 문자판 · 가로등에 불을 켜고, 눈이 오면 시계 · 안내판에 눈을 얹는다.
// 장면 전체의 날씨(흐린 하늘 · 비 · 눈)와 하늘빛(새벽 · 노을 · 밤, entrance-light.ts)은 WeatherScene이 입구에 달아 CSS로 바꾼다.
// 계절(봄 · 여름 · 가을 · 겨울)은 브라우저 날짜의 달로 정하고, 나무 잎과 가을 낙엽을 바꾼다.
// 주인에게는 오른쪽 아래에 날씨 미리보기 버튼을 두어, 실제 날씨 · 시각 · 계절 · 작업실 상태와 상관없이 장면을 바꿔 볼 수 있게 한다.
import { useEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react';
import Link from 'next/link';
import { entranceWeather, entranceWeek } from '@/app/entrance-actions';
import type { NowWeather, WeekWeather } from '@/lib/weather';
import { lightAt, previewNow, PREVIEW_TIMES, seasonOf, type PreviewTime, type Season } from './entrance-light';

const ART = '/interiors/';
/** 지금 날씨는 15분, 주간 예보는 한 시간이 지나면 다시 받는다 (weather.ts의 새로 받는 때와 같다) */
const NOW_MS = 15 * 60_000, WEEK_MS = 60 * 60_000, RETRY_MS = 60_000;
let asked: { at: number; got: Promise<NowWeather | null> } | null = null;
/** 여러 곳이 함께 쓰는 지금 날씨. 받은 지 오래됐으면 새로 받고, 받지 못했으면 1분 뒤부터 다시 묻는다 */
const askWeather = () => {
  if (!asked || Date.now() - asked.at >= NOW_MS) {
    const mine = { at: Date.now(), got: entranceWeather().catch(() => null) };
    asked = mine;
    void mine.got.then(x => { if (!x) mine.at += RETRY_MS - NOW_MS; });
  }
  return asked.got;
};
const askWeek = () => entranceWeek().catch(() => null);

/** 주인의 날씨 미리보기. null이면 실제 날씨를 보인다. 시계 · 안내판이 함께 따르도록 모듈에 하나만 둔다 */
type Preview = { sky: string; time: PreviewTime } | null;
let preview: Preview = null;
const listeners = new Set<() => void>();
const setPreview = (p: Preview) => { preview = p; listeners.forEach(f => f()); };
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
const usePreview = () => useSyncExternalStore(subscribe, () => preview, () => null);
/** 미리보기에서 바꾸는 계절 · 작업실 상태. null이면 실제 값을 따른다. 날씨 미리보기와 같은 구독을 쓴다 */
type Extra = { season: Season | null; closed: boolean | null };
let extra: Extra = { season: null, closed: null };
const setExtra = (e: Partial<Extra>) => { extra = { ...extra, ...e }; listeners.forEach(f => f()); };
const NO_EXTRA: Extra = { season: null, closed: null };
export const useExtraPreview = () => useSyncExternalStore(subscribe, () => extra, () => NO_EXTRA);
/** 미리보기 날씨마다 보일 예시 기온 */
const SAMPLE_TEMP: Record<string, number> = { 맑음: 18, 구름: 14, 비: 11, 눈: -2 };

/** 실제 지금 날씨(미리보기와 상관없이). 받기 전 · 받지 못했으면 null */
function useRealWeather() {
  const [w, setW] = useState<NowWeather | null>(null);
  useEffect(() => {
    let on = true;
    // 새로 받지 못하면 보던 날씨를 그대로 둔다
    const ask = () => { if (document.visibilityState === 'visible') void askWeather().then(x => { if (on && x) setW(x); }); };
    ask();
    // 화면을 켜 둔 채 시간이 지나거나 다른 탭에 있다 돌아와도 지금 날씨를 보인다
    const id = setInterval(ask, 60_000);
    document.addEventListener('visibilitychange', ask);
    return () => { on = false; clearInterval(id); document.removeEventListener('visibilitychange', ask); };
  }, []);
  return w;
}
/**
 * 장면이 따르는 날씨 · 시각 · 하늘빛. 미리보기 중이면 고른 날씨와 고른 때(해 시각 기준)로 바꾼다.
 * w는 받기 전 · 받지 못했으면 null, at · light는 화면이 열리기 전에는 null
 */
function useScene() {
  const real = useRealWeather(), p = usePreview(), now = useNow(), e = useExtraPreview();
  const rise = real?.rise ?? null, set = real?.set ?? null;
  const w: NowWeather | null = p ? { place: real?.place ?? '서울', sky: p.sky, temp: SAMPLE_TEMP[p.sky] ?? real?.temp ?? 0, day: true, rise, set } : real;
  const at = now ? (p ? previewNow(p.time, now.getTime(), rise, set) : now.getTime()) : null;
  const season = e.season ?? (now ? seasonOf(now) : null);
  return { w, at, season, light: at == null ? null : lightAt(at, rise, set) };
}
/** 불 켜는 때(해 지기 10분 전 ~ 해 뜬 뒤 10분)인지. 화면이 열리기 전에는 null (작업자가 낮 · 밤에 따라 나온다) */
export function useLamps(): boolean | null {
  const { light } = useScene();
  return light ? light.lamps : null;
}
/** 비 · 눈이 내리는지(미리보기 포함). 날씨를 받기 전 · 받지 못했으면 false (작업자는 비 · 눈이 오면 집에 있다) */
export function useFalling(): boolean {
  const { w } = useScene();
  return !!w && (ICON[w.sky] === 'rain' || ICON[w.sky] === 'snow');
}
/** 지금 시각. 화면이 열리기 전에는 null */
function useNow() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const id = setInterval(tick, 20_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/** 날씨 말을 안내판 그림 이름으로 (갤러리 달력도 쓴다) */
export const ICON: Record<string, string> = { 맑음: 'clear', 구름: 'cloudy', 안개: 'cloudy', 비: 'rain', 뇌우: 'rain', 눈: 'snow' };

export function ParkClock() {
  const { w, at, light } = useScene();
  const now = at == null ? null : new Date(at);
  const hour = now ? ((now.getHours() % 12) + now.getMinutes() / 60) * 30 : 0;
  const minute = now ? (now.getMinutes() + now.getSeconds() / 60) * 6 : 0;
  return (<>
    <span className="plan-clock" aria-hidden>
      <img src={`${ART}entrance-parkclock-v1.webp`} alt="" draggable={false} />
      {w?.sky === '눈' && <img src={`${ART}entrance-parkclock-v1-snow.webp`} alt="" draggable={false} />}
    </span>
    {/* 문자판 불빛은 장면의 어둡기를 받지 않도록 시계 밖에 같은 자리로 겹친다 */}
    {light?.lamps && <img className="plan-clock plan-clock-lit" src={`${ART}entrance-parkclock-v1-lit.webp`} alt="" aria-hidden draggable={false} />}
    {/* 바늘은 불빛 위에 둔다 (밤에도 보이게) */}
    {now && <span className="plan-clock plan-clock-top" aria-hidden><span className="plan-clock-hands">
      <img className="plan-clock-hand is-hour" src={`${ART}entrance-parkclock-hand-hour-v1.webp`} alt="" draggable={false} style={{ rotate: `${hour}deg` }} />
      <img className="plan-clock-hand is-minute" src={`${ART}entrance-parkclock-hand-minute-v1.webp`} alt="" draggable={false} style={{ rotate: `${minute}deg` }} />
    </span></span>}
  </>);
}

/**
 * 내리는 눈: 캔버스에 크기 · 빠르기 · 투명도 · 가장자리 번짐이 다른 눈송이를 그려, 좌우로 살랑이며 천천히 떨어뜨린다.
 * 가까운(큰) 눈송이일수록 빠르고 진하다. 화면 밖으로 나가면 위에서 다시 내린다. 움직임 줄이기 설정이면 멈춘 채로 둔다
 */
function SnowFall() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current, ctx = cv?.getContext('2d');
    if (!cv || !ctx) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    type Flake = { x: number; y: number; r: number; v: number; a: number; phase: number; sway: number; soft: number };
    // 눈송이 가장자리: 단단한 가운데에서 투명한 끝으로 번지는 정도(soft)를 눈송이마다 달리한다. 단계별로 미리 그려 두고 크기만 바꿔 찍는다
    const SOFT = [0.25, 0.4, 0.55, 0.7, 0.85];
    const sprites = SOFT.map(soft => {
      const c = document.createElement('canvas'), R = 32;
      c.width = c.height = R * 2;
      const g = c.getContext('2d')!, grad = g.createRadialGradient(R, R, 0, R, R, R);
      grad.addColorStop(0, 'rgb(255 255 255 / 1)');
      grad.addColorStop(1 - soft, 'rgb(255 255 255 / .95)');
      grad.addColorStop(Math.min(1 - soft / 2, 0.92), 'rgb(236 240 247 / .45)');
      grad.addColorStop(1, 'rgb(220 226 236 / 0)');
      g.fillStyle = grad; g.fillRect(0, 0, R * 2, R * 2);
      return c;
    });
    let w = 0, h = 0, flakes: Flake[] = [], raf = 0;
    const make = (y?: number): Flake => {
      const depth = Math.random();
      return { x: Math.random() * w, y: y ?? Math.random() * h, r: 1.4 + depth * 3.4, v: 0.4 + depth * 1, a: 0.6 + depth * 0.4, phase: Math.random() * Math.PI * 2, sway: 0.3 + Math.random() * 0.7, soft: Math.floor(Math.random() * SOFT.length) };
    };
    const size = () => {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      w = cv.clientWidth; h = cv.clientHeight;
      cv.width = w * dpr; cv.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      flakes = Array.from({ length: Math.round((w * h) / 5500) }, () => make());
    };
    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      for (const f of flakes) {
        // 번지는 끝자락만큼 크게 찍어, 단단한 가운데가 눈송이 크기(r)가 되게 한다
        const R = f.r / (1 - SOFT[f.soft] / 2);
        ctx.globalAlpha = f.a;
        ctx.drawImage(sprites[f.soft], f.x - R, f.y - R, R * 2, R * 2);
      }
    };
    const step = () => {
      for (const f of flakes) {
        f.phase += 0.012;
        f.y += f.v;
        f.x += Math.sin(f.phase) * f.sway * 0.5 + 0.15;
        if (f.y - f.r > h) Object.assign(f, make(-f.r * 2));
        if (f.x > w + 5) f.x = -5; else if (f.x < -5) f.x = w + 5;
      }
      draw();
      raf = requestAnimationFrame(step);
    };
    const ro = new ResizeObserver(() => { size(); if (still) draw(); });
    ro.observe(cv);
    size();
    if (still) draw(); else raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, []);
  return <canvas ref={ref} className="plan-fall is-snow" />;
}

/** 비 웅덩이: 돌바닥 앞쪽 띠에 흩어 놓는다. left는 화면 폭(%), bottom · 폭은 장면 높이(cqh), 물결은 웅덩이마다 두 번 엇갈려 퍼진다 */
const PUDDLES: { kind: 'a' | 'b' | 'c'; left: number; bottom: number; width: number; flip?: boolean }[] = [
  { kind: 'a', left: 17, bottom: 4, width: 20 },
  { kind: 'c', left: 40, bottom: 1.2, width: 16 },
  { kind: 'b', left: 64, bottom: 4.6, width: 18 },
  { kind: 'a', left: 86, bottom: 1.6, width: 17, flip: true },
];

function Puddles() {
  return PUDDLES.map((p, i) => (
    <span key={i} className={`plan-puddle${p.flip ? ' is-flip' : ''}`} style={{ left: `${p.left}%`, bottom: `${p.bottom}cqh`, width: `${p.width}cqh` }}>
      <img src={`${ART}entrance-puddle-${p.kind}-v1.webp`} alt="" draggable={false} />
      {[0, 1].map(k => (
        <img key={k} className="plan-ripple" src={`${ART}entrance-puddle-ripple-v1.webp`} alt="" draggable={false}
          style={{ left: `${30 + ((i * 23 + k * 37) % 40)}%`, animationDelay: `${-(i * 0.7 + k * 0.9)}s` }} />
      ))}
    </span>
  ));
}

/**
 * 빗방울이 튀는 자리: 단단한 면의 윗가장자리 [가로 가운데, 폭, 높이] (장면 가운데에서 가로 x, 건물 밑변에서 위로 y, 모두 cqh).
 * 건물 차양 윗면 · 처마 돌림띠 · 창 꽃 상자, 가로등 머리, 벤치 등받이, 날씨 안내판 · 시계 머리
 */
const EDGES: [number, number, number][] = [
  [0, 36, 18.1],
  [-10.4, 6, 22], [0.5, 6, 22], [11.2, 6, 22], [-10.4, 6, 33.4], [0.5, 6, 33.4], [11.2, 6, 33.4], [-10.4, 6, 44.8], [0.5, 6, 44.8], [11.2, 6, 44.8], [-10.4, 6, 56], [0.5, 6, 56], [11.2, 6, 56],
  [0, 50, 66.8],
  [-28.9, 3, 23.2], [29.1, 3, 23.2], [-40.5, 11, 7.6], [40.5, 11, 7.6], [-54.8, 9, 10.2], [-67, 4, 32.6],
];
/** 건물 밑변의 높이(장면 아래에서, cqh). building.css의 --base와 같다 */
const BASE = 12;

/**
 * 튀는 빗방울: 빗방울이 가장자리에 닿으면 작은 물방울 두세 개가 거꾸로(위로) 조금 튀어 올랐다가 떨어진다.
 * 그림을 쓰지 않고 캔버스에 짧은 선으로 그린다. 폭이 넓은 면일수록 자주 튄다. 움직임 줄이기 설정이면 그리지 않는다.
 * 색은 내리는 비와 같은 --rain(building.css)을 1초마다 다시 읽고, 굵기 · 진하기는 빗줄기 그림(가는 줄, 평균 진하기 약 30%)에 맞춘다
 */
function RainSplash() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current, ctx = cv?.getContext('2d');
    if (!cv || !ctx || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    type Drop = { x: number; y: number; vx: number; vy: number; life: number; max: number };
    let w = 0, h = 0, raf = 0, last = performance.now(), drops: Drop[] = [], color = '', readAt = -1e9;
    const total = EDGES.reduce((n, e) => n + e[1], 0);
    const size = () => {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      w = cv.clientWidth; h = cv.clientHeight;
      cv.width = w * dpr; cv.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const u = h / 100;
      // 1초에 가장자리 폭 1cqh마다 약 1.2번 닿는다
      const hits = total * 1.2 * dt;
      for (let n = Math.floor(hits) + Number(Math.random() < hits % 1); n > 0; n--) {
        let r = Math.random() * total, e = EDGES[0];
        for (const x of EDGES) { if ((r -= x[1]) <= 0) { e = x; break; } }
        const x = w / 2 + (e[0] + (Math.random() - 0.5) * e[1]) * u, y = h - (BASE + e[2]) * u;
        for (let k = 2 + Math.floor(Math.random() * 2); k > 0; k--) {
          const max = 0.25 + Math.random() * 0.2;
          drops.push({ x, y, vx: (Math.random() - 0.5) * 14 * u, vy: -(10 + Math.random() * 10) * u, life: 0, max });
        }
      }
      ctx.clearRect(0, 0, w, h);
      ctx.lineCap = 'round';
      if (now - readAt > 1000) { color = getComputedStyle(cv).getPropertyValue('--rain').trim() || 'rgb(64 74 92 / .95)'; readAt = now; }
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1, u * 0.1);
      drops = drops.filter(d => {
        d.life += dt;
        if (d.life >= d.max) return false;
        d.vy += 120 * u * dt;
        const px = d.x, py = d.y;
        d.x += d.vx * dt; d.y += d.vy * dt;
        ctx.globalAlpha = 0.45 * (1 - (d.life / d.max) ** 2);
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(d.x + (d.x - px) * 2, d.y + (d.y - py) * 2); ctx.stroke();
        return true;
      });
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(step);
    };
    const ro = new ResizeObserver(size);
    ro.observe(cv);
    size();
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, []);
  return <canvas ref={ref} className="plan-splashes" />;
}

/**
 * 장면 전체의 날씨 · 하늘빛: 입구(부모)에 data-sky(clear · cloudy · rain · snow), 어두울 때 data-night, 불 켜는 때 data-lamps,
 * 계절 data-season(spring · summer · autumn · winter), 하늘빛 변수(--tint-top 등)를 달고,
 * 비 · 눈 내리는 층, 젖은 건물 덧그림, 불 켜는 때의 가로등 불빛을 그린다
 */
export function WeatherScene() {
  const { w, light, season } = useScene();
  const ref = useRef<HTMLSpanElement>(null);
  const sky = w ? ICON[w.sky] ?? 'cloudy' : null;
  const lamps = !!light?.lamps, vars = light?.vars;
  useEffect(() => {
    const el = ref.current?.parentElement;
    if (!el) return;
    if (sky) el.dataset.sky = sky; else delete el.dataset.sky;
    if (light?.dark) el.dataset.night = ''; else delete el.dataset.night;
    if (lamps) el.dataset.lamps = ''; else delete el.dataset.lamps;
    if (season) el.dataset.season = season;
    for (const [k, v] of Object.entries(vars ?? {})) el.style.setProperty(k, v);
  }, [sky, light?.dark, lamps, season, vars]);
  const night = lamps;
  return (
    <span ref={ref} className="plan-weather" aria-hidden>
      {sky === 'rain' && <>
        <img className="plan-wet" src={`${ART}entrance-boutique-v2-wet.webp`} alt="" draggable={false} />
        <Puddles />
        <RainSplash />
        <span className="plan-fall is-rain" />
      </>}
      {sky === 'snow' && <SnowFall />}
      {night && <><span className="plan-glow is-left" /><span className="plan-glow is-right" /></>}
    </span>
  );
}

const WEEKDAY = ['일', '월', '화', '수', '목', '금', '토'];

/** 주간 날씨 창: 오늘부터 7일. week는 받기 전 undefined, 받지 못했으면 null. 기온 막대는 그 주의 가장 낮은 · 높은 기온 사이에 놓는다 */
function WeekDialog({ dialog, week }: { dialog: RefObject<HTMLDialogElement | null>; week: WeekWeather | null | undefined }) {
  const lo = week ? Math.min(...week.days.map(x => x.min)) : 0, hi = week ? Math.max(...week.days.map(x => x.max)) : 0;
  const at = (t: number) => `${hi > lo ? ((t - lo) / (hi - lo)) * 100 : 50}%`;
  return (
    <dialog ref={dialog} className="week-weather" aria-labelledby="week-weather-title" onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
      <div className="dialog-top">
        <h2 id="week-weather-title">주간 날씨{week && <small>{week.place}</small>}</h2>
        <button type="button" className="close" aria-label="닫기" onClick={() => dialog.current?.close()}>×</button>
      </div>
      {week === undefined && <p className="week-weather-note">날씨를 받아 오고 있어요.</p>}
      {week === null && <p className="week-weather-note">지금은 날씨를 받아 오지 못했어요. 잠시 뒤 다시 열어 주세요.</p>}
      {week && <ol className="week-weather-days">
        {week.days.map((x, i) => (
          <li key={x.date} data-today={i === 0 || undefined}>
            <b>{i === 0 ? '오늘' : i === 1 ? '내일' : WEEKDAY[new Date(`${x.date}T00:00:00`).getDay()]}</b>
            <small>{Number(x.date.slice(5, 7))}.{Number(x.date.slice(8, 10))}</small>
            <img src={`${ART}entrance-weather-icon-${ICON[x.sky] ?? 'cloudy'}-v1.webp`} alt="" draggable={false} />
            <span>{x.sky}</span>
            <em>{x.rain ? `${x.rain}%` : ''}</em>
            <span className="week-weather-temp">
              <i>{x.min}°</i>
              <span className="week-weather-bar" aria-hidden><span style={{ left: at(x.min), right: `calc(100% - ${at(x.max)})` }} /></span>
              <i>{x.max}°</i>
            </span>
          </li>
        ))}
      </ol>}
    </dialog>
  );
}

/** 날씨 안내판. 누르면 주간 날씨 창을 연다. 주간 예보는 열 때 받고, 한 시간이 지났거나 날이 바뀌었거나 받지 못했으면 다시 받는다(미리보기와 상관없이 실제 예보) */
export function WeatherBoard() {
  const { w } = useScene();
  const dialog = useRef<HTMLDialogElement>(null);
  const [week, setWeek] = useState<WeekWeather | null | undefined>(undefined);
  const got = useRef(0);
  const open = () => {
    dialog.current?.showModal();
    const sameHour = Math.floor(got.current / WEEK_MS) === Math.floor(Date.now() / WEEK_MS); // 정각에 바뀌므로 날이 바뀐 것도 함께 걸린다
    if (week && sameHour) return;
    if (!week) setWeek(undefined);
    // 새로 받는 동안과 받지 못했을 때는 보던 예보를 그대로 둔다
    void askWeek().then(x => { if (x) got.current = Date.now(); setWeek(was => x ?? was ?? null); });
  };
  return (<>
    <button type="button" className="plan-board" aria-label={w ? `${w.place} ${w.sky} ${w.temp}도, 주간 날씨 보기` : '주간 날씨 보기'} onClick={open}>
      <img src={`${ART}entrance-weather-board-v1.webp`} alt="" draggable={false} />
      {w?.sky === '눈' && <img src={`${ART}entrance-weather-board-v1-snow.webp`} alt="" draggable={false} />}
    </button>
    <WeekDialog dialog={dialog} week={week} />
    {/* 종이 면: 안에서 불이 켜지는 아이보리 면으로 본다. 장면의 어둡기를 받지 않도록 안내판 밖에 같은 자리로 겹치고, 불 켜는 때에만 면이 빛난다 */}
    <span className="plan-board plan-board-face" aria-hidden>
      <span className="plan-board-light" />
      {w && <span className="plan-board-text">
        <small>{w.place}</small>
        <span><img src={`${ART}entrance-weather-icon-${ICON[w.sky] ?? 'cloudy'}-v1.webp`} alt="" draggable={false} />{w.sky}</span>
        <b>{w.temp}°</b>
      </span>}
    </span>
  </>);
}

const SKIES = ['맑음', '구름', '비', '눈'] as const;
const SEASONS: [Season, string][] = [['spring', '봄'], ['summer', '여름'], ['autumn', '가을'], ['winter', '겨울']];
const TIMES = Object.keys(PREVIEW_TIMES) as PreviewTime[];

/** 실제 지금이 미리보기의 어느 때에 가장 가까운지 (처음 고를 때 이어받는다) */
function nearestTime(now: number, rise: number | null, set: number | null): PreviewTime {
  const gap = (t: PreviewTime) => { const d = Math.abs(previewNow(t, now, rise, set) - now) % 86_400_000; return Math.min(d, 86_400_000 - d); };
  return TIMES.reduce((a, b) => (gap(b) < gap(a) ? b : a));
}

/** 주인 전용 도구: 오른쪽 아래에 컨시어지 리허설로 가는 버튼과 날씨 미리보기를 둔다. 날씨 미리보기 버튼을 누르면 날씨와 때(새벽 · 낮 · 노을 · 저녁 · 밤)를 골라 장면을 바꿔 본다. 저장하지 않으며 다른 화면으로 가면 풀린다 */
export function WeatherPreview() {
  const p = usePreview(), real = useRealWeather(), now = useNow(), e = useExtraPreview();
  const [open, setOpen] = useState(false);
  useEffect(() => () => { setPreview(null); setExtra({ season: null, closed: null }); }, []);
  // 처음 고를 때는 실제 하늘과 때를 이어받아, 밤에 「비」를 고르면 비 오는 밤이 된다
  const base = p ?? { sky: real?.sky ?? '맑음', time: now ? nearestTime(now.getTime(), real?.rise ?? null, real?.set ?? null) : '낮' };
  const pick = (sky: string) => setPreview({ ...base, sky });
  return (
    <div className="plan-preview" data-open={open || undefined}>
      {open && <div className="plan-preview-panel" role="group" aria-label="날씨 미리보기">
        <button type="button" className="plan-preview-chip" aria-pressed={!p && !e.season && e.closed == null} onClick={() => { setPreview(null); setExtra({ season: null, closed: null }); }}>지금 날씨</button>
        {SKIES.map(sky => (
          <button key={sky} type="button" className="plan-preview-chip" aria-pressed={p?.sky === sky} onClick={() => pick(sky)}>{sky}</button>
        ))}
        <span className="plan-preview-gap" aria-hidden />
        {TIMES.map(time => (
          <button key={time} type="button" className="plan-preview-chip" aria-pressed={!!p && p.time === time} onClick={() => setPreview({ ...base, time })}>{time}</button>
        ))}
        <span className="plan-preview-gap" aria-hidden />
        {SEASONS.map(([k, label]) => (
          <button key={k} type="button" className="plan-preview-chip" aria-pressed={e.season === k} onClick={() => setExtra({ season: k })}>{label}</button>
        ))}
        <span className="plan-preview-gap" aria-hidden />
        <button type="button" className="plan-preview-chip" aria-pressed={e.closed === true} onClick={() => setExtra({ closed: e.closed === true ? null : true })}>작업실 CLOSED</button>
      </div>}
      <div className="plan-preview-row">
      <Link className="plan-preview-toggle" href="/ai/rehearsal">
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden>
          <path d="M4 17h16M5.5 17a6.5 6.5 0 0 1 13 0M12 10.5V8.5M10.5 8.5h3M3 20h18" />
        </svg>
        컨시어지 리허설
      </Link>
      <button type="button" className="plan-preview-toggle" aria-expanded={open} onClick={() => setOpen(o => !o)}>
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden>
          <circle cx="9" cy="9" r="3.2" /><path d="M9 2.5v1.4M9 14.1v1.4M2.5 9h1.4M14.1 9h1.4M4.4 4.4l1 1M12.6 12.6l1 1M4.4 13.6l1-1M12.6 5.4l1-1" />
          <path d="M11 20.5h7.5a3.5 3.5 0 0 0 0-7 4.6 4.6 0 0 0-8.8 1.3A2.9 2.9 0 0 0 11 20.5z" fill="var(--white)" />
        </svg>
        날씨 미리보기
      </button>
      </div>
    </div>
  );
}
