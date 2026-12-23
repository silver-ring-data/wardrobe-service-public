'use client';
// 컨시어지 상담 시안의 조각: 부서 · 결과물 카드(코디 · 착용컷 · 판정 · 비교 · 상품컷 · 확인 필요, 모두 같은 틀) · 옵션 서식(착용컷 조건 · 새 옷 정보).
// 예전 컨시어지 화면(/ai/classic, 2026-12-16 삭제)의 펼친 창과 요청 창에 있던 내용을 대화 안으로 옮겼다. 예시 데이터만 쓴다.
import { createContext, useContext, useId, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Item } from '@/lib/wardrobe';
import type { CheckupSummary } from '@/lib/insights';
import { BACKGROUNDS, BANGS, BODIES, EXPRESSIONS, HAIRS, LOOK_MODELS, POSES, FACE_STYLES, SHOT_TIMES, SIDES } from '@/lib/look-options';
import { shotSum, shotTabs, type ShotOpt } from '@/lib/shot-rows';
import { getModelFaceView, type ModelFaceView } from '@/app/ai-job-actions';
import { fittingSlot } from '@/components/wardrobe/StylingRoom';
import { LookBoard } from './LookBoard';
import type { Extra } from '@/lib/example-items';
import { FIT_LABEL, type Fit } from '@/lib/fits';
import { CategoryFields } from '@/components/wardrobe/CategoryFields';
import { AttrColumns, AttrTabBar, readAttrColumns, type AttrTab } from '@/components/wardrobe/AttrFields';
import { attrLabels, stylingFields } from '@/lib/styling-fields';
import { ATTR_OPTIONS, type OptionKey } from '@/lib/attr-options';
import { ICON_KEYS } from '@/lib/attr-icons';
import { cat, type Seg } from '@/lib/wardrobe';
import { TOUR_BACKGROUNDS, TOUR_FACE, TOUR_SHOT, tellTour, type TourHint } from '@/lib/tour';

export type ProtoItem = { name: string; img: string };

export type Dept = 'pressing' | 'atelier' | 'studio' | 'private';
export const DEPTS: Record<Dept, { no: number; ko: string; short: string; staff: string }> = {
  atelier: { no: 101, ko: '스타일링 아틀리에', short: '아틀리에', staff: '여우' },
  studio: { no: 102, ko: '포토 스튜디오', short: '스튜디오', staff: '너구리' },
  private: { no: 103, ko: '프라이빗 상담실', short: '상담실', staff: '부엉이' },
  pressing: { no: 100, ko: '프레싱 룸', short: '프레싱 룸', staff: '다람쥐' },
};

/** 시안에서 쓰는 옷의 짧은 이름 (예시 옷 목록의 상품명이 길어 대신 쓴다) */
export const SHORT: Record<number, string> = {
  13: '라운드 티', 1: '블랙 플레어 롱스커트', 3: '메리제인 펌프스 7cm', 8: '하트 귀걸이', 33: '플랫 메리제인',
  2: '아이보리 골지 니트', 29: '체크 리본 블라우스', 106: '레더 크롭 재킷', 36: '부클 레그워머', 24: '미니 백팩', 77: '스트랩 슈즈', 10: '와이드 데님',
};

export type Verdict = 'buy' | 'think' | 'skip';
/** 판정은 영어 도장(BUY · THINK) 대신 말로 보인다 */
const VERDICT: Record<Verdict, string> = { buy: '겹치는 옷이 거의 없어요', think: '따져 볼 점이 있어요', skip: '대신할 만한 옷이 있어요' };
/** 판정 기호: ○ 겹침이 거의 없음 · △ 따져 볼 점 · ✕ 대신할 옷이 있음 (참고 의견, 결정은 주인) */
const MARK: Record<Verdict, string> = { buy: '○', think: '△', skip: '✕' };
/** 구매 의견의 요약 한 줄 앞에 붙이는 말: 추천하는지부터 알린다 (2026-12-24 주인) */
const ADVICE: Record<Verdict, string> = { buy: '추천해 드려요', think: '조금 애매해요', skip: '추천하지 않아요' };

/** 코디 한 벌. base가 있으면 그 코디를 고쳐 만든 것이라 바뀐 옷을 표시한다 */
/** extras: 예시 옷(옷장에 없는 옷, 글자만, src/lib/example-items.ts) */
export type Look = { title: string; ids: number[]; reason: string; base?: number[]; extras?: Extra[]; fits?: Fit[]; best?: boolean };
/** 내 옷과 겹치는 정도: 거의 같음 · 비슷함 (ai-jobs.ts의 Duplicate) */
export type DupLevel = 'same' | 'similar';
/** 결과물. 한 번에 하나의 답만 준다: 판정은 판정만, 코디는 사용자가 이어서 부탁할 때 따로 만든다 */
export type Result =
  | { type: 'look'; looks: Look[] }
  /** 착용컷. ids는 그 착용컷에 입힌 옷이라 Styling room처럼 함께 보이고, 바꿔서 다시 찍을 때 쓴다 */
  /** saved: 이미 룩북에 실은 착용컷 */
  | { type: 'photo'; title: string; src: string; comment: string; ids?: number[]; saved?: boolean; extras?: Extra[]; redone?: boolean; opt?: ShotOpt; memo?: string }
  /** 착용컷 비교: 이미 찍은 착용컷을 나란히 견준다. pick은 아틀리에가 권하는 장, job · look은 그 착용컷의 의뢰 · 갤러리 코디 */
  | { type: 'shots'; title: string; comment: string; pick: number; shots: { src: string; title: string; note: string; ids?: number[]; extras?: Extra[]; fits?: Fit[]; job?: number; look?: string }[] }
  /** url: 판정을 맡길 때 붙인 상품 링크 (샀을 때 그 링크로 새 옷을 맡긴다) */
  | { type: 'verdict'; name: string; src: string; verdict: Verdict; price?: string; material?: string; headline: string; reason: string; dups: { id: number; why: string; level?: DupLevel }[]; url?: string; checks?: string[]; deep?: boolean; info?: InfoSeed }
  | { type: 'compare'; headline: string; reason: string; pick: number; options: { name: string; src: string; verdict: Verdict; why: string; price?: string; material?: string; note?: string; dups: number[]; dupWhy?: string[]; dupLevel?: DupLevel[]; info?: InfoSeed }[]; checks?: string[] }
  /** applied: 이미 진열에 건 상품컷 (false면 확인 대기), id: 그 옷의 번호 (수선을 맡길 때 쓴다). held: 아직 사지 않아 찜한 옷으로 옮김, repair: 수선 결과 */
  | { type: 'product'; title: string; src: string; before?: string; shelf: string; attrs: [string, string, 'ai' | 'me'][]; notes?: [string, string][]; form?: ProductForm; applied?: boolean; id?: number; held?: boolean; repair?: boolean; discarded?: boolean; redone?: boolean }
  /** ended: 작업 그만두기로 마친 결과. redone: 더는 고를 수 없는 지난 결과. used가 함께 있으면 다시 맡긴 것이 아니라 사진을 그대로 쓰기로 고른 것이다 */
  | { type: 'review'; of: 'photo' | 'product'; title: string; attempts: { src: string; problems: string[] }[]; redone?: boolean; used?: boolean; ended?: boolean };

export const KIND_NAME: Record<Result['type'], string> = { look: '코디', photo: '착용컷', shots: '착용컷 비교', verdict: '구매 의견', compare: '비교', product: '상품컷', review: '확인 필요' };
/** 여러 벌 가운데 권하는 벌. 예전 결과에는 표시가 없어 첫 벌 */
export const bestLook = (looks: Look[]) => looks.find(l => l.best) ?? looks[0];
export const resultTitle = (r: Result) =>
  r.type === 'look' ? bestLook(r.looks).title + (r.looks.length > 1 ? ` 외 ${r.looks.length - 1}벌` : '')
  : r.type === 'verdict' ? r.name : r.type === 'compare' ? r.options[r.pick].name : r.type === 'shots' ? r.shots[r.pick].title : r.title;
export const resultPic = (r: Result, items: Record<number, ProtoItem>) =>
  r.type === 'look' ? items[bestLook(r.looks).ids[0]]?.img : r.type === 'compare' ? r.options[r.pick].src : r.type === 'shots' ? r.shots[r.pick].src : r.type === 'review' ? r.attempts.at(-1)?.src : r.src;

export type CardActions = {
  feedback: (id: number, act: 'swap' | 'drop', why?: string) => void;
  edit: (ids: number[]) => void;
  say: (text: string) => void;
  /** 검수에서 떨어진 결과: 이 사진 쓰기 · 이 사진으로 이어서 · 처음부터 다시 */
  redo: (how: 'use' | 'continue' | 'fresh', fix: string, of: 'photo' | 'product', said?: string) => void;
  /** 맡김 · 수선을 취소한다 (상품컷 결과에만, 확인 창을 거친다). label은 버튼 문구 */
  discard?: { label: string; run: () => void };
  /** 착용컷의 옷을 Styling room에서 바꿔 다시 찍는다 */
  reshoot: (ids: number[]) => void;
};

/** 문장마다 줄을 바꿔 보인다 */
export function Lines({ text, className = 'rcard-text' }: { text: string; className?: string }) {
  const parts = text.split(/(?<=[.!?])\s+/).filter(Boolean);
  return <p className={className}>{parts.map((t, i) => <span key={i} className="line">{t}</span>)}</p>;
}

