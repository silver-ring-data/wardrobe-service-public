'use client';
// 핸드폰의 옷장 (docs/screens/phone.md). 상태와 동작은 PC와 같은 것(Wardrobe.tsx의 api)을 쓰고 모양만 따로 둔다.
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { roomPath } from '@/lib/tour';
import { useRouter } from 'next/navigation';
import { askConcierge } from '@/lib/consult-return';
import { HOLD_STAGES, holdOf, type HoldStage } from '@/lib/candidate';
import { SORT_KEYS, type Sort } from '@/lib/item-sort';
import { binOf, stateOf, type MisfitView } from '@/lib/misfit-options';
import { COLOR_SWATCH } from '@/lib/attr-options';
import { ITEM_FLOORS, type Item } from '@/lib/wardrobe';
import { PhoneIcon, type PhoneIconName } from '@/components/site/PhoneIcon';
import { ALL_FACE, EmptyFloor, KIND_LABEL, currentFace, faceSubtypes, isFloorEmpty, kindOf, listFields, listItems, wallOf, wallsOfFloor } from './ListView';
import { VERDICT, kindOf as holdKind, type HoldHandlers } from './HoldShelf';
import { STATE_LABEL, dateOf, kindOf as binKind, type BinHandlers } from './BinShelf';
import type { Api } from './types';

type Pane = 'wall' | 'held' | 'bin' | 'stats';
/** 사진 칸의 세로 ÷ 가로, 사진 둘레의 여백 */
const TALL = 1.25, PAD = 0.1;

/** 옷 사진: 투명 여백을 자른 자리에 옷을 맞춘다. 보이는 사진만 받도록 img로 그린다 (FramedPhoto의 svg는 한꺼번에 받는다) */
function Shot({ it }: { it: Item }) {
  if (!it.src) return <span className="photo-missing">사진 준비 중</span>;
  const b = it.bounds;
  let style: CSSProperties = { inset: `${PAD * 100}%`, width: `${(1 - PAD * 2) * 100}%`, height: `${(1 - PAD * 2) * 100}%`, objectFit: 'contain' };
  if (b) {
    const shape = (b.w * b.aspect) / b.h;
    const w = Math.min(1 - PAD * 2, (TALL - PAD * 2) * shape), img = w / b.w;
    style = { width: `${img * 100}%`, left: `${((1 - w) / 2 - b.x * img) * 100}%`, top: `${((TALL - w / shape) / 2 - b.y * img / b.aspect) / TALL * 100}%` };
  }
  return <img src={it.src} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" style={style} />;
}

