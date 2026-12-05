'use client';
/* eslint-disable @next/next/no-img-element -- 매장 그림 (public/interiors, 미리 줄여 둔 파일) */
// 컨시어지 상단의 상담실 무대: 화면 폭 전체에 걸친 띠. 작업실 넷의 문과 가운데 담당 스타일리스트.
// 벽은 룩북 벽 그림(salon-wall-tile)이고, 위 몰딩은 가로 반복 타일이다. 방 · 의자는 투명 조각으로 얹는다.
// 아래 내용 칸이 책상 위다. 무대 아래는 책상 먼 모서리, 그 뒤로 바닥이 보이고 방 문은 바닥에 선다. 스타일리스트는 책상 뒤에 앉아 앞발을 책상에 올린다.
// 작업실 문은 평소 닫혀 있다. 일을 맡기면 스타일리스트가 옷 꾸러미를 들고 그 문까지 걸어가 건네고 돌아오며,
// 그 뒤로 문에 「작업 중」 팻말이 걸린다. 결과가 오면 그 문이 잠깐 열렸다 닫히며 팻말 대신 문 왼쪽 바닥에 리본 상자가 놓인다.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { DEPTS, type Dept } from './ConsultParts';

const ART = '/interiors/';
const RABBIT = `${ART}consult-stylist-rabbit-`;
/** 방 자리: 무대 가운데에서 방 가운데까지 (px). 방 그림은 consult-room-<부서>-{closed,open}-v1 */
const DOORS: [Dept, number][] = [['pressing', -330], ['atelier', -185], ['studio', 185], ['private', 330]];
const DOOR_X = Object.fromEntries(DOORS) as Record<Dept, number>;
/** 앉은 자세: 기본 · 반쯤 감은 눈 · 감은 눈 · 귀 기울이기 · 답장 쓰기 */
const SEATED = ['0-v3', '1-v3', '2-v3', 'ear-v2', 'write-v2'] as const;
type Seat = 0 | 1 | 2 | 3 | 4;
/** 눈 깜빡임: 뜬 눈 → 반쯤 → 감은 눈 → 반쯤 → 뜬 눈 */
const BLINK: [Seat, number][] = [[1, 0], [2, 55], [1, 130], [0, 185]];
/** 걷는 그림 (오른쪽을 보고 가고 왼쪽을 보고 돌아온다. 왼쪽 방이면 좌우를 뒤집는다). 숫자는 한 장을 보여 주는 시간(ms) */
const CARRY: [string, number][] = [['carry-step-a-v2', 150], ['carry-pass-v2', 100], ['carry-step-b-v2', 150], ['carry-pass-v2', 100]];
const BACK: [string, number][] = [['return-step-v2', 160], ['return-pass-v2', 120]];
const HAND: [string, number][] = [['handover-v2', 220], ['handover-offer-v2', 180], ['release-v2', 200]];
const WALK_FRAMES = [...new Set([...CARRY, ...BACK, ...HAND].map(([f]) => f))];
/** 걷는 빠르기 (px/초)와 문 앞에서 멈추는 자리 (방 가운데에서 무대 가운데 쪽으로) */
const SPEED = 140;
const STOP = 70;

type Walk = { dept: Dept; x: number; dur: number; frame: string; door: boolean };
/** 지금 상담의 기록 수: 같은 상담에서 수가 늘면 새 일 · 새 말 · 새 결과로 본다 (상담을 바꾼 것은 치지 않는다). dept는 마지막으로 맡긴 작업실, doneDept는 마지막으로 끝난 작업실 */
export type StageLog = { talk: number; depts: number; dept?: Dept; mine: number; done: number; doneDept?: Dept };
/** 결과가 올 때 문이 열려 있는 시간 (ms) */
const OUT_MS = 700;

/**
 * signs: 문마다 작업 중(work) · 결과 도착(ready). log · writing · stylist · onHome: 상담 안에서만.
 * 스타일리스트를 누르면 담당 카드(card)를 무대 아래 가운데에 열고, 왼쪽 벽 문패는 처음 화면으로 간다
 */
