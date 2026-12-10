'use client';
// 스타일 레이더 (이슈 #149, 소비 패턴 · 컨시어지 고객 카드). 축은 기본 스타일 묶음 5개(src/lib/styles.ts의 STYLE_GROUPS).
// 계열은 셋: 가진 것(면) · 입은 것(실선과 점) · 선호(점선). 색만으로 구분하지 않도록 면 · 실선 · 점선으로 나누고 범례를 둔다.
// 꼭짓점에 마우스를 올리면 값이 보이고, 아래 표에 같은 값을 적는다.
import { STYLE_GROUPS, type StyleGroupKey } from '@/lib/styles';

export type RadarSeries = { key: 'owned' | 'worn' | 'pref'; label: string; values: Record<StyleGroupKey, number> };

const SIZE = 320, C = SIZE / 2, R = 112;
const pct = (n: number) => `${Math.round(n * 100)}%`;

export function StyleRadar({ series }: { series: RadarSeries[] }) {
  const axes = STYLE_GROUPS;
  const max = Math.max(0.2, ...series.flatMap(s => Object.values(s.values)));
  // 눈금은 최댓값을 넉넉히 올린 10% 단위
  const top = Math.ceil(max * 10) / 10;
  const at = (i: number, v: number) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / axes.length, r = (v / top) * R;
    return [C + r * Math.cos(a), C + r * Math.sin(a)] as const;
  };
  const ring = (f: number) => axes.map((_, i) => at(i, top * f).join(',')).join(' ');
  return (
    <figure className="radar">
      <ul className="radar-legend" aria-label="범례">
        {series.map(s => <li key={s.key} data-series={s.key}><i aria-hidden="true" />{s.label}</li>)}
      </ul>
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={`스타일 레이더: ${series.map(s => `${s.label} ` + axes.map(a => `${a.label} ${pct(s.values[a.key])}`).join(', ')).join(' / ')}`}>
        {/* 눈금: 가는 고리와 축 (값보다 흐리게) */}
        {[0.5, 1].map(f => <polygon key={f} className="radar-ring" points={ring(f)} />)}
        {axes.map((a, i) => { const [x, y] = at(i, top); return <line key={a.key} className="radar-axis" x1={C} y1={C} x2={x} y2={y} />; })}
        <text className="radar-tick" x={C + 4} y={C - R / 2 - 3}>{pct(top / 2)}</text>
        <text className="radar-tick" x={C + 4} y={C - R - 3}>{pct(top)}</text>
        {series.map(s => (
          <g key={s.key} className="radar-series" data-series={s.key}>
            <polygon points={axes.map((a, i) => at(i, s.values[a.key]).join(',')).join(' ')} />
            {s.key !== 'pref' && axes.map((a, i) => {
              const [x, y] = at(i, s.values[a.key]);
              // 꼭짓점: 보이는 점은 작게, 마우스가 닿는 자리는 넓게
              return <g key={a.key}><circle className="radar-hit" cx={x} cy={y} r={10}><title>{`${s.label} · ${a.label} ${pct(s.values[a.key])}`}</title></circle><circle className="radar-dot" cx={x} cy={y} r={3.5} /></g>;
            })}
          </g>
        ))}
        {axes.map((a, i) => {
          const [x, y] = at(i, top * 1.2);
          return <text key={a.key} className="radar-label" x={x} y={y} textAnchor={Math.abs(x - C) < 4 ? 'middle' : x > C ? 'start' : 'end'} dominantBaseline="middle">{a.label}</text>;
        })}
      </svg>
      {/* 같은 값을 표로 (화면 낭독기 · 정확한 숫자) */}
      <table className="radar-table">
        <thead><tr><th scope="col">묶음</th>{series.map(s => <th key={s.key} scope="col">{s.label}</th>)}</tr></thead>
        <tbody>{axes.map(a => <tr key={a.key}><th scope="row">{a.label}</th>{series.map(s => <td key={s.key}>{pct(s.values[a.key])}</td>)}</tr>)}</tbody>
      </table>
    </figure>
  );
}
