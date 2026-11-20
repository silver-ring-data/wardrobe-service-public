'use client';
// 툴바 정렬. 아이콘을 누르면 아래로 기준(진열 순서·구매일·등록일·분류·색상·이름)과 방향(오름·내림)을 고르는 메뉴가 열린다.
// 진열 보기와 목록 보기가 같은 정렬을 쓴다. 기본(진열 순서)이 아니면 아이콘에 점을 찍는다.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { DEFAULT_SORT, SORT_KEYS, type Sort } from '@/lib/item-sort';

export function SortMenu({ value, onChange }: { value: Sort; onChange: (s: Sort) => void }) {
  const [at, setAt] = useState<{ top: number; left: number } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const current = SORT_KEYS.find(k => k.key === value.key) ?? SORT_KEYS[0];
  const sorted = value.key !== DEFAULT_SORT.key || value.dir !== DEFAULT_SORT.dir;
  useEffect(() => {
    if (!at) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setAt(null); button.current?.focus(); } };
    const onDown = (e: PointerEvent) => { const t = e.target as Node; if (!pop.current?.contains(t) && !button.current?.contains(t)) setAt(null); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onDown); };
  }, [at]);
  const toggle = () => {
    if (at) return setAt(null);
    const r = button.current!.getBoundingClientRect();
    // 메뉴 오른쪽 끝을 아이콘 오른쪽 끝에 맞춘다 (메뉴 폭 220px)
    setAt({ top: r.bottom + 6, left: Math.max(8, r.right - 220) });
  };
  return <>
    <button ref={button} type="button" className="tool-icon" aria-haspopup="true" aria-expanded={!!at} title="정렬"
      aria-label={`정렬: ${current.label} · ${value.dir === 'asc' ? current.asc : current.desc}`} onClick={toggle}>
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M8 5v14M5 16l3 3 3-3M16 19V5M13 8l3-3 3 3" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" /></svg>
      {sorted && <span className="sort-dot" aria-hidden="true" />}
    </button>
    {at && createPortal(
      <div ref={pop} className="filter-pop sort-pop" role="group" aria-label="정렬" style={{ '--top': at.top + 'px', '--left': at.left + 'px' } as CSSProperties}>
        <fieldset>
          <legend>기준</legend>
          {SORT_KEYS.map(k => (
            <label key={k.key} className="filter-option">
              {/* 기준을 바꾸면 그 기준의 자연스러운 방향(날짜는 최근 것부터)으로 먼저 잡는다 */}
              <input type="radio" name="sort-key" checked={value.key === k.key} onChange={() => onChange({ key: k.key, dir: k.dir })} />
              <span>{k.label}</span>
            </label>
          ))}
        </fieldset>
        <fieldset>
          <legend>순서</legend>
          <div className="sort-dirs">
            {(['asc', 'desc'] as const).map(d => (
              <button key={d} type="button" aria-pressed={value.dir === d} onClick={() => onChange({ key: value.key, dir: d })}>
                {d === 'asc' ? '↑ ' : '↓ '}{d === 'asc' ? current.asc : current.desc}
              </button>
            ))}
          </div>
        </fieldset>
      </div>, document.body)}
  </>;
}
