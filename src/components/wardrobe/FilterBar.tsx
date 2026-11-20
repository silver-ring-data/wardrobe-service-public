'use client';
// 툴바 필터. 아이콘을 누르면 아이콘 왼쪽으로 필터 칸이 한 줄로 펼쳐진다 (진열·목록 공통).
// 칸을 누르면 아래로 선택지가 열리고 여러 개를 고를 수 있다 (칸 안은 또는, 칸끼리는 그리고).
import { SORTS } from '@/lib/item-sort';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { EMPTY_FILTER, activeCount, matchesFilter, type BoutiqueFilter } from '@/lib/item-filter';
import { COLORS, COLOR_SWATCH } from '@/lib/attr-options';
import { CATS, MOODS, SEASONS, TPOS, categoryGroup, colorOf, itemSubtype, type Item } from '@/lib/wardrobe';

type Option = [value: string, label: string];
type Group = { label: string; options: Option[] };
/** 필터 칸 하나. single: 하나만 고르는 칸 (정렬) */
export type FilterField = { key: string; label: string; value: string[]; options: Option[] | Group[]; single?: boolean; onChange: (v: string[]) => void };

const isGroups = (o: Option[] | Group[]): o is Group[] => !!o.length && !Array.isArray(o[0]);
const flat = (o: Option[] | Group[]) => (isGroups(o) ? o.flatMap(g => g.options) : o);

/** 칸에 보이는 글자: 안 고르면 이름, 하나면 그 값, 여러 개면 「이름 n」 */
function caption(f: FilterField) {
  if (f.single || f.value.length === 1) return flat(f.options).find(([v]) => v === f.value[0])?.[1] ?? f.label;
  return f.value.length ? `${f.label} ${f.value.length}` : f.label;
}

export function FilterBar({ open, onOpen, fields, active, summary, onReset }: {
  open: boolean; onOpen: (open: boolean) => void; fields: FilterField[]; active: number; summary: string; onReset: () => void;
}) {
  const [menu, setMenu] = useState<{ key: string; top: number; left: number } | null>(null);
  const pop = useRef<HTMLDivElement>(null);
  const current = menu && fields.find(f => f.key === menu.key);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
      if (menu) setMenu(null); else onOpen(false);
    };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Element;
      if (menu && !pop.current?.contains(t) && !t.closest?.(`[data-filter="${menu.key}"]`)) setMenu(null);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onDown); };
  }, [open, menu, onOpen]);

  const toggleMenu = (key: string, el: HTMLElement) => {
    if (menu?.key === key) return setMenu(null);
    const r = el.getBoundingClientRect();
    setMenu({ key, top: r.bottom + 6, left: Math.min(r.left, window.innerWidth - 236) });
  };
  const choose = (f: FilterField, v: string, on: boolean) => {
    if (f.single) { f.onChange([v]); setMenu(null); return; }
    f.onChange(on ? [...f.value, v] : f.value.filter(x => x !== v));
  };
  const optionRow = (f: FilterField, [v, label]: Option) => {
    const on = f.value.includes(v), swatch = f.key === 'color' ? (COLOR_SWATCH as Record<string, string>)[v] : undefined;
    return (
      <label key={v} className="filter-option">
        <input type={f.single ? 'radio' : 'checkbox'} name={'filter-' + f.key} checked={on} onChange={e => choose(f, v, e.target.checked)} />
        {swatch && <span className="filter-swatch" style={{ background: swatch }} aria-hidden="true" />}
        <span>{label}</span>
      </label>
    );
  };

  return <>
    {open && (
      <div className="filter-bar" id="filter-bar" role="group" aria-label="필터">
        {fields.map(f => (
          <button key={f.key} type="button" className="filter-field" data-filter={f.key} data-active={!f.single && f.value.length > 0}
            aria-haspopup="true" aria-expanded={menu?.key === f.key} aria-label={`${f.label}: ${f.single || f.value.length ? caption(f) : '전체'}`}
            onClick={e => toggleMenu(f.key, e.currentTarget)}>
            <span>{caption(f)}</span>
            <svg viewBox="0 0 10 6" width="9" height="6" aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.2" /></svg>
          </button>
        ))}
        <span className="filter-summary" aria-live="polite">{summary}</span>
        <button type="button" className="text-button filter-reset" disabled={!active} onClick={onReset}>초기화</button>
      </div>
    )}
    {open && current && createPortal(
      <div ref={pop} className="filter-pop" role="group" aria-label={current.label} style={{ '--top': menu!.top + 'px', '--left': menu!.left + 'px' } as CSSProperties}>
        {isGroups(current.options)
          ? current.options.map(g => <fieldset key={g.label}><legend>{g.label}</legend>{g.options.map(o => optionRow(current, o))}</fieldset>)
          : current.options.map(o => optionRow(current, o))}
        {!current.single && current.value.length > 0 && <button type="button" className="text-button filter-pop-clear" onClick={() => current.onChange([])}>선택 해제</button>}
      </div>, document.body)}
    <button type="button" className="tool-icon" aria-label={open ? '필터 닫기' : '필터'} title="필터" aria-expanded={open} aria-controls="filter-bar"
      onClick={() => { setMenu(null); onOpen(!open); }}>
      {open
        ? <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" strokeWidth="1.3" /></svg>
        : <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8" stroke="currentColor" strokeWidth="1.3" fill="none" /><circle cx="16" cy="7" r="2" fill="none" stroke="currentColor" strokeWidth="1.3" /><circle cx="10" cy="17" r="2" fill="none" stroke="currentColor" strokeWidth="1.3" /></svg>}
      {!open && active > 0 && <span className="filter-count">{active}</span>}
    </button>
  </>;
}

