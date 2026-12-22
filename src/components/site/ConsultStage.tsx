'use client';
// 컨시어지 상단의 상담실 무대: 화면 폭 전체에 걸친 띠. 작업실 넷의 문과 가운데 담당 스타일리스트.
// 벽은 룩북 벽 그림(salon-wall-tile)이고, 방 · 의자 · 소품은 투명 조각으로 얹는다.
// 아래 내용 칸이 책상 위다. 무대 아래는 책상 먼 모서리, 그 뒤로 바닥이 보이고 방 문은 바닥에 선다. 스타일리스트는 책상 뒤에 앉아 앞발을 책상에 올린다.
// 작업실 문은 평소 닫혀 있다. 일을 맡기면 스타일리스트가 옷 꾸러미를 들고 그 문까지 걸어가 건네고 돌아오며,
// 그 뒤로 문에 「작업 중」 팻말이 끈으로 걸린다(작업실 CLOSED면 모든 문에 「CLOSED」 팻말). 결과가 오면 그 문이 열리고 작업실 직원이 상자를 들고 문 바깥쪽으로 걸어 나와 발치 바닥에 선물 상자를 내려놓고 돌아 들어간다.
// 상자는 아직 열어 보지 않은 결과이고, 누르면 가장 최근 결과로 간다. 대화나 상담 목록 수첩의 「받은 결과」 칸에서 보아도 상자가 사라진다.
// 무대는 상담 전체를 다룬다: 팻말 · 상자는 어느 상담을 열어도 모든 상담(보관 제외)을 보인다.
// 책상 위에는 스타일리스트 왼쪽에 담당 명패, 오른쪽에 만년필과 편지지 더미가 놓인다. 만년필은 스타일리스트가 쓰는 펜이라 쓰는 동안에는 책상에서 사라진다.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { DEPTS, type Dept } from './ConsultParts';

const ART = '/interiors/';
const RABBIT = `${ART}consult-stylist-rabbit-`;
/** 방 자리: 무대 가운데에서 방 가운데까지 (px, 문 사이 160). 방 그림은 consult-room-<부서>-{closed,open}-v1 */
const DOORS: [Dept, number][] = [['pressing', -355], ['atelier', -195], ['studio', 195], ['private', 355]];
const DOOR_X = Object.fromEntries(DOORS) as Record<Dept, number>;
/** 방 그림 판 번호 */
const ROOM_V: Record<Dept, number> = { pressing: 3, atelier: 1, studio: 1, private: 2 };
/**
 * 결과 상자를 문 앞에 내려놓는 작업자: 이름 · 그림 판 번호(consult-staff-<이름>-<동작>-v<판>) · 내려놓은 상자 아래 가운데의 x(원본 520×480 판 기준).
 * 그림은 오른쪽(문 바깥쪽)을 보고, 왼쪽 작업실이면 좌우를 뒤집는다. 그림이 없는 작업실은 문만 열렸다 닫힌다
 */
const STAFF: Partial<Record<Dept, [string, number, number]>> = { pressing: ['squirrel', 4, 373], atelier: ['fox', 4, 367], studio: ['raccoon', 4, 389], private: ['owl', 4, 395] };
/** 작업자 그림 판의 표시 배율 (원본 520×480을 높이 110px로) */
const STAFF_SCALE = 110 / 480;
/** 문 가운데에서 문 앞 상자(.stage-parcels 첫 상자) 가운데까지 (px, letters.css와 맞춘다) */
const PILE_X = 67;
/** 작업자 동작 (숫자는 한 장을 보여 주는 시간 ms): 정면으로 걸어 나와 · 문 바깥쪽을 보고 서서 · 내려놓고 · 손을 거두고 · 뒷모습으로 돌아 들어간다 */
const S_OUT: [string, number][] = [['carry-step-a', 150], ['carry-pass', 100], ['carry-step-b', 150], ['carry-pass', 100]];
const S_DROP: [string, number][] = [['carry', 280], ['place', 320], ['release', 300]];
const S_BACK: [string, number][] = [['return-step-a', 150], ['return-pass', 100], ['return-step-b', 150], ['return-pass', 100]];
const STAFF_FRAMES = [...new Set([...S_OUT, ...S_DROP, ...S_BACK].map(([f]) => f))];
/** 작업자가 문 가운데와 상자 자리 사이를 걷는 시간 (ms) */
const STAFF_WALK = 800;
/** 문 앞에 쌓아 보이는 상자 수 (더 많아도 이만큼만 쌓는다) */
const PILE_MAX = 3;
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

