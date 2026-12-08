'use client';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { sortItems } from '@/lib/item-sort';
import { CATS, ITEM_FLOORS, SUBTYPES, MOODS, SEASONS, TPOS, cat, categoryGroup, colorOf, inSeason, isAttached, isPendingCut, itemSubtype, type Item } from '@/lib/wardrobe';
import { Photo } from './ProductImage';
import { EMPTY_LIST_FILTER, type Api, type ListFilter } from './types';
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

export function listItems(api: Api) {
  const q = api.query.toLowerCase(), f = api.listFilter, dups = f.status.includes('dup') ? dupIds(api.items) : null;
  const status = (it: Item, s: string) => ({
    cutout: !it.hidden && it.prepared, pending: !it.hidden && isPendingCut(it), nocutout: !it.hidden && !it.prepared && !isPendingCut(it), attached: !it.hidden && isAttached(it),
    dup: !!dups?.has(it.id), deleted: it.hidden,
  } as Record<string, boolean>)[s] ?? false;
  const arr = api.items.filter(it => {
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

/** 목록 필터 (툴바): 상태 · 층 · 중분류 · 소분류 · 계절 · 용도 · 분위기 · 색상 */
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
  const fields: FilterField[] = [
    field('status', '상태', Object.entries(STATUS).filter(([k]) => k !== 'all')),
    field('floor', '층', ITEM_FLOORS.map(([id, name]) => [String(id), id + 'F ' + name])),
    field('seg', '중분류', [...new Map(CATS.filter(c => floors(c[2])).map(([key]) => [categoryGroup(key).key, categoryGroup(key).label]))]),
    field('subtype', '소분류', [['', '미분류'], ...list([...new Set(CATS
      .filter(([key, , floor]) => floors(floor) && (!f.seg.length || f.seg.includes(categoryGroup(key).key)))
      .flatMap(([key]) => SUBTYPES[key]))])]),
    field('season', '계절', list(SEASONS)),
    field('tpo', '용도', list(TPOS)),
    field('mood', '분위기', list(MOODS)),
    field('color', '색상', list(COLORS.filter(c => api.visible.some(it => colorOf(it) === c)))),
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
  const f = api.listFilter, arr = listItems(api), edit = api.listEdit, deletedView = f.status.length === 1 && f.status[0] === 'deleted';
  const picked = [...api.picked].filter(id => arr.some(x => x.id === id));
  const allPicked = arr.length > 0 && arr.every(x => api.picked.has(x.id));
  const pick = (id: number, on: boolean) => { const s = new Set(api.picked); if (on) s.add(id); else s.delete(id); api.setPicked(s); };
  // 개수 · 목록 편집은 툴바 오른쪽 자리(#list-tools)에 둔다. 행거 진열에서는 매장 화면이라 두지 않고 표 보기에서만 보인다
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
      {arr.length && api.listView === 'table' ? <ListTable api={api} items={arr} /> : arr.length && !edit ? <HangerStore api={api} items={arr} /> : arr.length ? (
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

/** 중분류의 매장 이름 (신발 · 가방은 두 중분류를 하나로 묶는다) */
const segOrder = (seg: string) => CATS.findIndex(c => c[0] === seg);

/**
 * 행거 진열: 바둑판 보기 대신 옷을 중분류(categoryGroup)마다 한 칸씩 행거에 건다. 매장은 옆으로 길어서, 중분류 칸을 가로로 늘어놓고
 * 옷장 층 줄의 중분류 탭(#list-tabs)을 누르면 그 칸으로 옆으로 옮겨 간다. 칸 안에서는 아래로 스크롤한다.
 * 칸 크기는 바둑판과 같아 한 줄에 들어가는 수는 폭에 따라 바뀐다. 옷을 누르면 Styling room에 담거나 뺀다. 편집 중에는 바둑판 카드를 쓴다.
 */
function HangerStore({ api, items }: { api: Api; items: Item[] }) {
  const map = new Map<string, { label: string; order: number; items: Item[] }>();
  for (const it of items) {
    const g = categoryGroup(it.seg);
    if (!map.has(g.key)) map.set(g.key, { label: g.label, order: segOrder(it.seg), items: [] });
    map.get(g.key)!.items.push(it);
  }
  const groups = [...map].sort((a, b) => a[1].order - b[1].order);
  const [pick, setPick] = useState('');
  // 줄마다 행거 하나를 그리려고 옷을 줄 단위로 나눈다. 한 줄 수는 칸 폭(바둑판과 같은 최소 150px)으로 정한다
  const store = useRef<HTMLDivElement>(null);
  const [cols, setCols] = useState(5);
  useEffect(() => {
    const el = store.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const box = el.querySelector<HTMLElement>('.hanger-group:not([inert]) .hanger-rows') ?? el.querySelector<HTMLElement>('.hanger-rows');
      if (box) setCols(Math.max(1, Math.floor((box.clientWidth - 64 + 14) / (150 + 14))));
    });
    el.querySelectorAll('.hanger-rows').forEach(x => ro.observe(x));
    return () => ro.disconnect();
  }, [groups.length]);
  const rowsOf = (xs: Item[]) => Array.from({ length: Math.ceil(xs.length / cols) }, (_, r) => xs.slice(r * cols, r * cols + cols));
  const at = Math.max(0, groups.findIndex(([k]) => k === pick));
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  // 탭 자리는 옷장 층 줄에 있다. 그려진 뒤에 찾는다
  useEffect(() => { const r = requestAnimationFrame(() => setSlot(document.getElementById('list-tabs'))); return () => cancelAnimationFrame(r); }, []);
  const tabs = (
    <nav className="hanger-tabs" aria-label="중분류">
      {groups.map(([key, g], i) => (
        <button type="button" key={key} aria-current={i === at ? 'true' : undefined} onClick={() => setPick(key)}>
          {g.label}
        </button>
      ))}
    </nav>
  );
  return (
    <div className="hanger-store" ref={store} style={{ '--at': at } as CSSProperties}>
      {slot && createPortal(tabs, slot)}
      <div className="hanger-track" style={{ translate: `${-100 * at}% 0` }}>
        {groups.map(([key, g], i) => (
          <section className="hanger-group" key={key} aria-label={g.label} inert={i !== at}>
            <div className="hanger-rows">
              {rowsOf(g.items).map((row, r) => (
                <ul className="hanger-row" key={r} style={{ '--cols': cols } as CSSProperties}>
                  {row.map(it => {
                    const sel = api.isSelected(it.id);
                    return (
                      <li key={it.id}>
                        <button type="button" className="hanger-item" data-item={it.id} aria-pressed={sel} title={it.name}
                          aria-haspopup="dialog" aria-label={`${it.name} 상세 보기`} onClick={e => api.openDetail(it.id, e.currentTarget)}>
                          <Photo it={it} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ))}
            </div>
          </section>
        ))}
      </div>
      {/* 아래 턱과 바닥: 세로 스크롤 밖에 두고, 중분류를 옮길 때만 진열장과 같이 옆으로 밀린다 */}
      <div className="hanger-base" aria-hidden />
    </div>
  );
}