/** 진열 필터 칸: 소분류(가진 옷에 있는 것만, 중분류별) · 계절 · 용도 · 분위기 · 색상 */
/** sort: 진열 순서 (shelf = 지금 진열 그대로, 그 밖은 item-sort의 기준) */
export function boutiqueFields(items: Item[], value: BoutiqueFilter, onChange: (f: BoutiqueFilter) => void, sort: string, onSort: (s: string) => void) {
  const prepared = items.filter(it => it.prepared);
  const set = (k: keyof BoutiqueFilter) => (v: string[]) => onChange({ ...value, [k]: v });
  const groups: Group[] = [...new Map(CATS.map(([seg]) => [categoryGroup(seg).key, categoryGroup(seg).label])).entries()]
    .map(([key, label]) => ({ label, options: [...new Set(prepared.filter(it => categoryGroup(it.seg).key === key).map(itemSubtype).filter(Boolean))].map((s): Option => [s, s]) }))
    .filter(g => g.options.length);
  const list = (values: readonly string[]): Option[] => values.map(v => [v, v]);
  const fields: FilterField[] = [
    { key: 'subtype', label: '소분류', value: value.subtype, options: groups, onChange: set('subtype') },
    { key: 'season', label: '계절', value: value.season, options: list(SEASONS), onChange: set('season') },
    { key: 'tpo', label: '용도', value: value.tpo, options: list(TPOS), onChange: set('tpo') },
    { key: 'mood', label: '분위기', value: value.mood, options: list(MOODS), onChange: set('mood') },
    { key: 'color', label: '색상', value: value.color, options: list(COLORS.filter(c => prepared.some(it => colorOf(it) === c))), onChange: set('color') },
    { key: 'sort', label: '정렬', value: [sort], options: [['shelf', '진열 순서'], ...SORTS], single: true, onChange: v => onSort(v[0] || 'shelf') },
  ];
  return {
    fields, active: activeCount(value),
    summary: `${prepared.filter(it => matchesFilter(it, value)).length}점`,
    reset: () => onChange(EMPTY_FILTER),
  };
}
