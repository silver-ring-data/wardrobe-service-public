'use client';
// Hold: 살까 말까 고민하는 옷 (이슈 #136, src/lib/holding.ts). 층 버튼 끝의 「Hold」를 누르면 진열 자리에 보인다.
// 종류가 섞이지 않도록 의류 · 슈즈·백 · 소품·주얼리 세 줄로 나누고, 빈 줄은 그리지 않는다.
// 누르면 Styling room에 담겨 착샷 · 코디 추천을 맡길 수 있다. 「샀어요」는 옷장 진열로, 「안 살래요」는 Hold에서 뺀다.
// 이슈 #160: 옷마다 진행(고민 중 · 판매자 답 기다림 · 주문했어요)과 다시 맡긴 판정을 보이고, 주문한 옷은 「맞지 않았어요」로 끝낼 수 있다.
// 맨 아래에는 받아 보니 맞지 않았던 옷의 기록을 둔다.
import { HOLD_STAGES, holdOf, type HoldStage } from '@/lib/candidate';
import type { MisfitView } from '@/lib/misfit-options';
import { floorOf, type Item } from '@/lib/wardrobe';
import { FitPhoto } from './ProductImage';
import type { Api } from './types';

const ROWS = [
  { key: 'rail', label: '의류', floors: [2] },
  { key: 'shelf', label: '슈즈 · 백', floors: [3] },
  { key: 'tray', label: '소품 · 주얼리', floors: [4, 5] },
] as const;
/** 판정은 컨시어지와 같은 말과 기호로 보인다 (ConsultParts.tsx의 VERDICT · MARK) */
const VERDICT = { buy: ['○', '사셔도 좋아요'], think: ['△', '한 번 더 생각해요'], skip: ['✕', '이번엔 넘겨요'] } as const;

export type HoldHandlers = {
  onBuy: (it: Item) => void; onRelease: (it: Item) => void;
  onStage: (it: Item, stage: HoldStage) => void; onNote: (it: Item) => void; onMisfit: (it: Item) => void;
  onForget: (m: MisfitView) => void;
};

export function HoldShelf({ api, misfits, on }: { api: Api; misfits: MisfitView[]; on: HoldHandlers }) {
  const rows = ROWS.map(r => ({ ...r, items: api.held.filter(it => (r.floors as readonly number[]).includes(floorOf(it))) })).filter(r => r.items.length);
  return (
    <section className="hold-shelf" aria-label="Hold · 고민 중인 옷">
      <header className="hold-head">
        <span className="eyebrow">ON HOLD</span>
        <h2>고민 중인 옷</h2>
        <p>아직 사지 않은 옷을 잠시 맡아 두었어요. 눌러서 Styling room에 담으시면 착샷이나 코디 추천을 받아 보실 수 있어요.</p>
      </header>
      {rows.length === 0 && <p className="hold-empty">맡아 둔 옷이 없어요. 컨시어지 구매 상담 결과나 새 옷 맡기기의 상품컷에서 「Hold에 두기」를 누르시면 이곳에 보관해 드려요.</p>}
      {rows.map(r => (
        <div key={r.key} className="hold-row" data-row={r.key}>
          <h3>{r.label}</h3>
          <ul>
            {r.items.map(it => {
              const sel = api.isSelected(it.id);
              const info = holdOf(it);
              const v = info?.verdict && VERDICT[info.verdict.verdict];
              const ordered = info?.stage === 'ordered';
              return (
                <li key={it.id} data-selected={sel || undefined}>
                  <button type="button" className="hold-card" aria-pressed={sel} aria-label={`${it.name} ${sel ? 'Styling room에서 빼기' : 'Styling room에 담기'}`} onClick={() => api.toggleSelection(it.id)}>
                    <span className="hold-photo"><FitPhoto it={it} /></span>
                    <span className="hold-name">{it.name}</span>
                    {sel && <small className="hold-in">Styling room에 담김</small>}
                  </button>
                  {info && <div className="hold-status">
                    {api.readOnly
                      ? <span className="hold-stage">{HOLD_STAGES.find(([k]) => k === info.stage)?.[1]}</span>
                      : <select className="hold-stage" aria-label={it.name + ' 진행'} value={info.stage} onChange={e => on.onStage(it, e.target.value as HoldStage)}>
                        {HOLD_STAGES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                      </select>}
                    {info.judging ? <small className="hold-verdict">다시 판정하는 중</small>
                      : v && <small className="hold-verdict" title={info.verdict!.headline}><b data-v={info.verdict!.verdict}>{v[0]}</b> {v[1]}</small>}
                  </div>}
                  {!api.readOnly && <div className="hold-actions">
                    {info && <button type="button" className="text-button" onClick={() => on.onNote(it)}>{info.notes || info.refs.length ? '메모 · 다시 판정' : '메모 적기'}</button>}
                  </div>}
                  {!api.readOnly && <div className="hold-actions">
                    <button type="button" className="text-button" onClick={() => on.onBuy(it)}>샀어요</button>
                    {ordered
                      ? <button type="button" className="text-button danger" onClick={() => on.onMisfit(it)}>맞지 않았어요</button>
                      : <button type="button" className="text-button danger" onClick={() => on.onRelease(it)}>안 살래요</button>}
                  </div>}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {misfits.length > 0 && (
        <div className="hold-row misfit-row">
          <h3>맞지 않았던 옷</h3>
          <div>
            <p className="misfit-lead">다음 구매 상담에서 같은 점이 걱정되는 옷을 보면 짚어 드려요.</p>
            <ul className="misfit-list">
              {misfits.map(m => (
                <li key={m.id}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- 기록용 상품컷(/img 고정 주소) */}
                  <span className="misfit-photo">{m.src ? <img src={m.src} alt="" /> : null}</span>
                  <span className="misfit-text">
                    <b>{m.name}</b>
                    <small>{[m.reasons.join(' · '), m.returned ? '반품' : '가지고 있음'].filter(Boolean).join(' / ')}</small>
                    {m.note && <small className="misfit-note">{m.note}</small>}
                  </span>
                  {!api.readOnly && <button type="button" className="text-button danger" onClick={() => on.onForget(m)}>기록 지우기</button>}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}
