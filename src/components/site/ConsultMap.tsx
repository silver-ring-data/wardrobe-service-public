'use client';

/**
 * 상담의 흐름 지도 (이슈 #166). 맡긴 일과 그 자료를 위에서 아래로 시간 순서대로 잇고,
 * 결과에서 이어 맡긴 일은 그 결과에서 옆 갈래로 갈라져 내려간다. 마디를 누르면 대화의 그 자리로 옮겨 간다.
 * 그림 결은 나중에 전체를 다듬을 때 정하고, 지금은 가는 선과 점만 쓴다.
 */
/* eslint-disable @next/next/no-img-element -- 결과 사진(작은 썸네일) */

export type MapNode = {
  /** 대화에서 이 일의 자리 (메시지 번호) */
  i: number;
  title: string;
  sub: string;
  pic?: string;
  /** wait 준비 중 · check 확인이 필요함 · done 도착 · ended 끝난 갈래(진열 · Hold · 취소) · failed 준비하지 못함 */
  state: 'wait' | 'check' | 'done' | 'ended' | 'failed';
  /** 이 일을 이어 맡긴 결과의 자리 (없으면 줄기에서 바로 맡긴 일) */
  parent?: number;
};

const ROW = 58, LANE = 14, PAD = 9, TOP = 30, MAX_LANE = 3;

/**
 * 갈래 자리를 정한다. 줄기에서 맡긴 일은 0번 줄. 줄기의 결과에서 이어 맡긴 일은 새 갈래(오른쪽)로 갈라진다.
 * 갈래 위의 결과에서 처음 이어 맡긴 일은 그 갈래를 잇고, 두 번째부터는 다시 새 갈래로 갈라진다
 */
function lay(nodes: MapNode[]) {
  const lane = new Map<number, number>();
  const kids = new Map<number, number>();
  let next = 1;
  for (const n of nodes) {
    if (n.parent == null || !lane.has(n.parent)) { lane.set(n.i, 0); continue; }
    const pl = lane.get(n.parent)!, first = !kids.has(n.parent);
    kids.set(n.parent, (kids.get(n.parent) ?? 0) + 1);
    lane.set(n.i, pl > 0 && first ? pl : Math.min(MAX_LANE, next++));
  }
  return lane;
}

export function ConsultMap({ nodes, current, onJump }: { nodes: MapNode[]; current?: number; onJump: (i: number) => void }) {
  const lane = lay(nodes);
  const lanes = Math.max(0, ...nodes.map(n => lane.get(n.i) ?? 0)) + 1;
  const x = (l: number) => PAD + l * LANE;
  const y = (k: number) => TOP + k * ROW + ROW / 2;
  const row = new Map(nodes.map((n, k) => [n.i, k]));
  const w = x(lanes - 1) + PAD;
  const h = TOP + nodes.length * ROW;
  // 줄기: 상담 시작에서 마지막 줄기 마디까지. 갈래: 부모 마디에서 옆으로 꺾여 내려와 그 갈래의 마지막 마디까지
  const trunkEnd = Math.max(0, ...nodes.filter(n => (lane.get(n.i) ?? 0) === 0).map(n => row.get(n.i)!));
  const branches = nodes.filter(n => (lane.get(n.i) ?? 0) > 0 && n.parent != null && row.has(n.parent));
  return (
    <aside className="consult-map" aria-label="상담 흐름">
      <p className="eyebrow">흐름 · 자료 {nodes.filter(n => n.state !== 'wait' && n.state !== 'failed').length || ''}</p>
      {nodes.length === 0 ? <p className="map-empty">맡긴 일이 생기면 여기에 이어져요.</p> : (
        <div className="map-body" style={{ ['--map-w' as string]: `${w}px`, height: h }}>
          <svg className="map-lines" width={w} height={h} aria-hidden="true">
            <circle cx={x(0)} cy={TOP / 2} r={3} className="map-start" />
            <line x1={x(0)} y1={TOP / 2} x2={x(0)} y2={nodes.length ? y(trunkEnd) : TOP / 2} />
            {branches.map(n => {
              const from = row.get(n.parent!)!, to = row.get(n.i)!, l = lane.get(n.i)!, pl = lane.get(n.parent!) ?? 0;
              return <path key={n.i} d={pl === l ? `M ${x(l)} ${y(from)} V ${y(to)}` : `M ${x(pl)} ${y(from)} H ${x(l) - 6} Q ${x(l)} ${y(from)} ${x(l)} ${y(from) + 6} V ${y(to)}`} />;
            })}
            {nodes.map((n, k) => <circle key={n.i} cx={x(lane.get(n.i) ?? 0)} cy={y(k)} r={n.state === 'wait' ? 3 : 4} className="map-dot" data-state={n.state} />)}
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