const sentences = (t: string) => t.split(/(?<=[.!?])\s+/).filter(Boolean);
/**
 * 부서 직원이 결과와 함께 하는 말 (한 줄씩). 결론과 이유 · 코멘트는 모두 여기, 카드에는 정보만 둔다.
 * 후보가 여럿이면(코디 여러 벌 · 비교) 후보마다의 이유는 행 안에 두고 여기에는 결론만 둔다.
 */
export const resultSay = (r: Result): string[] =>
  // 코디 여러 벌: 권하는 벌을 말하고 이유는 아래 글 칸에 둔다 (같은 글을 두 번 적지 않는다). 한 벌이거나 예전 결과면 첫 벌의 이유를 한두 문장으로
  r.type === 'look' ? (r.looks.length === 1 && r.looks[0].best ? [`「${r.looks[0].title}」 코디를 준비했어요.`] : r.looks.some(l => l.best) ? [`코디 ${r.looks.length}벌을 준비했어요.`, `그중에서는 「${bestLook(r.looks).title}」 쪽을 권해 드려요.`] : sentences(r.looks[0].reason).slice(0, 2))
  : r.type === 'photo' ? (r.comment ? sentences(r.comment) : ['착용컷을 찍었어요.'])
  : r.type === 'shots' ? (r.comment ? sentences(r.comment) : [`착용컷 ${r.shots.length}장을 견주어 봤어요.`])
  : r.type === 'compare' ? [`${r.headline}.`, ...sentences(r.reason)]
  // 구매 의견은 요약 한 줄만 말하고 이유는 사진 옆 글 칸에 둔다
  : r.type === 'verdict' ? [`${ADVICE[r.verdict]} · ${r.headline}.`]
  : r.type === 'product' ? (r.redone ? ['다시 맡기시기 전의 상품컷이에요.'] : r.held ? ['상품컷을 만들어 옷장의 「찜한 옷」에 담아 두었어요.'] : r.repair ? (r.applied ? ['수선한 상품컷으로 바꿔 두었어요.'] : ['상품컷을 수선했어요.', '원본과 견주어 보시고 마음에 드시면 바꿔 드릴게요.']) : r.applied ? ['상품컷을 만들어 진열해 두었어요.', `${r.shelf}에서 보실 수 있어요.`] : ['상품컷을 만들었어요.', `${r.shelf}에 걸 예정이에요.`, `정보를 확인해 주시면 진열해 드릴게요.${r.attrs.some(x => x[2] === 'ai') ? ' 색이 다른 칸은 프레싱 룸에서 사진을 보고 채운 칸이에요.' : ''}`])
  : r.used ? ['아쉬운 점이 있지만 그대로 쓰기로 하신 사진이에요.'] : r.redone ? ['아쉬운 점이 있어 다시 맡기신 사진이에요.'] : r.ended ? ['아쉬운 점이 있어 여기까지 하신 사진이에요.'] : ['사진에서 아쉬운 점을 찾았어요.', '이대로 쓰시거나 다시 맡기실 수 있어요.'];

/** 결과 아래 「다음에 할 일」 버튼. 첫 번째가 추천이라 진하게 보인다. done이 있으면 누른 뒤 그 문구로 바뀌고 다시 누를 수 없다 */
export type Next = { label: string; run: () => void; done?: string; disabled?: boolean };
/** 다음에 할 일이 적용될 후보: 코디는 고른 벌, 비교는 고른 후보 */
export type Chosen = { look?: Look; index?: number };
export function NextRow({ next, hint }: { next: Next[]; hint?: string }) {
  const [done, setDone] = useState<string[]>([]);
  return <>
    {next.map((n, i) => {
      const was = done.includes(n.label);
      return (
        <button key={n.label} type="button" className="next-chip" data-next={n.label} data-rec={i === 0 || undefined} disabled={was || n.disabled}
          onClick={() => { if (n.done) setDone(xs => [...xs, n.label]); n.run(); }}>
          {was ? n.done : n.label}
        </button>
      );
    })}
    {hint && <small className="rcard-hint">{hint}</small>}
  </>;
}

const nameOf = (id: number, items: Record<number, ProtoItem>) => items[id]?.name ?? '';
const itemsOf = (ids: number[], wardrobe: Item[]) => ids.map(id => wardrobe.find(w => w.id === id)).filter((w): w is Item => !!w);

/**
 * 결과물은 같은 크기의 칸(타일)을 나란히 붙여 보인다. 메신저에서 사진 · 파일 여러 개를 보낼 때처럼.
 * 칸마다 내용은 하나(사진 · Styling room 배치 · 옷 목록 · 정보)이고, 이름은 칸 아래 짧게 단다.
 * 말(결론 · 이유)은 카드 위 말풍선이 맡으므로 칸에는 문장을 두지 않는다.
 */
type Tile = { key: string; label: string; body: React.ReactNode; kind?: 'photo' | 'board' | 'list'; onOpen?: () => void; mark?: React.ReactNode };
/**
 * 말풍선 안에서 펼친 세부 내용의 「다음에 할 일」을 말풍선 밖 줄에 그리기 위한 자리.
 * NextHost 안에서는 Tiles가 next를 이 자리로 옮겨 그린다(자리가 아직 없으면 그리지 않는다).
 */
const NextSlot = createContext<{ el: HTMLElement | null } | null>(null);
export function NextHost({ bubble, children }: { bubble: React.ReactNode; children?: React.ReactNode }) {
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  return (
    <NextSlot.Provider value={{ el }}>
      {bubble}
      <div className="next-row" ref={setEl}>{children}</div>
    </NextSlot.Provider>
  );
}

function Tiles({ title, side, tiles, children, below, next, tone }: {
  title: React.ReactNode; side?: React.ReactNode; tiles?: Tile[]; children?: React.ReactNode; below?: React.ReactNode; next?: React.ReactNode; tone?: 'review';
}) {
  const slot = useContext(NextSlot);
  return (<>
    <div className="tiles-set" data-tone={tone}>
      <p className="tiles-title">{title}{side && <span className="tiles-side">{side}</span>}</p>
      {tiles && <div className="tiles">
        {tiles.map(t => (
          <figure key={t.key} className="tile" data-kind={t.kind ?? 'list'}>
            <div className="tile-body" onClick={t.onOpen} data-open={t.onOpen ? true : undefined}>
              {t.body}<span className="tile-label">{t.label}</span>{t.mark && <span className="tile-mark">{t.mark}</span>}
            </div>
          </figure>
        ))}
      </div>}
      {children}
    </div>
    {below}
    {next && (slot ? slot.el && createPortal(next, slot.el) : <div className="next-row">{next}</div>)}
  </>);
}

/** 옷 목록 칸: 사진과 이름 한 줄씩. 누를 수 있으면 그 옷을 고른다 */
/** 예시 옷 한 벌: 사진 없이 점선 칸에 「예시」 딱지와 자리 · 이름 */
export function ExtraChip({ e }: { e: Extra }) {
  return <span className="extra-chip" title={`예시 옷(옷장에 없는 옷) · ${e.slot}`}><em>예시</em>{e.name}</span>;
}

