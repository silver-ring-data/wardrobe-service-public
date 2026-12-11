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

/** 지금 날씨. 받기 전 · 받지 못했으면 null. 미리보기 중이면 그 날씨로 바꿔 돌려준다 */
function useWeather() {
  const [w, setW] = useState<NowWeather | null>(null);
  const p = usePreview();
  useEffect(() => { let on = true; void askWeather().then(x => { if (on) setW(x); }); return () => { on = false; }; }, []);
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
        <span className="plan-fall is-rain" />
      </>}
      {sky === 'snow' && <span className="plan-fall is-snow" />}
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
  const p = usePreview();
  const [open, setOpen] = useState(false);
  useEffect(() => () => setPreview(null), []);
  const pick = (sky: string) => setPreview({ sky, night: p?.night ?? false });
  return (
    <div className="plan-preview" data-open={open || undefined}>
      {open && <div className="plan-preview-panel" role="group" aria-label="날씨 미리보기">
        <button type="button" className="plan-preview-chip" aria-pressed={!p} onClick={() => setPreview(null)}>지금 날씨</button>
        {SKIES.map(sky => (
          <button key={sky} type="button" className="plan-preview-chip" aria-pressed={p?.sky === sky} onClick={() => pick(sky)}>{sky}</button>
        ))}
        <button type="button" className="plan-preview-chip" aria-pressed={!!p?.night} disabled={!p}
          onClick={() => p && setPreview({ ...p, night: !p.night })}>밤</button>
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
