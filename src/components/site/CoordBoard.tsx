'use client';
// 코디 보드 (컨시어지 전용): 코디에 넣을 옷을 한곳에 모은다. 재료는 세 가지다.
// 가진 옷 · 찜한 옷(찜해 둔 옷과 이 상담에서 판정한 옷) · 없는 옷(글로 적는 예시 옷).
// 가진 옷 · 찜한 옷은 위에 대분류 · 중분류 · 소분류 세 칸, 그 아래 이름 찾기 칸(옷장 검색창과 같은 모양)으로 거른다.
// 없는 옷도 같은 세 칸으로 종류를 고르고, 가장 자세히 고른 이름이 예시 옷의 자리(slot)가 된다.
// 창을 따로 띄우지 않고 물음 말풍선 안에서 펼친다. 옷장의 Styling room은 평소 입을 옷을 맞추는 곳이라 따로 둔다.
import { useState } from 'react';
import { isCandidateId } from '@/lib/candidate';
import { CATS, ITEM_FLOORS, SUBTYPES, categoryGroup, floorOf, itemSubtype, type Item } from '@/lib/wardrobe';
import type { Extra } from '@/lib/example-items';
import type { ProtoItem } from './ConsultParts';
import { LookBoard } from './LookBoard';

const MAX_EXTRAS = 4;
const short = (s: string) => (s.length > 14 ? s.slice(0, 13) + '…' : s);

/** 이 상담에서 판정한 옷: 담으면 찜한 옷이 된다 (take가 찜한 옷 id를 돌려준다, 상품컷을 만드는 중이면 null) */
export type Judged = { key: string; name: string; src: string; take: () => Promise<number | null> };

