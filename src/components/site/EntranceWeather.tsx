'use client';
// 입구의 시계탑 · 날씨 안내판 (이슈 #212). 지금 날씨는 Open-Meteo에서 받고(src/lib/weather.ts의 nowWeather), 화면 하나에서 한 번만 묻는다.
// 시계탑 바늘은 브라우저 시각으로 돌린다. 서버에서 그린 화면과 어긋나지 않도록 바늘과 날씨는 화면이 열린 뒤에 그린다.
// 밤에는 시계탑 문자판에 불을 켜고, 눈이 오면 시계탑 · 안내판에 눈을 얹는다.
import { useEffect, useState } from 'react';
import { entranceWeather } from '@/app/entrance-actions';
import type { NowWeather } from '@/lib/weather';

const ART = '/interiors/';
let asked: Promise<NowWeather | null> | null = null;
const askWeather = () => (asked ??= entranceWeather().catch(() => null));

/** 지금 날씨. 받기 전 · 받지 못했으면 null */
function useWeather() {
  const [w, setW] = useState<NowWeather | null>(null);
  useEffect(() => { let on = true; void askWeather().then(x => { if (on) setW(x); }); return () => { on = false; }; }, []);
  return w;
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

export function ClockTower() {
  const w = useWeather(), now = useNow();
  const hour = now ? ((now.getHours() % 12) + now.getMinutes() / 60) * 30 : 0;
  const minute = now ? (now.getMinutes() + now.getSeconds() / 60) * 6 : 0;
  return (
    <span className="plan-tower" aria-hidden>
      <img src={`${ART}entrance-clocktower-v1.webp`} alt="" draggable={false} />
      {isNight(w, now) && <img src={`${ART}entrance-clocktower-v1-lit.webp`} alt="" draggable={false} />}
      {w?.sky === '눈' && <img src={`${ART}entrance-clocktower-v1-snow.webp`} alt="" draggable={false} />}
      {now && <>
        <img className="plan-tower-hand is-hour" src={`${ART}entrance-clocktower-hand-hour-v1.webp`} alt="" draggable={false} style={{ rotate: `${hour}deg` }} />
        <img className="plan-tower-hand is-minute" src={`${ART}entrance-clocktower-hand-minute-v1.webp`} alt="" draggable={false} style={{ rotate: `${minute}deg` }} />
      </>}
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
