'use client';
import { roomPath } from '@/lib/tour';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { isGroupOnly, role, type Item } from '@/lib/wardrobe';
import { kindOf } from '@/lib/attr-options';
import { createPortal } from 'react-dom';
import { FitPhoto, Photo } from './ProductImage';
import { useRouter } from 'next/navigation';
import { askConcierge } from '@/lib/consult-return';
import { PhoneIcon } from '@/components/site/PhoneIcon';
import type { Api } from './types';

// [이름, x%, y, 너비%, 높이, 겹침 순서]. 상의·하의·원피스의 가운데가 50%에 오도록 잡는다 (Styling room·크게 보기·컨시어지 배치 공통).
// 위에서부터 모자 → 귀걸이(오른쪽) → 목걸이 → 옷 순서로 쌓는다. 목걸이 · 초커는 상의 목둘레 조금 위에서 시작해 상의 위에 겹친다(2026-12-16, 예전에는 상의와 떨어뜨렸다).
// 피팅룸은 패널 높이 안에 들어가야 해서 세로로 길어질수록 전부 작아진다. 그래서 세로 간격은 촘촘하게, 아이템은 크게 잡는다.
// 담은 것 중 가장 위 칸부터 그리므로, 머리 소품이 없으면 옷이 위로 당겨진다.
export const fittingZones = {
  hat: ['머리', 39, -9, 26, 12, 7],   // 목걸이를 상의 쪽으로 내리면서(2026-12-16) 머리 줄도 6 내렸다
  hair: ['헤어 소품', 37, -9, 30, 14, 8],   // 모자와 같은 머리 자리(2026-12-16 주인). 모자도 담았으면 HAIR_BESIDE로 모자 왼쪽에 둔다
  eyes: ['눈', 34, -3, 22, 6, 8],
  ears: ['귀', 61, -5, 20, 13, 8],
  choker: ['목', 40, 7, 19, 7, 9],
  necklace: ['목걸이', 36, 3, 28, 16, 9],
  scarf: ['가방 위', 62, 3, 32, 24, 7],   // 오른쪽 줄: 스카프(위) · 가방(아래)
  outer: ['아우터', 0, 8, 54, 74, 3],
  top: ['상의', 24, 10, 52, 46, 5],
  dress: ['원피스 · 셋업', 23, 10, 54, 82, 4],
  belt: ['허리', 29, 46, 30, 9, 7],
  bottom: ['하의', 27, 35, 46, 37, 4],   // 상의보다 조금 작게 둔다(같은 폭이면 바지가 커 보인다, 2026-12-10)
  legwear: ['레그웨어', 31, 66, 36, 15, 1],
  tights: ['스타킹', 27, 38, 46, 56, 1],   // 다리 자리. 하의(35)보다 조금 아래에서 시작해 하의 뒤로 들어가고, 발끝은 신발에 가려지게 한다(2026-12-16 주인)
  // 레그워머는 종아리 아래쪽에서 신발 윗부분을 덮는다. 너무 크면 스타킹을 다 가리므로 종아리 높이만 쓴다
  warmers: ['레그워머', 33, 69, 34, 18, 8],
  wrist: ['손목', 15, 58, 15, 10, 8],
  hand: ['손', 15, 67, 14, 8, 8],
  bag: ['하의 오른쪽', 62, 27, 26, 24, 6],
  // 신발: 상품컷 여백을 잘라(trim) 피팅 영역 맨 아래에 붙이고, 신발 모양대로 크기가 정해진다. 낮은 신발은 칸 폭에 맞춰 낮게,
  // 긴 부츠는 부츠 높이만큼(shoeCap) 선다. 하의 뒤로 들어가 치마 · 바지 끝이 부츠 목을 덮는다(2026-12-17 주인, 예전에는 67~89 낮은 칸이라 부츠가 작았다)
  shoes: ['발끝', 32, 50, 36, 49, 3],
  acc: ['소품', 65, 30, 19, 13, 8],
} as const;

export type FittingSlot = keyof typeof fittingZones;
type Zone = readonly [label: string, x: number, y: number, width: number, height: number, layer: number];