function ItemList({ ids, items, sel, added, onPick, extras = [] }: { ids: number[]; items: Record<number, ProtoItem>; sel?: number | null; added?: number[]; onPick?: (id: number) => void; extras?: Extra[] }) {
  return (
    <ul className="tile-rows">
      {extras.map((e, k) => <li key={'x' + k} className="extra-row"><ExtraChip e={e} /></li>)}
      {ids.map(id => items[id] && (
        <li key={id} data-sel={sel === id || undefined} data-new={added?.includes(id) || undefined}>
          <button type="button" disabled={!onPick} aria-label={nameOf(id, items)} onClick={() => onPick?.(id)}>
            <img src={items[id].img} alt="" /><span>{nameOf(id, items)}</span>{added?.includes(id) && <em className="new-mark">바뀜</em>}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** 고쳐 만든 코디(base)와 견줘 새로 들어온 옷과 그 자리. 배치의 그 자리를 표시하는 style도 만든다 */
function useChanges(look: Look, wardrobe: Item[], scope: string) {
  const added = look.base ? look.ids.filter(id => !look.base!.includes(id)) : [];
  const slotOf = (id: number) => { const w = wardrobe.find(x => x.id === id); return w ? fittingSlot(w) : null; };
  const slots = added.map(slotOf).filter(Boolean);
  const style = slots.length > 0 && <style>{slots.map(sl => `#${scope} .fitting-slot[data-slot="${sl}"]`).join(',') + '{outline:1.5px solid var(--accent);outline-offset:3px}' + slots.map(sl => `#${scope} .fitting-slot[data-slot="${sl}"]::after`).join(',') + "{content:'바뀜';position:absolute;right:-4px;top:-10px;font-size:9px;line-height:1;padding:2px 4px;background:var(--accent);color:var(--white)}"}</style>;
  return { added, style };
}

/** 옷 하나를 눌렀을 때의 피드백 칸 */
function ItemFeedback({ id, items, act, onDone }: { id: number; items: Record<number, ProtoItem>; act: CardActions; onDone: () => void }) {
  const [why, setWhy] = useState<string | undefined>();
  return (
    <div className="item-feedback">
      <p>「{nameOf(id, items)}」 어떤 점이 아쉬우세요?</p>
      <div className="chips">{['색', '핏', '굽 · 기장', '분위기'].map(w => <button key={w} type="button" aria-pressed={why === w} onClick={() => setWhy(why === w ? undefined : w)}>{w}</button>)}</div>
      <div className="chips">
        <button type="button" className="strong" onClick={() => { act.feedback(id, 'swap', why); onDone(); }}>다른 걸로 바꿔 주세요</button>
        <button type="button" className="strong" onClick={() => { act.feedback(id, 'drop', why); onDone(); }}>빼 주세요</button>
      </div>
    </div>
  );
}

/** 코디 한 벌의 열: 배치 그림과 이름만. 누르면 그 벌이 골라지고, 이유와 옷은 그림 줄 아래에 고른 벌 것만 넓게 보인다 (PickStory) */
function LookCol({ look, index, picked, wardrobe, onPick, onItem }: {
  look: Look; index: number; picked: boolean; wardrobe: Item[]; onPick: () => void; onItem: (id: number) => void;
}) {
  const scope = 'lr' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const { style } = useChanges(look, wardrobe, scope);
  return (
    <li data-sel={picked || undefined} onClick={onPick}>
      <div className="cand-board" id={scope}>{style}<LookBoard items={itemsOf(look.ids, wardrobe)} onOpen={it => { onPick(); onItem(it.id); }} full /></div>
      {look.best && <em className="cand-best">추천</em>}
      <p className="cand-name"><span className="cand-no">{index + 1}</span><b>{look.title}</b></p>
    </li>
  );
}

const FIT_MARK: Record<Fit['fit'], [string, Verdict]> = { yes: ['○', 'buy'], maybe: ['△', 'think'], no: ['✕', 'skip'] };
/**
 * 고른 코디 · 착용컷의 설명: 의견 → 말씀하신 조건마다 맞는지 → 입는 옷. 확인 전표 · 코디 평가와 같은 서식이고, 고른 그림 칸과 한 테두리로 이어진다.
 * 조건 확인은 주인이 말한 조건이 있을 때만 온다 (예전 결과에도 없다)
 */
function PickStory({ label, text, fits, ids, extras, items, onItem }: { label: string; text: string; fits?: Fit[]; ids: number[]; extras?: Extra[]; items: Record<number, ProtoItem>; onItem?: (id: number) => void }) {
  const shown = ids.filter(id => items[id]);
  return (
    <div className="slip-look cand-story">
      {text && <section className="slip-step"><h4 className="shot-side-title">{label}</h4><p>{text}</p></section>}
      {fits && fits.length > 0 && <section className="slip-step"><h4 className="shot-side-title">말씀하신 조건</h4>
        <dl className="fit-rows">{fits.map(f => <div key={f.want}><dt><i className="v-mark" data-v={FIT_MARK[f.fit][1]} title={FIT_LABEL[f.fit]} aria-label={FIT_LABEL[f.fit]}>{FIT_MARK[f.fit][0]}</i>{f.want}</dt><dd>{f.why}</dd></div>)}</dl></section>}
      {(shown.length > 0 || !!extras?.length) && <section className="slip-step"><h4 className="shot-side-title">{onItem ? '입는 옷' : '입은 옷'}</h4>
        {shown.length > 0 && <div className="cand-items">{shown.map(id => onItem
          ? <button key={id} type="button" title={nameOf(id, items)} onClick={() => onItem(id)}><img src={items[id].img} alt={nameOf(id, items)} /></button>
          : <span key={id} title={nameOf(id, items)}><img src={items[id].img} alt={nameOf(id, items)} /></span>)}</div>}
        {extras?.length ? <div className="cand-extras">{extras.map((x, k) => <ExtraChip key={k} e={x} />)}</div> : null}</section>}
    </div>
  );
}

/**
 * 코디. 한 벌이면 칸 [Styling room 배치] [옷 목록], 여러 벌이면 그림을 나란히 두고 눌러 고른다. 글은 고른 벌 것만 아래에 넓게 둔다.
 * 고쳐 만든 코디면 바뀐 옷을 표시하고, 옷을 누르면 그 옷만 피드백한다. 다음에 할 일은 고른 벌에 적용된다.
 */
function LookCard({ r, round, items, wardrobe, act, next }: { r: Extract<Result, { type: 'look' }>; round?: number; items: Record<number, ProtoItem>; wardrobe: Item[]; act: CardActions; next: (sel?: Chosen) => Next[] }) {
  const scope = 'lc' + useId().replace(/[^a-zA-Z0-9]/g, '');
  // 권하는 벌을 먼저 펼친다 (예전 결과에는 권하는 벌이 없어 첫 벌)
  const [at, setAt] = useState(() => r.looks.indexOf(bestLook(r.looks)));
  const [sel, setSel] = useState<number | null>(null);
  const look = r.looks[Math.min(at, r.looks.length - 1)];
  const { added, style } = useChanges(look, wardrobe, scope);
  const feedback = sel != null && <ItemFeedback key={sel} id={sel} items={items} act={act} onDone={() => setSel(null)} />;
  const roundMark = round ? <small>{round}차 제안</small> : null;
  if (r.looks.length > 1) return (
    <Tiles title={<><b>코디 {r.looks.length}벌</b>{roundMark}</>} below={feedback} next={<NextRow key={at} next={next({ look })} />}>
      <ol className="cand-rows cand-cols">
        {r.looks.map((l, i) => <LookCol key={i} look={l} index={i} picked={i === at} wardrobe={wardrobe}
          onPick={() => { if (i !== at) { setAt(i); setSel(null); } }} onItem={id => setSel(sel === id ? null : id)} />)}
      </ol>
      <PickStory label="추천 이유" text={look.reason} fits={look.fits} ids={look.ids} extras={look.extras} items={items} onItem={id => setSel(sel === id ? null : id)} />
    </Tiles>
  );
  return (
    <Tiles title={<><b>{look.title}</b>{roundMark}</>} below={feedback} next={<NextRow next={next({ look })} />}
      tiles={[
        { key: 'board', kind: 'board', label: 'Styling room',
          body: <div className="board-fill" id={scope}>{style}<LookBoard items={itemsOf(look.ids, wardrobe)} onOpen={it => setSel(sel === it.id ? null : it.id)} full /></div> },
        { key: 'items', label: `옷 ${look.ids.length + (look.extras?.length ?? 0)}벌`, body: <ItemList ids={look.ids} items={items} sel={sel} added={added} extras={look.extras} onPick={id => setSel(sel === id ? null : id)} /> },
      ]} />
  );
}

/**
 * 구매 후보. 비교(후보 여럿)는 코디 추천처럼 사진 줄 아래에 고른 후보의 글 칸을 두고, 살까 말까(후보 하나)는 사진 오른쪽에 이름과 이유를 둔다.
 * 어느 쪽이든 그 아래에 옷장과 비교(거의 같은 옷 · 조금 다른 옷)를 적는다 (2026-12-24 주인).
 * 사용자가 적은 메모는 판정에만 쓰고 다시 보이지 않는다.
 */
type Cand = { name: string; src: string; verdict: Verdict; why?: string; price?: string; material?: string; dups: { id: number; why?: string; level?: DupLevel }[] };
/** 겹치는 옷 목록에 스크롤 없이 보이는 수 */
const DUPS_SHOWN = 3;
/** 겹치는 옷 한 묶음: 한 벌 한 행. 글 길이에 따라 행 높이가 달라 셋째 행까지의 높이를 재서 그만큼만 보인다 */
function DupGroup({ name, same, dups, items }: { name: string; same?: boolean; dups: Cand['dups']; items: Record<number, ProtoItem> }) {
  const ref = useRef<HTMLUListElement>(null);
  const more = dups.length > DUPS_SHOWN;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !more) return;
    const fit = () => {
      const last = el.children[DUPS_SHOWN - 1] as HTMLElement;
      el.style.maxHeight = `${last.offsetTop + last.offsetHeight - (el.children[0] as HTMLElement).offsetTop}px`;
    };
    fit();
    const ro = new ResizeObserver(fit);
    Array.from(el.children).forEach(c => ro.observe(c));
    return () => ro.disconnect();
  }, [more, dups.length]);
  return (
    <div>
      <dt><i className="dup-mark" aria-hidden="true">{same ? '=' : '≒'}</i>{name}</dt>
      <dd>{!dups.length ? <span role="img" aria-label="옷장에 없어요">-</span> : <ul ref={ref} className="dup-list" data-more={more || undefined} tabIndex={more ? 0 : undefined} aria-label={name}>{dups.map(d => (
        <li key={d.id}>{items[d.id] ? <img src={items[d.id].img} alt="" /> : <i />}<span><b>{nameOf(d.id, items)}</b>{d.why && <small>{d.why}</small>}</span></li>
      ))}</ul>}</dd>
    </div>
  );
}
/** 고른 후보의 글 칸. photo가 있으면(살까 말까) 사진 오른쪽에 이름과 이유를 둔다. 옷장과 비교는 옷이 없는 묶음도 제목을 두고 「-」로 적는다. 정도가 없는 예시 결과는 조금 다른 옷으로 본다 */
function BuyStory({ why, dups, checks, items, photo }: { photo?: CandHead; why?: string; dups: Cand['dups']; checks?: string[]; items: Record<number, ProtoItem> }) {
  const reason = why && <section className="slip-step"><h4 className="shot-side-title">이유</h4><Lines text={why} className="buy-why" /></section>;
  return (
    <div className="slip-look cand-story buy-story" data-one={photo ? true : undefined}>
      {photo ? <div className="buy-one"><CandImg src={photo.src} /><div><CandName c={photo} />{reason}</div></div> : reason}
      <section className="slip-step"><h4 className="shot-side-title">옷장과 비교</h4>
        <dl className="dup-rows">
          <DupGroup name="거의 같은 옷" same dups={dups.filter(d => d.level === 'same')} items={items} />
          <DupGroup name="조금 다른 옷" dups={dups.filter(d => d.level !== 'same')} items={items} />
        </dl></section>
      {/* 심층 분석을 마치고도 남은 것만. 첫 결과에는 두지 않고 심층 분석하기에서 묻는다 */}
      {checks && checks.length > 0 && <section className="slip-step"><h4 className="shot-side-title">구매 전 확인할 것</h4><ul>{checks.map(c => <li key={c}>{c}</li>)}</ul></section>}
    </div>
  );
}
type CandHead = Pick<Cand, 'name' | 'src' | 'verdict' | 'price' | 'material'>;
const CandImg = ({ src }: { src: string }) => src ? <img src={src} alt="" /> : <span className="cand-noimg" aria-hidden="true" />;
/** 판정 기호 · 이름 → 가격 · 소재 */
function CandName({ c }: { c: CandHead }) {
  const spec = [c.price, c.material].filter(Boolean).join(' · ');
  return <>
    <p className="cand-name"><i className="v-mark" data-v={c.verdict} title={VERDICT[c.verdict]} aria-label={VERDICT[c.verdict]}>{MARK[c.verdict]}</i><b>{c.name}</b></p>
    {spec && <p className="cand-spec">{spec}</p>}
  </>;
}

/** 심층 분석에 함께 보내는 것: 더 깊이 볼 점 · 확인할 것의 답 · 다른 의견 · 겹치지 않는 옷 · 참고 사진 */
export type DeepAsk = { focus: string[]; text: string; not_dup: number[]; answers: { q: string; a: string }[]; photos: File[] };
const UNKNOWN = '모르겠어요';
/** 한 번에 더할 수 있는 참고 사진 (서버의 REF_PHOTO_MAX와 같다) */
const DEEP_PHOTOS = 4;
const OVERLAP = '옷장과 겹치는지', OPINION = '제 의견은 달라요';
/** 더 깊이 볼 점과, 구매 전 확인할 것 가운데 그 점에 드는 물음을 가리는 말 */
const DEEP_TOPICS: [string, RegExp | null][] = [
  [OVERLAP, null],
  ['사이즈 · 체형', /cm|총장|기장|실측|사이즈|치수|어깨|가슴|허리|소매|발볼|굽|길이|핏|키/],
  ['소재 · 품질', /소재|혼용|안감|두께|비침|보풀|세탁|상태|사진|질감|마감|하자|신축|가죽|충전/],
  ['가격', /가격|할인|배송|환불|교환|반품|수수료/],
  ['코디 활용', null],
  [OPINION, null],
];
/**
 * 심층 분석하기: 어떤 점을 더 깊이 볼지 먼저 고르고, 고른 점에 필요한 칸만 채운다 (2026-12-24 주인, 한 번에 다 물으면 내용이 많다).
 * 칸은 비워도 맡길 수 있고, 「제 의견은 달라요」만 골랐을 때는 의견이나 사진이 있어야 한다
 */
export function DeepForm({ checks, dups, items, onSend, onCompare, onAlt, onCancel }: {
  checks: string[]; dups: { id: number }[]; items: Record<number, ProtoItem>; onSend: (ask: DeepAsk) => Promise<unknown>; onCompare?: () => void; onAlt: () => void; onCancel: () => void;
}) {
  const [on, setOn] = useState<string[]>([]);
  const [picked, setPicked] = useState(false);
  const [ans, setAns] = useState<Record<string, string>>({});
  const [no, setNo] = useState<number[]>([]);
  const [text, setText] = useState('');
  const [pics, setPics] = useState<{ file: File; src: string }[]>([]);
  const [busy, setBusy] = useState(false);
  if (!picked) return (
    <div className="deep-form">
      <div className="deep-topics">
        {DEEP_TOPICS.map(([t]) => <button key={t} type="button" aria-pressed={on.includes(t)} onClick={() => setOn(xs => xs.includes(t) ? xs.filter(x => x !== t) : [...xs, t])}>{t}</button>)}
      </div>
      <button type="button" className="slip-primary" disabled={!on.length} onClick={() => setPicked(true)}>다 골랐어요</button>
      <p className="quick-links">
        {onCompare && <button type="button" onClick={onCompare}>다른 후보와 비교하기</button>}
        <button type="button" onClick={onAlt}>겹치지 않는 대안 묻기</button>
        <button type="button" className="quit" onClick={onCancel}>작업 그만두기</button>
      </p>
    </div>
  );
  // 고른 점은 목록의 순서대로. 어느 점에도 들지 않는 물음은 무엇을 골랐든 함께 묻는다
  const topics = DEEP_TOPICS.filter(([t]) => on.includes(t)), focus = topics.map(([t]) => t).filter(t => t !== OPINION);
  const asks = checks.filter(q => topics.some(([, re]) => re?.test(q)) || !DEEP_TOPICS.some(([, re]) => re?.test(q)));
  const shown = on.includes(OVERLAP) ? dups.filter(d => items[d.id]) : [];
  const answers = asks.flatMap(q => (ans[q]?.trim() ? [{ q, a: ans[q].trim() }] : []));
  const empty = !focus.length && !text.trim() && !pics.length && !answers.length;
  return (
    <form className="retry-form appeal-form deep-form" onSubmit={async e => { e.preventDefault(); setBusy(true); await onSend({ focus, text: text.trim(), not_dup: shown.length ? no : [], answers, photos: pics.map(p => p.file) }); setBusy(false); }}>
      <p className="deep-picked"><b>{topics.map(([t]) => t).join(', ')}</b><button type="button" onClick={() => setPicked(false)}>다시 고르기</button></p>
      {asks.length > 0 && <fieldset><legend>구매 전 확인할 것</legend>
        <ul className="deep-checks">{asks.map(c => <li key={c}><span>{c}</span>
          <span className="check-answers"><input value={ans[c] === UNKNOWN ? '' : ans[c] ?? ''} maxLength={80} placeholder="답 적기" aria-label={`${c} 답`} onChange={e => setAns(x => ({ ...x, [c]: e.target.value }))} />
            <button type="button" aria-pressed={ans[c] === UNKNOWN} onClick={() => setAns(x => ({ ...x, [c]: x[c] === UNKNOWN ? '' : UNKNOWN }))}>{UNKNOWN}</button></span></li>)}</ul>
      </fieldset>}
      {shown.length > 0 && <fieldset><legend>겹치지 않는 옷이 있으면 골라 주세요</legend>
        {shown.map(d => <label key={d.id}><input type="checkbox" checked={no.includes(d.id)} onChange={() => setNo(xs => xs.includes(d.id) ? xs.filter(x => x !== d.id) : [...xs, d.id])} />
          <img src={items[d.id].img} alt="" /><span>{nameOf(d.id, items)}</span></label>)}
      </fieldset>}
      <fieldset><legend>{on.includes(OPINION) ? '다르게 보시는 점' : '더 알려 주실 점이 있으면 적어 주세요'}</legend>
        <textarea rows={2} maxLength={300} value={text} onChange={e => setText(e.target.value)} aria-label={on.includes(OPINION) ? '다르게 보시는 점' : '더 알려 주실 점'} placeholder="예: 겨울에 입을 짧은 검정 치마가 없어요" />
        <span className="deep-pics">
          {pics.map((p, k) => <button key={p.src} type="button" aria-label={`사진 ${k + 1} 빼기`} onClick={() => setPics(xs => xs.filter(x => x !== p))}><img src={p.src} alt="" /><i aria-hidden="true">×</i></button>)}
          {pics.length < DEEP_PHOTOS && <label className="deep-add">사진 더하기<input type="file" accept="image/*" multiple onChange={e => { const got = [...(e.target.files ?? [])].map(file => ({ file, src: URL.createObjectURL(file) })); e.target.value = ''; setPics(xs => [...xs, ...got].slice(0, DEEP_PHOTOS)); }} /></label>}
        </span>
      </fieldset>
      <span className="appeal-act"><button type="submit" className="slip-primary" disabled={busy || empty}>{busy ? '맡기는 중…' : '심층 분석 맡기기'}</button>
        <button type="button" className="appeal-cancel" onClick={onCancel}>작업 그만두기</button></span>
    </form>
  );
}

/** 착용컷 비교에 이의: 다르게 보는 까닭을 적는다 */
export function AppealForm({ onSend, onCancel }: { onSend: (text: string) => Promise<unknown>; onCancel: () => void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <form className="retry-form appeal-form" onSubmit={async e => { e.preventDefault(); setBusy(true); await onSend(text.trim()); setBusy(false); }}>
      <textarea rows={2} maxLength={300} value={text} onChange={e => setText(e.target.value)} aria-label="다르게 보시는 이유" placeholder="다르게 보시는 점 (예: 저는 편하게 걸을 수 있는 쪽이 더 중요해요)" />
      <span className="appeal-act"><button type="submit" className="slip-primary" disabled={busy || !text.trim()}>{busy ? '맡기는 중…' : '다시 봐 주세요'}</button>
        <button type="button" className="appeal-cancel" onClick={onCancel}>작업 그만두기</button></span>
    </form>
  );
}

function CompareCard({ r, items, next }: { r: Extract<Result, { type: 'compare' }>; items: Record<number, ProtoItem>; next: (sel?: Chosen) => Next[] }) {
  const [at, setAt] = useState(r.pick);
  const o = r.options[at] ?? r.options[0];
  return (
    <Tiles title={<b>후보 {r.options.length}개 비교</b>} next={<NextRow key={at} next={next({ index: at })} />}>
      <ol className="cand-rows cand-cols" data-many={r.options.length > 3 || undefined}>
        {r.options.map((x, i) => <li key={i} data-sel={i === at || undefined} onClick={() => setAt(i)}>{i === r.pick && <em className="cand-best">추천</em>}<CandImg src={x.src} /><CandName c={x} /></li>)}
      </ol>
      <BuyStory why={o.why} dups={o.dups.map((id, k) => ({ id, why: o.dupWhy?.[k], level: o.dupLevel?.[k] }))} items={items} />
    </Tiles>
  );
}

/** 착용컷 비교: 사진은 나란히, 설명은 코디 추천처럼 고른 장 것만 아래에 보인다. 사진을 누르면 그 장으로 정한다 */
function ShotsCard({ r, items, next }: { r: Extract<Result, { type: 'shots' }>; items: Record<number, ProtoItem>; next: (sel?: Chosen) => Next[] }) {
  const [at, setAt] = useState(r.pick);
  const shot = r.shots[at];
  return (
    <Tiles title={<b>착용컷 {r.shots.length}장 비교</b>} next={<NextRow key={at} next={next({ index: at })} />}>
      <ol className="cand-rows cand-cols">
        {r.shots.map((s, i) => (
          <li key={i} className="shot-cand" data-sel={i === at || undefined} onClick={() => setAt(i)}>
            <img src={s.src} alt="" />
            {i === r.pick && <em className="cand-best">추천</em>}
            <p className="cand-name"><span className="cand-no">{i + 1}</span><b>{s.title}</b></p>
          </li>
        ))}
      </ol>
      <PickStory label="착용컷 의견" text={shot.note} fits={shot.fits} ids={shot.ids ?? []} extras={shot.extras} items={items} />
    </Tiles>
  );
}

/** 확인 필요: 만든 사진 → 고칠 점을 한 줄씩. 검수 의견을 골라 빼고 직접 적어 이어서 고치거나 처음부터 다시 맡긴다 (예전 FixForm) */
function ReviewCard({ r, act }: { r: Extract<Result, { type: 'review' }>; act: CardActions }) {
  const last = r.attempts.at(-1)!;
  const [picked, setPicked] = useState(() => last.problems.map(() => true));
  const [own, setOwn] = useState('');
  const fix = [...last.problems.filter((_, i) => picked[i]), ...own.split('\n').map(l => l.trim()).filter(Boolean)].join('\n');
  return (
    // 완성된 결과와 같은 배치 · 크기다: 착용컷 · 상품컷 모두 사진 → 고칠 점을 한 줄씩 쌓는다 (2026-12-22).
    // 결정하는 자리라 확인 전표처럼 버튼을 말풍선 안에 둔다 (점선 「다음에 할 일」만 말풍선 밖)
    <Tiles tone="review" title={<><b>{r.title}</b><em className="review-mark">{r.used ? '그대로 씀' : r.redone ? '다시 맡김' : r.ended ? '그만둠' : '확인 필요'}</em></>}
      below={!r.redone && !r.ended && <div className="quick" data-act="review">
        <button type="button" className="slip-primary" disabled={!fix} onClick={() => act.redo('continue', fix, r.of)}>고칠 점만 다듬어 주세요</button>
        <button type="button" onClick={() => act.redo('use', '', r.of)}>이 사진으로 할게요</button>
        <button type="button" onClick={() => act.redo('fresh', fix, r.of)}>{r.of === 'photo' ? '새로 찍어 주세요' : '새로 만들어 주세요'}</button>
        {act.discard && <button type="button" className="danger" onClick={act.discard.run}>{act.discard.label}</button>}
      </div>}>
      <div className={r.of === 'photo' ? 'photo-look' : 'press-look'}>
        {r.of === 'photo' ? <img className="shot-img" src={last.src} alt="" /> : <figure className="press-step"><figcaption className="shot-side-title">만든 사진</figcaption><img src={last.src} alt="" /></figure>}
        <div className="press-step">
          <p className="shot-side-title">고칠 점</p>
          {r.redone || r.ended ? <ul className="tile-problems">{last.problems.map((p, i) => <li key={i}>{p}</li>)}</ul> : (
            <div className="tile-checks">
              {last.problems.map((p, i) => <label key={i} data-off={!picked[i] || undefined}><input type="checkbox" checked={picked[i]} onChange={() => setPicked(xs => xs.map((v, j) => j === i ? !v : v))} />{p}</label>)}
              <textarea rows={2} value={own} onChange={e => setOwn(e.target.value)} placeholder="직접 적기" />
            </div>
          )}
        </div>
      </div>
    </Tiles>
  );
}

/** 옷장 점검의 옷 한 줄. count는 룩북에 쓰인 횟수, withIds는 함께 입을 내 옷. id가 없으면(옷을 가리키지 않은 예전 답) 글만 보인다 */
export type CheckupRow = { id?: number; note: string; count?: number; withIds?: number[] };
/** 옷장 점검의 답을 표로 보일 값. summary는 맡길 때 함께 넘긴 옷장 기록 숫자다 (src/lib/insights.ts의 checkupSummary) */
export type CheckupTable = { worn: CheckupRow[]; idle: CheckupRow[]; gaps: { want: string; why: string }[]; summary?: CheckupSummary };

/** 한 가지 색의 가로 막대. 값은 막대 옆에 늘 적는다 */
function CheckupBars({ title, unit, bars, on }: { title: string; unit: string; bars: { label: string; count: number }[]; on?: string }) {
  const max = Math.max(1, ...bars.map(b => b.count));
  return <section className="ck-chart"><div className="shot-side-title">{title}</div>
    <ul className="ck-bars">{bars.map(b => <li key={b.label} title={`${b.label} ${b.count}${unit}`} data-rest={(on && b.label !== on) || undefined}>
      <span>{b.label}</span><i><i style={{ width: `${(b.count / max) * 100}%` }} /></i><b>{b.count}{unit}</b></li>)}</ul></section>;
}

/** 옷장 점검의 답: 옷장 기록 숫자는 막대로, 잘 입은 옷 · 쉬는 옷 · 비어 있는 자리는 표로 보인다 (이슈 #445) */
export function CheckupCard({ t, items }: { t: CheckupTable; items: Record<number, ProtoItem> }) {
  const s = t.summary, most = Math.max(1, ...t.worn.map(r => r.count ?? 0)), rate = Math.round((s?.used_rate ?? 0) * 100);
  const pic = (id: number, small = false) => items[id] && <img key={id} className={small ? 'ck-with' : undefined} src={items[id].img} alt={small ? items[id].name : ''} title={items[id].name} loading="lazy" />;
  const row = (r: CheckupRow, k: number, side?: ReactNode) => <tr key={k}>
    <td className="ck-pic">{r.id != null && pic(r.id)}</td>
    <td>{r.id != null && <b>{items[r.id]?.name}</b>}<p>{r.note}</p></td>
    <td className="ck-side">{side}</td></tr>;
  return <div className="slip-look ck-card">
    {s && <>
      {s.looks > 0 && <section className="ck-chart"><div className="shot-side-title">룩북에 쓰인 옷</div>
        <p className="ck-rate"><b>{rate}%</b><i><i style={{ width: `${rate}%` }} /></i><span>룩 {s.looks}개 기준</span></p></section>}
      <div className="ck-charts">
        <CheckupBars title="종류별 옷" unit="벌" bars={s.categories.slice(0, 5)} />
        <CheckupBars title="계절별로 만들 수 있는 코디" unit="개" bars={s.outfits_by_season.map(o => ({ label: o.season, count: o.outfits }))} on={s.season || undefined} />
      </div>
    </>}
    {t.worn.length > 0 && <section className="slip-step"><div className="shot-side-title">잘 입으신 옷</div>
      <table className="ck-table"><tbody>{t.worn.map((r, k) => row(r, k, r.count ? <span className="ck-count" title={`룩북에 ${r.count}번`}><i style={{ width: `${(r.count / most) * 100}%` }} />{r.count}번</span> : null))}</tbody></table></section>}
    {t.idle.length > 0 && <section className="slip-step"><div className="shot-side-title">쉬고 있는 옷</div>
      <table className="ck-table"><tbody>{t.idle.map((r, k) => row(r, k, r.withIds?.length ? <><small>함께 입을 옷</small>{r.withIds.slice(0, 2).map(id => pic(id, true))}</> : null))}</tbody></table></section>}
    {t.gaps.length > 0 && <section className="slip-step"><div className="shot-side-title">비어 있는 자리</div>
      <table className="ck-table"><tbody>{t.gaps.map((g, k) => <tr key={k}><th scope="row">{g.want}</th><td colSpan={2}><p>{g.why}</p></td></tr>)}</tbody></table></section>}
  </div>;
}

/** 결과물: 종류마다 칸 몇 개 */
export function ResultCard({ r, round, items, wardrobe, act, next }: { r: Result; round?: number; items: Record<number, ProtoItem>; wardrobe: Item[]; act: CardActions; next: (sel?: Chosen) => Next[] }) {
  switch (r.type) {
    case 'look': return <LookCard r={r} round={round} items={items} wardrobe={wardrobe} act={act} next={next} />;
    case 'review': return <ReviewCard r={r} act={act} />;
    case 'shots': return <ShotsCard r={r} items={items} next={next} />;
    // 착용컷: [착용컷 | 제목 · 입은 옷 목록(사진 · 이름, 착용컷 높이까지 두고 넘치면 스크롤)], 아래에 촬영 조건과 요청 사항(전할 말)을 따로 둔다 (2026-12-17 주인).
    // 옷을 누르면 Styling room에서 바꿔 다시 찍는다. 갤러리에 싣기 전이면 확인 대기: 주인이 보고 저장하거나, 고칠 점을 적어 다시 맡긴다 (이슈 #289)
    case 'photo': {
      const worn = (r.ids ?? []).flatMap(id => wardrobe.find(w => w.id === id) ?? []);
      const how = r.opt ? shotTabs(r.opt) : [];
      const mark = r.redone ? <em className="review-mark">다시 맡김</em> : !r.saved && <em className="review-mark">확인 대기</em>;
      return (
        <Tiles title={<><b>{r.title}</b>{mark}</>} next={r.redone ? undefined : <NextRow next={next()} />}>
          <div className="photo-look">
            <img className="shot-img" src={r.src} alt="" />
            <div className="shot-side">
              <p className="shot-title"><b>{r.title.replace(/\s*(착용컷|착샷)$/, '')}</b>{mark}</p>
              {/* 착용컷 수정은 사진만 고치므로 입은 옷을 모를 수 있다 */}
              {worn.length + (r.extras?.length ?? 0) > 0 && <p className="shot-side-title">입은 옷 {worn.length + (r.extras?.length ?? 0)}</p>}
              <ul className="shot-items">
                {worn.map(it => <li key={it.id}><button type="button" onClick={() => act.reshoot(r.ids!)} title="Styling room에서 바꿔 다시 찍기">
                  <img src={items[it.id]?.img} alt="" loading="lazy" />
                  <span className="shot-item-name">{it.name}</span>
                </button></li>)}
                {r.extras?.map((x, k) => <li key={'x' + k} className="shot-item-extra"><ExtraChip e={x} /></li>)}
              </ul>
            </div>
            {how.length > 0 && <div className="shot-asks-tabs"><div className="shot-side-title">촬영 조건</div><TabSummary tabs={how} /></div>}
            {r.memo && <dl className="shot-asks"><dt className="shot-side-title">요청 사항</dt><dd>{r.memo}</dd></dl>}
          </div>
        </Tiles>
      );
    }
    // 살까 말까: 사진 옆에 이름과 이유, 아래에 옷장과 비교
    case 'verdict': return (
      <Tiles title={<b>{r.name}</b>} next={<NextRow next={next()} />}>
        <BuyStory photo={r} why={r.reason} dups={r.dups} checks={r.deep ? r.checks : undefined} items={items} />
      </Tiles>
    );
    case 'compare': return <CompareCard r={r} items={items} next={next} />;
    case 'product': return <ProductCard r={r} next={next} />;
  }
}

/** 결과의 옷 정보 값 (InfoSummary). ai: AI가 채운 칸의 키(category · option · 속성 키) */
export type ProductForm = { name: string; seg: string; subtype: string; option: string; attrs: Record<string, string>; ai: string[] };

/** 옷 정보 서식의 색 · 소재 · 스타일 / 모양 탭에 들어가는 속성 행 [탭, [이름, 값, 키][]]. 값이 빈 행도 돌려준다 */
function attrTabs(seg: string, subtype: string, a: Record<string, string>): [string, [string, string, string][]][] {
  const it = { id: 0, seg, name: '', option: '', attrs: { ...a, subtype } } as unknown as Item;
  // 분류를 고르지 않았으면(seg 없음) 분류마다 다른 칸은 없다
  const fields = seg ? stylingFields(it).filter(([k]) => k !== 'bag_strap') : [];
  const isOpt = (k: string): k is OptionKey => k in ATTR_OPTIONS;
  const icon = (k: string) => isOpt(k) && ICON_KEYS.includes(k);
  type Row = [string, string, string];
  return [
    ['색 · 소재 · 스타일', [
      ['색상', a.color ?? '', 'color'], ['포인트', a.point ?? '', 'point'], ['소재', a.material ?? '', 'material'],
      ...fields.filter(([k]) => !icon(k) && k !== 'detail').map(([k, l]): Row => [l, a[k] ?? '', k]),
      ['계절', a.season ?? '', 'season'], ['용도', a.tpo ?? '', 'tpo'], ['분위기', a.mood ?? '', 'mood'],
    ]],
    ['모양', [['무늬', a.pattern ?? '', 'pattern'], ...fields.filter(([k]) => icon(k) || k === 'detail').map(([k, l]): Row => [l, a[k] ?? '', k])]],
  ];
}

/** 확인 전표의 옷 정보: 서식의 세 탭(정보 / 색 · 소재 · 스타일 / 모양)대로 나눈 채워진 행 (2026-12-18 주인) */
export function infoTabRows(v: InfoValues): [string, [string, string][]][] {
  const INFO = new Set(['이름', '분류', '색상 · 사이즈', '구매 사이즈', '마켓', '구매일']);
  const tabs: [string, [string, string][]][] = [
    ['정보', v.rows.filter(([k]) => INFO.has(k))],
    ...attrTabs(v.seg, v.subtype, v.attrs).map(([t, rows]): [string, [string, string][]] => [t, rows.filter(([, x]) => x).map(([l, x]) => [l, x])]),
  ];
  return tabs.filter(([, rows]) => rows.length);
}

/**
 * 결과의 옷 정보 요약: 옷 정보 서식의 세 탭(정보 / 색 · 소재 · 스타일 / 모양)을 세 열로 나란히 두고 채워진 값만 글자로 적는다.
 * 서식(탭 · 입력 칸)을 그대로 보이면 읽기 어려워 글자로 줄였다(2026-12-17 주인). AI가 채운 값은 글자 바탕을 달리한다
 */
function InfoSummary({ f, category }: { f: ProductForm; category: [string, string][] }) {
  const ai = new Set(f.ai), a = f.attrs;
  type Row = [string, string, string];
  const groups: [string, Row[]][] = [
    ['정보', [...category.map(([k, v]): Row => [k, v, 'category']), ['옵션', f.option, 'option'], ['구매 사이즈', a.purchase_size ?? '', 'purchase_size']]],
    ...attrTabs(f.seg, f.subtype, a),
  ];
  return (
    <div className="info-sum">
      {groups.map(([title, rows]) => (xs => xs.length > 0 && <section key={title}>
        <h4>{title}</h4>
        <dl>{xs.map(([k, v, key]) => <div key={k}><dt>{k}</dt><dd><span data-by={ai.has(key) ? 'ai' : undefined} title={ai.has(key) ? '프레싱 룸에서 채웠어요' : undefined}>{v}</span></dd></div>)}</dl>
      </section>)(rows.filter(([, v]) => v)))}
    </div>
  );
}

/**
 * 상품컷 결과. 맡길 때의 단계대로 한 줄씩 옷 사진 · 옷 정보 요약(탭별 세 열) · 요청 사항을 둔다 (2026-12-18 주인).
 * 수선도 같은 틀로, 첫 줄에 원본 · 수선한 사진을 나란히 두고 마지막 줄은 바뀐 것(고친 점 · 다시 작업, 굵게)이다.
 * 옷 정보 값(form)이 없는 예전 결과는 새 옷이면 [사진] 옆에 행으로, 수선이면 칸 모양(info-view)으로 보인다.
 * AI(프레싱 룸)가 채운 값은 글자 바탕을 달리한다
 */
function ProductCard({ r, next }: { r: Extract<Result, { type: 'product' }>; next: (sel?: Chosen) => Next[] }) {
  const notes = r.notes ?? [];
  type Row = [string, string, 'ai' | 'me' | 'change'];
  const noteRows = notes.map(([k, v]): Row => [k, v, r.repair ? 'change' : 'me']);
  const rows: Row[] = [...r.attrs, ...noteRows];
  const view = (xs: Row[]) => <div className="info-view">{xs.map(([k, v, by]) => <div key={k} data-wide={by !== 'ai' && noteRows.some(([n]) => n === k) || undefined}>{k}<span data-by={by} title={by === 'ai' ? '프레싱 룸에서 채웠어요' : undefined}>{v}</span></div>)}</div>;
  const category = ['대분류', '중분류', '소분류'].map((k): [string, string] => [k, r.attrs.find(([l]) => l === k)?.[1] ?? '']);
  const noteTitle = r.repair ? '요청하신 내용' : '요청 사항';
  return (
    <Tiles title={<b>{r.title}</b>} next={<NextRow next={next()} />}>
      {r.form ? (
        <div className="press-look">
          {r.before ? (
            <div className="press-step">
              <p className="shot-side-title">옷 사진</p>
              <div className="press-pair">
                <figure><figcaption>원본 사진</figcaption><img src={r.before} alt="원본 상품컷" /></figure>
                <figure><figcaption>수선한 사진</figcaption><img src={r.src} alt="수선한 상품컷" /></figure>
              </div>
            </div>
          ) : <figure className="press-step"><figcaption className="shot-side-title">옷 사진</figcaption><img src={r.src} alt="상품컷" /></figure>}
          <div className="press-step">
            <p className="shot-side-title">옷 정보</p>
            <InfoSummary f={r.form} category={category} />
          </div>
          {notes.length > 0 && <dl className="shot-asks" data-change={r.repair || undefined}><dt className="shot-side-title">{noteTitle}</dt>{notes.map(([k, v]) => <dd key={k}>{k !== noteTitle && notes.length > 1 && <span>{k}</span>}<b>{v}</b></dd>)}</dl>}
        </div>
      ) : r.before ? (
        <div className="verdict-rows">
          <figure className="vc"><figcaption>원본 사진</figcaption><img src={r.before} alt="원본 상품컷" /></figure>
          <figure className="vc"><figcaption>수선한 사진</figcaption><img src={r.src} alt="수선한 상품컷" /></figure>
          <div className="vc vc-info vc-wide">{view(rows)}</div>
        </div>
      ) : (
        <div className="verdict-cols">
          <figure className="vc"><img src={r.src} alt="상품컷" /></figure>
          <div className="vc vc-info">
            <dl className="hand-off-rows">{rows.map(([k, v, by]) => <div key={k}><dt>{k}</dt><dd><span data-by={by} title={by === 'ai' ? '프레싱 룸에서 채웠어요' : undefined}>{v}</span></dd></div>)}</dl>
          </div>
        </div>
      )}
    </Tiles>
  );
}

/** 탭별로 나눈 행을 탭마다 한 열로 나란히 적는다 (옷 정보 · 촬영 조건이 같이 쓴다) */
export function TabSummary({ tabs }: { tabs: [string, [string, string][]][] }) {
  return (
    <div className="info-sum">
      {tabs.map(([t, rows]) => <section key={t}><h4>{t}</h4><dl>{rows.map(([k, v]) => <div key={k}>{k !== t && <dt>{k}</dt>}<dd>{v}</dd></div>)}</dl></section>)}
    </div>
  );
}

type ShotGroup = 'bg' | 'hair' | 'bangs' | 'side' | 'pose';
/** 그림 카드의 그림 주소. 자동 · 직접 적기처럼 그림이 없는 선택지는 null. 다시 그린 그림만 판 번호가 다르다 */
const ART_VER: Record<string, number> = { 'bangs-yes': 2 };
const shotArt = (group: ShotGroup, key: string) => key === 'auto' || key === 'custom' ? null : `/interiors/shot-${group}-${key}-v${ART_VER[`${group}-${key}`] ?? 1}.webp`;

/** 촬영 조건 한 칸: 왼쪽에 칸 이름, 오른쪽에 고를 것 (옷 정보 서식의 색 · 소재 · 스타일 · 모양 칸과 같은 모양) */
function ShotRow({ title, children }: { title: string; children: React.ReactNode }) {
  return <fieldset className="shot-row"><legend>{title}</legend><div>{children}</div></fieldset>;
}

/**
 * 그림 카드 한 줄 (옷 정보 서식의 모양 카드와 같은 모양). 선화(line)는 마스크로 칠해 테마의 글자색을 따르고, 사진(photo)은 그대로 놓는다.
 * 그림이 없는 선택지(자동 · 직접 적기)는 「선택 안 함」 카드처럼 줄표를 둔다. 괄호 속 풀이는 카드에서 빼고 마우스를 올리면 보인다
 */
function ShotPics({ title, group, kind, list, value, onPick, here }: {
  title: string; group: ShotGroup; kind: 'line' | 'photo';
  list: readonly { key: string; label: string }[]; value: string; onPick: (k: string) => void; here?: string | readonly string[];
}) {
  return (
    <ShotRow title={title}>
      <span className="shot-pics" data-group={group} role="radiogroup" aria-label={title}>
        {list.map(o => {
          const src = shotArt(group, o.key);
          return (
            <button key={o.key} type="button" role="radio" aria-checked={value === o.key} data-here={[here].flat().includes(o.key) || undefined} title={o.label} onClick={() => onPick(o.key)}>
              {!src ? <span className="pic" data-empty>–</span> : kind === 'line'
                ? <span className="pic" style={{ maskImage: `url(${src})`, WebkitMaskImage: `url(${src})` }} />
                : <img className="pic" src={src} alt="" loading="lazy" />}
              <small>{o.label.replace(/\s*\(.*\)$/, '')}</small>
            </button>
          );
        })}
      </span>
    </ShotRow>
  );
}

/** 글자 선택지 한 줄 (옷 정보 서식의 계절 · 용도 칩과 같은 모양). 하나만 고른다 */
function ShotChips({ title, name, list, value, onPick, off, here }: {
  title: string; name: string; list: readonly { key: string; label: string; disabled?: boolean }[]; value: string; onPick: (k: string) => void; off?: boolean; here?: string;
}) {
  return (
    <ShotRow title={title}>
      {list.map(o => (
        <label key={o.key} className="chip" data-here={here === o.key || undefined}><input type="radio" name={name} checked={value === o.key} disabled={off || o.disabled} onChange={() => onPick(o.key)} />
          <span>{o.label}{o.disabled && <small> · 준비 중</small>}</span></label>
      ))}
    </ShotRow>
  );
}

/**
 * 착용컷 촬영 조건. 옷 정보 서식처럼 위에 글자 탭(촬영 배경 · 모델 · 헤어 · 포즈), 아래 흰 면에 「칸 이름 | 고를 것」 줄을 둔다.
 * 모델은 얼굴(가상 모델이면 얼굴 보관함 사진을 바로 아래에서 고른다)과 체형, 헤어는 헤어 · 앞머리 · 옆머리.
 * 마네킹은 표준 체형으로 두고 헤어 · 포즈 탭을 막는다. 전할 말(메모)은 맡기기 전 마지막 물음에서 받는다. init이 있으면 그 값으로 채운다.
 * guide(매장 안내)면 예시 사진의 조건(TOUR_SHOT)을 하나씩 짚어 직접 고르게 한다: 네 칸을 비워 두고, 다 고르면 맡길 수 있다. 다른 것을 골라도 다음으로 넘어간다
 */
export function ShotForm({ init, guide, onDone }: { init?: ShotOpt; guide?: boolean; onDone: (summary: string, opt: ShotOpt) => void }) {
  const [model, setModel] = useState<string>(init?.model ?? 'face');
  const [face, setFace] = useState(init?.face ?? '');
  const [body, setBody] = useState<string>(init ? init.body ?? 'me' : guide ? '' : 'me');
  const [hair, setHair] = useState<string>(init?.hair ?? 'auto');
  const [bangs, setBangs] = useState<string>(init?.bangs ?? 'auto');
  const [side, setSide] = useState<string>(init?.side ?? 'auto');
  const [bg, setBg] = useState<string>(init?.background ?? (guide ? '' : 'studio'));
  const [bgNote, setBgNote] = useState(init?.background_note ?? '');
  const [pose, setPose] = useState<string>(init?.pose ?? (guide ? '' : 'stand'));
  const [expression, setExpression] = useState<string>(init?.expression ?? 'auto');
  const [time, setTime] = useState<string>(init?.time ?? 'auto');
  const [faces, setFaces] = useState<ModelFaceView>(guide ? { current: null, library: [TOUR_FACE] } : null);
  // 얼굴 보관함을 읽어 기본 얼굴을 먼저 고른다 (리허설 · 키 없는 로컬은 비어 있다). 매장 안내는 예시 얼굴 한 장을 둔다
  useEffect(() => { if (!guide) getModelFaceView().then(v => { setFaces(v); setFace(f => f || v?.current?.image || ''); }).catch(() => {}); }, [guide]);
  const library = faces?.library ?? [];
  const faceStyle = library.find(f => f.image === face)?.style;
  const manq = model === 'mannequin';
  const opt = (): ShotOpt => ({ model, ...(!manq && body === 'standard' ? { body } : {}), hair, ...(bangs !== 'auto' ? { bangs } : {}), ...(side !== 'auto' ? { side } : {}), ...(model === 'face' && expression !== 'auto' ? { expression } : {}), background: bg, ...(bg === 'custom' ? { background_note: bgNote.trim() } : {}), time, pose,
    ...(model === 'face' && face ? { face, ...(faceStyle ? { faceStyle } : {}) } : {}) });
  const [tab, setTab] = useState<'bg' | 'model' | 'hair' | 'pose'>('bg');
  // 매장 안내: 아직 고르지 않은 첫 칸을 카드가 말하고, 그 칸이 다른 탭에 있으면 탭부터 짚는다
  const need: TourHint | null = !guide ? null : !bg ? 'shotBg' : model === 'face' && !face ? 'shotFace' : !manq && !body ? 'shotBody' : !manq && !pose ? 'shotPose' : 'shotDone';
  useEffect(() => { if (!need) return; tellTour({ hint: need }); return () => tellTour({ hint: null }); }, [need]);
  const needTab = need === 'shotBg' ? 'bg' : need === 'shotFace' || need === 'shotBody' ? 'model' : need === 'shotPose' ? 'pose' : undefined;
  const styleOf = (k?: string) => FACE_STYLES.find(x => x.key === k)?.label;
  return (
    <div className="opt-form info-form shot-opt">
      {/* 탭 네 칸을 한 자리에 겹쳐 두어 탭을 바꿔도 서식 높이가 그대로다 */}
      <div className="attr-tabs" role="tablist" aria-label="촬영 조건 나누기">
        {([['bg', '촬영 배경'], ['model', '모델'], ['hair', '헤어'], ['pose', '포즈']] as const).map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} data-here={(needTab === k && tab !== k) || undefined} disabled={manq && (k === 'hair' || k === 'pose')} title={manq && (k === 'hair' || k === 'pose') ? '마네킹을 고르면 헤어와 포즈는 바꿀 수 없어요' : undefined} onClick={() => setTab(k)}>{label}</button>
        ))}
      </div>
      <div className="shot-panes" data-tab={tab}>
        <div className="shot-pane" data-pane="bg">
          <ShotPics title="배경" group="bg" kind="photo" list={BACKGROUNDS} value={bg} onPick={setBg} here={need === 'shotBg' ? TOUR_BACKGROUNDS : undefined} />
          {bg === 'custom' && <ShotRow title="배경 설명"><input className="shot-note" value={bgNote} maxLength={80} onChange={e => setBgNote(e.target.value)} placeholder="예: 벚꽃이 핀 돌담길" /></ShotRow>}
          <ShotChips title="시간대" name="shot-time" list={SHOT_TIMES} value={time} onPick={setTime} />
        </div>
        <div className="shot-pane" data-pane="model">
          <ShotChips title="얼굴" name="shot-model" list={LOOK_MODELS} value={model} onPick={setModel} />
          {/* 가상 모델이면 얼굴 보관함의 얼굴을 바로 아래에서 고른다 */}
          {model === 'face' && <ShotRow title="얼굴 사진">{library.length ? <span className="shot-faces-row">{library.map(f => (
            <button key={f.image} type="button" aria-pressed={face === f.image} data-here={need === 'shotFace' || undefined} title={styleOf(f.style)} onClick={() => setFace(f.image)}>
              <img src={f.src} alt="" loading="lazy" /><small>{styleOf(f.style)}{faces?.current?.image === f.image ? ' · 기본' : ''}</small>
            </button>
          ))}</span> : <span className="shot-faces-empty">얼굴 보관함이 비어 있어요. 설정의 「매장 모델」에서 얼굴 샘플을 만들면 여기서 미리 보고 고를 수 있어요.</span>}</ShotRow>}
          {model === 'face' && <ShotChips title="표정" name="shot-expression" list={EXPRESSIONS} value={expression} onPick={setExpression} />}
          <ShotChips title="체형" name="shot-body" list={BODIES} value={manq ? 'standard' : body} onPick={setBody} off={manq} here={need === 'shotBody' ? TOUR_SHOT.body : undefined} />
        </div>
        <div className="shot-pane" data-pane="hair">
          <ShotPics title="헤어" group="hair" kind="line" list={HAIRS} value={hair} onPick={setHair} />
          <ShotPics title="앞머리" group="bangs" kind="line" list={BANGS} value={bangs} onPick={setBangs} />
          <ShotPics title="옆머리" group="side" kind="line" list={SIDES} value={side} onPick={setSide} />
        </div>
        <div className="shot-pane" data-pane="pose">
          <ShotPics title="포즈" group="pose" kind="line" list={POSES} value={pose} onPick={setPose} here={need === 'shotPose' ? TOUR_SHOT.pose : undefined} />
        </div>
      </div>
      <button type="button" className="strong" data-here={need === 'shotDone' || undefined} disabled={(bg === 'custom' && !bgNote.trim()) || (!!need && need !== 'shotDone')} onClick={() => onDone(shotSum(opt()), opt())}>이렇게 찍어 주세요</button>
    </div>
  );
}

