'use client';
// 입구의 작업자 넷 (이슈 #297). 작업실이 닫혀 있으면(설정 「작업실 OPEN · CLOSED」) 프레싱 룸 다람쥐 · 아틀리에 여우 ·
// 스튜디오 너구리 · 상담실 부엉이가 입구 돌바닥에 나와 자기 길을 오가며 걷다가 잠깐씩 서서 쉰다.
// 걷는 두 장(walk-a · walk-b)을 번갈아 보이고, 왼쪽으로 갈 때는 좌우를 뒤집는다. 서 있을 때는 정면 그림(stand)이다.
// 다람쥐는 낮에, 여우 · 너구리 · 부엉이는 밤(불 켜는 때)에 나오고, 그 밖의 때에는 집에 있다(집 창에 불이 켜진다, building.css의 data-closed).
// 비 · 눈이 오면 작업실이 닫혀 있어도 아무도 나오지 않고 집에 있다(2026-12-17).
// 걸을 때는 걸음마다 몸이 살짝 오르내리고(building.css), 걸음마다 빠르기를 조금씩 달리해 기계처럼 같은 속도로 오가지 않게 한다.
// 처음에는 길의 시작점에 선 모습으로 그리고, 화면이 열린 뒤에 자리를 흩어 걷기 시작한다(서버에서 그린 화면과 어긋나지 않게). 움직임 줄이기 설정이면 제자리에 서 있기만 한다.
import { useEffect, useRef } from 'react';
import { useExtraPreview, useFalling, useLamps } from './EntranceWeather';

const ART = '/interiors/';

/** 작업자마다 오가는 길: 장면 가운데에서 가로 from ~ to(cqh), 건물 밑변에서 아래로 depth(cqh, 클수록 앞), 걷는 빠르기(cqh/초). 뒤(depth가 작은) 쪽부터 그린다 */
const STAFF = [
  { key: 'fox', from: -52, to: -12, depth: 5, speed: 5.4, night: true },
  { key: 'raccoon', from: 14, to: 54, depth: 6.2, speed: 4.6, night: true },
  { key: 'squirrel', from: -84, to: -40, depth: 8, speed: 4.2, night: false },
  { key: 'owl', from: 44, to: 84, depth: 8.6, speed: 3.6, night: true },
] as const;

/** 한 걸음 그림을 바꾸는 간격(초) · 서서 쉬는 시간(초) */
const STEP = 0.28, REST: [number, number] = [1.6, 4.5];

type Walker = { x: number; target: number; rest: number; left: boolean; t: number; pace: number };
const between = ([a, b]: [number, number]) => a + Math.random() * (b - a);

/** 입구에 내보낼 작업자. 걷는 모습이 기계적이라 그림(큰 그림 · 앉은 자세)을 다시 받을 때까지 아무도 내보내지 않는다(2026-12-17).
 *  다시 내보낼 때는 이름을 넣는다: ['squirrel', 'fox', 'raccoon', 'owl']. 집 창 불빛 · 1층 불 끄기(data-closed)는 그대로 돈다 */
const ON_STAGE: readonly string[] = [];

export function StaffWalk({ closed }: { closed: boolean }) {
  const e = useExtraPreview();
  const show = e.closed ?? closed, lamps = useLamps(), falling = useFalling();
  // 낮 동물은 낮에, 밤 동물은 밤에 나온다. 낮 · 밤을 알기 전(화면이 열리기 전)과 비 · 눈이 올 때는 아무도 나오지 않는다
  const out = show && lamps != null && !falling ? STAFF.filter(s => ON_STAGE.includes(s.key) && s.night === lamps) : [];
  const keys = out.map(s => s.key).join();
  const refs = useRef<(HTMLSpanElement | null)[]>([]);
  const anchor = useRef<HTMLSpanElement>(null);
  // 작업실이 닫혀 있으면 입구에 data-closed를 달아 작업자 집 창에 불을 켜고, 밤이면 1층 불을 끈다
  useEffect(() => {
    const el = anchor.current?.parentElement;
    if (!el) return;
    if (show) el.dataset.closed = ''; else delete el.dataset.closed;
  }, [show]);
  useEffect(() => {
    const STAFF = out;
    if (!STAFF.length) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const walkers: Walker[] = STAFF.map(s => {
      const x = s.from + Math.random() * (s.to - s.from);
      return { x, target: x, rest: Math.random() * 2, left: Math.random() < 0.5, t: 0, pace: 1 };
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
            w.target = next; w.left = next < w.x; w.t = 0; w.pace = between([0.75, 1.2]);
          }
          return;
        }
        w.t += dt;
        // 걷기 시작과 멈출 때는 천천히 (처음 0.6초 동안 빨라지고, 남은 거리 3cqh 안에서 느려진다)
        const ease = Math.min(1, 0.4 + w.t / 1, 0.35 + Math.abs(w.target - w.x) / 3);
        const move = s.speed * w.pace * ease * dt;
        if (Math.abs(w.target - w.x) <= move) { w.x = w.target; w.rest = between(REST); }
        else w.x += w.left ? -move : move;
      });
      paint();
      raf = requestAnimationFrame(step);
    };
    paint();
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [keys]); // eslint-disable-line react-hooks/exhaustive-deps
  return <><span ref={anchor} hidden />{out.map((s, i) => (
    <span key={s.key} ref={el => { refs.current[i] = el; }} className="plan-staff" data-pose="stand" aria-hidden
      style={{ left: `calc(50% + ${s.from}cqh)`, bottom: `calc(var(--base) - ${s.depth}cqh)` }}>
      {(['walk-a', 'walk-b', 'stand'] as const).map(k => <img key={k} className={`is-${k}`} src={`${ART}entrance-staff-${s.key}-${k}-v2.webp`} alt="" draggable={false} />)}
    </span>
  ))}</>;
}
