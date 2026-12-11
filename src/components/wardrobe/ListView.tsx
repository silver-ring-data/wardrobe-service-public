'use client';
import { useEffect, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { sortItems } from '@/lib/item-sort';
import { CATS, ITEM_FLOORS, SUBTYPES, MOODS, SEASONS, TPOS, cat, categoryGroup, colorOf, floorOf, inSeason, isAttached, isPendingCut, itemSubtype, validSubtype, type Item } from '@/lib/wardrobe';
import { Photo } from './ProductImage';
import { EMPTY_LIST_FILTER, type Api, type ListFilter } from './types';
import { isCandidate } from '@/lib/candidate';
import { anyOf } from '@/lib/item-filter';
import { COLORS } from '@/lib/attr-options';
import { FilterBar, type FilterField } from './FilterBar';
import { ListTable } from './ListTable';

const STATUS: Record<string, string> = { all: '전체', cutout: '상품컷 있음', pending: '상품컷 대기', nocutout: '상품컷 없음', attached: '직접 등록', dup: '중복 의심', deleted: '삭제한 상품' };

/** 중복 의심: 직접 찍은 사진과 구매내역 상품이 같은 중분류·같은 색 */
function dupIds(items: Item[]) {
  const groups: Record<string, Item[]> = {}, out = new Set<number>();
  for (const it of items) {
    if (it.hidden) continue;
    const c = colorOf(it);
    if (c) (groups[it.seg + '|' + c] ??= []).push(it);
  }
  for (const g of Object.values(groups)) if (g.some(isAttached) && g.some(x => !isAttached(x))) g.forEach(x => out.add(x.id));
  return out;
}

export function listItems(api: Api, pool: Item[] = api.items) {
  // 바둑판(진열 벽)은 층 · 면 탭이 대분류 · 중분류를 정하므로 상태 · 중분류 필터를 쓰지 않는다(표에서 고른 값이 남아 있어도 벽을 비우지 않는다)
  const table = api.listView === 'table', q = api.query.toLowerCase();
  const f = table ? api.listFilter : { ...api.listFilter, seg: [], status: [] }, dups = f.status.includes('dup') ? dupIds(api.items) : null;
  const status = (it: Item, s: string) => ({
    cutout: !it.hidden && it.prepared, pending: !it.hidden && isPendingCut(it), nocutout: !it.hidden && !it.prepared && !isPendingCut(it), attached: !it.hidden && isAttached(it),
    dup: !!dups?.has(it.id), deleted: it.hidden,
  } as Record<string, boolean>)[s] ?? false;
  const arr = pool.filter(it => {
    const a = it.attrs;
    return cat(it.seg) && (f.status.length ? f.status.some(s => status(it, s)) : !it.hidden)
      && anyOf(f.floor, v => cat(it.seg)![2] === +v) && anyOf(f.seg, v => categoryGroup(it.seg).key === v)
      && anyOf(f.subtype, v => itemSubtype(it) === v)
      && anyOf(f.season, v => inSeason(a, v)) && anyOf(f.tpo, v => String(a.tpo || '').includes(v))
      && anyOf(f.mood, v => String(a.mood || '').includes(v)) && anyOf(f.color, v => colorOf(it) === v)
      && (!q || [it.name, it.option, it.shop, cat(it.seg)![1], colorOf(it), ...Object.values(a)].some(v => String(v || '').toLowerCase().includes(q)));
  });
  return sortItems(arr, api.sort);
}

/** 목록 필터 (툴바). 표: 상태 · 층 · 중분류 · 소분류 · 계절 · 용도 · 분위기 · 색상과 개수.
 * 바둑판: 층 · 면 탭이 대분류 · 중분류를 정하므로 지금 면의 소분류부터 · 계절 · 용도 · 분위기 · 색상만 둔다 */
export function ListFilterBar({ api, open, onOpen }: { api: Api; open: boolean; onOpen: (open: boolean) => void }) {
  const b = listFields(api);
  return <FilterBar open={open} onOpen={onOpen} fields={b.fields} active={b.active} summary={b.summary} onReset={b.reset} />;
}

function listFields(api: Api) {
  const f = api.listFilter;
  const set = (k: Exclude<keyof ListFilter, 'sort'>) => (v: string[]) => {
    const patch: Partial<ListFilter> = { [k]: v };
    // 층을 바꾸면 그 층에 없는 중분류는 빼고, 소분류는 비운다
    if (k === 'floor') patch.seg = f.seg.filter(g => !v.length || CATS.some(([key, , floor]) => v.includes(String(floor)) && categoryGroup(key).key === g));
    if (k === 'floor' || k === 'seg') patch.subtype = [];
    api.setListFilter(patch);
  };
  const field = (k: Exclude<keyof ListFilter, 'sort'>, label: string, options: [string, string][]): FilterField =>
    ({ key: k, label, value: f[k], options, onChange: set(k) });
  const list = (values: readonly string[]): [string, string][] => values.map(v => [v, v]);
  const floors = (floor: number) => !f.floor.length || f.floor.includes(String(floor));
  const attrs: FilterField[] = [
    field('season', '계절', list(SEASONS)),
    field('tpo', '용도', list(TPOS)),
    field('mood', '분위기', list(MOODS)),
    field('color', '색상', list(COLORS.filter(c => api.visible.some(it => colorOf(it) === c)))),
  ];
  if (api.listView !== 'table') {
    const subs = faceSubtypes(api.floor, currentFace(api));
    const fields = subs.length ? [field('subtype', '소분류', subs), ...attrs] : attrs;
    return { fields, active: fields.filter(x => x.value.length).length, summary: '', reset: () => api.setListFilter(EMPTY_LIST_FILTER) };
  }
  const fields: FilterField[] = [
    field('status', '상태', Object.entries(STATUS).filter(([k]) => k !== 'all')),
    field('floor', '층', ITEM_FLOORS.map(([id, name]) => [String(id), id + 'F ' + name])),
    field('seg', '중분류', [...new Map(CATS.filter(c => floors(c[2])).map(([key]) => [categoryGroup(key).key, categoryGroup(key).label]))]),
    field('subtype', '소분류', [['', '미분류'], ...list([...new Set(CATS
      .filter(([key, , floor]) => floors(floor) && (!f.seg.length || f.seg.includes(categoryGroup(key).key)))
      .flatMap(([key]) => SUBTYPES[key]))])]),
    ...attrs,
  ];
  return {
    // 층은 상단 메뉴가 정하므로 걸린 필터 수에 넣지 않는다
    fields, active: fields.filter(x => !x.single && x.key !== 'floor' && x.value.length).length,
    summary: `${listItems(api).length}개`,
    reset: () => api.setListFilter(EMPTY_LIST_FILTER),
  };
}

/** List 모드: 바둑판 카드(사진·이름·계절·소재) 또는 표(속성 전체, `ListTable`) + 목록 편집(선택 삭제·복원·내보내기).
 * 카드에 요약이 보이므로 누르면 상세 정보 창을 바로 연다. 편집 중에는 카드를 눌러 선택한다 */
export function ListView({ api }: { api: Api }) {
  const f = api.listFilter, arr = listItems(api), edit = api.listEdit, deletedView = api.listView === 'table' && f.status.length === 1 && f.status[0] === 'deleted';
  const picked = [...api.picked].filter(id => arr.some(x => x.id === id));
  const allPicked = arr.length > 0 && arr.every(x => api.picked.has(x.id));
  const pick = (id: number, on: boolean) => { const s = new Set(api.picked); if (on) s.add(id); else s.delete(id); api.setPicked(s); };
  // 개수 · 목록 편집은 툴바 오른쪽 자리(#list-tools)에 둔다. 진열 벽은 매장 화면이라 두지 않고 표 보기에서만 보인다
  const [toolSlot, setToolSlot] = useState<HTMLElement | null>(null);
  useEffect(() => { const r = requestAnimationFrame(() => setToolSlot(document.getElementById('list-tools'))); return () => cancelAnimationFrame(r); }, []);
  const tools = !api.readOnly && (api.listView === 'table' || edit) && (
    <div className="list-tools">
      <span className="list-count">{arr.length}개</span>
      <button type="button" className="list-edit-toggle" data-list-edit aria-pressed={edit} onClick={() => { api.setListEdit(!edit); api.setPicked(new Set()); }}>
        {edit ? '편집 끝내기' : '목록 편집'}
      </button>
    </div>
  );
  return (
    <div id="store-content" className={'catalog-list' + (edit ? ' is-editing' : '')}>
      <div className="list-sticky">
        {toolSlot && tools && createPortal(tools, toolSlot)}
        {edit && (
          <div className="list-bulk">
            <label className="pick-all"><input type="checkbox" data-pick-all checked={allPicked}
              onChange={e => { const s = new Set(api.picked); arr.forEach(x => (e.target.checked ? s.add(x.id) : s.delete(x.id))); api.setPicked(s); }} /> 지금 목록 전체 선택</label>
            <span className="picked-count">{picked.length}개 선택</span>
            {deletedView
              ? <button type="button" className="button" data-bulk="restore" disabled={!picked.length} onClick={() => api.restoreItems(picked)}>선택 복원</button>
              : <button type="button" className="button danger" data-bulk="delete" disabled={!picked.length} onClick={() => api.removeItems(picked)}>선택 삭제</button>}
            <span className="bulk-spacer" />
            {api.dataMode === 'local'
              ? <><span className="bulk-note">수정·삭제는 이 브라우저에 저장돼요</span>
                  <button type="button" className="button" data-bulk="export" disabled={!api.changeCount} onClick={api.exportEdits}>변경사항 내보내기 ({api.changeCount})</button></>
              : <span className="bulk-note">수정·삭제는 바로 DB에 저장돼요</span>}
          </div>
        )}
      </div>
      {arr.length && api.listView === 'table' ? <ListTable api={api} items={arr} /> : api.listView !== 'table' && !edit && !deletedView ? <FrameWall key={api.floor} api={api} items={[...arr, ...listItems(api, api.held)]} /> : arr.length ? (
        <ul className="product-grid">
          {arr.map(it => {
            const a = it.attrs, sel = api.isSelected(it.id), pk = api.picked.has(it.id);
            const notes = [[categoryGroup(it.seg).label, itemSubtype(it) || '미분류'].join(' / '), it.source === 'photo' && '직접 찍은 사진', it.source === 'link' && '링크 등록', isPendingCut(it) ? '상품컷 대기 중' : !it.prepared && '상품컷 없음', it.hidden && '삭제됨'].filter(Boolean).join(' · ');
            return (
              <li key={it.id} className={'product-card' + (pk ? ' picked' : '')}>
                {edit && <label className="pick"><input type="checkbox" data-pick={it.id} checked={pk} aria-label={`${it.name} 선택`} onChange={e => pick(it.id, e.target.checked)} /></label>}
                <button type="button" className="card-button" data-item={it.id} aria-haspopup={edit ? undefined : 'dialog'}
                  aria-label={edit ? `${it.name} ${pk ? '선택 해제' : '선택'}` : `${it.name} 상세 정보${sel ? ' · 코디에 담김' : ''}`}
                  onClick={e => (edit ? pick(it.id, !pk) : api.openDetail(it.id, e.currentTarget, { info: true }))}>
                  <span className="card-photo"><Photo it={it} />{sel && <em className="in-look">담김</em>}</span>
                  <span className="card-name">{it.name}</span>
                  <small className="card-note">{notes}</small>
                  <span className="card-tags">{[a.season, a.material].filter(Boolean).join(' · ')}</span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : <p className="empty">{deletedView ? '삭제한 상품이 없어요.' : '조건에 맞는 옷이 없어요.'}</p>}
    </div>
  );
}

/**
 * 진열 벽의 면(탭). 2 · 3층은 중분류(categoryGroup), 4 · 5층은 한 중분류에 모양이 다른 물건이 섞여 있어 저장된 소분류를 묶어 면으로 나눈다.
 * DB의 중분류(seg)는 그대로이고 화면에서만 나눈다. 상품명으로 짐작하지 않는다: 소분류가 비어 있으면 「미분류」 면에 두고, 옷 상세에서 소분류를 고르면 제자리로 간다.
 */
const WALLS: [key: string, label: string, seg: string, subtypes: string[]][] = [
  ['hat', '모자', 'belthat', ['모자']], ['hair', '헤어 소품', 'belthat', ['헤어 소품']], ['belt', '벨트', 'belthat', ['벨트']],
  ['eyewatch', '안경 · 시계', 'eyewatch', [...SUBTYPES.eyewatch]],
  ['scarf', '스카프 · 머플러', 'scarfleg', ['스카프', '머플러']], ['legwear', '레그웨어', 'scarfleg', ['양말', '스타킹', '레그워머']],
  ['acc-etc', '기타 소품', 'belthat scarfleg', ['기타']],
  ['neck', '목걸이 · 초커', 'jewel', ['목걸이', '초커']], ['ear', '귀걸이 · 귀찌', 'jewel', ['귀걸이', '귀찌', '이어커프']],
  ['bracelet', '팔찌', 'jewel', ['팔찌']], ['ring', '반지 · 기타', 'jewel', ['반지', '기타']],
];
const SPLIT_SEGS = ['belthat', 'eyewatch', 'scarfleg', 'jewel'];
function wallOf(it: Item): { key: string; label: string; order: number } {
  if (!SPLIT_SEGS.includes(it.seg)) return { ...categoryGroup(it.seg), order: CATS.findIndex(c => c[0] === it.seg) * 100 };
  const sub = validSubtype(it.seg, it.attrs.subtype ?? '');
  const w = WALLS.findIndex(([, , segs, subs]) => segs.split(' ').includes(it.seg) && subs.includes(sub));
  if (w < 0) return { key: 'unsorted-' + floorOf(it), label: '미분류', order: 20000 };
  return { key: WALLS[w][0], label: WALLS[w][1], order: 10000 + w };
}
/** 층의 면 전체. 옷이 없어도 탭은 둔다(「미분류」는 그런 옷이 있을 때만) */
function wallsOfFloor(floor: number) {
  const segs = CATS.filter(c => c[2] === floor).map(c => c[0]);
  if (segs.some(seg => SPLIT_SEGS.includes(seg)))
    return WALLS.map(([key, label, seg], w) => ({ key, label, order: 10000 + w, segs: seg.split(' ') })).filter(x => x.segs.some(seg => (segs as string[]).includes(seg)));
  return [...new Map(segs.map(seg => [categoryGroup(seg).key, { ...categoryGroup(seg), order: CATS.findIndex(c => c[0] === seg) * 100 }])).values()];
}

/** 지금 보고 있는 면의 키 (고른 면이 이 층에 없으면 첫 면) */
function currentFace(api: Api) {
  const walls = wallsOfFloor(api.floor);
  return walls.some(w => w.key === api.face) || api.face.startsWith('unsorted-') ? api.face : walls[0]?.key ?? '';
}
/** 면 안에서 고를 수 있는 소분류. 4 · 5층 면은 소분류 묶음 그대로, 2 · 3층 면은 그 중분류의 소분류에 「미분류」를 더한다. 「미분류」 면은 없다 */
function faceSubtypes(floor: number, key: string): [string, string][] {
  const wall = WALLS.find(w => w[0] === key);
  if (wall) return wall[3].length > 1 ? wall[3].map(v => [v, v]) : [];
  const subs = [...new Set(CATS.filter(c => c[2] === floor && categoryGroup(c[0]).key === key).flatMap(([seg]) => SUBTYPES[seg]))];
  return subs.length ? [['', '미분류'], ...subs.map((v): [string, string] => [v, v])] : [];
}

/** 중분류별 액자 테두리 (GPT 그림, 9분할). 테두리 그림이 아직 없는 중분류는 상의 테두리를 쓴다 */
/** 2층은 아우터 테두리 하나로 통일한다(2026-12-09 주인 결정). 3 · 4 · 5층은 테두리 대신 층마다 장치(아치 판 · 패널 · 가로대)를 쓴다 */
const FRAME: Record<string, string> = { outer: 'outerwear', dress: 'outerwear', top: 'outerwear', bottom: 'outerwear' };

/** 옷 영역(투명 여백을 뺀 부분)의 가로 ÷ 세로. 없으면 세로로 긴 상품컷으로 본다 */
const shapeOf = (it: Item) => (it.bounds ? (it.bounds.w * it.bounds.aspect) / it.bounds.h : 0.8);
/** 액자 안쪽 여백(칸 폭 대비)과 옷 높이의 한도(칸 폭의 몇 배) */
const PAD = 0.07, TALLEST = 2.3, SHORTEST = 0.55;
/** 한 줄에 거는 액자 수. catalog-grid.css의 .wall-cols와 같게 둔다. 열 폭은 190px까지, 자리가 모자라면 줄어든다 */
const COLS = 7;
/** 칸 폭을 1로 볼 때 액자 높이 */
const frameHeight = (it: Item, pad = PAD) => 2 * pad + Math.min(TALLEST, Math.max(SHORTEST, (1 - 2 * pad) / shapeOf(it)));
/** 4층 웨인스코팅 패널의 안쪽 여백(칸 폭 대비). 모서리 장식을 피한다. catalog-grid.css의 4층 구획과 같은 값 */
const PANEL_PAD = 0.12;
/**
 * 3층 아치 판 + 반원 선반(wardrobe-arch-*-v3, 판 폭 324는 열 폭의 86%). 판 폭을 1로 볼 때 아치 머리 높이, 선반 높이, 선반 아래에서 상품이 닿는 높이.
 * 선반은 꽉 찬 폭이 판 폭과 같게(324/373) 둔다. 상품컷은 좌우 10% 여백 안에 두고, 아치 머리가 상품 위로 드러나게 한다. catalog-grid.css의 3층 구획과 같은 값을 쓴다.
 */
const ARCH_HEAD = 176 / 324, ARCH_GROUND = 52 / 373;
/** 가장 낮은 칸의 높이(칸 폭 대비). 낮은 신발도 위에 여백이 남도록 리본 로퍼 한 켤레 높이를 기준으로 둔다(2026-12-09 주인 결정) */
const ARCH_MIN = 1.12;
const archHeight = (it: Item) => Math.max(ARCH_MIN, ARCH_HEAD * 0.75 + Math.min(1.5, Math.max(0.34, 0.8 / shapeOf(it))) + ARCH_GROUND);
/**
 * 5층 주얼리(2026-12-11): 줄마다 오크 가로대를 잇고, 귀걸이 · 반지 등은 가로대에 건 크림 카드에, 목걸이 · 초커 · 팔찌는 가로대 아래 크림 고리에 건다.
 * 칸 높이를 모두 같게(칸 폭 대비 JEWEL_UNIT) 두어 줄이 맞고 가로대가 이어진다. catalog-grid.css의 5층 구획과 같은 값을 쓴다
 */
const JEWEL_UNIT = 1.3;
const PEG_SUBTYPES = new Set(['목걸이', '초커', '팔찌']);
const hangOf = (it: Item) => (PEG_SUBTYPES.has(itemSubtype(it)) ? 'peg' : 'card');
/** 층에 따른 칸 높이 */
const unitHeight = (floor: number, it: Item) => (floor === 3 ? archHeight(it) : floor === 5 ? JEWEL_UNIT : frameHeight(it, floor === 4 ? PANEL_PAD : PAD));
/**
 * 첫 줄의 시작 높이(칸 폭 대비). 두 층 모두 첫 열은 낮게, 둘째 열은 높게 시작해 번갈아 엇갈린다(2026-12-09 주인 결정).
 * 2층은 열마다 높낮이를 조금씩 달리하고(가장 높은 열과 낮은 열의 차이 0.29), 3층은 같은 높이로 번갈아 둔다.
 */
const STAGGER_DROP: Record<number, number[]> = {
  2: [0.29, 0, 0.2, 0.06, 0.26, 0.02, 0.15],
  3: Array.from({ length: COLS }, (_, c) => (c % 2 ? 0 : 0.58)),
};

/**
 * 진열 벽: 면(wallOf)마다 벽 한 면에 액자를 걸고, 옷장 층 줄의 중분류 탭(#list-tabs)으로 옆 면으로 옮겨 간다.
 * 열 폭은 모두 같고 액자 높이는 옷 길이를 따른다. 다음 액자는 가장 짧은 열의 아래에 고정 간격으로 붙는다(정렬 순서대로 채운다).
 * 2 · 3층은 첫 줄이 지그재그로 엇갈리고, 3층은 액자 대신 아치 판 + 선반에 상품을 올린다.
 * 높이는 상품컷의 옷 영역(bounds)으로 미리 계산하므로 사진이 오기 전에도 자리가 흔들리지 않는다.
 * 옷을 누르면 Styling room 서랍의 「옷 상세」 칸에 상세가 열린다. 편집 중에는 바둑판 카드를 쓴다.
 */
function FrameWall({ api, items }: { api: Api; items: Item[] }) {
  // 찜한 옷(아직 사지 않은 옷)과 지금 입지 않는 옷(수거함)은 같은 벽에 걸되 액자 색으로 구분한다(catalog-grid.css)
  const kindOf = (it: Item): Kind | undefined => (isCandidate(it) ? 'held' : api.misfitIds.has(it.id) ? 'misfit' : undefined);
  const map = new Map<string, { label: string; order: number; items: Item[] }>();
  for (const w of wallsOfFloor(api.floor)) map.set(w.key, { label: w.label, order: w.order, items: [] });
  // 걸러서 빈 면인지, 아직 들인 옷이 없는 면인지 가린다
  const owned = new Set(api.visible.filter(it => floorOf(it) === api.floor).map(it => wallOf(it).key));
  for (const it of items) {
    const g = wallOf(it);
    if (!map.has(g.key)) map.set(g.key, { label: g.label, order: g.order, items: [] });
    map.get(g.key)!.items.push(it);
  }
  const groups = [...map].sort((a, b) => a[1].order - b[1].order);
  // 가장 짧은 열에 다음 액자를 놓는다. 2 · 3층은 엇갈린 시작 높이에서 센다
  const drops = STAGGER_DROP[api.floor];
  const columnsOf = (xs: Item[]) => {
    const out: Item[][] = Array.from({ length: COLS }, () => []);
    const h: number[] = drops ? [...drops] : Array(COLS).fill(0);
    for (const it of xs) {
      const c = h.reduce((best, v, i) => (v < h[best] - 1e-6 ? i : best), 0);
      out[c].push(it); h[c] += unitHeight(api.floor, it) + 0.12;
    }
    return out;
  };
  const at = Math.max(0, groups.findIndex(([k]) => k === api.face));
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  // 탭 자리는 옷장 층 줄에 있다. 그려진 뒤에 찾는다
  useEffect(() => { const r = requestAnimationFrame(() => setSlot(document.getElementById('list-tabs'))); return () => cancelAnimationFrame(r); }, []);
  const tabs = (
    <nav className="wall-tabs" aria-label="중분류">
      {groups.map(([key, g], i) => (
        <button type="button" key={key} aria-current={i === at ? 'true' : undefined} onClick={() => api.setFace(key)}>
          {g.label}
        </button>
      ))}
    </nav>
  );
  return (
    <div className="wall-store">
      {slot && createPortal(tabs, slot)}
      <div className="wall-track" style={{ translate: `${-100 * at}% 0` }} onAnimationEnd={e => { if (e.target === e.currentTarget) delete document.body.dataset.floorMove; }}>
        {groups.map(([key, g], i) => (
          <section className="wall-group" key={key} aria-label={g.label} inert={i !== at}>
            {!g.items.length && <p className="wall-empty">{owned.has(key) ? '조건에 맞는 옷이 없어요.' : '이 자리는 아직 비어 있어요. 새로 들이시면 이곳에 걸어 드릴게요.'}</p>}
            <div className="wall-cols">
              {columnsOf(g.items).map((col, c) => (
                <ul className="wall-col" key={c} style={drops ? ({ '--drop': drops[c] } as CSSProperties) : undefined}>
                  {col.map((it, r) => (
                    <li key={it.id} data-kind={kindOf(it)} data-hang={api.floor === 5 ? hangOf(it) : undefined}
                      data-rail={api.floor === 5 ? railEnds(c, r * COLS + c === g.items.length - 1) : undefined}>
                      <button type="button" className="wall-frame" data-item={it.id} data-frame={FRAME[it.seg] ?? 'tops'} aria-pressed={api.isSelected(it.id)} data-current={api.detail === it.id || undefined}
                        title={it.name} aria-haspopup="dialog" aria-label={`${it.name}${kindOf(it) ? ` · ${KIND_LABEL[kindOf(it)!]}` : ''} 상세 보기`} onClick={e => api.openDetail(it.id, e.currentTarget)}
                        style={{ aspectRatio: `1 / ${unitHeight(api.floor, it)}` } as CSSProperties}>
                        <FramedPhoto it={it} align={api.floor === 5 ? 'top' : undefined} />
                        {/* Styling room에 담긴 옷 표시 */}
                        {api.isSelected(it.id) && <span className="wall-check" aria-hidden="true"><svg viewBox="0 0 12 12"><path d="M2.5 6.2 5 8.6l4.5-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg></span>}
                      </button>
                    </li>
                  ))}
                </ul>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

type Kind = 'held' | 'misfit';
/** 화면 읽기 프로그램에 읽어 줄 구분 (화면에는 글자 없이 액자 색으로만 보인다) */
const KIND_LABEL: Record<Kind, string> = { held: '찜한 옷', misfit: '수거함' };

/** 액자 안의 옷: 투명 여백을 잘라 옷 영역만 액자 안쪽에 맞춘다 (옷장 상세 판의 사진도 같이 쓴다) */
/** 5층 가로대의 끝: 첫 열은 왼쪽 끝 조각, 마지막 열이나 면의 마지막 옷은 오른쪽 끝 조각을 붙인다(칸 높이가 같아 줄이 맞는다) */
const railEnds = (col: number, last: boolean) => [col === 0 && 'l', (col === COLS - 1 || last) && 'r'].filter(Boolean).join(' ') || undefined;

/** align이 top이면 옷 영역을 칸 위에 붙인다(5층: 고리 · 카드 구멍에 걸린 모양) */
export function FramedPhoto({ it, className = 'wall-photo', align }: { it: Item; className?: string; align?: 'top' }) {
  const b = it.bounds;
  if (!b || !it.src) return <Photo it={it} className={className} />;
  const W = 1000, H = W / b.aspect;
  return (
    <svg className={className} viewBox={`${b.x * W} ${b.y * H} ${b.w * W} ${b.h * H}`} preserveAspectRatio={align === 'top' ? 'xMidYMin meet' : 'xMidYMid meet'} role="img" aria-label={it.name}>
      <image href={it.src} width={W} height={H} />
    </svg>
  );
}