/**
 * 새 옷 정보의 실제 값 (새 옷 맡기기 registerItem에 넘긴다). 예전 「새 옷 넣기」 창과 같은 칸이다.
 * rows는 확인 전표에 한 행씩 보일 [항목, 값], memo는 프레싱 룸에 전할 말(옷 기록에도 남는다)
 */
export type InfoValues = { name: string; option: string; memo: string; shop: string; bought: string; seg: string; subtype: string; attrs: Record<string, string>; rows: [string, string][] };
/** 구매 상담에서 파악한 옷 정보 (옷 추가의 옷 정보를 이 값으로 채워 보여 준다). 비교 상담은 분류만 안다 */
export type InfoSeed = { seg: string; subtype: string; option?: string; attrs?: Record<string, string> };

/** 확인 전표에 보일 [항목, 값]을 채운다 */
export const withInfoRows = (v: Omit<InfoValues, 'rows'>): InfoValues => {
  const labels = new Map(attrLabels(v.seg, v.subtype));
  const rows = ([
    ['이름', v.name], ['분류', v.subtype ? [cat(v.seg as Seg)?.[1], v.subtype].join(' · ') : ''], ['색상 · 사이즈', v.option],
    ['구매 사이즈', v.attrs.purchase_size ?? ''], ['마켓', v.shop], ['구매일', v.bought],
    ...Object.entries(v.attrs).filter(([k]) => k !== 'purchase_size').map(([k, x]): [string, string] => [labels.get(k) ?? k, x]),
  ] as [string, string][]).filter(([, x]) => x);
  return { ...v, rows };
};
/** 말풍선 · 전표에 보일 한 줄 */
export const infoSum = (v: InfoValues) => [...v.rows.map(([k, x]) => `${k} ${x}`), v.memo && `전할 말: ${v.memo}`].filter(Boolean).join(' · ');

