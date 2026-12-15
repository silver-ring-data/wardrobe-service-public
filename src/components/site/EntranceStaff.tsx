'use client';
// 입구의 작업자 넷 (이슈 #297). 작업실이 닫혀 있으면(설정 「작업실 OPEN · CLOSED」) 프레싱 룸 다람쥐 · 아틀리에 여우 ·
// 스튜디오 너구리 · 상담실 부엉이가 입구 돌바닥에 나와 자기 길을 오가며 걷다가 잠깐씩 서서 쉰다.
// 걷는 두 장(walk-a · walk-b)을 번갈아 보이고, 왼쪽으로 갈 때는 좌우를 뒤집는다. 서 있을 때는 정면 그림(stand)이다.
// 처음에는 길의 시작점에 선 모습으로 그리고, 화면이 열린 뒤에 자리를 흩어 걷기 시작한다(서버에서 그린 화면과 어긋나지 않게). 움직임 줄이기 설정이면 제자리에 서 있기만 한다.
import { useEffect, useRef } from 'react';
import { useExtraPreview } from './EntranceWeather';

const ART = '/interiors/';

/** 작업자마다 오가는 길: 장면 가운데에서 가로 from ~ to(cqh), 건물 밑변에서 아래로 depth(cqh, 클수록 앞), 걷는 빠르기(cqh/초). 뒤(depth가 작은) 쪽부터 그린다 */
const STAFF = [
  { key: 'fox', from: -52, to: -12, depth: 5, speed: 5.4 },
  { key: 'raccoon', from: 14, to: 54, depth: 6.2, speed: 4.6 },
  { key: 'squirrel', from: -84, to: -40, depth: 8, speed: 4.2 },
  { key: 'owl', from: 44, to: 84, depth: 8.6, speed: 3.6 },
] as const;

/** 한 걸음 그림을 바꾸는 간격(초) · 서서 쉬는 시간(초) */
const STEP = 0.28, REST: [number, number] = [1.6, 4.5];

type Walker = { x: number; target: number; rest: number; left: boolean; t: number };
const between = ([a, b]: [number, number]) => a + Math.random() * (b - a);

export function StaffWalk({ closed }: { closed: boolean }) {
  const e = useExtraPreview();
  const show = e.closed ?? closed;
  const refs = useRef<(HTMLSpanElement | null)[]>([]);
  useEffect(() => {
    if (!show) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const walkers: Walker[] = STAFF.map(s => {
      const x = s.from + Math.random() * (s.to - s.from);
      return { x, target: x, rest: Math.random() * 2, left: Math.random() < 0.5, t: 0 };
    });
    const paint = () => walkers.forEach((w, i) => {
      const el = refs.current[i];
      if (!el) return;
      el.style.left = `calc(50% + ${w.x.toFixed(2)}cqh)`;
      el.dataset.pose = w.rest > 0 ? 'stand' : Math.floor(w.t / STEP) % 2 ? 'b' : 'a';
      if (w.left && w.rest <= 0) el.dataset.left = ''; else delete el.dataset.left;
    });
    if (still) { walkers.forEach(w => { w.rest = 1; }); paint(); return; }
    let raf = 0, last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      walkers.forEach((w, i) => {
        const s = STAFF[i];
        if (w.rest > 0) {
          w.rest -= dt;
          if (w.rest <= 0) {
            // 쉬고 나면 자기 길 안에서 새 자리를 골라 걷기 시작한다 (너무 가까운 자리는 고르지 않는다)
            let next = w.x;
            while (Math.abs(next - w.x) < 8) next = s.from + Math.random() * (s.to - s.from);
            w.target = next; w.left = next < w.x; w.t = 0;
          }
          return;
        }
        w.t += dt;
        const move = s.speed * dt;
        if (Math.abs(w.target - w.x) <= move) { w.x = w.target; w.rest = between(REST); }
        else w.x += w.left ? -move : move;
      });
      paint();
      raf = requestAnimationFrame(step);
    };
    paint();
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [show]);
  if (!show) return null;
  return STAFF.map((s, i) => (
    <span key={s.key} ref={el => { refs.current[i] = el; }} className="plan-staff" data-pose="stand" aria-hidden
      style={{ left: `calc(50% + ${s.from}cqh)`, bottom: `calc(var(--base) - ${s.depth}cqh)` }}>
      {(['walk-a', 'walk-b', 'stand'] as const).map(k => <img key={k} className={`is-${k}`} src={`${ART}entrance-staff-${s.key}-${k}-v2.webp`} alt="" draggable={false} />)}
    </span>
  ));
}
