'use client';
// 수거함: 옷장에 걸어 둔 채 쉬고 있는 옷 (이슈 #180, src/lib/misfits.ts). 서랍 위 「수거함」을 누르면 진열 자리에 보인다.
// 위 줄은 수거함에 있는 옷(다시 입기 · 폐기), 아래 줄은 지난 기록(폐기 · 반품). 받아 보니 맞지 않아 가지고 있기로 한 옷도 수거함에 들어온다.
import { binOf, stateOf, type MisfitView } from '@/lib/misfit-options';
import type { Api } from './types';

export type BinHandlers = { onWear: (m: MisfitView) => void; onDiscard: (m: MisfitView) => void; onForget: (m: MisfitView) => void };

const STATE_LABEL = { discarded: '폐기', returned: '반품' } as const;
const day = (iso?: string) => (iso ? iso.slice(0, 10).replaceAll('-', '.') : '');

export function BinShelf({ api, misfits, on }: { api: Api; misfits: MisfitView[]; on: BinHandlers }) {
  const resting = misfits.filter(m => stateOf(m) === 'bin' && m.clothes_id != null);
  const past = misfits.filter(m => stateOf(m) !== 'bin');
  const row = (m: MisfitView, past: boolean) => (
    <li key={m.id}>
      <span className="misfit-photo">{m.src ? <img src={m.src} alt="" /> : null}</span>
      <span className="misfit-text">
        <b>{m.name}</b>
        <small>{[binOf(m).join(' · '), m.reasons.length ? `맞지 않는 곳 ${m.reasons.join(' · ')}` : '', past ? `${STATE_LABEL[stateOf(m) as 'discarded' | 'returned']} ${day(m.discarded_at ?? m.at)}` : `${day(m.at)}부터`].filter(Boolean).join(' / ')}</small>
        {m.note && <small className="misfit-note">{m.note}</small>}
      </span>
      {!api.readOnly && <span className="bin-actions">
        {past
          ? <button type="button" className="text-button danger" onClick={() => on.onForget(m)}>기록 지우기</button>
          : <>
            <button type="button" className="text-button" onClick={() => on.onWear(m)}>다시 입기</button>
            <button type="button" className="text-button danger" onClick={() => on.onDiscard(m)}>폐기</button>
          </>}
      </span>}
    </li>
  );
  return (
    <section className="hold-shelf" aria-label="수거함">
      <header className="hold-head">
        <span className="eyebrow">RESTING</span>
        <h2>수거함</h2>
        <p>지금은 입지 않는 옷을 이유와 함께 맡아 두었어요. 옷장에는 그대로 걸려 있고, 다시 입게 되면 「다시 입기」, 정리하시면 「폐기」를 눌러 주세요.</p>
      </header>
      {resting.length === 0 && <p className="hold-empty">수거함이 비어 있어요. 옷 상세에서 「수거함에 넣기」를 누르시면 이곳에 맡아 드려요.</p>}
      {resting.length > 0 && <div className="hold-row misfit-row">
        <h3>쉬고 있는 옷</h3>
        <ul className="misfit-list">{resting.map(m => row(m, false))}</ul>
      </div>}
      {past.length > 0 && <div className="hold-row misfit-row">
        <h3>지난 기록</h3>
        <div>
          <p className="misfit-lead">폐기 · 반품한 옷의 이유예요. 옷장 기록의 안 입게 된 이유에 모아 보여 드려요.</p>
          <ul className="misfit-list">{past.map(m => row(m, true))}</ul>
        </div>
      </div>}
    </section>
  );
}
