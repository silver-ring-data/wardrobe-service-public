'use client';
// 코디 추천의 색 조합 서식: 위에 테마 탭, 아래 그 테마의 견본 열다섯 개. 색 이름은 적지 않고 읽어 주기와 마우스를 올릴 때만 둔다.
import { useState } from 'react';
import { COLOR_SWATCH } from '@/lib/attr-options';
import { PALETTE_THEMES, paletteLabel, paletteOf, PALETTES, type PaletteTheme } from '@/lib/palettes';

/** 색을 이어 붙인 견본 */
export const Tints = ({ colors }: { colors: readonly string[] }) => (
  <span className="tints" aria-hidden="true">{colors.map(c => <i key={c} style={{ background: (COLOR_SWATCH as Record<string, string>)[c] }} />)}</span>
);

/** onDone에 고른 key를 넘긴다. 알아서 골라 달라고 하면 비운다 */
export function TintForm({ init, onDone }: { init?: string; onDone: (key?: string) => void }) {
  const [tab, setTab] = useState<PaletteTheme>(paletteOf(init)?.theme ?? 'season');
  const [sel, setSel] = useState(init);
  return (
    <div className="base-form tint-form">
      <div className="attr-tabs" role="tablist" aria-label="색 조합 테마">
        {(Object.keys(PALETTE_THEMES) as PaletteTheme[]).map(k => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{PALETTE_THEMES[k]}</button>)}
      </div>
      <div className="tint-grid" role="radiogroup" aria-label={`${PALETTE_THEMES[tab]} 색 조합`}>
        {PALETTES.filter(p => p.theme === tab).map(p => (
          <button key={p.key} type="button" role="radio" aria-checked={sel === p.key} aria-label={paletteLabel(p.key)} title={p.colors.join(' · ')} onClick={() => setSel(p.key)}><Tints colors={p.colors} /></button>
        ))}
      </div>
      <span className="base-done">
        <button type="button" className="strong" disabled={!sel} onClick={() => onDone(sel)}>이 색으로 할게요</button>
        <button type="button" onClick={() => onDone()}>알아서 골라 주세요</button>
      </span>
    </div>
  );
}
