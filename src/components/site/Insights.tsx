'use client';
// 소비 패턴 (/insights, 이슈 #138): 옷장 전체를 숫자로 본다. 막대는 한 가지 색(테마의 --wood)만 쓰고, 값은 막대 끝 글자로 적는다.
// 색 막대 앞의 견본은 옷의 색 자체를 보여 주는 것이라 막대 색과 섞지 않는다.
import { useEffect } from 'react';
import { COLOR_SWATCH } from '@/lib/attr-options';
import type { Bar, Insights as Data } from '@/lib/insights';
import type { Item } from '@/lib/wardrobe';
import { useItemPeek } from './LookBoard';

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
            {/* eslint-disable-next-line @next/next/no-img-element -- 상품컷 고정 주소라 next/image 최적화를 쓰지 않는다 */}
            {item.src ? <img src={item.src} alt="" loading="lazy" /> : <span className="ai-thumb-empty" aria-hidden="true" />}
            <span>{item.name}</span>
            {n && <small>{n}</small>}
          </button>
        </li>
      ))}
    </ul>
  );
}

export function Insights({ data }: { data: Data }) {
  const peek = useItemPeek();
  useEffect(() => { document.body.dataset.page = 'insights'; }, []);
  return (
    <main className="insights">
      <header className="ins-head">
        <span className="eyebrow">INSIGHTS</span>
        <h1>소비 패턴</h1>
        <p>옷장과 갤러리를 숫자로 정리해 드렸어요. 어떤 옷을 많이 들이고, 무엇을 자주 입으시는지 한눈에 보실 수 있어요.</p>
      </header>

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
        </section>
      </div>
      {peek.dialog}
    </main>
  );
}
