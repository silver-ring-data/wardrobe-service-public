'use client';
import { CATS, ITEM_FLOORS, SUBTYPES, MOODS, SEASONS, TPOS, cat, categoryGroup, colorOf, inSeason, isAttached, itemSubtype, type Item } from '@/lib/wardrobe';
import { Photo } from './ProductImage';
import { AttrIcon, ColorDot } from './AttrIcon';
import type { Api } from './types';

const STATUS: Record<string, string> = { all: '전체', cutout: '상품컷 있음', nocutout: '상품컷 없음', attached: '직접 찍은 사진', dup: '중복 의심', deleted: '삭제한 상품' };
const SORTS: [string, string][] = [['recent', '최근 구매순'], ['category', '중분류순'], ['color', '색상순'], ['name', '상품명순']];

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
  const q = api.query.toLowerCase(), f = api.listFilter, dups = f.status === 'dup' ? dupIds(api.items) : null;
  const status = (it: Item) => ({
    all: !it.hidden, cutout: !it.hidden && it.prepared, nocutout: !it.hidden && !it.prepared, attached: !it.hidden && isAttached(it),
    dup: !!dups?.has(it.id), deleted: it.hidden,
  } as Record<string, boolean>)[f.status] ?? !it.hidden;
  const arr = api.items.filter(it => {
    const a = it.attrs;
    return cat(it.seg) && status(it)
      && (f.floor === 'all' || cat(it.seg)![2] === +f.floor) && (f.seg === 'all' || categoryGroup(it.seg).key === f.seg)
      && (f.subtype === 'all' || itemSubtype(it) === f.subtype)
      && (f.season === 'all' || inSeason(a, f.season)) && (f.tpo === 'all' || String(a.tpo || '').includes(f.tpo))
      && (f.mood === 'all' || String(a.mood || '').includes(f.mood))
      && (!q || [it.name, it.option, it.shop, cat(it.seg)![1], colorOf(it), ...Object.values(a)].some(v => String(v || '').toLowerCase().includes(q)));
  });
  const byName = (a: Item, b: Item) => a.name.localeCompare(b.name, 'ko'), seg = (it: Item) => CATS.findIndex(c => c[0] === it.seg);
  const col = (it: Item) => colorOf(it) || '힣';
  const sorts: Record<string, (a: Item, b: Item) => number> = {
    recent: (a, b) => String(b.bought_at || '').localeCompare(String(a.bought_at || '')) || byName(a, b),
    category: (a, b) => seg(a) - seg(b) || col(a).localeCompare(col(b), 'ko') || byName(a, b),
    color: (a, b) => col(a).localeCompare(col(b), 'ko') || byName(a, b),
    name: byName,
  };
  return arr.sort(sorts[f.sort] || sorts.recent);
}

