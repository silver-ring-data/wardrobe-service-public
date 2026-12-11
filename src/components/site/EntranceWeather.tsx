'use client';
// 입구의 공원 시계 · 날씨 안내판 (이슈 #212). 지금 날씨는 Open-Meteo에서 받고(src/lib/weather.ts의 nowWeather), 화면 하나에서 한 번만 묻는다.
// 시계 바늘은 브라우저 시각으로 돌린다. 서버에서 그린 화면과 어긋나지 않도록 바늘과 날씨는 화면이 열린 뒤에 그린다.
// 밤에는 시계 문자판에 불을 켜고, 눈이 오면 시계 · 안내판에 눈을 얹는다.
// 장면 전체의 날씨(흐린 하늘 · 비 · 눈 · 밤)는 WeatherScene이 입구에 data-sky · data-night를 달아 CSS로 바꾼다.
// 주인에게는 오른쪽 아래에 날씨 미리보기 버튼을 두어, 실제 날씨와 상관없이 날씨 · 밤 장면을 바꿔 볼 수 있게 한다.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { entranceWeather } from '@/app/entrance-actions';
import type { NowWeather } from '@/lib/weather';

const ART = '/interiors/';
let asked: Promise<NowWeather | null> | null = null;
const askWeather = () => (asked ??= entranceWeather().catch(() => null));

/** 주인의 날씨 미리보기. null이면 실제 날씨를 보인다. 시계 · 안내판이 함께 따르도록 모듈에 하나만 둔다 */
type Preview = { sky: string; night: boolean } | null;
let preview: Preview = null;
const listeners = new Set<() => void>();
const setPreview = (p: Preview) => { preview = p; listeners.forEach(f => f()); };
const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
const usePreview = () => useSyncExternalStore(subscribe, () => preview, () => null);
/** 미리보기 날씨마다 보일 예시 기온 */
const SAMPLE_TEMP: Record<string, number> = { 맑음: 18, 구름: 14, 비: 11, 눈: -2 };