export function ConsultStage({ signs, onOpen, onHome, log, writing, stylist }: {
  signs: Partial<Record<Dept, 'work' | 'ready'>>; onOpen: (dept: Dept) => void; onHome?: () => void;
  log?: StageLog; writing?: boolean; stylist?: { open: boolean; toggle: () => void; card: ReactNode };
}) {
  const [blink, setBlink] = useState<Seat>(0);
  const [ear, setEar] = useState(false);
  const [walk, setWalk] = useState<Walk | null>(null);
  const [out, setOut] = useState<Dept | null>(null);
  /** 상자를 내놓은 결과 수: 새 결과의 상자는 문이 열렸다 닫힌 뒤에 보인다 */
  const [shown, setShown] = useState(log?.done ?? 0);
  const still = useRef(false);
  const timers = useRef<number[]>([]);
  const at = (ms: number, f: () => void) => { timers.current.push(window.setTimeout(f, ms)); };
  useEffect(() => {
    still.current = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const all = timers.current;
    if (!still.current) {
      const run = () => {
        for (const [f, ms] of BLINK) all.push(window.setTimeout(() => setBlink(f), ms));
        all.push(window.setTimeout(run, 4300 + Math.random() * 2200));
      };
      all.push(window.setTimeout(run, 3000));
    }
    return () => all.forEach(t => window.clearTimeout(t));
  }, []);

  // 내 말이 붙으면 한쪽 귀를 기울이고, 새 일을 맡기면 그 방까지 다녀온다. 다른 상담으로 옮긴 것은 치지 않는다
  const seen = useRef(log);
  const { talk, depts, dept, mine, done, doneDept } = log ?? {};
  useEffect(() => {
    const prev = seen.current;
    seen.current = talk == null ? undefined : { talk, depts: depts!, dept, mine: mine!, done: done!, doneDept };
    if (talk == null || !prev || prev.talk !== talk || still.current || !(done! > prev.done && doneDept)) { if (talk != null) at(0, () => setShown(done!)); }
    if (talk == null || !prev || prev.talk !== talk || still.current) return;
    if (mine! > prev.mine) { at(0, () => setEar(true)); at(240, () => setEar(false)); }
    if (done! > prev.done && doneDept) { at(0, () => setOut(doneDept)); at(OUT_MS, () => { setOut(null); setShown(done!); }); }
    if (depts! > prev.depts && dept) {
      const stop = DOOR_X[dept] - Math.sign(DOOR_X[dept]) * STOP;
      const dur = Math.round(Math.abs(stop) / SPEED * 1000);
      let t = 0;
      const step = (seq: [string, number][], until: number) => { for (let k = 0; t < until; k++) { const [f, ms] = seq[k % seq.length]; at(t, () => setWalk(w => w && { ...w, frame: f })); t += ms; } };
      at(0, () => setWalk({ dept, x: 0, dur: 0, frame: CARRY[0][0], door: false }));
      at(40, () => setWalk(w => w && { ...w, x: stop, dur }));
      t = 40; step(CARRY, 40 + dur);
      at(t, () => setWalk(w => w && { ...w, door: true }));
      for (const [f, ms] of HAND) { at(t, () => setWalk(w => w && { ...w, frame: f })); t += ms; }
      at(t, () => setWalk(w => w && { ...w, door: false, x: 0 }));
      step(BACK, t + dur);
      at(t, () => setWalk(null));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 기록 수가 바뀔 때만 본다
  }, [talk, depts, mine, done]);

  const seat: Seat = ear ? 3 : writing ? 4 : blink;
  const flip = walk && DOOR_X[walk.dept] < 0;
  return (
    <section className="consult-stage" aria-label="스타일리스트 상담실">
      <div className="stage-crown" />
      {onHome && <button type="button" className="stage-home" onClick={onHome}>처음 화면</button>}
      <div className="stage-floor" />
      <div className="stage-desk" />
      {DOORS.map(([d, x]) => {
        const style = { ['--x' as string]: `${x}px` };
        const away = walk?.dept === d;
        const opened = (away && walk.door) || out === d;
        const img = <img src={`${ART}consult-room-${d}-${opened ? 'open' : 'closed'}-v1.webp`} alt="" draggable={false} />;
        return <div key={d} className="stage-room" style={style}>
          {signs[d] === 'work' && !away
            ? <button type="button" className="stage-door" title={`${DEPTS[d].ko}에서 준비하고 있어요`} aria-label={`${DEPTS[d].ko}: 준비 중인 일로 가기`} onClick={() => onOpen(d)}>{img}<span className="stage-sign">작업 중</span></button>
            : <span className="stage-door" title={DEPTS[d].ko}>{img}</span>}
          {signs[d] === 'ready' && !(d === doneDept && (done ?? 0) > shown) && <button type="button" className="stage-box" title={`${DEPTS[d].ko}에서 준비를 마쳤어요`} aria-label={`${DEPTS[d].ko}: 도착한 결과 보기`} onClick={() => onOpen(d)}><img src={`${ART}consult-door-box-v1.webp`} alt="" draggable={false} /></button>}
        </div>;
      })}
      <img className="stage-vase" src={`${ART}salon-objet-vase-v2.webp`} alt="" draggable={false} />
      {/* 걷는 그림은 상담 안에서 미리 불러 두어 처음 다녀올 때 비지 않게 한다 */}
      {log && !walk && <div hidden>{WALK_FRAMES.map(f => <img key={f} src={`${RABBIT}${f}.webp`} alt="" />)}</div>}
      {walk && <div className="stage-walker" style={{ left: `calc(50% + ${walk.x}px)`, transitionDuration: `${walk.dur}ms`, ['--flip' as string]: flip ? -1 : 1 }}>
        {WALK_FRAMES.map(f => <img key={f} src={`${RABBIT}${f}.webp`} alt="" hidden={walk.frame !== f} draggable={false} />)}
      </div>}
      <img className="stage-chair" src={`${ART}consult-stage-chair-v3.webp`} alt="" draggable={false} />
      {!walk && (() => {
        const frames = SEATED.map((f, k) => <img key={f} className="stage-stylist" src={`${RABBIT}${f}.webp`} alt={k === 0 && !stylist ? '담당 스타일리스트' : ''} hidden={seat !== k} draggable={false} />);
        return stylist
          ? <button type="button" className="stage-stylist-btn" aria-label="담당 스타일리스트" title="담당 스타일리스트 바꾸기" aria-expanded={stylist.open} onClick={stylist.toggle}>{frames}</button>
          : frames;
      })()}
      {stylist?.open && stylist.card}
    </section>
  );
}