function Select({ api, k, label, options, all = true }: { api: Api; k: keyof Api['listFilter']; label: string; options: [string, string][]; all?: boolean }) {
  const f = api.listFilter;
  return (
    <label><span>{label}</span>
      <select data-filter={k} value={f[k]} onChange={e => {
        const v = e.target.value, patch: Partial<Api['listFilter']> = { [k]: v };
        if (k === 'floor' && f.seg !== 'all' && v !== 'all' && !CATS.some(([key, , floor]) => floor === +v && categoryGroup(key).key === f.seg)) patch.seg = 'all';
        if (k === 'floor' || k === 'seg') patch.subtype = 'all';
        api.setListFilter(patch);
      }}>
        {all && <option value="all">전체</option>}
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}

const Cell = ({ label, value }: { label: string; value?: string }) => (
  <span className="list-cell" data-label={label}>{value || <i className="none">–</i>}</span>
);

/** List 모드: 한 행에 한 상품, 코디에 필요한 정보 + 목록 편집(선택 삭제·복원·내보내기) */
export function ListView({ api }: { api: Api }) {
  const f = api.listFilter, arr = listItems(api), edit = api.listEdit, deletedView = f.status === 'deleted';
  const picked = [...api.picked].filter(id => arr.some(x => x.id === id));
  const allPicked = arr.length > 0 && arr.every(x => api.picked.has(x.id));
  const pick = (id: number, on: boolean) => { const s = new Set(api.picked); if (on) s.add(id); else s.delete(id); api.setPicked(s); };
  return (
    <div id="store-content" className={'catalog-list' + (edit ? ' is-editing' : '')}>
      <div className="list-sticky">
        <div className="list-controls">
          <Select api={api} k="status" label="상태" options={Object.entries(STATUS)} all={false} />
          <Select api={api} k="floor" label="층" options={ITEM_FLOORS.map(([id, name]) => [String(id), id + 'F ' + name])} />
          <Select api={api} k="seg" label="중분류" options={[...new Map(CATS.filter(c => f.floor === 'all' || c[2] === +f.floor).map(([key]) => {
            const group = categoryGroup(key);
            return [group.key, group.label] as const;
          }))]} />
          <Select api={api} k="subtype" label="소분류" options={[['', '미분류'], ...[...new Set(CATS
            .filter(([key, , floor]) => (f.floor === 'all' || floor === +f.floor) && (f.seg === 'all' || categoryGroup(key).key === f.seg))
            .flatMap(([key]) => SUBTYPES[key]))].map((value): [string, string] => [value, value])]} />
          <Select api={api} k="season" label="계절" options={SEASONS.map(v => [v, v])} />
          <Select api={api} k="tpo" label="용도" options={TPOS.map(v => [v, v])} />
          <Select api={api} k="mood" label="분위기" options={MOODS.map(v => [v, v])} />
          <Select api={api} k="sort" label="정렬" options={SORTS} all={false} />
          <span className="list-count">{arr.length}개</span>
          {!api.readOnly && <button type="button" className="list-edit-toggle" data-list-edit aria-pressed={edit} onClick={() => { api.setListEdit(!edit); api.setPicked(new Set()); }}>
            {edit ? '편집 끝내기' : '목록 편집'}
          </button>}
        </div>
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
        <div className="list-head" aria-hidden="true">{edit && <span />}<span /><span>상품</span><span>색상</span><span>계절</span><span>용도</span><span>분위기</span><span>무늬</span><span>소재</span></div>
      </div>
      {arr.length ? (
        <ul className="product-list">
          {arr.map(it => {
            const a = it.attrs, sel = api.isSelected(it.id), pk = api.picked.has(it.id);
            const notes = [[categoryGroup(it.seg).label, itemSubtype(it) || '미분류'].join(' / '), isAttached(it) && '직접 찍은 사진', !it.prepared && '상품컷 없음', it.hidden && '삭제됨'].filter(Boolean).join(' · ');
            return (
              <li key={it.id} className={pk ? 'picked' : undefined}>
                {edit && <label className="pick"><input type="checkbox" data-pick={it.id} checked={pk} aria-label={`${it.name} 선택`} onChange={e => pick(it.id, e.target.checked)} /></label>}
                <button type="button" className="list-row" data-item={it.id} aria-haspopup="dialog" aria-label={`${it.name} 상세 보기${sel ? ' · 코디에 담김' : ''}`} onClick={e => api.openDetail(it.id, e.currentTarget)}>
                  <span className="list-photo"><Photo it={it} /></span>
                  <span className="list-title"><span className="list-name">{it.name}{sel && <em className="in-look">담김</em>}</span><small>{notes}</small></span>
                  <span className="list-attrs">
                    <span className="list-cell" data-label="색상">{colorOf(it) ? <span className="fact-with-icon"><ColorDot color={colorOf(it)} />{colorOf(it)}</span> : <i className="none">–</i>}</span><Cell label="계절" value={a.season} /><Cell label="용도" value={a.tpo} /><Cell label="분위기" value={a.mood} />
                    <span className="list-cell" data-label="무늬">{a.pattern ? <span className="fact-with-icon"><AttrIcon k="pattern" v={a.pattern} size={18} />{a.pattern}</span> : <i className="none">–</i>}</span>
                    <Cell label="소재" value={a.material} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : <p className="empty">{deletedView ? '삭제한 상품이 없어요.' : '조건에 맞는 옷이 없어요.'}</p>}
    </div>
  );
}
