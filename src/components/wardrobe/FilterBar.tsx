'use client';
// 툴바 필터. 아이콘을 누르면 아이콘 왼쪽으로 필터 칸이 한 줄로 펼쳐진다 (진열·목록 공통).
import { useEffect } from 'react';
import { EMPTY_FILTER, activeCount, matchesFilter, type BoutiqueFilter } from '@/lib/item-filter';
import { COLORS } from '@/lib/attr-options';
import { CATS, MOODS, SEASONS, TPOS, categoryGroup, colorOf, itemSubtype, type Item } from '@/lib/wardrobe';

type Option = [value: string, label: string];
type Group = { label: string; options: Option[] };
/** 필터 칸 하나. all: 고르지 않은 상태 값 (없으면 '전체'가 없는 칸) */
export type FilterField = { key: string; label: string; value: string; options: Option[] | Group[]; all?: string; onChange: (v: string) => void };

const isGroups = (o: Option[] | Group[]): o is Group[] => !!o.length && !Array.isArray(o[0]);

export function FilterBar({ open, onOpen, fields, active, summary, onReset }: {
  open: boolean; onOpen: (open: boolean) => void; fields: FilterField[]; active: number; summary: string; onReset: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) onOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  return <>
    {open && (
      <div className="filter-bar" id="filter-bar" role="group" aria-label="필터">
        {fields.map(f => {
          const on = f.all !== undefined && f.value !== f.all;
          return (
            <select key={f.key} className="filter-field" data-filter={f.key} data-active={on} aria-label={f.label} value={f.value} onChange={e => f.onChange(e.target.value)}>
              {f.all !== undefined && <option value={f.all}>{f.label}</option>}
              {isGroups(f.options)
                ? f.options.map(g => <optgroup key={g.label} label={g.label}>{g.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</optgroup>)
                : f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          );
        })}
        <span className="filter-summary" aria-live="polite">{summary}</span>
        <button type="button" className="text-button filter-reset" disabled={!active} onClick={onReset}>초기화</button>
      </div>
    )}
    <button type="button" className="tool-icon" aria-label={open ? '필터 닫기' : '필터'} title="필터" aria-expanded={open} aria-controls="filter-bar" onClick={() => onOpen(!open)}>
      {open
        ? <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" strokeWidth="1.3" /></svg>
        : <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8" stroke="currentColor" strokeWidth="1.3" fill="none" /><circle cx="16" cy="7" r="2" fill="none" stroke="currentColor" strokeWidth="1.3" /><circle cx="10" cy="17" r="2" fill="none" stroke="currentColor" strokeWidth="1.3" /></svg>}
      {!open && active > 0 && <span className="filter-count">{active}</span>}
    </button>
  </>;
}

/** 진열 필터 칸: 소분류(가진 옷에 있는 것만, 중분류별) · 계절 · 용도 · 분위기 · 색상 */
export function boutiqueFields(items: Item[], value: BoutiqueFilter, onChange: (f: BoutiqueFilter) => void) {
  const prepared = items.filter(it => it.prepared);
  const set = (k: keyof BoutiqueFilter) => (v: string) => onChange({ ...value, [k]: v });
  const groups: Group[] = [...new Map(CATS.map(([seg]) => [categoryGroup(seg).key, categoryGroup(seg).label])).entries()]
    .map(([key, label]) => ({ label, options: [...new Set(prepared.filter(it => categoryGroup(it.seg).key === key).map(itemSubtype).filter(Boolean))].map((s): Option => [s, s]) }))
    .filter(g => g.options.length);
  const list = (values: readonly string[]): Option[] => values.map(v => [v, v]);
  const fields: FilterField[] = [
    { key: 'subtype', label: '소분류', value: value.subtype, all: '', options: groups, onChange: set('subtype') },
    { key: 'season', label: '계절', value: value.season, all: '', options: list(SEASONS), onChange: set('season') },
    { key: 'tpo', label: '용도', value: value.tpo, all: '', options: list(TPOS), onChange: set('tpo') },
    { key: 'mood', label: '분위기', value: value.mood, all: '', options: list(MOODS), onChange: set('mood') },
    { key: 'color', label: '색상', value: value.color, all: '', options: list(COLORS.filter(c => prepared.some(it => colorOf(it) === c))), onChange: set('color') },
  ];
  return {
    fields, active: activeCount(value),
    summary: `${prepared.filter(it => matchesFilter(it, value)).length}점`,
    reset: () => onChange(EMPTY_FILTER),
  };
}