/** 모자와 헤어 소품을 함께 담으면 헤어 소품은 모자 왼쪽에 둔다 */
const HAIR_BESIDE: Zone = ['헤어 소품', 8, -7, 30, 16, 8];
/**
 * 발목까지 오는 하의(기장이 롱 · 맥시, 바지는 기장이 기본이거나 비어 있을 때)는 하의 칸을 신발 윗부분까지 늘리고,
 * 상품컷 여백을 잘라 칸 높이를 채운다. 그대로 두면 바지가 칸 폭에 맞춰 작아져 밑단이 신발에 닿지 않는다(2026-12-18 주인)
 */
export const longBottom = (it: Item) => {
  const len = String(it.attrs.length ?? '');
  return len === '롱' || len === '맥시' || (kindOf(it) === 'pants' && (!len || len === '기본'));
};
const BOTTOM_LONG: Zone = ['하의', 27, 35, 46, 54, 4];
export const zoneOf = (slot: FittingSlot, occupied: { slot: FittingSlot; items?: Item[] }[]): Zone =>
  slot === 'hair' && occupied.some(o => o.slot === 'hat') ? HAIR_BESIDE
  : slot === 'bottom' && occupied.find(o => o.slot === 'bottom')?.items?.some(longBottom) ? BOTTOM_LONG
  : fittingZones[slot];
/** 칸에 맞춰 상품컷 여백을 자를지: 스타킹 · 긴 하의는 칸 위에, 신발은 칸 아래에 붙인다 */
export const trimOf = (slot: FittingSlot, it: Item) => slot === 'tights' || (slot === 'bottom' && longBottom(it)) ? 'top' as const : slot === 'shoes' ? 'bottom' as const : undefined;
/** 전신 크기 틀을 잡을 때 쓰는 모든 자리 (옆으로 비킨 헤어 소품 자리 포함) */
export const allZones: Zone[] = [...Object.values(fittingZones), HAIR_BESIDE];

