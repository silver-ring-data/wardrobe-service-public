// 구매 상담에서 후보와 사진으로 견줄 내 옷을 고른다. 옷장 목록의 글자(기장 · 계절 등)는 같은 옷도 다르게 적힐 수 있어,
// 작업자가 같은 자리의 옷 사진을 함께 보게 한다. 색과 소분류가 가까운 옷부터 max벌까지 고른다.

import { sameColorGroup } from './color-groups';

/** 견줄 후보. role은 옷장 요약의 자리 이름(rules.ts의 ROLE_LABEL) */
export type NearTarget = { role: string; subtype?: string; color?: string };
type Near = { id: number; role?: unknown; subtype?: unknown; color?: unknown; image?: unknown };

const words = (v: unknown) => String(v ?? '').split(/[,/·]/).map(s => s.trim()).filter(Boolean);
/** 색 이름이 같으면 3, 한쪽이 다른 쪽을 품으면(블루 · 스카이블루) 색 묶음이 같으면(아이보리 · 베이지) 2 */
function colorScore(a: unknown, b: unknown) {
  const x = words(a), y = words(b);
  if (x.some(c => y.includes(c))) return 3;
  return x.some(c => y.some(d => c.includes(d) || d.includes(c) || sameColorGroup(c, d))) ? 2 : 0;
}

/** 후보가 여럿이면 후보마다 가까운 옷을 번갈아 담아 한 후보에 몰리지 않게 한다 */
export function nearItems<T extends Near>(items: T[], targets: NearTarget[], max: number): T[] {
  const ranked = targets.map(t => items.filter(i => i.image && i.role === t.role)
    .map(i => ({ i, s: colorScore(i.color, t.color) + (t.subtype && i.subtype === t.subtype ? 2 : 0) }))
    .sort((a, b) => b.s - a.s).map(x => x.i));
  const out = new Map<number, T>();
  for (let n = 0; ranked.some(r => n < r.length); n++) for (const r of ranked) {
    if (r[n] && out.size < max) out.set(r[n].id, r[n]);
  }
  return [...out.values()];
}
