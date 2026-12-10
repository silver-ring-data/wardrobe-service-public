'use client';
// 컨시어지 고객 카드 (docs/screens/concierge.md의 「고객 카드 펼침」, 이슈 #149).
// 편지지 오른쪽 위 책상에 놓인 종이 한 장(.client-paper)이다. 접혀 있으면 머리에 고객 요약 세 줄(선호 · 비선호 · 옷장)만 보이고, 누르면 같은 폭으로 아래로 펼쳐
// 「손님」(치수)과 「스타일」(레이더), 「옷장」(계절별 상의 · 하의 · 신발 수) 칸을 보인다. 요약에 적은 값은 아래 칸에 다시 적지 않는다.
// 숫자는 서버가 옷 속성으로 계산해 넘기고(src/lib/insights.ts의 clientBook), AI를 부르지 않는다(docs/adr/0001).
import { useEffect, useRef, useState } from 'react';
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

/**
 * 고객 요약 세 줄: [이름, 값]. 선호 · 비선호는 손님이 직접 고른 값이고, 옷장은 가진 옷으로 계산한 참고 정보다
 * (예전에 많이 산 스타일이 지금 원하는 스타일과 다를 수 있어 판단으로 쓰지 않는다)
 */
function summary(p: ClientProfile, book: ClientBook): [string, string][] {
  const moods = p.moods ?? [], avoid = p.avoid ?? [];
  const top = [...STYLE_GROUPS].sort((a, b) => book.style.owned[b.key] - book.style.owned[a.key])[0];
  return [
    ['선호', moods.length ? moods.join(' · ') : '아직 듣지 못했어요'],
    ['비선호', avoid.length ? avoid.join(' · ') : '아직 듣지 못했어요'],
    ['옷장', `${top.label} ${pct(book.style.owned[top.key])} · 코디에 안 쓴 옷 ${book.unused}/${book.prepared}벌 · 최근 12개월 ${book.recent}벌`],
  ];
}

export function ClientCard({ book, demo }: { book: ClientBook; demo?: ClientProfile }) {
  const p = useProfile(demo);
  // 카드 오른쪽 위 ⋯ 메뉴 (내 정보에서 고치기). 메뉴 밖을 누르면 닫는다
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [menu]);
  const filled = FIELDS.filter(([k]) => String(p[k] ?? '').trim() && p[k] !== '모름');
  const pref = prefGroups(p.moods ?? []);
  const st = book.style;
  const series = [
    { key: 'owned' as const, label: '가진 옷', values: st.owned },
    { key: 'worn' as const, label: '룩북 코디', values: st.worn },
    ...(pref ? [{ key: 'pref' as const, label: '좋아하는 분위기', values: pref }] : []),
  ];
  return (
    <details className="client-paper">
      <summary>
        <b>고객 카드</b>
        {/* 요약 머리 안의 메뉴라 누를 때 카드가 펼쳐지거나 접히지 않게 막는다 */}
        <span ref={menuRef} className="client-menu" onClick={e => e.preventDefault()}>
          <button type="button" className="row-more" aria-label="고객 카드 메뉴" aria-expanded={menu} onClick={() => setMenu(v => !v)}>⋯</button>
          {menu && <span className="row-pop" role="menu"><a role="menuitem" href="/profile?tab=size">내 정보에서 고치기</a></span>}
        </span>
        <span className="client-summary">{summary(p, book).map(([k, v]) => <span key={k}><em>{k}</em>{v}</span>)}</span>
      </summary>
      <div className="client-book">
        <section className="client-book-guest" aria-label="손님">
          <h3>손님</h3>
          {filled.length > 0
            ? <dl className="client-book-facts">{filled.map(([k, label, unit]) => <div key={k}><dt>{label}</dt><dd>{String(p[k])}{unit && <small>{unit}</small>}</dd></div>)}</dl>
            : <p className="client-book-empty">아직 적어 둔 치수가 없어요. 상담하며 알려 주시면 적어 둘게요.</p>}
        </section>
        <section className="client-book-style" aria-label="스타일">
          <h3>스타일</h3>
          <StyleRadar series={series} />
        </section>
        {/* 계절별 수만 보인다. 무엇이 모자란지는 상담 결과에서 담당이 말한다 */}
        <section className="client-book-closet" aria-label="옷장">
          <h3>옷장</h3>
          <table className="client-book-season">
            <thead><tr><th scope="col">계절</th>{KIND.map(([, l]) => <th key={l} scope="col">{l}</th>)}<th scope="col">원피스</th></tr></thead>
            <tbody>{book.outfitsBySeason.map(x => <tr key={x.season}>
              <th scope="row">{x.season}</th>
              {KIND.map(([k]) => <td key={k}>{x[k]}</td>)}
              <td>{x.dresses}</td>
            </tr>)}</tbody>
          </table>
        </section>
      </div>
    </details>
  );
}
