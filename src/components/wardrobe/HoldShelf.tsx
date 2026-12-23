'use client';
// 찜한 옷: 살까 말까 고민하는 옷 (이슈 #136, src/lib/holding.ts). 층 버튼 끝의 「찜」을 누르면 진열 자리에 보인다.
// 수거함(BinShelf.tsx)과 같은 표다: 한 벌이 한 줄이고 속성이 칸이다(사진 · 이름 · 분류 · 진행 · 판정 · 메모 · 할 일).
// 종류가 섞이지 않도록 의류 · 슈즈·백 · 소품·주얼리 묶음으로 나누고, 빈 묶음은 그리지 않는다.
// 「담기」로 Styling room에 담아 착용컷 · 코디 추천을 맡길 수 있다. 「샀어요」는 옷장 진열로, 「안 살래요」는 찜한 옷에서 뺀다.
// 이슈 #160: 옷마다 진행(고민 중 · 판매자 답 기다림 · 주문했어요)과 다시 맡긴 판정을 보이고, 주문한 옷은 「맞지 않았어요」로 끝낼 수 있다.
// 맞지 않았던 옷의 기록은 수거함(BinShelf.tsx)에 둔다.
import { HOLD_STAGES, holdOf, type HoldStage } from '@/lib/candidate';
import { cat, floorOf, type Item } from '@/lib/wardrobe';
import { FitPhoto } from './ProductImage';
import type { Api } from './types';

const ROWS = [
  { key: 'rail', label: '의류', floors: [2] },
  { key: 'shelf', label: '슈즈 · 백', floors: [3] },
  { key: 'tray', label: '소품 · 주얼리', floors: [4, 5] },
] as const;
/** 판정은 컨시어지와 같은 말과 기호로 보인다 (ConsultParts.tsx의 VERDICT · MARK) */
export const VERDICT = { buy: ['○', '사셔도 좋아요'], think: ['△', '한 번 더 생각해요'], skip: ['✕', '이번엔 넘겨요'] } as const;

export type HoldHandlers = {
  onBuy: (it: Item) => void; onRelease: (it: Item) => void;
  onStage: (it: Item, stage: HoldStage) => void; onNote: (it: Item) => void; onMisfit: (it: Item) => void;
};

/** 「아우터 · 코트」 */
export const kindOf = (it: Item) => [cat(it.seg)?.[1], it.attrs?.subtype].filter(Boolean).join(' · ');

export function HoldShelf({ api, on }: { api: Api; on: HoldHandlers }) {
  const rows = ROWS.map(r => ({ ...r, items: api.held.filter(it => (r.floors as readonly number[]).includes(floorOf(it))) })).filter(r => r.items.length);
  const table = (items: Item[], title: string) => (
    <table className="shelf-table hold-table">
      <caption className="sr-only">{title}</caption>
      <colgroup>
        <col className="c-photo" /><col className="c-name" /><col className="c-kind" /><col className="c-stage" /><col className="c-verdict" /><col /><col className="c-act" />
      </colgroup>
      <thead><tr>
        <th scope="col">사진</th><th scope="col">이름</th><th scope="col">분류</th><th scope="col">진행</th><th scope="col">구매 의견</th><th scope="col">메모</th>
        <th scope="col"><span className="sr-only">할 일</span></th>
      </tr></thead>
      <tbody>{items.map(it => {
        const sel = api.isSelected(it.id);
        const info = holdOf(it);
        const v = info?.verdict && VERDICT[info.verdict.verdict];
        const ordered = info?.stage === 'ordered';
        return (
          <tr key={it.id} data-selected={sel || undefined}>
            <td><span className="shelf-photo"><FitPhoto it={it} /></span></td>
            <td className="shelf-name">{it.name}{sel && <small className="hold-in">Styling room에 담김</small>}</td>
            <td>{kindOf(it)}</td>
            <td>{info && (api.readOnly
              ? <span className="hold-stage">{HOLD_STAGES.find(([k]) => k === info.stage)?.[1]}</span>
              : <select className="hold-stage" aria-label={it.name + ' 진행'} value={info.stage} onChange={e => on.onStage(it, e.target.value as HoldStage)}>
                {HOLD_STAGES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>)}</td>
            <td className="hold-verdict">{info?.judging ? '다시 보는 중'
              : v && <span title={info!.verdict!.headline}><b data-v={info!.verdict!.verdict}>{v[0]}</b> {v[1]}</span>}</td>
            <td className="shelf-note">
              {info?.notes && <span className="hold-notes">{info.notes}</span>}
              {info && !api.readOnly && <button type="button" className="text-button" onClick={() => on.onNote(it)}>{info.notes || info.refs.length ? '메모 · 다시 상담' : '메모 적기'}</button>}
            </td>
            <td>{!api.readOnly && <span className="shelf-actions">
              <button type="button" className="text-button" aria-pressed={sel} aria-label={`${it.name} ${sel ? 'Styling room에서 빼기' : 'Styling room에 담기'}`} onClick={() => api.toggleSelection(it.id)}>{sel ? '빼기' : '담기'}</button>
              <button type="button" className="text-button" onClick={() => on.onBuy(it)}>샀어요</button>
              {ordered
                ? <button type="button" className="text-button danger" onClick={() => on.onMisfit(it)}>맞지 않았어요</button>
                : <button type="button" className="text-button danger" onClick={() => on.onRelease(it)}>안 살래요</button>}
            </span>}</td>
          </tr>
        );
      })}</tbody>
    </table>
  );
  return (
    <section className="hold-shelf" aria-label="찜한 옷">
      <header className="hold-head">
        <span className="eyebrow">WISHLIST</span>
        <h2>찜한 옷</h2>
        <p>아직 사지 않은 옷을 잠시 맡아 두었어요. 「담기」로 Styling room에 담으시면 착용컷이나 코디 추천을 받아 보실 수 있어요.</p>
      </header>
      {rows.length === 0 && <p className="hold-empty">맡아 둔 옷이 없어요. 컨시어지 구매 상담 결과의 「찜한 옷으로 등록」이나 새 옷 상품컷의 「찜하기」를 누르시면 이곳에 보관해 드려요.</p>}
      {rows.map(r => (
        <div key={r.key} className="hold-row" data-row={r.key}>
          <h3>{r.label} <small>{r.items.length}벌</small></h3>
          {table(r.items, r.label)}
        </div>
      ))}
    </section>
  );
}
