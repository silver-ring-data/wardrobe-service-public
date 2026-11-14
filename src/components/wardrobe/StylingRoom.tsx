'use client';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { MOODS, cat, role, type Item, type Role } from '@/lib/wardrobe';
import { createPortal } from 'react-dom';
import { recommendLooks } from '@/app/ai-actions';
import type { LookSuggestion } from '@/lib/ai/types';
import { Photo } from './ProductImage';
import type { Api } from './types';

// [이름, x%, y, 너비%, 높이, 겹침 순서]. 위에서부터 모자 → 귀걸이(오른쪽) → 목걸이(상의 목 부분 위) → 옷 순서로 쌓는다.
// 피팅룸은 패널 높이 안에 들어가야 해서 세로로 길어질수록 전부 작아진다. 그래서 세로 간격은 촘촘하게, 아이템은 크게 잡는다.
// 담은 것 중 가장 위 칸부터 그리므로, 머리 소품이 없으면 옷이 위로 당겨진다.
export const fittingZones = {
  hat: ['머리', 44, 0, 26, 12, 7],
  hair: ['헤어 소품', 18, 4, 15, 8, 8],
  eyes: ['눈', 39, 7, 22, 6, 8],
  ears: ['귀', 66, 7, 20, 13, 8],
  choker: ['목', 45, 12, 19, 7, 9],
  necklace: ['상의 목 부분', 42, 12, 26, 16, 9],
  scarf: ['목과 어깨', 74, 48, 26, 38, 7],
  outer: ['아우터', 4, 8, 54, 74, 3],
  top: ['상의', 29, 10, 52, 46, 5],
  dress: ['원피스 · 셋업', 27, 10, 54, 82, 4],
  belt: ['허리', 34, 46, 30, 9, 7],
  bottom: ['하의', 32, 35, 44, 41, 4],
  legwear: ['레그웨어', 36, 57, 36, 15, 1],
  tights: ['스타킹', 11, 36, 88, 41, 1],
  warmers: ['레그워머', 36, 57, 36, 15, 8],
  wrist: ['손목', 20, 58, 15, 10, 8],
  hand: ['손', 20, 67, 14, 8, 8],
  bag: ['하의 오른쪽', 67, 27, 26, 24, 6],
  shoes: ['발끝', 25, 67, 44, 22, 7],
  acc: ['소품', 70, 30, 19, 13, 8],
} as const;

export type FittingSlot = keyof typeof fittingZones;

const subtypeZones: Partial<Record<string, FittingSlot>> = {
  모자: 'hat', '헤어 소품': 'hair', 안경: 'eyes', 선글라스: 'eyes',
  귀걸이: 'ears', 귀찌: 'ears', 이어커프: 'ears',
  초커: 'choker', 목걸이: 'necklace', 스카프: 'scarf', 머플러: 'scarf',
  벨트: 'belt', 스타킹: 'legwear', 레그워머: 'warmers', 양말: 'legwear',
  시계: 'wrist', 팔찌: 'wrist', 반지: 'hand',
};

export function fittingSlot(item: Item): FittingSlot {
  const subtype = String(item.attrs.subtype ?? '').trim();
  const itemRole = role(item);
  if (itemRole === 'acc' && (subtype === '스타킹' || /착시\s*스타킹|타이츠|\btights\b/i.test(item.name))) return 'tights';
  if (itemRole === 'acc' && /레그\s*워머|\bleg\s*warmers?\b/i.test(subtype + ' ' + item.name)) return 'warmers';
  if (itemRole === 'acc' && /레그\s*(웨어|워머)|양말|삭스|스타킹|타이츠|leg\s*(wear|warmers?)|\bsocks?\b|\btights\b/i.test(subtype + ' ' + item.name)) {
    return 'legwear';
  }
  return subtypeZones[subtype] ?? itemRole;
}
type Result = { items: Item[]; added: number[]; reason: string };

/** 화면 규칙 조합: 비어 있는 역할(상하의·슈즈·백·액세서리)을 무드 태그 우선으로 채운다. 서버 조합을 쓸 수 없을 때(구경 모드 등) 쓴다 */
function propose(api: Api, avoid: string[]): Result {
  const chosen = api.selection.map(id => api.items.find(x => x.id === id)).filter((x): x is Item => !!x);
  const roles = new Set(chosen.map(role)), needs: Role[] = [];
  if (!roles.has('dress')) { if (!roles.has('top')) needs.push('top'); if (!roles.has('bottom')) needs.push('bottom'); }
  for (const r of ['shoes', 'bag', 'acc'] as Role[]) if (!roles.has(r)) needs.push(r);
  const terms: Record<string, string[]> = { '크롭 기장': ['크롭'], '미니 기장': ['미니'], '오버핏': ['오버핏'], '와이드 팬츠': ['와이드'], '오프숄더': ['오프숄더'] };
  const pool = api.visible.filter(x => x.prepared && !chosen.includes(x) && !avoid.some(a => (terms[a] || [a]).some(t => x.name.includes(t))));
  const added: Item[] = [];
  for (const r of needs) {
    const cands = pool.filter(x => role(x) === r && !added.includes(x));
    const pick = cands.find(x => String(x.attrs.mood || '').includes(api.mood)) || cands[0];
    if (pick) added.push(pick);
  }
  return {
    items: [...chosen, ...added], added: added.map(x => x.id),
    reason: added.length ? `태그로 조합했어요. ${api.mood} 무드를 먼저 참고하고, 비어 있던 ${added.map(x => cat(x.seg)?.[1]).join(' · ')}를 보유한 상품컷에서 골랐어요.` : '추가할 상품을 찾지 못해 고른 아이템만 모았어요.',
  };
}