/** 실제 지금 날씨(미리보기와 상관없이). 받기 전 · 받지 못했으면 null */
function useRealWeather() {
  const [w, setW] = useState<NowWeather | null>(null);
  useEffect(() => { let on = true; void askWeather().then(x => { if (on) setW(x); }); return () => { on = false; }; }, []);
  return w;
}
/** 지금 날씨. 받기 전 · 받지 못했으면 null. 미리보기 중이면 그 날씨로 바꿔 돌려준다 */
function useWeather() {
  const w = useRealWeather();
  const p = usePreview();
  if (!p) return w;
  return { place: w?.place ?? '서울', sky: p.sky, temp: SAMPLE_TEMP[p.sky] ?? w?.temp ?? 0, day: !p.night };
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
/** 날씨를 받지 못했으면 브라우저 시각으로 밤(18시 ~ 6시)을 가린다 */
const isNight = (w: NowWeather | null, now: Date | null) => (w ? !w.day : now ? now.getHours() >= 18 || now.getHours() < 6 : false);

/** 날씨 말을 안내판 그림 이름으로 */
const ICON: Record<string, string> = { 맑음: 'clear', 구름: 'cloudy', 안개: 'cloudy', 비: 'rain', 뇌우: 'rain', 눈: 'snow' };

export function ParkClock() {
  const w = useWeather(), now = useNow();
  const hour = now ? ((now.getHours() % 12) + now.getMinutes() / 60) * 30 : 0;
  const minute = now ? (now.getMinutes() + now.getSeconds() / 60) * 6 : 0;
  return (
    <span className="plan-clock" aria-hidden>
      <img src={`${ART}entrance-parkclock-v1.webp`} alt="" draggable={false} />
      {isNight(w, now) && <img src={`${ART}entrance-parkclock-v1-lit.webp`} alt="" draggable={false} />}
      {w?.sky === '눈' && <img src={`${ART}entrance-parkclock-v1-snow.webp`} alt="" draggable={false} />}
      {now && <span className="plan-clock-hands">
        <img className="plan-clock-hand is-hour" src={`${ART}entrance-parkclock-hand-hour-v1.webp`} alt="" draggable={false} style={{ rotate: `${hour}deg` }} />
        <img className="plan-clock-hand is-minute" src={`${ART}entrance-parkclock-hand-minute-v1.webp`} alt="" draggable={false} style={{ rotate: `${minute}deg` }} />
      </span>}
    </span>
  );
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

/** 장면 전체의 날씨: 입구(부모)에 data-sky(clear · cloudy · rain · snow) · data-night를 달고, 비 · 눈 내리는 층, 젖은 건물 덧그림, 밤의 가로등 불빛을 그린다 */
export function WeatherScene() {
  const w = useWeather(), now = useNow();
  const ref = useRef<HTMLSpanElement>(null);
  const sky = w ? ICON[w.sky] ?? 'cloudy' : null;
  const night = isNight(w, now);
  useEffect(() => {
    const el = ref.current?.parentElement;
    if (!el) return;
    if (sky) el.dataset.sky = sky; else delete el.dataset.sky;
    if (night) el.dataset.night = ''; else delete el.dataset.night;
  }, [sky, night]);
  return (
    <span ref={ref} className="plan-weather" aria-hidden>
      {sky === 'rain' && <>
        <img className="plan-wet" src={`${ART}entrance-boutique-v2-wet.webp`} alt="" draggable={false} />
        <Puddles />
        <span className="plan-fall is-rain" />
      </>}
      {sky === 'snow' && <SnowFall />}
      {night && <><span className="plan-glow is-left" /><span className="plan-glow is-right" /></>}
    </span>
  );
}

export function WeatherBoard() {
  const w = useWeather();
  return (
    <span className="plan-board" role="img" aria-label={w ? `${w.place} ${w.sky} ${w.temp}도` : '날씨 안내판'}>
      <img src={`${ART}entrance-weather-board-v1.webp`} alt="" draggable={false} />
      {w?.sky === '눈' && <img src={`${ART}entrance-weather-board-v1-snow.webp`} alt="" draggable={false} />}
      {w && <span className="plan-board-text" aria-hidden>
        <small>{w.place}</small>
        <span><img src={`${ART}entrance-weather-icon-${ICON[w.sky] ?? 'cloudy'}-v1.webp`} alt="" draggable={false} />{w.sky}</span>
        <b>{w.temp}°</b>
      </span>}
    </span>
  );
}

const SKIES = ['맑음', '구름', '비', '눈'] as const;

/** 주인 전용 날씨 미리보기: 오른쪽 아래 버튼을 누르면 날씨 · 밤을 골라 장면을 바꿔 본다. 저장하지 않으며 다른 화면으로 가면 풀린다 */
export function WeatherPreview() {
  const p = usePreview(), real = useRealWeather(), now = useNow();
  const [open, setOpen] = useState(false);
  useEffect(() => () => setPreview(null), []);
  // 처음 고를 때는 실제 낮 · 밤과 하늘을 이어받아, 밤에 「비」를 고르면 비 오는 밤이 된다
  const base = p ?? { sky: real?.sky ?? '맑음', night: isNight(real, now) };
  const pick = (sky: string) => setPreview({ ...base, sky });
  return (
    <div className="plan-preview" data-open={open || undefined}>
      {open && <div className="plan-preview-panel" role="group" aria-label="날씨 미리보기">
        <button type="button" className="plan-preview-chip" aria-pressed={!p} onClick={() => setPreview(null)}>지금 날씨</button>
        {SKIES.map(sky => (
          <button key={sky} type="button" className="plan-preview-chip" aria-pressed={p?.sky === sky} onClick={() => pick(sky)}>{sky}</button>
        ))}
        <button type="button" className="plan-preview-chip" aria-pressed={base.night}
          onClick={() => setPreview({ ...base, night: !base.night })}>밤</button>
      </div>}
      <button type="button" className="plan-preview-toggle" aria-expanded={open} onClick={() => setOpen(o => !o)}>
        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden>
          <circle cx="9" cy="9" r="3.2" /><path d="M9 2.5v1.4M9 14.1v1.4M2.5 9h1.4M14.1 9h1.4M4.4 4.4l1 1M12.6 12.6l1 1M4.4 13.6l1-1M12.6 5.4l1-1" />
          <path d="M11 20.5h7.5a3.5 3.5 0 0 0 0-7 4.6 4.6 0 0 0-8.8 1.3A2.9 2.9 0 0 0 11 20.5z" fill="var(--white)" />
        </svg>
        날씨 미리보기
      </button>
    </div>
  );
}
