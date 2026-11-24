'use client';
// Hold: 살까 말까 고민하는 옷 (이슈 #136, src/lib/holding.ts). 층 버튼 끝의 「Hold」를 누르면 진열 자리에 보인다.
// 종류가 섞이지 않도록 의류 · 슈즈·백 · 소품·주얼리 세 줄로 나누고, 빈 줄은 그리지 않는다.
// 누르면 Styling room에 담겨 착샷 · 코디 추천을 맡길 수 있다. 「샀어요」는 옷장 진열로, 「안 살래요」는 Hold에서 뺀다.
import { floorOf, type Item } from '@/lib/wardrobe';
import { FitPhoto } from './ProductImage';
import type { Api } from './types';

const ROWS = [
  { key: 'rail', label: '의류', floors: [2] },
  { key: 'shelf', label: '슈즈 · 백', floors: [3] },
  { key: 'tray', label: '소품 · 주얼리', floors: [4, 5] },
] as const;

export function HoldShelf({ api, onBuy, onRelease }: { api: Api; onBuy: (it: Item) => void; onRelease: (it: Item) => void }) {
  const rows = ROWS.map(r => ({ ...r, items: api.held.filter(it => (r.floors as readonly number[]).includes(floorOf(it))) })).filter(r => r.items.length);
  return (
    <section className="hold-shelf" aria-label="Hold · 고민 중인 옷">
      <header className="hold-head">
        <span className="eyebrow">ON HOLD</span>
        <h2>고민 중인 옷</h2>
        <p>아직 사지 않은 옷을 잠시 맡아 두었어요. 눌러서 Styling room에 담으시면 착샷이나 코디 추천을 받아 보실 수 있어요.</p>
      </header>
      {rows.length === 0 && <p className="hold-empty">맡아 둔 옷이 없어요. 컨시어지 구매 상담 결과에서 「Hold에 두기」를 누르시면 이곳에 보관해 드려요.</p>}
      {rows.map(r => (
        <div key={r.key} className="hold-row" data-row={r.key}>
          <h3>{r.label}</h3>
          <ul>
            {r.items.map(it => {
              const sel = api.isSelected(it.id);
              return (
                <li key={it.id} data-selected={sel || undefined}>
                  <button type="button" className="hold-card" aria-pressed={sel} aria-label={`${it.name} ${sel ? 'Styling room에서 빼기' : 'Styling room에 담기'}`} onClick={() => api.toggleSelection(it.id)}>
                    <span className="hold-photo"><FitPhoto it={it} /></span>
                    <span className="hold-name">{it.name}</span>
                    {sel && <small className="hold-in">Styling room에 담김</small>}
                  </button>
                  {!api.readOnly && <div className="hold-actions">
                    <button type="button" className="text-button" onClick={() => onBuy(it)}>샀어요</button>
                    <button type="button" className="text-button danger" onClick={() => onRelease(it)}>안 살래요</button>
                  </div>}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </section>
  );
}
