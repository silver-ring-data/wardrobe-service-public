'use client';
// 컨시어지 상단의 상담실 무대: 화면 폭 전체에 걸친 띠. 작업실 넷의 문과 가운데 담당 스타일리스트.
// 벽은 룩북 벽 그림(salon-wall-tile)이고, 위 몰딩은 가로 반복 타일이다. 방 · 의자는 투명 조각으로 얹는다.
// 아래 내용 칸이 책상 위다. 무대 아래는 책상 먼 모서리, 그 뒤로 바닥이 보이고 방 문은 바닥에 선다. 스타일리스트는 책상 뒤에 앉아 앞발을 책상에 올린다.
// 작업실 문은 평소 닫혀 있다. 일을 맡기면 스타일리스트가 옷 꾸러미를 들고 그 문까지 걸어가 건네고 돌아오며,
// 그 뒤로 문에 「작업 중」 팻말이 걸린다. 결과가 오면 그 문이 잠깐 열렸다 닫히고, 오른쪽 벽 선반에 리본 상자가 하나 올라간다.
// 상자를 누르면 풀리며 그 결과로 가고, 그 자리에는 결과의 대표 사진 액자가 남는다.
// 책상 위에는 스타일리스트 왼쪽에 담당 명패, 오른쪽에 만년필과 편지지 더미가 놓인다. 만년필은 스타일리스트가 쓰는 펜이라 쓰는 동안에는 책상에서 사라진다.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { DEPTS, type Dept } from './ConsultParts';
import { KindIcon, type KIND_ICON } from './ConciergeRequest';

const ART = '/interiors/';
/** 선반 칸의 꼬리표: 어느 작업실에서 온 결과인지 예전 컨시어지의 작업 표식(다리미 · 옷걸이 · 카메라 · 쇼핑백)으로 보인다 */
const TAG: Record<Dept, keyof typeof KIND_ICON> = { pressing: 'pressing', atelier: 'outfit', studio: 'look_image', private: 'purchase' };
const RABBIT = `${ART}consult-stylist-rabbit-`;
/** 방 자리: 무대 가운데에서 방 가운데까지 (px). 방 그림은 consult-room-<부서>-{closed,open}-v1 */
const DOORS: [Dept, number][] = [['pressing', -330], ['atelier', -185], ['studio', 185], ['private', 330]];
const DOOR_X = Object.fromEntries(DOORS) as Record<Dept, number>;
/** 방 그림 판 번호 (문 표식을 선반 꼬리표에 맞춘 방은 v2) */
const ROOM_V: Record<Dept, number> = { pressing: 3, atelier: 1, studio: 1, private: 2 };
/** 결과를 선반에 갖다 놓는 작업자와 그림 판 번호 (consult-staff-<이름>-<동작>-v<판>). 그림이 없는 작업실은 문만 열렸다 닫힌다 */
const STAFF: Partial<Record<Dept, [string, number]>> = { pressing: ['squirrel', 1], atelier: ['fox', 2], studio: ['raccoon', 1], private: ['owl', 1] };
/** 작업자 그림: 상자 들고 걷기(오른쪽을 본다) · 올려놓기 · 손 거두기 · 돌아가기(왼쪽을 본다). 숫자는 한 장을 보여 주는 시간(ms) */
const S_CARRY: [string, number][] = [['carry-step-a', 150], ['carry-pass', 100], ['carry-step-b', 150], ['carry-pass', 100]];
const S_PLACE: [string, number][] = [['place', 240], ['release', 180]];
const S_BACK: [string, number][] = [['return-step', 150], ['return-pass', 110]];
const STAFF_FRAMES = [...new Set([...S_CARRY, ...S_PLACE, ...S_BACK].map(([f]) => f))];
/** 작업자가 걷는 빠르기 (px/초)와 선반 앞에 서는 자리 (무대 가운데에서) */
const STAFF_SPEED = 240;
const SHELF_STOP = 200;
/** 앉은 자세: 기본 · 반쯤 감은 눈 · 감은 눈 · 귀 기울이기 · 답장 쓰기 · 편지 내밀기 · 답장 쓰기(펜을 옮김 · 펜을 듦) */
/* 모든 자세는 기본 자세(0)에서 뽑은 팔레트(design/palette/rabbit.json, npm run art:palette)로 색을 맞춘 판이다(번갈아 보여도 색이 깜빡이지 않게) */
/* 앉은 자세는 모두 기본 자세(0-v4) 위에 겹쳐 다시 그린 판이다: 자세마다 바뀌는 부분(눈 · 귀 · 펜 쥔 손 · 팔)만 다르다.
   편지 내미는 자세(give)만 팔과 편지가 책상 모서리 너머로 나오도록 아래로 80px 더 큰 판(299×560)이다(.stage-stylist[data-tall]) */
