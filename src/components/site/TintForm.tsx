'use client';
// 코디 추천의 색 조합 서식: 위에 중심 색 탭(색 동그라미), 아래 그 색의 조합을 세 줄로 나눠 네 개씩. 색 이름은 적지 않고 읽어 주기와 마우스를 올릴 때만 둔다.
import { useState } from 'react';
import { COLOR_SWATCH } from '@/lib/attr-options';
import { PALETTE_GROUPS, PALETTE_ROWS, paletteOf, PALETTES, type PaletteGroup } from '@/lib/palettes';

/** 색을 이어 붙인 견본 */
export const Tints = ({ colors }: { colors: readonly string[] }) => (
  <span className="tints" aria-hidden="true">{colors.map(c => <i key={c} style={{ background: (COLOR_SWATCH as Record<string, string>)[c] }} />)}</span>
);

/** onDone에 고른 key를 넘긴다. 알아서 골라 달라고 하면 비운다 */
export function TintForm({ init, onDone }: { init?: string; onDone: (key?: string) => void }) {
  const [tab, setTab] = useState<PaletteGroup>(paletteOf(init)?.group ?? PALETTE_GROUPS[0]);
  const [sel, setSel] = useState(init);
  return (
    <div className="base-form tint-form">
      <div className="tint-tabs" role="tablist" aria-label="중심 색">
        {PALETTE_GROUPS.map(k => <button key={k} type="button" role="tab" aria-selected={tab === k} aria-label={k} title={k} onClick={() => setTab(k)}><i style={{ background: COLOR_SWATCH[k === '데님' ? '중청' : k] }} /></button>)}
      </div>
      <div className="tint-grid" role="radiogroup" aria-label={`${tab} 색 조합`}>
        {PALETTE_ROWS.map(row => (
          <div key={row} className="tint-row" role="group" aria-label={row}>
            <small aria-hidden="true">{row}</small>
            {PALETTES.filter(p => p.group === tab && p.row === row).map(p => (
              <button key={p.key} type="button" role="radio" aria-checked={sel === p.key} aria-label={p.key} title={p.key} onClick={() => setSel(p.key)}><Tints colors={p.colors} /></button>
            ))}
          </div>
        ))}
      </div>
      <span className="base-done">
        <button type="button" className="strong" disabled={!sel} onClick={() => onDone(sel)}>이 색으로 할게요</button>
        <button type="button" onClick={() => onDone()}>알아서 골라 주세요</button>
      </span>
    </div>
  );
}