/**
 * 새 옷 정보. 위 블록은 옷 정보(이름 · 분류 · 색상 · 구매 정보, 펼치면 색 · 소재 · 스타일),
 * 아래 블록은 프레싱 룸에 전할 말. 비워 둔 칸은 프레싱 룸이 사진을 보고 채운다. init이 있으면 그 값으로 채워 고치게 한다
 */
export function InfoForm({ shop, init, onDone }: { shop?: string; init?: InfoValues; onDone: (summary: string, values: InfoValues) => void }) {
  const [category, setCategory] = useState<{ seg: Seg; subtype: string }>({ seg: (init?.seg || 'outer') as Seg, subtype: init?.subtype ?? '' });
  const [tab, setTab] = useState<AttrTab>('info');
  // 대분류를 바꾸면 처음 값은 그 옷에 맞지 않으므로 쓰지 않는다
  const a = init && init.seg === category.seg ? init.attrs : {};
  const draft = { id: 0, seg: category.seg, name: '', option: '', attrs: { ...a, subtype: category.subtype } } as unknown as Item;
  const done = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const t = (k: string) => String(d.get(k) || '').trim();
    // 고른 칸만 남긴다. 분류는 소분류까지 골랐을 때만 넘긴다 (처음 보이는 층은 고른 값이 아니다)
    const attrs = Object.fromEntries(Object.entries({ ...a, ...readAttrColumns(d, draft), purchase_size: t('purchase_size') }).filter(([, x]) => x));
    const picked = !!category.subtype;
    const v = withInfoRows({
      name: t('name'), option: t('option'), memo: init?.memo ?? '', shop: t('shop'), bought: t('bought_at'),
      seg: picked ? category.seg : '', subtype: picked ? category.subtype : '', attrs,
    });
    if (!v.rows.length) return;
    onDone(infoSum(v), v);
  };
  return (
    <form className="opt-form info-form" onSubmit={done}>
      {/* 제목(옷 정보)은 물음 말풍선으로 알 수 있어 두지 않는다. 길어서 정보 / 색 · 소재 · 스타일 / 모양을 위 탭으로 나눈다 (2026-12-16 주인) */}
      <div className="attr-tabbed" data-tab={tab}>
      <AttrTabBar tab={tab} onTab={setTab} />
      <fieldset className="info-block attr-body" aria-label="옷 정보">
        <div className="tab-info">
        <label className="wide">이름<input name="name" maxLength={100} defaultValue={init?.name} placeholder="예: 아이보리 리브 니트" /></label>
        <CategoryFields initialSeg={init?.seg ? init.seg as Seg : undefined} initialSubtype={init?.subtype} initialStrap={init?.attrs.bag_strap} onChange={(seg, subtype) => setCategory({ seg, subtype })} />
        <div className="info-options">
          <label>색상 · 사이즈<input name="option" maxLength={100} defaultValue={init?.option} placeholder="예: 아이보리 / FREE" /></label>
          <label>구매 사이즈<input name="purchase_size" maxLength={60} defaultValue={init?.attrs.purchase_size} /></label>
          <label>마켓<input name="shop" maxLength={100} defaultValue={init?.shop ?? shop ?? ''} /></label>
          <label>구매일<input type="date" name="bought_at" defaultValue={init?.bought} /></label>
        </div>
        </div>
        <div className="wide info-more edit-3col" key={category.seg + category.subtype}><AttrColumns it={draft} a={a} toast={() => {}} /></div>
      </fieldset>
      </div>
      {/* 프레싱 룸에 전할 말은 여기서 받지 않고 마지막 물음(etc)에서 한 번에 받는다 (2026-12-16 주인) */}
      <button type="submit" className="strong">붙이기</button>
    </form>
  );
}
