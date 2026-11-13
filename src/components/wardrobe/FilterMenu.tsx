'use client';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { EMPTY_FILTER, activeCount, matchesFilter, type BoutiqueFilter } from '@/lib/item-filter';
import { COLORS, COLOR_SWATCH } from '@/lib/attr-options';
import { CATS, MOODS, SEASONS, TPOS, categoryGroup, colorOf, itemSubtype, type Item } from '@/lib/wardrobe';

/** Boutique 진열 필터. 조건에 맞지 않는 옷은 진열에서 숨긴다 */
export function FilterMenu({ items, value, onChange, icon = false }: { items: Item[]; value: BoutiqueFilter; onChange: (f: BoutiqueFilter) => void; icon?: boolean }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  // 툴바 부모가 fixed 위치를 가두므로 창은 body에 붙여 버튼 아래에 띄운다
  const toggle = (button: HTMLElement) => {
    const r = button.getBoundingClientRect();
    setPos({ top: r.bottom + 8, left: r.left + r.width / 2 });
    setOpen(o => !o);
  };
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { const t = e.target as Node; if (!box.current?.contains(t) && !panel.current?.contains(t)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  // 소분류는 실제로 가진 옷에 있는 것만, 중분류별로 묶어 보여 준다
  const prepared = items.filter(it => it.prepared);
  const groups = [...new Map(CATS.map(([seg]) => [categoryGroup(seg).key, categoryGroup(seg).label])).entries()]
    .map(([key, label]) => ({ label, subs: [...new Set(prepared.filter(it => categoryGroup(it.seg).key === key).map(itemSubtype).filter(Boolean))] }))
    .filter(g => g.subs.length);
  const count = prepared.filter(it => matchesFilter(it, value)).length, n = activeCount(value);
  const set = (k: keyof BoutiqueFilter, v: string) => onChange({ ...value, [k]: v });
  const select = (k: keyof BoutiqueFilter, label: string, options: readonly string[]) => (
    <label className="field">{label}
      <select id={'filter-' + k} value={value[k]} onChange={e => set(k, e.target.value)}>
        <option value="">전체</option>{options.map(v => <option key={v}>{v}</option>)}
      </select>
    </label>
  );

  return (
    <div className="filter-menu" ref={box}>
      <button type="button" className={icon ? 'tool-icon' : 'button'} aria-label={icon ? '필터' : undefined} title={icon ? '필터' : undefined} aria-expanded={open} aria-controls="filter-panel" onClick={e => toggle(e.currentTarget)}>
        {icon ? <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8" stroke="currentColor" strokeWidth="1.3" fill="none" /><circle cx="16" cy="7" r="2" fill="none" stroke="currentColor" strokeWidth="1.3" /><circle cx="10" cy="17" r="2" fill="none" stroke="currentColor" strokeWidth="1.3" /></svg> : '필터'}
        {n > 0 && <span className="filter-count">{n}</span>}
      </button>
      {open && createPortal(<div ref={panel} className="filter-panel" id="filter-panel" role="group" aria-label="진열 필터" style={pos ? { '--top': pos.top + 'px', '--left': pos.left + 'px' } as CSSProperties : undefined}>
        <label className="field">소분류
          <select id="filter-subtype" value={value.subtype} onChange={e => set('subtype', e.target.value)}>
            <option value="">전체</option>
            {groups.map(g => <optgroup key={g.label} label={g.label}>{g.subs.map(s => <option key={s}>{s}</option>)}</optgroup>)}
          </select>
        </label>
        {select('season', '계절', SEASONS)}
        {select('tpo', '용도', TPOS)}
        {select('mood', '분위기', MOODS)}
        <fieldset className="color-palette">
          <legend>색상 <b>{value.color || '전체'}</b></legend>
          <div className="swatches">
            <label className="swatch-none" title="전체"><input type="radio" name="filter-color" checked={!value.color} onChange={() => set('color', '')} /><span aria-hidden="true" /><i className="sr-only">전체</i></label>
            {COLORS.filter(c => prepared.some(it => colorOf(it) === c)).map(c => (
              <label key={c} title={c}><input type="radio" name="filter-color" id={'filter-color-' + c} checked={value.color === c} onChange={() => set('color', c)} /><span style={{ background: COLOR_SWATCH[c] }} aria-hidden="true" /><i className="sr-only">{c}</i></label>
            ))}
          </div>
        </fieldset>
        <div className="filter-foot">
          <span aria-live="polite">조건에 맞는 옷 {count}점</span>
          <button type="button" className="text-button" disabled={!n} onClick={() => onChange(EMPTY_FILTER)}>초기화</button>
        </div>
      </div>, document.body)}
    </div>
  );
}