/** detail이 있으면(PC) 마네킹 아래를 탭으로 나눠 아이템 상세와 코디 만들기를 번갈아 보여 준다 */
export function StylingRoom({ api, setMood, onSave, avoid, inert, detail }: {
  api: Api; setMood: (m: string) => void; onSave: (title: string, r: Result) => Promise<void>; avoid: string[]; inert: boolean; detail?: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [title, setTitle] = useState('');
  const [looks, setLooks] = useState<LookSuggestion[]>([]);
  const [lookIndex, setLookIndex] = useState(0);
  const [thinking, setThinking] = useState(false);
  const [board, setBoard] = useState(false);
  // 새 옷을 고르면 아이템 탭으로 넘어간다. 같은 옷을 보는 동안에는 사용자가 고른 탭을 유지한다
  const [pick, setPick] = useState<{ tab: 'item' | 'look'; at: number | null }>({ tab: 'look', at: null });
  const tab = api.detail != null && api.detail !== pick.at ? 'item' : pick.tab;
  const choose = (t: 'item' | 'look') => setPick({ tab: t, at: api.detail });
  const chosen = api.selection.map(id => api.items.find(x => x.id === id)).filter((x): x is Item => !!x);

  const occupied = (Object.keys(fittingZones) as FittingSlot[])
    .map(slot => ({ slot, items: chosen.filter(item => fittingSlot(item) === slot) }))
    .filter(({ items }) => items.length);
  const top = Math.min(...occupied.map(({ slot }) => fittingZones[slot][2]));
  const bottom = Math.max(...occupied.map(({ slot }) => fittingZones[slot][2] + fittingZones[slot][4]));
  const heightPercent = occupied.length ? Math.max(24, bottom - top + 8) : 16;
  // 패널의 피팅 영역은 담은 옷과 상관없이 전신 크기로 고정한다 (크게 보기는 담은 옷에 맞춘다)
  const zones = Object.values(fittingZones);
  const fixedTop = Math.min(...zones.map(z => z[2]));
  const fixedHeight = Math.max(...zones.map(z => z[2] + z[4])) - fixedTop + 8;

  const fromLook = (look: LookSuggestion): Result => ({
    items: look.item_ids.map(id => api.items.find(x => x.id === id)).filter((x): x is Item => !!x),
    added: look.added, reason: look.reason,
  });
  const show = async (mode: 'manual' | 'recommend') => {
    if ((mode === 'manual' && chosen.length < 2) || !chosen.length) return;
    setLooks([]); setLookIndex(0);
    if (mode === 'manual') {
      setResult({ items: chosen, added: [], reason: '직접 고른 아이템으로 구성한 코디예요.' });
      setTitle(api.mood + ' 코디');
      return dialog.current?.showModal();
    }
    // 서버 규칙 조합 (계절이 맞는 보유 옷 중 무드·용도 순). 실패하면 화면의 규칙 조합으로 대신한다
    setThinking(true);
    try {
      const r = api.readOnly ? null : await recommendLooks(api.selection, { mood: api.mood, avoid }).catch(() => null);
      if (r?.ok && r.looks.length) {
        setLooks(r.looks); setResult(fromLook(r.looks[0])); setTitle(r.looks[0].title);
      } else {
        const fallback = propose(api, avoid);
        setResult(r && !r.ok ? { ...fallback, reason: fallback.reason + ` (${r.error})` } : fallback);
        setTitle(api.mood + ' 코디');
      }
      dialog.current?.showModal();
    } finally { setThinking(false); }
  };
  const nextLook = () => {
    const i = (lookIndex + 1) % looks.length;
    setLookIndex(i); setResult(fromLook(looks[i])); setTitle(looks[i].title);
  };
  const replace = (old: Item) => {
    if (!result) return;
    const next = api.visible.find(x => x.prepared && role(x) === role(old) && !result.items.some(y => y.id === x.id));
    if (!next) return;
    setResult({ items: result.items.map(x => (x === old ? next : x)), added: result.added.filter(id => id !== old.id), reason: '일부 아이템을 바꾼 코디예요. 다른 아이템은 그대로 유지했어요.' });
  };

  const lookTools = <>
    <div className="styling-actions">
      <span className="eyebrow">MOOD</span>
      <div className="moods" id="moods">{MOODS.slice(0, 6).map(m => <button key={m} className="mood" aria-pressed={api.mood === m} onClick={() => setMood(m)}>{m}</button>)}</div>
      <div className="button-row">
        <button className="button primary" id="make-look" disabled={chosen.length < 2} onClick={() => show('manual')}>코디 만들기</button>
        <button className="button" id="recommend" disabled={!chosen.length || thinking} onClick={() => show('recommend')}>{thinking ? '고르는 중…' : '조합 제안'}</button>
      </div>
      <p className="prototype-note">담은 옷을 기준으로 AI가 내 옷장에서 어울리는 조합을 골라요.</p>
    </div>
    {/* 코디 상담 대화창 자리. 실제 대화는 /api/chat 작업에서 연결한다. */}
    <section className="styling-chat" aria-label="코디 상담">
      <p className="styling-chat-empty">원하는 분위기나 일정을 알려 주시면 내 옷장에서 코디를 함께 골라 드려요. 대화 기능은 준비 중이에요.</p>
      <form className="styling-chat-form" onSubmit={e => e.preventDefault()}>
        <input type="text" aria-label="코디 상담 메시지" placeholder="예: 주말 전시회에 입을 코디" disabled />
        <button type="submit" className="button" disabled>보내기</button>
      </form>
    </section>
  </>;

  return <>
    <section className="styling-panel styling-bar" id="styling-panel" aria-label="코디 구성" inert={inert} aria-hidden={inert}>
      <div className="styling-heading"><span className="eyebrow">YOUR SELECTION</span><h2>Styling room</h2><p>상세에서 ‘코디에 담기’를 누르면 여기에 담겨요.</p>
        {occupied.length > 0 && <button type="button" className="fitting-zoom" onClick={() => setBoard(true)}>크게 보기</button>}</div>
      <section className="selected-section">
        <div className="selected-heading"><span>함께 입을 아이템</span><span id="selection-count" className="muted">{chosen.length}개</span></div>
        <div className="fitting-stage">
          <FittingRoom api={api} occupied={occupied} top={fixedTop} heightPercent={fixedHeight} id="selected-list" />
        </div>
      </section>
      {detail ? (
        <section className="room-tabs">
          <div className="room-tablist" role="tablist" aria-label="Styling room 보기">
            {([['item', '아이템'], ['look', '코디']] as const).map(([key, label]) => (
              <button key={key} type="button" role="tab" id={'room-tab-' + key} aria-controls={'room-panel-' + key} aria-selected={tab === key}
                tabIndex={tab === key ? 0 : -1} onClick={() => choose(key)}>{label}</button>
            ))}
          </div>
          <div className="room-tabpanel" role="tabpanel" id="room-panel-item" aria-labelledby="room-tab-item" hidden={tab !== 'item'}>{detail}</div>
          <div className="room-tabpanel" role="tabpanel" id="room-panel-look" aria-labelledby="room-tab-look" hidden={tab !== 'look'}>{lookTools}</div>
        </section>
      ) : lookTools}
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
        {looks.length > 1 && <button className="button" onClick={nextLook}>다른 조합 ({lookIndex + 1}/{looks.length})</button>}
        {!api.readOnly && <button className="button primary" onClick={async () => { if (result) { await onSave(title.trim() || '나의 코디', result); dialog.current?.close(); } }}>룩북에 저장</button>}
        <button className="button" onClick={() => dialog.current?.close()}>계속 고르기</button>
      </div>
    </dialog>
  </>;
}

type Occupied = { slot: FittingSlot; items: Item[] }[];

/** 담은 옷을 몸의 위치대로 겹쳐 놓는 피팅 영역. 패널과 크게 보기 화면이 함께 쓴다. */
function FittingRoom({ api, occupied, top, heightPercent, id, readOnly }: { api: Api; occupied: Occupied; top: number; heightPercent: number; id?: string; readOnly?: boolean }) {
  return <div className="fitting-room" id={id} style={{ "--stage-height": api.stage.h + "px", aspectRatio: 106 / (150 * heightPercent / 100) } as CSSProperties}>
    {!occupied.length && <p className="muted fitting-empty">코디에 담은 아이템이 여기에 보여요.</p>}
    {occupied.map(({ slot, items }) => {
      const [label, x, y, width, height, layer] = fittingZones[slot];
      return (
        <section key={slot} className="fitting-slot" data-slot={slot} aria-label={label} style={{ left: x + "%", top: ((y - top + 4) / heightPercent * 100) + "%", width: width + "%", "--zone-space": ((100 - x - width) / width * 100) + "%", "--item-height": (height * 150 / 106) + "cqw", zIndex: layer } as CSSProperties}>
          <span className="sr-only">{label}</span>
          <ul>
            {items.map((it, index) => (
              <li key={it.id} title={it.name} style={{ "--item-index": index, "--item-count": items.length } as CSSProperties}>
                <button type="button" className="selected-open" data-detail={it.id} aria-haspopup="dialog" aria-label={it.name + ' 상세 보기'}
                  onClick={e => api.openDetail(it.id, e.currentTarget)}><Photo it={it} /></button>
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
    const [, x, y, width, height] = fittingZones[slot];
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