export function PhoneWardrobe({ api, pane, onPane, onFloor, onQuery, onSort, onAdd, misfits, hold, bin, stats, room }: {
  api: Api; pane: Pane; onPane: (p: Pane) => void; onFloor: (f: number) => void; onQuery: (q: string) => void; onSort: (s: Sort) => void; onAdd: () => void;
  misfits: MisfitView[]; hold: HoldHandlers; bin: BinHandlers; stats: ReactNode; room: (onPick: () => void) => ReactNode;
}) {
  const [inRoom, setInRoom] = useState(false);
  const [sheet, setSheet] = useState(false);
  // 갤러리에서 룩을 담고 오면(#room) Styling room부터 보인다
  useEffect(() => {
    if (location.hash !== '#room') return;
    history.replaceState(null, '', location.pathname);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 주소로 받은 탭을 연다
    setInRoom(true);
  }, []);
  const wall = pane === 'wall', finding = wall && !!api.query;
  const face = currentFace(api);
  // 찾는 동안에는 층 · 중분류와 상관없이 옷장 전체에서 찾는다
  const scope = { ...api, listFilter: { ...api.listFilter, floor: finding ? [] : [String(api.floor)], subtype: finding ? [] : api.listFilter.subtype } };
  const found = listItems(scope, [...api.held, ...api.items]);
  const items = finding || face === ALL_FACE ? found : found.filter(it => wallOf(it).key === face);
  const faces = wallsOfFloor(api.floor);
  if (api.items.some(it => !it.hidden && wallOf(it).key === `unsorted-${api.floor}`)) faces.push({ key: `unsorted-${api.floor}`, label: '미분류', order: 99 });
  const subs = finding || face === ALL_FACE ? [] : faceSubtypes(api.floor, face);
  const filters = listFields(api), fields = filters.fields.filter(f => f.key !== 'subtype'), active = fields.filter(f => f.value.length).length;
  const sub = api.listFilter.subtype;
  const openRoom = (on: boolean) => { setInRoom(on); window.scrollTo({ top: 0, behavior: 'instant' }); };

  const tile = (it: Item) => {
    const sel = api.isSelected(it.id), kind = kindOf(api, it);
    return (
      <li key={it.id}>
        <button type="button" className="phone-card" data-item={it.id} aria-label={`${it.name} 상세 보기`} onClick={e => api.openDetail(it.id, e.currentTarget)}>
          <span className="phone-shot"><Shot it={it} />{kind && <em data-kind={kind}>{kind === 'held' ? '찜' : KIND_LABEL[kind]}</em>}</span>
          <span className="phone-name">{it.name}</span>
        </button>
        <button type="button" className="phone-put" aria-pressed={sel} aria-label={`${it.name} ${sel ? 'Styling room에서 빼기' : 'Styling room에 담기'}`} onClick={() => api.toggleSelection(it.id)}><i><PhoneIcon name={sel ? 'check' : 'plus'} size={16} /></i></button>
      </li>
    );
  };

  const shelf: [Pane, string, PhoneIconName, number][] = [['held', '찜', 'heart', api.held.length], ['bin', '수거함', 'box', api.misfitIds.size], ['stats', '옷장 기록', 'stats', api.visible.length]];
  return (
    <main className="phone-wardrobe">
      <div className="phone-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={!inRoom} onClick={() => openRoom(false)}>옷장</button>
        <button type="button" role="tab" aria-selected={inRoom} onClick={() => openRoom(true)}>Styling room {api.selection.length}</button>
      </div>
      {inRoom ? room(() => openRoom(false)) : <>
        <div className="phone-shelf">{shelf.map(([key, label, icon, n]) => (
          <button key={key} type="button" className="phone-pill" data-kind={key} aria-pressed={pane === key} onClick={() => onPane(key)}><PhoneIcon name={icon} size={17} />{label} <b>{n}</b></button>
        ))}</div>
        <div className="phone-floors">{ITEM_FLOORS.map(([f, label]) => (
          <button key={f} type="button" aria-pressed={wall && !finding && api.floor === f} onClick={() => { onQuery(''); onFloor(f); }}>{label}</button>
        ))}</div>
        {wall && <>
          <div className="phone-faces">
            <div>{faces.map(g => <button key={g.key} type="button" aria-pressed={!finding && g.key === face} onClick={() => { onQuery(''); api.setFace(g.key); }}>{g.label}</button>)}</div>
            <span aria-live="polite">{items.length}벌</span>
          </div>
          {subs.length > 0 && <div className="phone-subs">
            <button type="button" aria-pressed={!sub.length} onClick={() => api.setListFilter({ subtype: [] })}>전체</button>
            {subs.map(([v, label]) => <button key={v} type="button" aria-pressed={sub.includes(v)} onClick={() => api.setListFilter({ subtype: sub.includes(v) ? [] : [v] })}>{label}</button>)}
          </div>}
          <div className="phone-tools">
            {!api.readOnly && <button type="button" className="phone-pill" onClick={onAdd}><PhoneIcon name="add" />옷 추가</button>}
            <label className="phone-find"><PhoneIcon name="search" size={17} />
              <input type="search" enterKeyHint="search" aria-label="옷 검색" placeholder="옷 검색" value={api.query} onChange={e => onQuery(e.target.value.trim() ? e.target.value : '')}
                onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
            </label>
            <button type="button" className="phone-round" aria-label={active ? `필터 ${active}개 켜짐` : '필터'} aria-haspopup="dialog" onClick={() => setSheet(true)}><PhoneIcon name="filter" />{active > 0 && <b>{active}</b>}</button>
          </div>
          {items.length ? <ul className="phone-grid">{items.map(tile)}</ul>
            : !finding && isFloorEmpty(api) ? <EmptyFloor api={api} className="phone-empty" />
            : <p className="phone-empty">{finding || active || sub.length ? '조건에 맞는 옷이 없어요.' : '이 자리는 아직 비어 있어요. 새로 들이시면 이곳에 걸어 드릴게요.'}</p>}
        </>}
        {pane === 'held' && <HeldList api={api} on={hold} />}
        {pane === 'bin' && <BinList api={api} misfits={misfits} on={bin} />}
        {pane === 'stats' && <div className="phone-stats">{stats || <p className="phone-empty" role="status">옷장 기록을 정리하는 중…</p>}</div>}
      </>}
      {sheet && <div className="phone-sheet" role="dialog" aria-modal="true" aria-label="옷 골라 보기" onClick={e => { if (e.target === e.currentTarget) setSheet(false); }}>
        <div>
          <header><h2>옷 골라 보기</h2>{active > 0 && <button type="button" className="phone-text" onClick={() => api.setListFilter(Object.fromEntries(fields.map(f => [f.key, []])))}>초기화</button>}</header>
          <div className="phone-sheet-body">
            <fieldset><legend>정렬</legend>{SORT_KEYS.map(k => {
              // 고른 기준을 한 번 더 누르면 순서가 뒤집힌다
              const on = api.sort.key === k.key;
              return <button key={k.key} type="button" aria-pressed={on} onClick={() => onSort({ key: k.key, dir: on ? (api.sort.dir === 'asc' ? 'desc' : 'asc') : k.dir })}>{k.label}{on && ` · ${api.sort.dir === 'asc' ? k.asc : k.desc}`}</button>;
            })}</fieldset>
            {fields.map(f => <fieldset key={f.key}><legend>{f.label}</legend>{(f.options as [string, string][]).map(([v, label]) => {
              const on = f.value.includes(v), dot = f.key === 'color' ? (COLOR_SWATCH as Record<string, string>)[v] : undefined;
              return <button key={v} type="button" aria-pressed={on} onClick={() => f.onChange(on ? f.value.filter(x => x !== v) : [...f.value, v])}>{dot && <i style={{ background: dot }} />}{label}</button>;
            })}</fieldset>)}
          </div>
          <button type="button" className="phone-main" onClick={() => setSheet(false)}>옷 {items.length}벌 보기</button>
        </div>
      </div>}
    </main>
  );
}