export function CoordBoard({ items, wardrobe, ids, extras, held, judged, onIds, onExtras }: {
  items: Record<number, ProtoItem>; wardrobe: Item[]; ids: number[]; extras: Extra[];
  held: Item[]; judged: Judged[];
  onIds: (ids: number[]) => void; onExtras: (x: Extra[]) => void;
}) {
  // 처음 열면 가진 옷 탭이 열려 있다
  const [tab, setTab] = useState<'mine' | 'held' | 'none' | null>('mine');
  const [q, setQ] = useState('');
  /** 대분류(층) · 중분류 · 소분류. 위 칸을 바꾸면 아래 칸은 비운다 */
  const [floor, setFloor] = useState(0);
  const [group, setGroup] = useState('');
  const [sub, setSub] = useState('');
  /** 없는 옷의 종류: 대분류 · 중분류 · 소분류 (찾기 칸과 따로 둔다) */
  const [nf, setNf] = useState(0);
  const [ng, setNg] = useState('');
  const [ns, setNs] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState('');
  const nm = (id: number) => items[id]?.name ?? wardrobe.find(w => w.id === id)?.name ?? '';
  const toggle = (id: number) => onIds(ids.includes(id) ? ids.filter(x => x !== id) : [...ids, id]);
  const named = (n: string) => !q.trim() || n.toLowerCase().includes(q.trim().toLowerCase());
  const fits = (w: Item) => (!floor || floorOf(w) === floor) && (!group || categoryGroup(w.seg).key === group) && (!sub || itemSubtype(w) === sub) && named(w.name);
  const owned = wardrobe.filter(w => !isCandidateId(w.id) && !w.hidden && w.prepared !== false && items[w.id]?.img && fits(w));
  const heldShown = held.filter(fits);
  // 판정한 옷은 분류가 아직 없어 이름으로만 거른다 (분류를 고르면 숨긴다)
  const judgedShown = floor || group || sub ? [] : judged.filter(j => named(j.name));
  const finder = (
    <div className="board-filter">
      <Cats f={floor} g={group} s={sub} setF={setFloor} setG={setGroup} setS={setSub} />
      <label className="toolbar-search">
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.3" /><path d="m16 16 4 4" stroke="currentColor" strokeWidth="1.3" /></svg>
        <input type="search" value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setQ(''); }} placeholder="이름으로 찾기" aria-label="옷 이름으로 찾기" />
      </label>
    </div>
  );
  const addExtra = () => {
    const n = name.trim();
    if (!n || !nf || extras.length >= MAX_EXTRAS) return;
    // 자리: 가장 자세히 고른 종류 (소분류 → 중분류 → 대분류)
    const slot = ns || groupLabel(ng) || ITEM_FLOORS.find(([f]) => f === nf)?.[1] || '';
    onExtras([...extras, { slot: slot.slice(0, 12), name: n.slice(0, 60) }]);
    setName('');
  };
  const pic = (id: number) => items[id]?.img;
  const stage = ids.map(id => wardrobe.find(w => w.id === id)).filter((w): w is Item => !!w);
  const cell = (id: number) => (
    <button key={id} type="button" className="board-cell" aria-pressed={ids.includes(id)} title={nm(id)} onClick={() => toggle(id)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- 상품컷 고정 주소 */}
      {pic(id) ? <img src={pic(id)} alt="" /> : <span />}<small>{short(nm(id))}</small>
    </button>
  );

  return (
    <div className="coord-board">
      {/* 담은 옷: 옷장의 Styling room과 같은 배치. 옷을 누르면 빠진다. 없는 옷은 아래 점선 딱지 */}
      <div className="board-stage">
        {stage.length ? <LookBoard items={stage} onOpen={it => toggle(it.id)} full plain /> : <span className="board-empty">아직 담은 옷이 없어요. 아래에서 골라 담아 주세요.</span>}
      </div>
      <div className="board-chosen">
        {extras.map((x, k) => (
          <button key={'x' + k} type="button" className="board-chip board-extra" title="빼기" onClick={() => onExtras(extras.filter((_, j) => j !== k))}>
            {x.slot !== '고민 중' && <i>없는 옷</i>}{x.slot === '고민 중' ? '' : `${x.slot} · `}{short(x.name)} ×
          </button>
        ))}
      </div>
      <div className="board-tabs" role="tablist">
        {([['mine', '가진 옷'], ['held', `찜한 옷${held.length + judged.length ? ` ${held.length + judged.length}` : ''}`], ['none', '없는 옷']] as const).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(tab === k ? null : k)}>{l}</button>
        ))}
      </div>
      {tab === 'mine' && <div className="board-pane">
        {finder}
        <div className="board-grid">{owned.slice(0, 120).map(w => cell(w.id))}{!owned.length && <p className="board-empty">맞는 옷이 없어요.</p>}</div>
      </div>}
      {tab === 'held' && <div className="board-pane">
        {finder}
        {heldShown.length > 0 && <div className="board-grid">{heldShown.map(h => cell(h.id))}</div>}
        {judgedShown.length > 0 && <>
          <p className="board-note">이 상담에서 판정한 옷 · 담으면 찜한 옷에 넣어 둘게요</p>
          <div className="board-grid">{judgedShown.map(j => (
            <button key={j.key} type="button" className="board-cell" disabled={!!busy} title={j.name} onClick={async () => {
              setBusy(j.key);
              const id = await j.take().finally(() => setBusy(''));
              if (id != null && !ids.includes(id)) onIds([...ids, id]);
            }}>
              {/* eslint-disable-next-line @next/next/no-img-element -- 상담에 올린 사진 */}
              {j.src ? <img src={j.src} alt="" /> : <span />}<small>{busy === j.key ? '맡기는 중…' : short(j.name)}</small>
            </button>
          ))}</div>
        </>}
        {!held.length && !judged.length ? <p className="board-empty">찜한 옷이 없어요. 구매 상담에서 판정을 받으면 여기에 보여요.</p>
          : !heldShown.length && !judgedShown.length && <p className="board-empty">맞는 옷이 없어요.</p>}
      </div>}
      {tab === 'none' && <div className="board-pane board-extra-form">
        <Cats f={nf} g={ng} s={ns} setF={setNf} setG={setNg} setS={setNs} />
        <div className="board-extra-row">
          <input value={name} maxLength={60} onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); addExtra(); } }}
          placeholder="예: 브라운 스웨이드 로퍼" aria-label="없는 옷 모습" />
          <button type="button" disabled={!nf || !name.trim() || extras.length >= MAX_EXTRAS} onClick={addExtra}>담기</button>
        </div>
        <small>옷장에 없는 옷은 종류를 고르고 모습을 글로 적어 넣어요. {MAX_EXTRAS}벌까지요.</small>
      </div>}
    </div>
  );
}

const groupLabel = (key: string) => (key ? CATS.map(([k]) => categoryGroup(k)).find(g => g.key === key)?.label ?? '' : '');

/** 대분류(층) · 중분류 · 소분류 세 칸. 위 칸을 바꾸면 아래 칸은 비운다 */
function Cats({ f, g, s, setF, setG, setS }: { f: number; g: string; s: string; setF: (v: number) => void; setG: (v: string) => void; setS: (v: string) => void }) {
  const groups = [...new Map(CATS.filter(c => !f || c[2] === f).map(([k]) => [categoryGroup(k).key, categoryGroup(k).label])).entries()];
  const subs = [...new Set(CATS.filter(c => (!f || c[2] === f) && (!g || categoryGroup(c[0]).key === g)).flatMap(([k]) => SUBTYPES[k]))];
  return (
    <div className="board-cats">
      <select value={f || ''} onChange={e => { setF(Number(e.target.value) || 0); setG(''); setS(''); }} aria-label="대분류">
        <option value="">대분류</option>{ITEM_FLOORS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
      <select value={g} onChange={e => { setG(e.target.value); setS(''); }} aria-label="중분류">
        <option value="">중분류</option>{groups.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
      </select>
      <select value={s} onChange={e => setS(e.target.value)} aria-label="소분류">
        <option value="">소분류</option>{subs.map(v => <option key={v}>{v}</option>)}
      </select>
    </div>
  );
}
