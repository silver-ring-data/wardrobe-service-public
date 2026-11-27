'use client';

/**
 * 상담의 흐름 지도 (이슈 #166). 깃 브랜치 그래프처럼 그린다.
 * 맨 왼쪽 줄은 대화(줄기)이고, 일의 종류(코디 · 착샷 · 구매 · 새 옷 · 수선)마다 열이 하나씩 있다.
 * 대화에서 맡긴 일은 줄기에서 그 종류의 열로 갈라지고, 결과에서 이어 맡긴 일은 그 결과 마디에서 갈라진다.
 * 마디를 누르면 대화의 그 자리로 옮겨 간다. 그림 결은 나중에 전체를 다듬을 때 정하고, 지금은 가는 선과 점만 쓴다.
 */
/* eslint-disable @next/next/no-img-element -- 결과 사진(작은 썸네일) */

export type MapNode = {
  /** 대화에서 이 일의 자리 (메시지 번호) */
  i: number;
  /** 열 이름 = 일의 종류 (코디 · 착샷 · 구매 · 새 옷 · 수선) */
  lane: string;
  title: string;
  sub: string;
  pic?: string;
  /** wait 준비 중 · check 확인이 필요함 · done 도착 · ended 끝난 일(진열 · Hold · 취소 · 다시 작업함) · failed 준비하지 못함 */
  state: 'wait' | 'check' | 'done' | 'ended' | 'failed';
  /** 이 일을 이어 맡긴 결과의 자리 (없으면 대화에서 바로 맡긴 일) */
  parent?: number;
};

const ROW = 58, LANE = 18, PAD = 8, HEAD = 38;

export function ConsultMap({ nodes, current, onJump }: { nodes: MapNode[]; current?: number; onJump: (i: number) => void }) {
  // 열: 0번은 대화, 나머지는 일의 종류가 처음 나온 순서
  const kinds = [...new Set(nodes.map(n => n.lane))];
  const col = (n: MapNode) => kinds.indexOf(n.lane) + 1;
  const x = (c: number) => PAD + c * LANE;
  const y = (k: number) => HEAD + k * ROW + ROW / 2;
  const row = new Map(nodes.map((n, k) => [n.i, k]));
  const byI = new Map(nodes.map(n => [n.i, n]));
  const w = x(kinds.length) + PAD;
  const h = HEAD + nodes.length * ROW;
  // 갈라지는 선: 부모(결과) 마디 또는 대화 줄의 같은 높이에서 그 열로 꺾여 들어간다
  const fork = (n: MapNode) => {
    const k = row.get(n.i)!, c = col(n);
    const p = n.parent != null ? byI.get(n.parent) : undefined;
    const fx = x(p ? col(p) : 0), fy = p ? y(row.get(p.i)!) : y(k);
    if (p && col(p) === c) return `M ${fx} ${fy} V ${y(k)}`;
    const r = Math.min(8, Math.abs(x(c) - fx) / 2);
    return fy === y(k) ? `M ${fx} ${fy} H ${x(c)}` : `M ${fx} ${fy} H ${x(c) - r * Math.sign(x(c) - fx)} Q ${x(c)} ${fy} ${x(c)} ${fy + r} V ${y(k)}`;
  };
  // 열마다 처음 마디에서 마지막 마디까지 세로선 (같은 종류의 일이 이어진다)
  const spans = kinds.map((kind, j) => {
    const ks = nodes.filter(n => n.lane === kind).map(n => row.get(n.i)!);
    return { c: j + 1, from: Math.min(...ks), to: Math.max(...ks) };
  });
  return (
    <aside className="consult-map" aria-label="상담 흐름">
      <p className="eyebrow">흐름 · 자료 {nodes.filter(n => n.state !== 'wait' && n.state !== 'failed').length || ''}</p>
      {nodes.length === 0 ? <p className="map-empty">맡긴 일이 생기면 종류별 줄로 이어져요.</p> : (
        <div className="map-body" style={{ ['--map-w' as string]: `${w}px`, height: h }}>
          <svg className="map-lines" width={w} height={h} aria-hidden="true">
            {/* 열 이름: 세로 글자 */}
            <text x={x(0)} y={4} className="map-head" data-main>대화</text>
            {kinds.map((k, j) => <text key={k} x={x(j + 1)} y={4} className="map-head">{k}</text>)}
            <line x1={x(0)} y1={HEAD - 6} x2={x(0)} y2={h - ROW / 2} className="map-main" />
            {spans.map(s => s.to > s.from && <line key={s.c} x1={x(s.c)} y1={y(s.from)} x2={x(s.c)} y2={y(s.to)} />)}
            {nodes.map(n => <path key={'f' + n.i} d={fork(n)} />)}
            {nodes.filter(n => n.parent == null).map(n => <circle key={'s' + n.i} cx={x(0)} cy={y(row.get(n.i)!)} r={2} className="map-fork" />)}
            {nodes.map(n => <circle key={n.i} cx={x(col(n))} cy={y(row.get(n.i)!)} r={n.state === 'wait' ? 3 : 4} className="map-dot" data-state={n.state} />)}
          </svg>
          <ol className="map-nodes">
            {nodes.map(n => (
              <li key={n.i} style={{ height: ROW }}>
                <button type="button" aria-current={current === n.i || undefined} data-state={n.state} onClick={() => onJump(n.i)}>
                  <span className="map-pic">{n.pic && <img src={n.pic} alt="" />}</span>
                  <span className="map-text"><b>{n.title}</b><small>{n.sub}</small></span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}
    </aside>
  );
}
