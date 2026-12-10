'use client';
// 컨시어지 고객 카드 (docs/screens/concierge.md의 「고객 카드 펼침」, 이슈 #149).
// 무대 왼쪽 벽의 카드꽂이를 누르면 대화 편지지 위에 덮인다. 칸은 「손님」(상담에서 쌓인 치수 · 취향과 스타일)과 「옷장」(계절마다 모자란 종류) 둘이다.
// 숫자는 서버가 옷 속성으로 계산해 넘기고(src/lib/insights.ts의 clientBook), AI를 부르지 않는다(docs/adr/0001).
import { useEffect, useState } from 'react';
import { KEYS, readLS } from '@/components/wardrobe/storage';
import { getSettings } from './settings';
import { StyleRadar } from './StyleRadar';
import { prefGroups, STYLE_GROUPS } from '@/lib/styles';
import type { ClientBook } from '@/lib/insights';

/** 고객 카드의 칸 (customer-card.ts의 CARD_KEYS와 같은 순서) */
const FIELDS = [['height', '키', 'cm'], ['weight', '몸무게', 'kg'], ['top_size', '상의', ''], ['waist', '허리', 'inch'], ['shoe', '신발', 'mm'], ['personal_color', '퍼스널 컬러', '']] as const;
export type ClientProfile = Record<string, unknown> & { moods?: string[]; avoid?: string[] };

const pct = (n: number) => `${Math.round(n * 100)}%`;
const KIND = [['tops', '상의'], ['bottoms', '하의'], ['shoes', '신발']] as const;

/** 고객 카드에 적힌 값: 브라우저에 저장된 내 정보, 주인은 DB에 저장된 값으로 맞춘다. demo가 있으면 그 값만 쓴다 */
function useProfile(demo?: ClientProfile): ClientProfile {
  const [p, setP] = useState<ClientProfile>(demo ?? {});
  useEffect(() => {
    if (demo) return;
    /* eslint-disable-next-line react-hooks/set-state-in-effect -- 마운트 후 브라우저 저장값을 읽는다 */
    setP(readLS<ClientProfile>(KEYS.profile, {}));
    getSettings().then(st => { const x = st?.sync ? (st.data.profile as ClientProfile | undefined) : undefined; if (x) setP(x); });
  }, [demo]);
  return p;
}

export function ClientCard({ book, demo, onClose }: { book: ClientBook; demo?: ClientProfile; onClose: () => void }) {
  const p = useProfile(demo);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);
  const filled = FIELDS.filter(([k]) => String(p[k] ?? '').trim() && p[k] !== '모름');
  const moods = p.moods ?? [], avoid = p.avoid ?? [];
  const pref = prefGroups(moods);
  const st = book.style;
  const series = [
    { key: 'owned' as const, label: '가진 옷', values: st.owned },
    { key: 'worn' as const, label: '룩북 코디', values: st.worn },
    ...(pref ? [{ key: 'pref' as const, label: '좋아하는 분위기', values: pref }] : []),
  ];
  const lean = [...STYLE_GROUPS].sort((a, b) => st.owned[b.key] - st.owned[a.key]);
  return (
    <aside className="client-book" role="dialog" aria-label="고객 카드">
      <header className="client-book-head">
        <h2>고객 카드</h2>
        <button type="button" className="quiet" onClick={onClose}>접기</button>
      </header>
      <div className="client-book-body">
        <section className="client-book-guest" aria-label="손님">
          <h3>손님</h3>
          {filled.length > 0
            ? <dl className="client-book-facts">{filled.map(([k, label, unit]) => <div key={k}><dt>{label}</dt><dd>{String(p[k])}{unit && <small>{unit}</small>}</dd></div>)}</dl>
            : <p className="client-book-empty">아직 적어 둔 치수가 없어요. 상담하며 알려 주시면 적어 둘게요.</p>}
          <dl className="client-book-likes">
            <div><dt>좋아하는 것</dt><dd>{moods.length ? moods.join(' · ') : '—'}</dd></div>
            <div><dt>피하는 것</dt><dd>{avoid.length ? avoid.join(' · ') : '—'}</dd></div>
          </dl>
          <a className="text-link" href="/profile?tab=size">내 정보에서 고치기</a>
        </section>
        <section className="client-book-style" aria-label="스타일">
          <h3>스타일 <small>가장 많이 가지신 스타일 · {lean[0].label} {pct(st.owned[lean[0].key])}</small></h3>
          <StyleRadar series={series} />
        </section>
        <section className="client-book-closet" aria-label="옷장">
          <h3>옷장 <small>진열 {book.prepared}벌 · 코디에 아직 안 쓴 옷 {book.unused}벌 · 최근 12개월 들인 옷 {book.recent}벌</small></h3>
          <table className="client-book-season">
            <thead><tr><th scope="col">계절</th>{KIND.map(([, l]) => <th key={l} scope="col">{l}</th>)}<th scope="col">원피스</th><th scope="col">가장 모자란 것</th></tr></thead>
            <tbody>{book.outfitsBySeason.map(x => {
              // 상의 · 하의 · 신발 가운데 가장 적은 것이 그 계절 코디의 병목이다. 원피스는 상의+하의를 대신하므로 병목으로 치지 않는다
              const min = Math.min(x.tops, x.bottoms, x.shoes);
              const short = KIND.filter(([k]) => x[k] === min).map(([, l]) => l);
              return <tr key={x.season}>
                <th scope="row">{x.season}</th>
                {KIND.map(([k]) => <td key={k} data-few={x[k] === min || undefined}>{x[k]}</td>)}
                <td>{x.dresses}</td>
                <td>{short.join(' · ')}</td>
              </tr>;
            })}</tbody>
          </table>
          {book.undatedSeason > 0 && <p className="client-book-note">계절이 적히지 않은 옷 {book.undatedSeason}벌은 세지 않았어요.</p>}
        </section>
      </div>
    </aside>
  );
}