/** back: 일을 건네고 자리로 돌아오는 길 (그림이 모두 오른쪽을 보고 있어 가는 길과 반대로 뒤집는다) */
type Walk = { dept: Dept; x: number; dur: number; frame: string; door: boolean; back?: boolean };
/** 지금 상담의 기록 수: 같은 상담에서 수가 늘면 새 일 · 새 말 · 새 결과로 본다 (상담을 바꾼 것은 치지 않는다). dept는 마지막으로 맡긴 작업실, doneDept는 마지막으로 끝난 작업실 */
export type StageLog = { talk: number; depts: number; dept?: Dept; mine: number; done: number; doneDept?: Dept; said: number };
/** 결과가 올 때 문이 열려 있는 시간 · 편지를 내미는 시간 (ms) */
const OUT_MS = 700;
const GIVE_MS = 1200;
/** 답이 「작성 중」 없이 바로 붙었을 때, 편지를 내밀기 전에 쓰는 자세를 보이는 시간 (ms). 답장 글은 기다리지 않고 바로 보인다 */
const SCRIBBLE_MS = 1000;
/** 내 말을 들을 때 귀를 기울이고 있는 시간 (ms) */
const EAR_MS = 550;
/** 받은 결과 하나: turn은 같은 이름의 결과를 가리는 차례(다시 맡기기 전 · 다시 맡긴 결과 · 다시 본 의견), fresh면 아직 열어 보지 않은 결과(문 앞에 상자로 쌓인다). 수첩의 「받은 결과」 칸도 같은 목록을 쓴다 */
export type ShelfItem = { key: string; title: string; pic?: string; fresh: boolean; turn?: string; dept: Dept; onOpen: () => void };

/**
 * mark: 담당 스타일리스트의 표식(E · M · J · S, 책상 명패에 새긴다). signs: 일이 준비 중인 작업실(「작업 중」 팻말). closed: 작업실 CLOSED(설정의 작업실 스위치를 끔)면 문 유리창이 어둡고 모든 문에 「CLOSED」 팻말이 걸린다. shelf: 받은 결과 (최근 것이 앞). log · writing · stylist: 상담 안에서만.
 * 스타일리스트를 누르면 담당 카드(card)를 무대 아래 가운데에 열고, 뒤 벽의 「Concierge」 글자는 빈 새 상담을 연다
 */
