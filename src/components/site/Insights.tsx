'use client';
// 옷장 기록 (/insights, 이슈 #138, 예전 이름 「소비 패턴」): 옷장 전체를 숫자로 본다. 막대는 한 가지 색(테마의 --wood)만 쓰고, 값은 막대 끝 글자로 적는다.
// 색 막대 앞의 견본은 옷의 색 자체를 보여 주는 것이라 막대 색과 섞지 않는다.
import { useEffect, useState } from 'react';
import { KEYS, readLS } from '@/components/wardrobe/storage';
import { getSettings } from './settings';
import { StyleRadar } from './StyleRadar';
import { groupOf, prefGroups, STYLE_GROUPS, STYLES } from '@/lib/styles';
import { COLOR_SWATCH } from '@/lib/attr-options';
import type { Bar, Insights as Data } from '@/lib/insights';
import type { Item } from '@/lib/wardrobe';
import { useItemPeek } from './LookBoard';
import { useRouter } from 'next/navigation';
import { askConcierge } from '@/lib/consult-return';
import { roomPath } from '@/lib/tour';
import Link from 'next/link';
import { PhoneIcon } from './PhoneIcon';

const pct = (n: number) => `${Math.round(n * 100)}%`;

/** 가로 막대: 이름 · 막대 · 값. 막대에 마우스를 올리면 전체에서 차지하는 비율이 보인다 */
function Bars({ bars, total, swatch = false, empty }: { bars: Bar[]; total: number; swatch?: boolean; empty: string }) {
  const max = Math.max(1, ...bars.map(b => b.count));
  if (!bars.some(b => b.count)) return <p className="ins-empty">{empty}</p>;
  return (
    <ul className="ins-bars">
      {bars.map(b => (
        <li key={b.key} title={`${b.label} ${b.count}벌 · 전체의 ${pct(total ? b.count / total : 0)}`}>
          <span className="ins-label">
            {swatch && <i className="ins-swatch" style={{ background: COLOR_SWATCH[b.key as keyof typeof COLOR_SWATCH] ?? 'transparent' }} aria-hidden="true" />}
            {b.label}
          </span>
          <span className="ins-track"><span className="ins-fill" style={{ width: `${(b.count / max) * 100}%` }} /></span>
          <b className="ins-value">{b.count}</b>
        </li>
      ))}
    </ul>
  );
}

/** 달별 세로 막대. 값은 가장 많은 달에만 적고, 나머지는 마우스를 올리면 보인다 */
function Months({ bars, dated, total }: { bars: Bar[]; dated: number; total: number }) {
  const max = Math.max(1, ...bars.map(b => b.count));
  const top = bars.reduce((a, b) => (b.count > a.count ? b : a), bars[0]);
  return <>
    <ol className="ins-months">
      {bars.map(b => (
        <li key={b.key} title={`${b.key.replace('-', '년 ')}월 ${b.count}벌`} data-top={b === top && b.count > 0 || undefined}>
          <span className="ins-col"><span className="ins-colfill" style={{ height: `${(b.count / max) * 100}%` }} data-value={b.count} /></span>
          <small>{b.label}</small>
        </li>
      ))}
    </ol>
    <p className="ins-note">구매일이 적힌 {dated}벌 기준이에요 (전체 {total}벌).</p>
  </>;
}