const SEATED = ['0-v4', '1-v5', '2-v5', 'ear-v10', 'write-v15', 'give-v10', 'write-b-v15', 'write-c-v15'] as const;
const TALL: Seat = 5;
type Seat = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
/** 답장을 쓰는 동안: 쓰기 → 펜을 오른쪽으로 → 쓰기 → 눈을 내리깔고 펜을 듦 (숫자는 보이는 시간 ms) */
const WRITE: [Seat, number][] = [[4, 380], [6, 340], [4, 350], [7, 450]];
/** 눈 깜빡임: 뜬 눈 → 반쯤 → 감은 눈 → 반쯤 → 뜬 눈 */
const BLINK: [Seat, number][] = [[1, 0], [2, 55], [1, 130], [0, 185]];
/** 걷는 그림 (오른쪽을 보고 가고 왼쪽을 보고 돌아온다. 왼쪽 방이면 좌우를 뒤집는다). 숫자는 한 장을 보여 주는 시간(ms) */
const CARRY: [string, number][] = [['carry-step-a-v5', 150], ['carry-pass-v5', 100], ['carry-step-b-v5', 150], ['carry-pass-v5', 100]];
const BACK: [string, number][] = [['return-step-v5', 160], ['return-pass-v5', 120]];
const HAND: [string, number][] = [['handover-v5', 220], ['handover-offer-v5', 180], ['release-v5', 200]];
const WALK_FRAMES = [...new Set([...CARRY, ...BACK, ...HAND].map(([f]) => f))];
/** 걷는 빠르기 (px/초)와 문 앞에서 멈추는 자리 (방 가운데에서 무대 가운데 쪽으로) */
const SPEED = 140;
const STOP = 70;

type Walk = { dept: Dept; x: number; dur: number; frame: string; door: boolean };
/** 지금 상담의 기록 수: 같은 상담에서 수가 늘면 새 일 · 새 말 · 새 결과로 본다 (상담을 바꾼 것은 치지 않는다). dept는 마지막으로 맡긴 작업실, doneDept는 마지막으로 끝난 작업실 */
export type StageLog = { talk: number; depts: number; dept?: Dept; mine: number; done: number; doneDept?: Dept; said: number };
/** 결과가 올 때 문이 열려 있는 시간 · 상자를 풀 때 열린 상자를 보이는 시간 · 편지를 내미는 시간 (ms) */
const OUT_MS = 700;
const UNWRAP_MS = 380;
const GIVE_MS = 1200;
/** 답이 「작성 중」 없이 바로 붙었을 때, 편지를 내밀기 전에 쓰는 자세를 보이는 시간 (ms). 답장 글은 기다리지 않고 바로 보인다 */
const SCRIBBLE_MS = 1000;
/** 내 말을 들을 때 귀를 기울이고 있는 시간 (ms) */
const EAR_MS = 550;
/** 선반 한 칸이 차지하는 폭 (가장 넓은 액자 44px + 간격 6px)과 선반 양 끝 여백. 선반 폭에 들어가는 만큼 놓고, 더 많으면 「전체」로 펼친다 */
const SHELF_CELL = 50, SHELF_PAD = 28;
/** 선반 한 칸: fresh면 아직 열어 보지 않은 리본 상자, 아니면 대표 사진(pic) 액자 */
export type ShelfItem = { key: string; title: string; pic?: string; fresh: boolean; dept: Dept; onOpen: () => void };

/**
 * mark: 담당 스타일리스트의 표식(E · M · J · S, 책상 명패에 새긴다). signs: 일이 준비 중인 작업실(「작업 중」 팻말). closed: 작업실 CLOSED(설정의 작업실 스위치를 끔)면 문 유리창이 어둡다. shelf: 결과 선반 (최근 것이 앞). log · writing · stylist · onHome: 상담 안에서만.
 * 스타일리스트를 누르면 담당 카드(card)를 무대 아래 가운데에 열고, 뒤 벽의 「Concierge」 글자는 빈 새 상담을 연다
 */
