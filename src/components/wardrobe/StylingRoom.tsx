'use client';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { role, type Item } from '@/lib/wardrobe';
import { createPortal } from 'react-dom';
import { FitPhoto, Photo } from './ProductImage';
import { useConciergeRequest } from '@/components/site/ConciergeRequest';
import type { Api } from './types';

// [이름, x%, y, 너비%, 높이, 겹침 순서]. 상의·하의·원피스의 가운데가 50%에 오도록 잡는다 (Styling room·크게 보기·컨시어지 배치 공통).
// 위에서부터 모자 → 귀걸이(오른쪽) → 목걸이(상의 목 부분 위) → 옷 순서로 쌓는다.
// 피팅룸은 패널 높이 안에 들어가야 해서 세로로 길어질수록 전부 작아진다. 그래서 세로 간격은 촘촘하게, 아이템은 크게 잡는다.
// 담은 것 중 가장 위 칸부터 그리므로, 머리 소품이 없으면 옷이 위로 당겨진다.
export const fittingZones = {
  hat: ['머리', 39, 0, 26, 12, 7],
  hair: ['헤어 소품', 13, 4, 15, 8, 8],
  eyes: ['눈', 34, 7, 22, 6, 8],
  ears: ['귀', 61, 7, 20, 13, 8],
  choker: ['목', 40, 12, 19, 7, 9],
  necklace: ['상의 목 부분', 37, 12, 26, 16, 9],
  scarf: ['가방 위', 62, 3, 32, 24, 7],   // 오른쪽 줄: 스카프(위) · 가방(아래)
  outer: ['아우터', 0, 8, 54, 74, 3],
  top: ['상의', 24, 10, 52, 46, 5],
  dress: ['원피스 · 셋업', 23, 10, 54, 82, 4],
  belt: ['허리', 29, 46, 30, 9, 7],
  bottom: ['하의', 24, 35, 52, 41, 4],   // 상의와 같은 폭: 옷장 진열처럼 한 벌 폭을 같게 둔다
  legwear: ['레그웨어', 31, 66, 36, 15, 1],
  tights: ['스타킹', 30, 53, 40, 38, 1],   // 다리 자리. 스커트·레그워머가 위에 겹쳐도 다리가 보이게 폭을 하의에 맞추고, 하의 아래로 내려 다리가 드러나게 한다
  // 레그워머는 종아리 아래쪽에서 신발 윗부분을 덮는다. 너무 크면 스타킹을 다 가리므로 종아리 높이만 쓴다
  warmers: ['레그워머', 33, 69, 34, 18, 8],
  wrist: ['손목', 15, 58, 15, 10, 8],
  hand: ['손', 15, 67, 14, 8, 8],
  bag: ['하의 오른쪽', 62, 27, 26, 24, 6],
  shoes: ['발끝', 23, 67, 44, 22, 7],
  acc: ['소품', 65, 30, 19, 13, 8],
} as const;

export type FittingSlot = keyof typeof fittingZones;
type Zone = readonly [label: string, x: number, y: number, width: number, height: number, layer: number];

/** 스타킹·양말·레그워머를 담으면 신발을 내려 하의 끝과 신발 사이로 다리가 보이게 한다 */
const SHOES_LOW: Zone = ['발끝', 23, 77, 44, 22, 7];
const LEG_SLOTS: FittingSlot[] = ['tights', 'legwear', 'warmers'];
export const zoneOf = (slot: FittingSlot, occupied: { slot: FittingSlot }[]): Zone =>
  slot === 'shoes' && occupied.some(o => LEG_SLOTS.includes(o.slot)) ? SHOES_LOW : fittingZones[slot];
/** 전신 크기 틀을 잡을 때 쓰는 모든 자리 (내린 신발 자리 포함) */
export const allZones: Zone[] = [...Object.values(fittingZones), SHOES_LOW];

const subtypeZones: Partial<Record<string, FittingSlot>> = {
  모자: 'hat', '헤어 소품': 'hair', 안경: 'eyes', 선글라스: 'eyes',
  귀걸이: 'ears', 귀찌: 'ears', 이어커프: 'ears',
  초커: 'choker', 목걸이: 'necklace', 스카프: 'scarf', 머플러: 'scarf',
  벨트: 'belt', 스타킹: 'legwear', 레그워머: 'warmers', 양말: 'legwear',
  시계: 'wrist', 팔찌: 'wrist', 반지: 'hand',
};