const subtypeZones: Partial<Record<string, FittingSlot>> = {
  모자: 'hat', 볼캡: 'hat', 버킷햇: 'hat', 베레모: 'hat', 비니: 'hat', 페도라: 'hat',
  '헤어 소품': 'hair', 머리띠: 'hair', 헤어핀: 'hair', 집게핀: 'hair', 리본: 'hair', 스크런치: 'hair', 안경: 'eyes', 선글라스: 'eyes',
  귀걸이: 'ears', 귀찌: 'ears', 이어커프: 'ears',
  초커: 'choker', 목걸이: 'necklace', 스카프: 'scarf', 머플러: 'scarf', 숄: 'scarf', '스카프 · 머플러': 'scarf',
  벨트: 'belt', '가죽 벨트': 'belt', '체인 벨트': 'belt', 스타킹: 'legwear', 레그워머: 'warmers', 양말: 'legwear',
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

/** 신발이 칸 높이를 얼마나 쓸 수 있는지(아래에서부터). 사진만으로는 실제 길이를 모르므로 부츠 높이 값을 따르고, 비어 있으면 무릎(롱) 높이까지 */
const BOOT_CAP: Record<string, number> = { 롱: .72, 니하이: .84, 사이하이: 1 };
export const shoeCap = (item: Item) => BOOT_CAP[String(item.attrs.boot_height ?? '')] ?? .72;

export function fittingSlot(item: Item): FittingSlot {
  const subtype = String(item.attrs.subtype ?? '').trim();
  const itemRole = role(item);
  if (itemRole === 'acc' && (subtype === '스타킹' || /착시\s*스타킹|타이츠|\btights\b/i.test(item.name))) return 'tights';
  if (itemRole === 'acc' && /레그\s*워머|\bleg\s*warmers?\b/i.test(subtype + ' ' + item.name)) return 'warmers';
  if (itemRole === 'acc' && /레그\s*(웨어|워머)|양말|삭스|스타킹|타이츠|leg\s*(wear|warmers?)|\bsocks?\b|\btights\b/i.test(subtype + ' ' + item.name)) {
    return 'legwear';
  }
  if (subtypeZones[subtype]) return subtypeZones[subtype]!;
  if (itemRole === 'acc' && (!subtype || subtype === '기타' || isGroupOnly(subtype))) for (const [re, slot] of nameZones) if (re.test(item.name)) return slot;
  return itemRole;
}
type Result = { items: Item[]; added: number[]; reason: string };

/**
 * Styling room: 담은 옷을 피팅 영역에 놓고, 서랍 위 꼬리표에 룩북 저장·컨시어지 요청을 둔다.
 * 옷 상세는 서랍이 아니라 진열 벽 아래에서 올라오는 판(DetailPanel의 sheet)에 보인다.
 * 조합 추천은 컨시어지(AI)가 맡으므로 여기에는 두지 않는다.
 */
export function StylingRoom({ api, onSave, inert = false, onMessage, onPick }: {
  api: Api; onSave: (title: string, r: Result) => Promise<boolean>; inert?: boolean; onMessage?: (msg: string) => void;
  /** 핸드폰 화면(PhoneWardrobe)의 「옷장에서 고르기」. 있으면 핸드폰 모양으로 그린다 */
  onPick?: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [title, setTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const [board, setBoard] = useState(false);
  const router = useRouter();
  /** 코디 추천 · 착용컷은 컨시어지 새 상담에서 담은 옷으로 시작한다 */
  const ask = (flow: 'atelier' | 'studio') => { askConcierge({ flow, ids: chosen.map(it => it.id) }); router.push(roomPath('/ai')); };
  const chosen = api.selection.map(api.find).filter((x): x is Item => !!x);

  const occupied = (Object.keys(fittingZones) as FittingSlot[])
    .map(slot => ({ slot, items: chosen.filter(item => fittingSlot(item) === slot) }))
    .filter(({ items }) => items.length);
  const top = Math.min(...occupied.map(({ slot }) => zoneOf(slot, occupied)[2]));
  const bottom = Math.max(...occupied.map(({ slot }) => zoneOf(slot, occupied)[2] + zoneOf(slot, occupied)[4]));
  const heightPercent = occupied.length ? Math.max(24, bottom - top + 8) : 16;
  // 패널의 피팅 영역은 아래로는 전신(신발)까지 두고, 위는 담은 것 중 가장 위 칸에서 시작해 머리 소품이 없으면 옷이 위로 붙는다 (크게 보기는 담은 옷에 맞춘다).
  // 옷 크기는 피팅 영역의 폭을 따르므로 위 끝이 바뀌어도 옷 크기는 그대로다
  const zones = allZones;
  const fixedTop = occupied.length ? top : Math.min(...zones.map(z => z[2]));
  const fixedHeight = Math.max(...zones.map(z => z[2] + z[4])) - fixedTop + 8;


  const makeLook = () => {
    if (chosen.length < 2) return;
    setResult({ items: chosen, added: [], reason: '직접 고른 아이템으로 구성한 코디예요.' });
    setTitle('나의 코디');
    dialog.current?.showModal();
  };
  const save = async () => {
    if (!result || saving) return;
    setSaving(true);
    try { if (await onSave(title.trim() || '나의 코디', result)) dialog.current?.close(); } finally { setSaving(false); }
  };
  const replace = (old: Item) => {
    if (!result) return;
    const next = api.visible.find(x => x.prepared && role(x) === role(old) && !result.items.some(y => y.id === x.id));
    if (!next) return;
    setResult({ items: result.items.map(x => (x === old ? next : x)), added: result.added.filter(id => id !== old.id), reason: '일부 아이템을 바꾼 코디예요. 다른 아이템은 그대로 유지했어요.' });
  };

  // 서랍 아래: 담은 옷으로 할 수 있는 일(갤러리에 저장 · 컨시어지에 코디 추천 · 착용컷 부탁). 고르고 → 보고 → 맡기는 순서라 무대 아래에 둔다.
  // 요청 창은 컨시어지와 같은 것을 이 자리에서 열고, 요청과 제안은 컨시어지에 모인다
  const canAsk = !api.readOnly;
  const clear = () => { api.clearSelection(); onMessage?.('Styling room을 정리해 두었어요.'); };
  const room = <FittingRoom api={api} occupied={occupied} top={fixedTop} heightPercent={fixedHeight} id="selected-list" />;
  return <>
    {onPick ? <section className="phone-room" aria-label="Styling room">
      <div className="phone-room-stage">
        {chosen.length > 0 && !api.readOnly && <button type="button" className="phone-text" onClick={clear}>비우기</button>}
        {room}
      </div>
      <div className="phone-pair">
        <button type="button" className="phone-pill" onClick={onPick}><PhoneIcon name="plus" />옷장에서 고르기</button>
        <button type="button" className="phone-pill" disabled={chosen.length < 2} onClick={makeLook}><PhoneIcon name="book" />갤러리에 저장</button>
        {canAsk && <button type="button" className="phone-pill" disabled={!chosen.length} onClick={() => ask('atelier')}><PhoneIcon name="hanger" />코디 추천</button>}
        {canAsk && <button type="button" className="phone-pill" disabled={chosen.length < 2} onClick={() => ask('studio')}><PhoneIcon name="camera" />착용컷</button>}
      </div>
    </section> : <>
    {/* 컨시어지 Styling room 서랍과 같은 모양: 린넨 판 전체를 담은 옷 무대로 쓴다.
        서랍 이름은 손잡이 탭에 있으므로 머리에는 비우기 · 크게 보기만 둔다(서랍은 손잡이로 넣고 뺀다) */}
    <section className="styling-panel styling-bar wardrobe-dock" id="styling-panel" aria-label="Styling room" inert={inert} aria-hidden={inert}>
      <div className="dock-head">
        <span>
          {chosen.length > 0 && !api.readOnly && <button type="button" className="quiet" onClick={clear}>비우기</button>}
          {occupied.length > 0 && <button type="button" className="quiet" onClick={() => setBoard(true)}>크게 보기</button>}
        </span>
      </div>
      <div className="board-stage">
        {room}
      </div>
      <div className="dock-actions">
        <button type="button" className="dock-tag" id="make-look" disabled={chosen.length < 2} onClick={makeLook}>갤러리에 저장</button>
        {canAsk && <button type="button" className="dock-tag" data-ask="atelier" disabled={!chosen.length} title="컨시어지에서 이 옷으로 코디 추천을 시작해요" onClick={() => ask('atelier')}>코디 추천</button>}
        {canAsk && <button type="button" className="dock-tag" disabled={chosen.length < 2} title="컨시어지에서 이 옷으로 착용컷을 시작해요" onClick={() => ask('studio')}>착용컷</button>}
      </div>
      {board && occupied.length > 0 && <FlatLay api={api} occupied={occupied} top={top} heightPercent={heightPercent} onClose={() => setBoard(false)} />}
    </section></>}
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
        {!api.readOnly && <button className="button primary" disabled={saving} onClick={save}>갤러리에 저장</button>}
        <button className="button" onClick={() => dialog.current?.close()}>계속 고르기</button>
      </div>
    </dialog>
  </>;
}

type Occupied = { slot: FittingSlot; items: Item[] }[];

/** 담은 옷을 몸의 위치대로 겹쳐 놓는 피팅 영역. 패널과 크게 보기 화면이 함께 쓴다. */
function FittingRoom({ api, occupied, top, heightPercent, id, readOnly }: { api: Api; occupied: Occupied; top: number; heightPercent: number; id?: string; readOnly?: boolean }) {
  return <div className="fitting-room" id={id} style={{ aspectRatio: 106 / (150 * heightPercent / 100), '--ratio': 106 / (150 * heightPercent / 100) } as CSSProperties}>
    {!occupied.length && <p className="muted fitting-empty">코디에 담으신 아이템을 이곳에 놓아 드려요.</p>}
    {occupied.map(({ slot, items }) => {
      const [label, x, y, width, height, layer] = zoneOf(slot, occupied);
      return (
        <section key={slot} className="fitting-slot" data-slot={slot} aria-label={label} style={{ left: x + "%", top: ((y - top + 4) / heightPercent * 100) + "%", width: width + "%", "--zone-space": ((100 - x - width) / width * 100) + "%", "--item-height": (height * 150 / 106) + "cqw", zIndex: layer } as CSSProperties}>
          <span className="sr-only">{label}</span>
          <ul>
            {items.map((it, index) => (
              <li key={it.id} title={it.name} style={{ "--item-index": index, "--item-count": items.length, ...(slot === 'shoes' ? { "--shoe-cap": shoeCap(it) } : {}) } as CSSProperties}>
                <button type="button" className="selected-open" data-detail={it.id} aria-haspopup="dialog" aria-label={it.name + ' 상세 보기'}
                  onClick={e => api.openDetail(it.id, e.currentTarget)}><FitPhoto it={it} trim={trimOf(slot, it)} /></button>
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