function Chips({ items, onOpen, note }: { items: { item: Item; note?: string }[]; onOpen: (it: Item) => void; note?: string }) {
  if (!items.length) return <p className="ins-empty">{note}</p>;
  return (
    <ul className="ins-chips">
      {items.map(({ item, note: n }) => (
        <li key={item.id}>
          <button type="button" onClick={() => onOpen(item)} aria-label={item.name + ' 상세 보기'}>
            {item.src ? <img src={item.src} alt="" loading="lazy" /> : <span className="ai-thumb-empty" aria-hidden="true" />}
            <span>{item.name}</span>
            {n && <small>{n}</small>}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** embedded: 옷장 진열 자리에 띄울 때. 페이지 표시(body data-page)를 바꾸지 않고 main 대신 section으로 그린다. readOnly면 코디 추천을 부탁하는 버튼을 두지 않는다 */
export function Insights({ data, embedded = false, readOnly = false }: { data: Data; embedded?: boolean; readOnly?: boolean }) {
  const router = useRouter();
  const peek = useItemPeek(readOnly ? undefined : it => { askConcierge({ flow: 'atelier', ids: [it.id] }); router.push(roomPath('/ai')); });
  useEffect(() => { if (!embedded) document.body.dataset.page = 'insights'; }, [embedded]);
  // 선호 분위기: 브라우저에 저장된 내 정보, 주인은 DB에 저장된 값으로 맞춘다
  const [moods, setMoods] = useState<string[]>([]);
  useEffect(() => {
    /* eslint-disable-next-line react-hooks/set-state-in-effect -- 마운트 후 브라우저 저장값을 읽는다 */
    setMoods(readLS<{ moods?: string[] }>(KEYS.profile, {}).moods ?? []);
    getSettings().then(st => { const p = st?.sync ? (st.data.profile as { moods?: string[] } | undefined) : undefined; if (p?.moods) setMoods(p.moods); });
  }, []);
  const pref = prefGroups(moods);
  const st = data.style;
  const series = [
    { key: 'owned' as const, label: '가진 옷', values: st.owned },
    { key: 'worn' as const, label: '룩북 코디', values: st.worn },
    ...(pref ? [{ key: 'pref' as const, label: '선호 분위기', values: pref }] : []),
  ];
  const lean = [...STYLE_GROUPS].sort((a, b) => st.owned[b.key] - st.owned[a.key]);
  const lowSeason = data.outfitsBySeason.filter(x => x.outfits < 10);
  const Root = embedded ? 'section' : 'main';
  return (
    <Root className="insights">
      {!embedded && <header className="phone-head phone-only"><Link href="/profile" className="phone-icon" aria-label="뒤로"><PhoneIcon name="back" size={22} /></Link><h1>옷장 기록</h1></header>}
      <header className="ins-head">
        <span className="eyebrow">INSIGHTS</span>
        <h1>옷장 기록</h1>
        <p>옷장과 갤러리를 숫자로 정리해 드렸어요. 어떤 옷을 많이 들이고, 무엇을 자주 입으시는지 한눈에 보실 수 있어요.</p>
      </header>

      {/* 스타일: 가진 옷 · 룩북 코디 · 선호 분위기를 묶음 5축에 겹쳐 본다 (스타일 분류 v1, src/lib/styles.ts) */}
      <section className="ins-card ins-style">
        <div className="ins-style-chart">
          <h2>스타일 <small>스타일 분류 v1 · 옷 속성으로 계산</small></h2>
          <StyleRadar series={series} />
        </div>
        <div className="ins-style-side">
          <h3>가장 많이 가지신 스타일</h3>
          <p className="ins-lead">{lean[0].label} {pct(st.owned[lean[0].key])} · {lean[1].label} {pct(st.owned[lean[1].key])}</p>
          <h3>세부 스타일 <small>(%)</small></h3>
          <Bars bars={(Object.entries(st.detail) as [keyof typeof STYLES, number][]).filter(([k]) => groupOf(k) !== 'point').sort((a, b) => b[1] - a[1])
            .map(([k, v]) => ({ key: k, label: STYLES[k].label, count: Math.round(v * 100) }))} total={100} empty="스타일이 잡힌 옷이 없어요." />
          <h3>포인트 스타일 <small>흔하지 않아 따로 보여 드려요</small></h3>
          <ul className="ins-points">{st.point.map(p => (
            <li key={p.key} title={STYLES[p.key].desc}><b>{STYLES[p.key].label}</b><span>가진 옷 {pct(p.owned)} · 룩북 {pct(p.worn)}</span></li>
          ))}</ul>
          <p className="ins-note">기본템(범용) {st.basic}벌은 스타일 단서가 약해 따로 세었어요. 스타일이 잡힌 옷은 {st.styled}벌이에요.{!pref && ' 「내 정보」에서 선호 분위기를 고르시면 함께 겹쳐 보여 드려요.'}</p>
        </div>
      </section>

      {/* 계절마다 완성되는 코디 수: 부족한 계절을 찾는다 */}
      <section className="ins-card">
        <h2>계절마다 완성되는 코디 <small>(상의 × 하의 + 원피스) × 신발</small></h2>
        <table className="ins-season">
          <thead><tr><th scope="col">계절</th><th scope="col">상의</th><th scope="col">하의</th><th scope="col">원피스</th><th scope="col">신발</th><th scope="col">완성 코디</th></tr></thead>
          <tbody>{data.outfitsBySeason.map(x => (
            <tr key={x.season} data-low={x.outfits < 10 || undefined}>
              <th scope="row">{x.season}</th>
              {/* 그 계절에 가장 적은 칸(상의 · 하의 · 신발)을 표시한다. 원피스는 상의+하의를 대신하므로 0이어도 표시하지 않는다 */}
              {(['tops', 'bottoms', 'dresses', 'shoes'] as const).map(k => {
                const min = Math.min(x.tops, x.bottoms, x.shoes);
                return <td key={k} data-few={(k !== 'dresses' && x[k] === min && min < 10) || undefined}>{x[k]}</td>;
              })}
              <td><b>{x.outfits.toLocaleString()}</b>{x.outfits < 10 && <small> 부족해요</small>}</td>
            </tr>
          ))}</tbody>
        </table>
        <p className="ins-note">{lowSeason.length ? `${lowSeason.map(x => x.season).join(' · ')}에 입을 조합이 적어요. ` : ''}표시한 칸이 그 계절에 가장 모자란 종류예요. 계절이 적히지 않은 옷 {data.undatedSeason}벌은 세지 않았어요.</p>
      </section>

      {/* 큰 숫자 넷: 막대 없이 숫자만 */}
      <dl className="ins-stats">
        <div><dt>옷장의 옷</dt><dd>{data.total}<small>벌</small></dd><p>진열 {data.prepared} · 손질 대기 {data.waiting}</p></div>
        <div><dt>갤러리의 룩</dt><dd>{data.looks}<small>개</small></dd><p>코디로 남긴 조합</p></div>
        <div><dt>갤러리에 쓰인 옷</dt><dd>{pct(data.usedRate)}</dd><p>진열 옷 가운데 한 번 이상 코디에 들어간 비율</p></div>
        <div><dt>최근 12개월 들인 옷</dt><dd>{data.months.reduce((n, m) => n + m.count, 0)}<small>벌</small></dd><p>구매일 기준</p></div>
      </dl>

      <div className="ins-grid">
        <section className="ins-card">
          <h2>층별</h2>
          <Bars bars={data.floors} total={data.total} empty="아직 옷이 없어요." />
          <h2>종류별</h2>
          <Bars bars={data.categories} total={data.total} empty="아직 옷이 없어요." />
        </section>
        <section className="ins-card">
          <h2>색</h2>
          <Bars bars={data.colors.slice(0, 10)} total={data.total} swatch empty="색이 적힌 옷이 없어요." />
          <h2>계절</h2>
          <Bars bars={data.seasons} total={data.total} empty="계절이 적힌 옷이 없어요." />
        </section>
        <section className="ins-card">
          <h2>달마다 들인 옷</h2>
          <Months bars={data.months} dated={data.dated} total={data.total} />
          <h2>자주 산 곳</h2>
          <Bars bars={data.shops} total={data.total} empty="구매처가 적힌 옷이 없어요." />
        </section>
      </div>

      <div className="ins-grid is-two">
        <section className="ins-card">
          <h2>갤러리에 자주 쓰인 옷</h2>
          <Chips items={data.favorites.map(f => ({ item: f.item, note: `룩 ${f.count}개` }))} onOpen={peek.open} note="갤러리에 담긴 코디가 아직 없어요." />
        </section>
        <section className="ins-card">
          <h2>아직 코디에 쓰지 않은 옷 <small>{data.unused.length}벌</small></h2>
          <Chips items={data.unused.slice(0, 12).map(item => ({ item, note: item.bought_at ? `${item.bought_at.slice(0, 7).replace('-', '.')} 구매` : undefined }))} onOpen={peek.open} note="진열한 옷을 모두 코디에 쓰셨어요." />
          {!readOnly && data.unused.length > 0 && <p className="ins-note">옷을 누르시면 그 옷으로 코디 추천을 부탁하실 수 있어요.</p>}
        </section>
      </div>

      {/* 안 입게 된 이유: 옷장 수거함 · 폐기 · 반품 기록 (이슈 #180) */}
      <div className="ins-grid is-two">
        <section className="ins-card">
          <h2>안 입게 된 이유 <small>쉬는 옷 {data.retired.resting} · 폐기 {data.retired.discarded} · 반품 {data.retired.returned}</small></h2>
          <Bars bars={data.retired.reasons} total={data.retired.records} empty="수거함에 맡긴 옷이 아직 없어요." />
        </section>
        <section className="ins-card">
          <h2>사이즈가 맞지 않았던 곳</h2>
          <Bars bars={data.retired.fit} total={data.retired.records} empty="맞지 않았던 곳을 적은 기록이 없어요." />
        </section>
      </div>
      {peek.dialog}
    </Root>
  );
}
