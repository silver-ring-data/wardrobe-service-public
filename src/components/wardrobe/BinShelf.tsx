'use client';
// 수거함: 옷장에 걸어 둔 채 지금 입지 않는 옷 (이슈 #180, src/lib/misfits.ts). 서랍 위 「수거함」을 누르면 진열 자리에 보인다.
// 위 칸은 수거된 옷(다시 입기 · 폐기), 아래 칸은 지난 기록(폐기 · 반품). 받아 보니 맞지 않아 가지고 있기로 한 옷도 수거함에 들어온다.
// 옷장의 보기 방식을 따른다: 바둑판이면 사진이 큰 카드, 표면 한 벌이 한 줄이고 속성이 칸이다. 수거 이유 다섯 가지는 각각 칸을 두고 해당하는 곳에 표시한다.
import { BIN_REASONS, binOf, stateOf, type MisfitView } from '@/lib/misfit-options';
import { cat } from '@/lib/wardrobe';
import type { Api } from './types';

export type BinHandlers = { onWear: (m: MisfitView) => void; onDiscard: (m: MisfitView) => void; onForget: (m: MisfitView) => void };

const STATE_LABEL = { bin: '수거', discarded: '폐기', returned: '반품' } as const;
const day = (iso?: string) => (iso ? iso.slice(0, 10).replaceAll('-', '.') : '');
/** 수거한 날 · 폐기한 날 (반품은 기록한 날) */
const dateOf = (m: MisfitView) => day(m.discarded_at ?? m.at);
const kindOf = (m: MisfitView) => [cat(m.seg)?.[1], m.subtype].filter(Boolean).join(' · ');

export function BinShelf({ api, misfits, on }: { api: Api; misfits: MisfitView[]; on: BinHandlers }) {
  const taken = misfits.filter(m => stateOf(m) === 'bin' && m.clothes_id != null);
  const past = misfits.filter(m => stateOf(m) !== 'bin');
  const table = api.listView === 'table';
  const actions = (m: MisfitView) => !api.readOnly && (stateOf(m) === 'bin'
    ? <span className="bin-actions">
      <button type="button" className="text-button" onClick={() => on.onWear(m)}>다시 입기</button>
      <button type="button" className="text-button danger" onClick={() => on.onDiscard(m)}>폐기</button>
    </span>
    : <span className="bin-actions"><button type="button" className="text-button danger" onClick={() => on.onForget(m)}>기록 지우기</button></span>);
  const reasons = (m: MisfitView) => <span className="bin-reasons">{binOf(m).map(r => <b key={r}>{r}</b>)}</span>;
  const fit = (m: MisfitView) => (m.reasons.length ? m.reasons.join(' · ') : '');
  const photo = (m: MisfitView) => <span className="bin-photo">{m.src ? <img src={m.src} alt="" /> : null}</span>;

  const list = (rows: MisfitView[], title: string) => table
    ? <table className="bin-table">
      <caption className="sr-only">{title}</caption>
      <colgroup>
        <col className="c-photo" /><col className="c-name" /><col className="c-kind" />
        {BIN_REASONS.map(r => <col key={r} className="c-reason" />)}
        <col className="c-fit" /><col /><col className="c-date" /><col className="c-act" />
      </colgroup>
      <thead>
        <tr>
          <th scope="col" rowSpan={2}>사진</th><th scope="col" rowSpan={2}>이름</th><th scope="col" rowSpan={2}>분류</th>
          <th scope="colgroup" colSpan={BIN_REASONS.length} className="bin-group">수거 이유</th>
          <th scope="col" rowSpan={2}>맞지 않는 곳</th><th scope="col" rowSpan={2}>메모</th><th scope="col" rowSpan={2}>상태</th>
          <th scope="col" rowSpan={2}><span className="sr-only">할 일</span></th>
        </tr>
        <tr>{BIN_REASONS.map(r => <th key={r} scope="col" className="bin-check">{r}</th>)}</tr>
      </thead>
      <tbody>{rows.map(m => {
        const picked = binOf(m);
        return (
          <tr key={m.id}>
            <td>{photo(m)}</td><td className="bin-name">{m.name}</td><td>{kindOf(m)}</td>
            {BIN_REASONS.map(r => <td key={r} className="bin-check">{picked.includes(r) ? <span aria-label="해당">✓</span> : null}</td>)}
            <td>{fit(m)}</td><td className="bin-note">{m.note}</td>
            <td className="bin-date">{STATE_LABEL[stateOf(m)]} {dateOf(m)}</td><td>{actions(m)}</td>
          </tr>
        );
      })}</tbody>
    </table>
    : <ul className="bin-cards">{rows.map(m => (
      <li key={m.id}>
        {photo(m)}
        <span className="bin-name" title={m.name}>{m.name}</span>
        {reasons(m)}
        {fit(m) && <small>맞지 않는 곳 {fit(m)}</small>}
        {m.note && <small className="bin-note">{m.note}</small>}
        <small className="bin-date">{STATE_LABEL[stateOf(m)]} {dateOf(m)}</small>
        {actions(m)}
      </li>
    ))}</ul>;

  return (
    <section className="hold-shelf" aria-label="수거함">
      <header className="hold-head">
        <span className="eyebrow">RESTING</span>
        <h2>수거함</h2>
        <p>지금은 입지 않는 옷을 이유와 함께 맡아 두었어요. 옷장에는 그대로 걸려 있고, 다시 입게 되면 「다시 입기」, 정리하시면 「폐기」를 눌러 주세요.</p>
      </header>
      {taken.length === 0 && <p className="hold-empty">수거함이 비어 있어요. 옷 상세의 ⋯ 메뉴에서 「수거함에 넣기」를 누르시면 이곳에 맡아 드려요.</p>}
      {taken.length > 0 && <div className="hold-row bin-row">
        <h3>수거된 옷 <small>{taken.length}벌</small></h3>
        {list(taken, '수거된 옷')}
      </div>}
      {past.length > 0 && <div className="hold-row bin-row">
        <h3>지난 기록 <small>{past.length}건</small></h3>
        <div>
          <p className="bin-lead">폐기 · 반품한 옷의 이유예요. 옷장 기록의 안 입게 된 이유에 모아 보여 드려요.</p>
          {list(past, '지난 기록')}
        </div>
      </div>}
    </section>
  );
}