export function ConsultStage({ mark, signs, onOpen, shelf, log, writing, stylist, closed }: {
  mark?: string; signs: Partial<Record<Dept, boolean>>; onOpen: (dept: Dept) => void; shelf: ShelfItem[];
  log?: StageLog; writing?: boolean; stylist?: { open: boolean; toggle: () => void; card: ReactNode }; closed?: boolean;
}) {
  const [blink, setBlink] = useState<Seat>(0);
  const [ear, setEar] = useState(false);
  const [walk, setWalk] = useState<Walk | null>(null);
  const [runner, setRunner] = useState<(Walk & { who: [string, number, number] }) | null>(null);
  const [pen, setPen] = useState<Seat>(4);
  const [out, setOut] = useState<Dept | null>(null);
  /** 문 앞에 내놓은 결과 수: 새 결과의 상자는 작업자가 내려놓은 뒤에 보인다 */
  const [shown, setShown] = useState(log?.done ?? 0);
  const [give, setGive] = useState(false);
  /** 답이 바로 붙어 「작성 중」이 없었을 때 잠깐 쓰는 자세. wrote: 마지막 답 뒤로 「작성 중」이 있었는지 */
  const [scribble, setScribble] = useState(false);
  const wrote = useRef(false);
  useEffect(() => { if (writing) wrote.current = true; }, [writing]);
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
    // 새 상담(음수 번호)은 첫 일을 맡기는 순간 저장된 번호로 바뀐다. 이것은 같은 상담으로 본다 (첫 일에 토끼가 걷지 않던 것, 이슈 #290)
    const same = !!prev && (prev.talk === talk || (prev.talk < 0 && talk! > 0));
    if (talk == null || !same || still.current || !(done! > prev!.done && doneDept)) { if (talk != null) at(0, () => setShown(done!)); }
    if (talk == null || !prev || !same || still.current) return;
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
        // 작업자가 문을 열고 상자를 들고 걸어 나와 문 바깥쪽 발치에 내려놓고(손을 거두는 순간 그림 속 상자 대신 문 앞 상자가 보인다),
        // 돌아서 문 가운데로 걸어 들어가면 문을 닫는다. 서는 자리는 그림 속 상자가 문 앞 상자 자리에 오도록 정한다
        const door = DOOR_X[doneDept], side = Math.sign(door);
        const drop = door + side * (PILE_X - (who[2] - 260) * STAFF_SCALE);
        const step = (seq: [string, number][], from: number, until: number) => { let t = from; for (let k = 0; t < until; k++) { const [f, ms] = seq[k % seq.length]; at(t, () => setRunner(r => r && { ...r, frame: f })); t += ms; } return t; };
        at(0, () => setOut(doneDept));
        at(200, () => setRunner({ who, dept: doneDept, x: door, dur: 0, frame: S_OUT[0][0], door: false }));
        at(240, () => setRunner(r => r && { ...r, x: drop, dur: STAFF_WALK }));
        let t = step(S_OUT, 200, 240 + STAFF_WALK);
        for (const [f, ms] of S_DROP) {
          at(t, () => setRunner(r => r && { ...r, frame: f }));
          if (f === 'release') at(t, () => setShown(done!));
          t += ms;
        }
        at(t, () => setRunner(r => r && { ...r, x: door, dur: STAFF_WALK }));
        t = step(S_BACK, t, t + STAFF_WALK);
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
      at(t, () => setWalk(w => w && { ...w, door: false, x: 0, back: true }));
      step(BACK, t + dur);
      at(t, () => setWalk(null));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 기록 수가 바뀔 때만 본다
  }, [talk, depts, mine, done, said]);

  const seat: Seat = ear ? 3 : give ? 5 : penning ? pen : blink;
  // 작업자가 내려놓기 전에는 새 상자(맨 앞)를 아직 보이지 않는다
  const items = (done ?? 0) > shown && shelf[0]?.fresh ? shelf.slice(1) : shelf;
  const flip = walk && (DOOR_X[walk.dept] < 0) !== !!walk.back;
  return (
    <section className="consult-stage" aria-label="스타일리스트 상담실" data-closed={closed || undefined}>
      {/* 스타일리스트 뒤 벽의 간판 글자 (누르는 자리가 아니다) */}
      <span className="stage-title">Concierge</span>
      <div className="stage-floor" />
      <div className="stage-desk" />
      {DOORS.map(([d, x]) => {
        const style = { ['--x' as string]: `${x}px` };
        const away = walk?.dept === d;
        const opened = (away && walk.door) || out === d;
        // 열린 문 · 닫힌 문 그림을 둘 다 두고 보이기만 바꾼다 (주소를 바꾸면 새 그림을 그리는 동안 문이 잠깐 비어 보인다).
        // 「작업 중」 팻말은 닫힌 문짝에 걸린 것이라, 문이 열려 있는 동안은 감춘다(드나드는 직원의 얼굴을 가리지 않게)
        const img = <>{(['open', 'closed'] as const).map(k => <img key={k} src={`${ART}consult-room-${d}-${k}-v${ROOM_V[d]}.webp`} alt="" hidden={opened !== (k === 'open')} draggable={false} />)}</>;
        const pile = items.filter(it => it.fresh && it.dept === d).slice(0, PILE_MAX);
        // 문에 끈으로 거는 팻말: 작업실을 닫았으면 모든 문에 「CLOSED」, 열려 있으면 일이 준비 중인 문에 「작업 중」 (같은 모양, 판 색만 다르다)
        const sign = closed ? <span className="stage-sign" data-kind="closed">CLOSED</span> : signs[d] && !away ? <span className="stage-sign">작업 중</span> : null;
        return <div key={d} className="stage-room" style={style} data-side={x < 0 ? 'l' : 'r'}>
          {signs[d] && !away
            ? <button type="button" className="stage-door" title={`${DEPTS[d].ko}에서 준비하고 있어요`} aria-label={`${DEPTS[d].ko}: 준비 중인 일로 가기`} onClick={() => onOpen(d)}>{img}{!opened && sign}</button>
            : <span className="stage-door" title={closed ? `${DEPTS[d].ko} · CLOSED` : DEPTS[d].ko}>{img}{!opened && sign}</span>}
          {/* 문 바깥쪽 발치에 내려놓은 선물 상자: 아직 열어 보지 않은 결과 (둘까지 나란히, 셋째는 위에). 누르면 가장 최근 결과로 간다 */}
          {pile.length > 0 && <button type="button" className="stage-parcels" data-n={pile.length} title={`${DEPTS[d].ko}에서 온 새 결과: ${pile[0].title}`} aria-label={`${DEPTS[d].ko}에서 온 새 결과 열기: ${pile[0].title}`} onClick={pile[0].onOpen}>
            {pile.map(it => <img key={it.key} src={`${ART}consult-gift-box-v1.webp`} alt="" draggable={false} />)}
          </button>}
        </div>;
      })}
      {/* 양 끝 벽: 벽등 하나씩 대칭으로 건다 */}
      {[-1, 1].map(side => <span key={side} className="stage-sconce" style={{ ['--side' as string]: side }} aria-hidden="true"><i /><img src={`${ART}consult-sconce-v2.webp`} alt="" draggable={false} /></span>)}
      <img className="stage-vase" src={`${ART}salon-objet-vase-v2.webp`} alt="" draggable={false} />
      {/* 걷는 그림은 상담 안에서 미리 불러 두어 처음 다녀올 때 비지 않게 한다. 작업자는 일이 준비 중인 작업실 것만 */}
      {log && !walk && <div hidden>{WALK_FRAMES.map(f => <img key={f} src={`${RABBIT}${f}.webp`} alt="" />)}{(Object.entries(STAFF) as [Dept, [string, number, number]][]).filter(([d]) => signs[d]).flatMap(([, [w, v]]) => STAFF_FRAMES.map(f => <img key={w + f} src={`${ART}consult-staff-${w}-${f}-v${v}.webp`} alt="" />))}</div>}
      {runner && <div className="stage-walker stage-runner" style={{ translate: `calc(-50% + ${runner.x}px)`, transitionDuration: `${runner.dur}ms`, ['--flip' as string]: DOOR_X[runner.dept] < 0 ? -1 : 1 }}>
        {STAFF_FRAMES.map(f => <img key={f} src={`${ART}consult-staff-${runner.who[0]}-${f}-v${runner.who[1]}.webp`} alt="" decoding="sync" data-off={runner.frame !== f || undefined} draggable={false} />)}
      </div>}
      {/* 자세는 모두 겹쳐 그려 두고 투명도로만 바꾼다. display로 감추면 바꿀 때마다 그림을 새로 풀고 그림자를 다시 그려 걸음이 끊긴다 */}
      {walk && <div className="stage-walker" style={{ translate: `calc(-50% + ${walk.x}px)`, transitionDuration: `${walk.dur}ms`, ['--flip' as string]: flip ? -1 : 1 }}>
        {WALK_FRAMES.map(f => <img key={f} src={`${RABBIT}${f}.webp`} alt="" decoding="sync" data-off={walk.frame !== f || undefined} draggable={false} />)}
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
      <img className="stage-bell" src={`${ART}consult-desk-bell-v2.webp`} alt="" draggable={false} />
      <img className="stage-papers" src={`${ART}consult-desk-papers-v1.webp`} alt="" draggable={false} />
      {stylist?.open && stylist.card}
    </section>
  );
}