// 소분류가 비어 있는 옷은 상품명으로 자리를 찾는다 (예전 등록분·소분류를 안 고른 옷)
const nameZones: [RegExp, FittingSlot][] = [
  [/모자|베레모|비니|버킷햇|볼캡|\bcap\b|\bhat\b|\bberet\b/i, 'hat'],
  [/머리핀|헤어핀|집게핀|똑딱핀|머리띠|헤어밴드|곱창|스크런치|헤어/i, 'hair'],
  [/선글라스|안경/, 'eyes'],
  [/귀걸이|귀찌|이어커프/, 'ears'],
  [/초커/, 'choker'],
  [/목걸이/, 'necklace'],
  [/스카프|머플러|목도리|숄/, 'scarf'],
  [/벨트/, 'belt'],
  [/시계|팔찌/, 'wrist'],
  [/반지/, 'hand'],
];

export function fittingSlot(item: Item): FittingSlot {
  const subtype = String(item.attrs.subtype ?? '').trim();
  const itemRole = role(item);
  if (itemRole === 'acc' && (subtype === '스타킹' || /착시\s*스타킹|타이츠|\btights\b/i.test(item.name))) return 'tights';
  if (itemRole === 'acc' && /레그\s*워머|\bleg\s*warmers?\b/i.test(subtype + ' ' + item.name)) return 'warmers';
  if (itemRole === 'acc' && /레그\s*(웨어|워머)|양말|삭스|스타킹|타이츠|leg\s*(wear|warmers?)|\bsocks?\b|\btights\b/i.test(subtype + ' ' + item.name)) {
    return 'legwear';
  }
  if (subtypeZones[subtype]) return subtypeZones[subtype]!;
  if (itemRole === 'acc' && (!subtype || subtype === '기타')) for (const [re, slot] of nameZones) if (re.test(item.name)) return slot;
  return itemRole;
}
type Result = { items: Item[]; added: number[]; reason: string };

/**
 * Styling room: 담은 옷을 피팅 영역에 놓고, 바로 아래에 룩북 저장·컨시어지 요청을 둔다.
 * detail이 있으면(PC) 그 아래에 고른 아이템의 정보를 보여 준다.
 * 조합 추천은 컨시어지(AI)가 맡으므로 여기에는 두지 않는다.
 */