export function ConsultStage({ mark, signs, onOpen, shelf, onHome, log, writing, stylist, closed }: {
  mark?: string; signs: Partial<Record<Dept, boolean>>; onOpen: (dept: Dept) => void; shelf: ShelfItem[]; onHome?: () => void;
  log?: StageLog; writing?: boolean; stylist?: { open: boolean; toggle: () => void; card: ReactNode }; closed?: boolean;
}) {
  const [blink, setBlink] = useState<Seat>(0);
  const [ear, setEar] = useState(false);
  const [walk, setWalk] = useState<Walk | null>(null);
  const [runner, setRunner] = useState<(Walk & { who: [string, number] }) | null>(null);
  const [pen, setPen] = useState<Seat>(4);
  const [out, setOut] = useState<Dept | null>(null);
  /** 선반에 내놓은 결과 수: 새 결과의 상자는 문이 열렸다 닫힌 뒤에 올라간다 */
  const [shown, setShown] = useState(log?.done ?? 0);
  const [give, setGive] = useState(false);
  /** 답이 바로 붙어 「작성 중」이 없었을 때 잠깐 쓰는 자세. wrote: 마지막 답 뒤로 「작성 중」이 있었는지 */
  const [scribble, setScribble] = useState(false);
  const wrote = useRef(false);
  useEffect(() => { if (writing) wrote.current = true; }, [writing]);
  const [unwrap, setUnwrap] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  /** 선반 폭에 들어가는 칸 수 (화면 폭에 따라 달라진다) */
  const shelfRef = useRef<HTMLUListElement>(null);
  const [fit, setFit] = useState(5);
  useEffect(() => {
    const ul = shelfRef.current;
    if (!ul) return;
    const ro = new ResizeObserver(() => setFit(Math.max(1, Math.floor((ul.clientWidth - SHELF_PAD + 6) / SHELF_CELL))));
    ro.observe(ul);
    return () => ro.disconnect();
  }, []);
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

  // 답장을 쓰는 동안 쓰는 자세 넷을 차례로 돈다 (움직임 줄이기 설정이면 첫 자세에 머문다)
  const penning = writing || scribble;
  useEffect(() => {
    if (!penning) return;
    let k = 0, t = window.setTimeout(() => setPen(WRITE[0][0]), 0);
    if (!still.current) {
      const tick = () => { k = (k + 1) % WRITE.length; setPen(WRITE[k][0]); t = window.setTimeout(tick, WRITE[k][1]); };
      t = window.setTimeout(tick, WRITE[0][1]);
    }
    return () => window.clearTimeout(t);
  }, [penning]);

  // 내 말이 붙으면 한쪽 귀를 기울이고, 새 일을 맡기면 그 방까지 다녀온다. 다른 상담으로 옮긴 것은 치지 않는다
  const seen = useRef(log);
  const { talk, depts, dept, mine, done, doneDept, said } = log ?? {};
  useEffect(() => {
    const prev = seen.current;
    seen.current = talk == null ? undefined : { talk, depts: depts!, dept, mine: mine!, done: done!, doneDept, said: said! };
    if (talk == null || !prev || prev.talk !== talk || still.current || !(done! > prev.done && doneDept)) { if (talk != null) at(0, () => setShown(done!)); }
    if (talk == null || !prev || prev.talk !== talk || still.current) return;
    if (mine! > prev.mine) { at(0, () => setEar(true)); at(EAR_MS, () => setEar(false)); }
    // 답이 붙으면 쓰고 나서 편지를 내민다. 「작성 중」으로 이미 썼으면 바로 내밀고, 답이 바로 붙었으면 잠깐 쓴 뒤에 내민다.
    // 내 말과 답이 함께 붙으면 귀를 기울인 뒤에 시작한다
    const after = mine! > prev.mine ? EAR_MS : 0;
    if (said! > prev.said) {
      const pen = wrote.current ? 0 : SCRIBBLE_MS;
      wrote.current = false;
      if (pen) { at(after, () => setScribble(true)); at(after + pen, () => setScribble(false)); }
      at(after + pen, () => setGive(true)); at(after + pen + GIVE_MS, () => setGive(false));
    }
    if (done! > prev.done && doneDept) {
      const who = STAFF[doneDept];
      if (!who) { at(0, () => setOut(doneDept)); at(OUT_MS, () => { setOut(null); setShown(done!); }); }
      else {
        // 작업자가 문을 열고 나와 선반까지 상자를 들고 가서 올려놓고(손을 거두는 순간 상자가 선반에 보인다) 돌아가 문을 닫는다
        const from = DOOR_X[doneDept], dur = Math.round(Math.abs(SHELF_STOP - from) / STAFF_SPEED * 1000);
        let t = 0;
        const step = (seq: [string, number][], until: number) => { for (let k = 0; t < until; k++) { const [f, ms] = seq[k % seq.length]; at(t, () => setRunner(w => w && { ...w, frame: f })); t += ms; } };
        at(0, () => setOut(doneDept));
        at(200, () => setRunner({ who, dept: doneDept, x: from, dur: 0, frame: S_CARRY[0][0], door: false }));
        at(240, () => setRunner(w => w && { ...w, x: SHELF_STOP, dur }));
        t = 240; step(S_CARRY, 240 + dur);
        at(t, () => setRunner(w => w && { ...w, frame: S_PLACE[0][0] })); t += S_PLACE[0][1];
        at(t, () => { setRunner(w => w && { ...w, frame: S_PLACE[1][0] }); setShown(done!); }); t += S_PLACE[1][1];
        at(t, () => setRunner(w => w && { ...w, x: from }));
        step(S_BACK, t + dur);
        at(t, () => setRunner(null)); at(t + 150, () => setOut(null));
      }
    }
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
  }, [talk, depts, mine, done, said]);

  const seat: Seat = ear ? 3 : give ? 5 : penning ? pen : blink;
  // 문이 열렸다 닫히는 동안에는 새 상자(맨 앞 칸)를 아직 올리지 않는다
  const items = (done ?? 0) > shown && shelf[0]?.fresh ? shelf.slice(1) : shelf;
  const openItem = (x: ShelfItem) => {
    setAll(false);
    if (x.fresh && !still.current) { setUnwrap(x.key); at(UNWRAP_MS, () => setUnwrap(k => (k === x.key ? null : k))); }
    x.onOpen();
  };
  const cell = (x: ShelfItem) => {
    const boxed = x.fresh || unwrap === x.key;
    return <li key={x.key}>
      <button type="button" className={boxed ? 'shelf-box' : 'shelf-frame'} title={x.fresh ? `${DEPTS[x.dept].ko}에서 온 결과: ${x.title}` : x.title} aria-label={x.fresh ? `새 결과 열기: ${x.title}` : `결과 보기: ${x.title}`} onClick={() => openItem(x)}>
        {boxed
          ? <img src={`${ART}consult-door-box-${unwrap === x.key ? 'open-' : ''}v2.webp`} alt="" draggable={false} />
          : <>{x.pic ? <img className="shelf-pic" src={x.pic} alt="" draggable={false} /> : <span className="shelf-pic" />}<img className="shelf-frame-art" src={`${ART}consult-shelf-frame-v1.webp`} alt="" draggable={false} /></>}
        <span className="shelf-tag" title={DEPTS[x.dept].ko}><KindIcon kind={TAG[x.dept]} /></span>
      </button>
    </li>;
  };
  const flip = walk && DOOR_X[walk.dept] < 0;
  return (
    <section className="consult-stage" aria-label="스타일리스트 상담실" data-closed={closed || undefined}>
      {/* 스타일리스트 뒤 벽의 금빛 글자. 상담 안에서는 누르면 빈 새 상담을 연다 */}
      {onHome ? <button type="button" className="stage-title" title="새 상담 쓰기" onClick={onHome}>Concierge</button> : <span className="stage-title">Concierge</span>}
      <div className="stage-floor" />
      <div className="stage-desk" />
      {DOORS.map(([d, x]) => {
        const style = { ['--x' as string]: `${x}px` };
        const away = walk?.dept === d;
        const opened = (away && walk.door) || out === d;
        const img = <img src={`${ART}consult-room-${d}-${opened ? 'open' : 'closed'}-v${ROOM_V[d]}.webp`} alt="" draggable={false} />;
        return <div key={d} className="stage-room" style={style}>
          {signs[d] && !away
            ? <button type="button" className="stage-door" title={`${DEPTS[d].ko}에서 준비하고 있어요`} aria-label={`${DEPTS[d].ko}: 준비 중인 일로 가기`} onClick={() => onOpen(d)}>{img}<span className="stage-sign">작업 중</span></button>
            : <span className="stage-door" title={closed ? `${DEPTS[d].ko} · CLOSED` : DEPTS[d].ko}>{img}</span>}
        </div>;
      })}
      {/* 양 끝 벽: 편지 분류함과 그 양옆 벽등 한 쌍. 오른쪽은 같은 그림을 좌우로 뒤집어 대칭으로 건다 */}
      {[-1, 1].map(side => <div key={side} className="stage-wall-set" data-side={side > 0 ? 'r' : 'l'} style={{ ['--side' as string]: side }} aria-hidden="true">
        <span className="stage-pigeonhole"><img src={`${ART}consult-pigeonhole-v1.webp`} alt="" draggable={false} /></span>
        {[-1, 1].map(k => <span key={k} className="stage-sconce" style={{ ['--k' as string]: k }}><i /><img src={`${ART}consult-sconce-v1.webp`} alt="" draggable={false} /></span>)}
      </div>)}
      {/* 선반은 결과가 없어도 늘 벽에 걸려 있다 */}
      <div className="stage-shelf">
        <ul ref={shelfRef}>{items.slice(0, fit).map(cell)}</ul>
        {items.length > fit && <button type="button" className="shelf-all" aria-expanded={all} onClick={() => setAll(v => !v)}>전체 {items.length}</button>}
        {all && <ul className="shelf-pop" aria-label="받은 결과 전체">{items.map(cell)}</ul>}
      </div>
      <img className="stage-vase" src={`${ART}salon-objet-vase-v2.webp`} alt="" draggable={false} />
      {/* 걷는 그림은 상담 안에서 미리 불러 두어 처음 다녀올 때 비지 않게 한다. 작업자는 일이 준비 중인 작업실 것만 */}
      {log && !walk && <div hidden>{WALK_FRAMES.map(f => <img key={f} src={`${RABBIT}${f}.webp`} alt="" />)}{(Object.entries(STAFF) as [Dept, [string, number]][]).filter(([d]) => signs[d]).flatMap(([, [w, v]]) => STAFF_FRAMES.map(f => <img key={w + f} src={`${ART}consult-staff-${w}-${f}-v${v}.webp`} alt="" />))}</div>}
      {runner && <div className="stage-walker stage-runner" style={{ left: `calc(50% + ${runner.x}px)`, transitionDuration: `${runner.dur}ms`, ['--flip' as string]: 1 }}>
        {STAFF_FRAMES.map(f => <img key={f} src={`${ART}consult-staff-${runner.who[0]}-${f}-v${runner.who[1]}.webp`} alt="" hidden={runner.frame !== f} draggable={false} />)}
      </div>}
      {walk && <div className="stage-walker" style={{ left: `calc(50% + ${walk.x}px)`, transitionDuration: `${walk.dur}ms`, ['--flip' as string]: flip ? -1 : 1 }}>
        {WALK_FRAMES.map(f => <img key={f} src={`${RABBIT}${f}.webp`} alt="" hidden={walk.frame !== f} draggable={false} />)}
      </div>}
      <img className="stage-chair" src={`${ART}consult-stage-chair-v3.webp`} alt="" draggable={false} />
      {/* 스타일리스트 그림자: 같은 자세 그림을 흐린 그늘로 한 겹 깔고 등받이 윗선 아래(등받이 · 책상)만 보인다. 귀 쪽 벽에는 지지 않는다.
          자세마다 그늘을 미리 깔아 두고 보이기만 바꾼다. 필터와 마스크가 걸린 그림의 주소를 바꾸면 그늘이 짙게 다시 그려지기 때문이다 */}
      {!walk && SEATED.map((f, k) => <img key={f} className="stage-stylist-shade" src={`${RABBIT}${f}.webp`} alt="" hidden={seat !== k} data-tall={k === TALL || undefined} draggable={false} />)}
      {!walk && (() => {
        const frames = SEATED.map((f, k) => <img key={f} className="stage-stylist" src={`${RABBIT}${f}.webp`} alt={k === 0 && !stylist ? '담당 스타일리스트' : ''} hidden={seat !== k} data-tall={k === TALL || undefined} draggable={false} />);
        return stylist
          ? <button type="button" className="stage-stylist-btn" aria-label="담당 스타일리스트" title="담당 스타일리스트 바꾸기" aria-expanded={stylist.open} onClick={stylist.toggle}>{frames}</button>
          : frames;
      })()}
      {/* 책상 위 물건: 명패 · 만년필 · 편지지 더미 (쓰는 자세에서는 펜을 손에 들고 있다) */}
      <span className="stage-nameplate" aria-hidden="true"><img src={`${ART}consult-desk-nameplate-v2.webp`} alt="" draggable={false} />{mark && <b>STYLIST · {mark}</b>}</span>
      <img className="stage-pen" src={`${ART}consult-desk-pen-v2.webp`} alt="" hidden={!walk && (seat === 4 || seat === 6 || seat === 7)} draggable={false} />
      <img className="stage-bell" src={`${ART}consult-desk-bell-v1.webp`} alt="" draggable={false} />
      <img className="stage-papers" src={`${ART}consult-desk-papers-v1.webp`} alt="" draggable={false} />
      {stylist?.open && stylist.card}
    </section>
  );
}