/** 찜한 옷: 한 벌에 한 칸. 할 일은 PC의 표(HoldShelf)와 같다 */
function HeldList({ api, on }: { api: Api; on: HoldHandlers }) {
  if (!api.held.length) return <p className="phone-empty">맡아 둔 옷이 없어요. 컨시어지 구매 상담 결과의 「찜한 옷으로 등록」이나 새 옷 상품컷의 「찜하기」를 누르시면 이곳에 보관해 드려요.</p>;
  return <ul className="phone-rows">{api.held.map(it => {
    const info = holdOf(it), sel = api.isSelected(it.id), v = info?.verdict && VERDICT[info.verdict.verdict];
    return (
      <li key={it.id}>
        <button type="button" className="phone-row-photo" aria-label={`${it.name} 상세 보기`} onClick={e => api.openDetail(it.id, e.currentTarget)}><Shot it={it} /></button>
        <div className="phone-row-text">
          <b>{it.name}</b><small>{holdKind(it)}</small>
          {info && (api.readOnly ? <span>{HOLD_STAGES.find(([k]) => k === info.stage)?.[1]}</span>
            : <select aria-label={it.name + ' 진행'} value={info.stage} onChange={e => on.onStage(it, e.target.value as HoldStage)}>{HOLD_STAGES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>)}
          {info?.judging ? <span>다시 보는 중</span> : v && <span>{v[0]} {v[1]}</span>}
          {info?.notes && <p>{info.notes}</p>}
          {info && !api.readOnly && <button type="button" className="phone-text" onClick={() => on.onNote(it)}>{info.notes || info.refs.length ? '메모 · 다시 상담' : '메모 적기'}</button>}
        </div>
        {!api.readOnly && <div className="phone-row-acts">
          <button type="button" className="phone-pill" aria-pressed={sel} onClick={() => api.toggleSelection(it.id)}>{sel ? '빼기' : '담기'}</button>
          <button type="button" className="phone-pill" onClick={() => on.onBuy(it)}>샀어요</button>
          {info?.stage === 'ordered' ? <button type="button" className="phone-pill" onClick={() => on.onMisfit(it)}>맞지 않았어요</button>
            : <button type="button" className="phone-pill" onClick={() => on.onRelease(it)}>안 살래요</button>}
        </div>}
      </li>
    );
  })}</ul>;
}

/** 수거함: 수거된 옷 · 지난 기록 · 숨긴 옷. 숨긴 옷의 복원은 PC에서는 표 보기에 있다 */
function BinList({ api, misfits, on }: { api: Api; misfits: MisfitView[]; on: BinHandlers }) {
  const router = useRouter();
  const taken = misfits.filter(m => stateOf(m) === 'bin' && m.clothes_id != null), past = misfits.filter(m => stateOf(m) !== 'bin');
  const hidden = api.readOnly ? [] : api.items.filter(it => it.hidden);
  const why = (m: MisfitView) => [binOf(m).join(' · '), m.reasons.length ? '맞지 않는 곳 ' + m.reasons.join(' · ') : ''].filter(Boolean).join(' / ');
  const row = (m: MisfitView, acts: ReactNode) => (
    <li key={m.id}>
      <span className="phone-row-photo">{m.src && <img src={m.src} alt="" loading="lazy" />}</span>
      <div className="phone-row-text"><b>{m.name}</b><small>{binKind(m)}</small><span>{STATE_LABEL[stateOf(m)]} {dateOf(m)}</span>{why(m) && <span>{why(m)}</span>}{m.note && <p>{m.note}</p>}</div>
      {!api.readOnly && <div className="phone-row-acts">{acts}</div>}
    </li>
  );
  return <>
    {!taken.length && <p className="phone-empty">수거함이 비어 있어요. 옷을 열어 「수거함」을 누르시면 이곳에 맡아 드려요.</p>}
    {taken.length > 0 && <ul className="phone-rows">{taken.map(m => row(m, <>
      <button type="button" className="phone-pill" onClick={() => on.onWear(m)}>다시 입기</button>
      <button type="button" className="phone-pill" onClick={() => { askConcierge({ flow: 'repair', id: m.clothes_id! }); router.push(roomPath('/ai')); }}>수선 맡기기</button>
      <button type="button" className="phone-pill" onClick={() => on.onDiscard(m)}>폐기</button>
    </>))}</ul>}
    {past.length > 0 && <><h2 className="phone-sub">지난 기록</h2><ul className="phone-rows">{past.map(m => row(m, <button type="button" className="phone-pill" onClick={() => on.onForget(m)}>기록 지우기</button>))}</ul></>}
    {hidden.length > 0 && <><h2 className="phone-sub">숨긴 옷</h2><ul className="phone-rows">{hidden.map(it => (
      <li key={it.id}>
        <span className="phone-row-photo"><Shot it={it} /></span>
        <div className="phone-row-text"><b>{it.name}</b><small>{holdKind(it)}</small></div>
        <div className="phone-row-acts"><button type="button" className="phone-pill" onClick={() => api.restoreItems([it.id])}>복원</button></div>
      </li>
    ))}</ul></>}
  </>;
}