export function StylingRoom({ api, hold, onSave, inert, detail, onMessage, onFold }: {
  api: Api; hold?: { count: number; open: boolean; toggle: () => void }; onSave: (title: string, r: Result) => Promise<void>; inert: boolean; detail?: ReactNode; onMessage?: (msg: string) => void; onFold?: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [title, setTitle] = useState('');
  const [board, setBoard] = useState(false);
  const request = useConciergeRequest([...api.items, ...api.held], m => onMessage?.(m + ' 컨시어지에서 확인하실 수 있어요.'));
  const chosen = api.selection.map(api.find).filter((x): x is Item => !!x);

  const occupied = (Object.keys(fittingZones) as FittingSlot[])
    .map(slot => ({ slot, items: chosen.filter(item => fittingSlot(item) === slot) }))
    .filter(({ items }) => items.length);
  const top = Math.min(...occupied.map(({ slot }) => zoneOf(slot, occupied)[2]));
  const bottom = Math.max(...occupied.map(({ slot }) => zoneOf(slot, occupied)[2] + zoneOf(slot, occupied)[4]));
  const heightPercent = occupied.length ? Math.max(24, bottom - top + 8) : 16;
  // 패널의 피팅 영역은 담은 옷과 상관없이 전신 크기로 고정한다 (크게 보기는 담은 옷에 맞춘다)
  const zones = allZones;
  const fixedTop = Math.min(...zones.map(z => z[2]));
  const fixedHeight = Math.max(...zones.map(z => z[2] + z[4])) - fixedTop + 8;


  const makeLook = () => {
    if (chosen.length < 2) return;
    setResult({ items: chosen, added: [], reason: '직접 고른 아이템으로 구성한 코디예요.' });
    setTitle('나의 코디');
    dialog.current?.showModal();
  };
  const replace = (old: Item) => {
    if (!result) return;
    const next = api.visible.find(x => x.prepared && role(x) === role(old) && !result.items.some(y => y.id === x.id));
    if (!next) return;
    setResult({ items: result.items.map(x => (x === old ? next : x)), added: result.added.filter(id => id !== old.id), reason: '일부 아이템을 바꾼 코디예요. 다른 아이템은 그대로 유지했어요.' });
  };

  // 담은 옷으로 할 수 있는 일(갤러리에 저장 · 컨시어지에 코디 추천 · 착샷 부탁)과 찜한 옷 보기는 서랍 위 선반에 매단 리본 꼬리표다.
  // 꼬리표는 서랍에 붙어 서랍과 함께 밀려 나오고 들어간다. 요청 창은 컨시어지와 같은 것을 이 자리에서 열고, 요청과 제안은 컨시어지에 모인다
  const canAsk = api.dataMode === 'supabase' && !api.readOnly;
  const tags = (
    <div className="dock-tags" inert={inert} aria-hidden={inert}>
      <button type="button" className="dock-tag" id="make-look" disabled={chosen.length < 2} onClick={makeLook}>갤러리에 저장</button>
      <button type="button" className="dock-tag" disabled={!canAsk || !chosen.length} title={canAsk ? undefined : '로컬 모드에서는 부탁할 수 없어요'} onClick={() => request.open('outfit')}>코디 추천</button>
      <button type="button" className="dock-tag" disabled={!canAsk || chosen.length < 2} title={canAsk ? undefined : '로컬 모드에서는 부탁할 수 없어요'} onClick={() => request.open('look')}>착샷</button>
      {/* 찜: 담은 옷으로 하는 일이 아니라 찜한 옷 보기를 켜고 끈다. 켜면 진열 벽 자리에 찜한 옷이 보인다 */}
      {hold && <button type="button" className="dock-tag dock-hold" aria-pressed={hold.open} onClick={hold.toggle}>찜 <span>{hold.count}</span></button>}
    </div>
  );
  return <>
    {tags}
    {/* 컨시어지 Styling room 서랍과 같은 모양: 린넨 판 위에 담은 옷 무대, 그 아래 서류철 탭 칸에 고른 옷의 상세를 둔다.
        서랍 이름은 손잡이 탭에 있으므로 머리에는 비우기 · 크게 보기 · 접기만 둔다 */}
    <section className="styling-panel styling-bar wardrobe-dock" id="styling-panel" aria-label="Styling room" inert={inert} aria-hidden={inert}>
      <div className="dock-head">
        <span>
          {chosen.length > 0 && !api.readOnly && <button type="button" className="quiet" onClick={() => { api.clearSelection(); onMessage?.('Styling room을 정리해 두었어요.'); }}>비우기</button>}
          {occupied.length > 0 && <button type="button" className="quiet" onClick={() => setBoard(true)}>크게 보기</button>}
          {onFold && <button type="button" className="quiet" onClick={onFold}>접기</button>}
        </span>
      </div>
      <div className="board-stage">
        <FittingRoom api={api} occupied={occupied} top={fixedTop} heightPercent={fixedHeight} id="selected-list" />
      </div>
      <div className="board-tabs" role="tablist">
        <button type="button" role="tab" aria-selected="true">옷 상세</button>
      </div>
      <div className="board-pane room-detail" role="tabpanel" aria-label="고른 아이템">
        {detail ?? <p className="board-empty">옷을 누르시면 이곳에 자세히 보여 드려요.</p>}
      </div>
      {board && occupied.length > 0 && <FlatLay api={api} occupied={occupied} top={top} heightPercent={heightPercent} onClose={() => setBoard(false)} />}
    </section>
    <dialog ref={dialog} id="look-dialog" aria-labelledby="look-dialog-title">
      <div className="dialog-top"><div><span className="eyebrow">THE OUTFIT</span><h2 id="look-dialog-title">Your next look</h2></div>
        <button className="close" aria-label="닫기" onClick={() => dialog.current?.close()}>×</button></div>
      <label className="field">코디 이름<input value={title} maxLength={60} onChange={e => setTitle(e.target.value)} /></label>
      <div className="look-collage">{result?.items.map(it => (
        <figure key={it.id}><Photo it={it} /><figcaption>{result.added.includes(it.id) ? '제안 · ' : ''}{it.name}<br />
          <button className="quiet" onClick={() => replace(it)}>이 아이템 바꾸기</button></figcaption></figure>
      ))}</div>
      <p className="look-reason">{result?.reason}</p>
      <div className="button-row">
        {!api.readOnly && <button className="button primary" onClick={async () => { if (result) { await onSave(title.trim() || '나의 코디', result); dialog.current?.close(); } }}>갤러리에 저장</button>}
        <button className="button" onClick={() => dialog.current?.close()}>계속 고르기</button>
      </div>
    </dialog>
    {request.dialog}
  </>;
}

type Occupied = { slot: FittingSlot; items: Item[] }[];

/** 담은 옷을 몸의 위치대로 겹쳐 놓는 피팅 영역. 패널과 크게 보기 화면이 함께 쓴다. */
function FittingRoom({ api, occupied, top, heightPercent, id, readOnly }: { api: Api; occupied: Occupied; top: number; heightPercent: number; id?: string; readOnly?: boolean }) {
  return <div className="fitting-room" id={id} style={{ aspectRatio: 106 / (150 * heightPercent / 100) } as CSSProperties}>
    {!occupied.length && <p className="muted fitting-empty">코디에 담으신 아이템을 이곳에 놓아 드려요.</p>}
    {occupied.map(({ slot, items }) => {
      const [label, x, y, width, height, layer] = zoneOf(slot, occupied);
      return (
        <section key={slot} className="fitting-slot" data-slot={slot} aria-label={label} style={{ left: x + "%", top: ((y - top + 4) / heightPercent * 100) + "%", width: width + "%", "--zone-space": ((100 - x - width) / width * 100) + "%", "--item-height": (height * 150 / 106) + "cqw", zIndex: layer } as CSSProperties}>
          <span className="sr-only">{label}</span>
          <ul>
            {items.map((it, index) => (
              <li key={it.id} title={it.name} style={{ "--item-index": index, "--item-count": items.length } as CSSProperties}>
                <button type="button" className="selected-open" data-detail={it.id} aria-haspopup="dialog" aria-label={it.name + ' 상세 보기'}
                  onClick={e => api.openDetail(it.id, e.currentTarget)}><FitPhoto it={it} /></button>
                {!readOnly && <button type="button" className="selected-remove" aria-label={it.name + ' 코디에서 빼기'} onClick={() => api.toggleSelection(it.id)}>×</button>}
              </li>
            ))}
          </ul>
        </section>
      );
    })}
  </div>;
}

/** 크게 보기: 매장 영역 위에 코디를 크게 펼치고, 옷마다 실제 놓인 높이에 손글씨 이름과 화살표를 단다. */
function FlatLay({ api, occupied, top, heightPercent, onClose }: { api: Api; occupied: Occupied; top: number; heightPercent: number; onClose: () => void }) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => { close.current?.focus(); }, []);
  const ratio = 106 / (150 * heightPercent / 100);   // 피팅 영역의 가로/세로
  const gutter = 0.5;                                  // 양옆 메모 칸 폭 (피팅 영역 폭 대비)
  const total = 1 + gutter * 2, fx = gutter / total * 100, fw = 100 / total;
  const vbW = 100 * total * ratio;                     // 화면 비율과 같은 viewBox라 화살표가 찌그러지지 않는다
  const notes = occupied.flatMap(({ slot, items }) => {
    const [, x, y, width, height] = zoneOf(slot, occupied);
    const side: 'left' | 'right' = x + width / 2 < 50 ? 'left' : 'right';
    return items.map((it, i) => ({
      it, side,
      ax: fx + (side === 'left' ? x + width * 0.2 : x + width * 0.8) / 100 * fw,
      ay: Math.min(97, ((y - top + 4) + height / 2) / heightPercent * 100 + i * 4),
      at: 0,
    }));
  });
  for (const side of ['left', 'right'] as const) {
    const list = notes.filter(n => n.side === side).sort((a, b) => a.ay - b.ay);
    const gap = Math.min(9, 94 / Math.max(1, list.length));
    list.forEach((n, i) => { n.at = Math.max(3, n.ay, i ? list[i - 1].at + gap : 3); });
    for (let i = list.length - 1; i >= 0; i--) list[i].at = Math.min(list[i].at, i === list.length - 1 ? 97 : list[i + 1].at - gap);
  }
  const X = (v: number) => v / 100 * vbW;
  // 패널이 고정 위치의 기준이 되지 않도록 body에 그린다
  return createPortal(<section className="flatlay" role="dialog" aria-label="코디 크게 보기" onKeyDown={e => { if (e.key === 'Escape') onClose(); }}>
    <header>
      <h3>Your look <small>{notes.length}점</small></h3>
      <button ref={close} type="button" className="flatlay-close" onClick={onClose}>닫기</button>
    </header>
    <div className="flatlay-stage" style={{ '--r': total * ratio, '--fx': fx + '%', '--fw': fw + '%' } as CSSProperties}>
      <FittingRoom api={api} occupied={occupied} top={top} heightPercent={heightPercent} readOnly />
      <svg className="flatlay-arrows" viewBox={`0 0 ${vbW} 100`} preserveAspectRatio="none" aria-hidden="true">
        {notes.map(n => {
          const sx = X(n.side === 'left' ? fx - 1 : fx + fw + 1), ex = X(n.ax), dir = n.side === 'left' ? 1 : -1;
          const mx = (sx + ex) / 2, my = Math.min(n.at, n.ay) - 4;
          const ang = Math.atan2(n.ay - my, ex - mx), h = 2.2;
          const head = `M${ex - h * Math.cos(ang - 0.5)} ${n.ay - h * Math.sin(ang - 0.5)} L${ex} ${n.ay} L${ex - h * Math.cos(ang + 0.5)} ${n.ay - h * Math.sin(ang + 0.5)}`;
          return <g key={n.it.id} data-dir={dir}><path d={`M${sx} ${n.at} Q ${mx} ${my} ${ex} ${n.ay}`} /><path d={head} /></g>;
        })}
      </svg>
      <ul className="flatlay-notes" aria-hidden="true">
        {notes.map(n => <li key={n.it.id} data-side={n.side} style={{ top: n.at + '%' }}>{n.it.name}</li>)}
      </ul>
    </div>
  </section>, document.body);
}
