// 옷 비교·조합 규칙. AI 없이도 돌고, AI는 이 규칙이 거른 후보 안에서만 고른다.
import { SEASONS, SUBTYPES, categoryGroup, colorOf, itemSubtype, role, type Item, type Role } from '@/lib/wardrobe';

const FAMILIES: [string, string[]][] = [
  ['블랙', ['블랙', 'BLACK', '차콜', '흑청']],
  ['화이트', ['화이트', 'WHITE', '오프화이트', '아이보리', 'IVORY', '크림']],
  ['베이지·브라운', ['베이지', 'BEIGE', '토프', '라이트베이지', '오트밀', '카멜', '브라운', 'BROWN', '모카']],
  ['그레이', ['그레이', 'GRAY', 'GREY', '연그레이']],
  ['블루·데님', ['연청', '중청', '진청', '빈티지연청', '데님', '네이비', 'NAVY', '블루', '스카이블루', '라이트블루', '아쿠아블루', '터쿼이즈']],
  ['핑크·레드', ['핑크', 'PINK', '핫핑크', '인디핑크', '레드', '버건디', '와인']],
  ['그린', ['카키', '올리브', '그린', '민트']],
  ['퍼플', ['퍼플', '라벤더', '다크퍼플']],
  ['옐로·오렌지', ['옐로우', '옐로', '오렌지']],
  ['메탈', ['실버', '골드', '로즈골드']],
];

/** 필터에 보여 줄 색 계열 이름 */
export const COLOR_FAMILIES = FAMILIES.map(([family]) => family);

/** 색 이름 → 계열. 모르는 색은 그대로 돌려준다 */
export function colorFamily(color: string) {
  const c = color.toUpperCase().replace(/\s/g, '');
  if (!c) return '';
  const hit = FAMILIES.flatMap(([family, words]) => words.map(w => [family, w.toUpperCase()] as const))
    .filter(([, w]) => c.includes(w)).sort((a, b) => b[1].length - a[1].length)[0];
  return hit?.[0] ?? color;
}

/** 계절 문자열 → 집합. 비어 있으면 모름(null) */
export function seasonSet(season: string | undefined): Set<string> | null {
  if (!season?.trim()) return null;
  if (season.includes('사계절')) return new Set(SEASONS);
  const s = new Set(SEASONS.filter(v => season.includes(v)));
  return s.size ? s : null;
}

/** 계절이 하나라도 겹치거나 한쪽을 모르면 같이 입을 수 있다고 본다 */
export function seasonsOverlap(a: Item, b: Item) {
  const x = seasonSet(a.attrs.season), y = seasonSet(b.attrs.season);
  return !x || !y || [...x].some(v => y.has(v));
}

// 간절기(봄·가을) 옷은 유연하게 섞고, 한여름 옷과 한겨울 옷만 함께 입지 않는다.
// - 여름 전용: 계절이 여름뿐 / 겨울 전용: 겨울뿐
// - 추운 쪽: 겨울이 있고 봄·여름이 없음 / 더운 쪽: 여름이 있고 가을·겨울이 없음
const only = (s: Set<string> | null, v: string) => !!s && s.size === 1 && s.has(v);
const coldSide = (s: Set<string> | null) => !!s && s.has('겨울') && !s.has('봄') && !s.has('여름');
const warmSide = (s: Set<string> | null) => !!s && s.has('여름') && !s.has('가을') && !s.has('겨울');

/** 한여름 전용 옷과 추운 쪽 옷, 한겨울 전용 옷과 더운 쪽 옷은 함께 입을 수 없다 */
export function seasonClash(a: Item, b: Item) {
  const x = seasonSet(a.attrs.season), y = seasonSet(b.attrs.season);
  return (only(x, '여름') && coldSide(y)) || (only(y, '여름') && coldSide(x))
    || (only(x, '겨울') && warmSide(y)) || (only(y, '겨울') && warmSide(x));
}

/** 함께 입을 수 있는지: 한여름·한겨울이 부딪히지 않으면 된다 */
export const compatible = (a: Item, b: Item) => !seasonClash(a, b);

// 소분류가 비어 있는 옷(구매내역 import 등)은 상품명으로 추정한다. 앞의 규칙이 우선한다
const NAME_SUBTYPES: [RegExp, string][] = [
  [/스커트|치마(?!바지)|\bsk\b|skirt/i, '스커트'], [/쇼츠|반바지|숏팬츠|shorts/i, '쇼츠'], [/데님|청바지|jean/i, '데님'],
  [/팬츠|슬랙스|바지|pants|조거|트레이닝|부츠컷|와이드/i, '팬츠'],
  [/민소매|나시|슬리브리스|sleeveless|홀터/i, '민소매'],
  [/패딩|다운|puffer/i, '패딩'], [/코트|coat/i, '코트'], [/재킷|자켓|블레이저|jacket/i, '재킷'], [/가디건|cardigan/i, '가디건'],
  [/점퍼|바람막이|jumper/i, '점퍼'], [/베스트|조끼|vest/i, '베스트'],
  [/티셔츠|t-?shirt|\btee\b|반팔티/i, '티셔츠'], [/블라우스|blouse/i, '블라우스'], [/셔츠|shirt/i, '셔츠'], [/니트|스웨터|knit|sweater/i, '니트'],
  [/맨투맨|스웨트셔츠/i, '맨투맨'], [/후드|hood/i, '후드'], [/반팔|반소매|긴팔|골지/i, '티셔츠'],
  [/점프\s*슈트|jumpsuit/i, '점프슈트'], [/셋업|set-?up/i, '셋업'], [/원피스|dress/i, '원피스'],
];
export function guessSubtype(it: Item) {
  const known = itemSubtype(it);
  if (known) return known;
  const byKeyword = NAME_SUBTYPES.find(([re, sub]) => SUBTYPES[it.seg].includes(sub) && re.test(it.name))?.[1];
  if (byKeyword) return byKeyword;
  const name = it.name.replace(/\s/g, '');
  return SUBTYPES[it.seg].find(v => v !== '기타' && name.includes(v)) || '';
}

/** 기장: 속성이 없으면 상품명으로 추정한다 */
export function lengthOf(it: Item) {
  if (it.attrs.length) return it.attrs.length;
  const n = it.name;
  return /크롭/.test(n) ? '크롭' : /미니/.test(n) ? '미니' : /미디/.test(n) ? '미디' : /롱|맥시/.test(n) ? '롱' : /숏|쇼트/.test(n) ? '숏' : '';
}
/** 소매: 속성이 없으면 상품명으로 추정한다 */
export function sleeveOf(it: Item) {
  if (it.attrs.sleeve) return it.attrs.sleeve;
  const n = it.name;
  return /민소매|나시|슬리브리스|홀터/.test(n) ? '민소매' : /반팔|반소매/.test(n) ? '반팔' : /긴팔/.test(n) ? '긴팔' : '';
}
type Shape = 'length' | 'fit' | 'sleeve';
const SHAPES: Shape[] = ['length', 'fit', 'sleeve'];
const SHAPE_LABEL: Record<Shape, string> = { length: '기장', fit: '핏', sleeve: '소매' };
const shapeOf = (it: Item, k: Shape) => (k === 'length' ? lengthOf(it) : k === 'sleeve' ? sleeveOf(it) : it.attrs.fit || '');

export type Duplicate = { item: Item; level: 'same' | 'similar'; why: string[] };

/** 새 옷과 겹치는 보유 옷. 같은 종류·같은 색 계열이 기준이고 기장·핏이 같으면 'same' */
export function findDuplicates(candidate: Item, owned: Item[]): Duplicate[] {
  const group = categoryGroup(candidate.seg).key, sub = guessSubtype(candidate);
  const family = colorFamily(colorOf(candidate));
  const out: Duplicate[] = [];
  for (const it of owned) {
    if (it.hidden || categoryGroup(it.seg).key !== group) continue;
    const itSub = guessSubtype(it);
    if (sub && itSub && sub !== itSub) continue;
    if (!family || colorFamily(colorOf(it)) !== family) continue;
    if (!seasonsOverlap(candidate, it)) continue;
    const sameShape = SHAPES.filter(k => shapeOf(candidate, k) && shapeOf(candidate, k) === shapeOf(it, k));
    const diffShape = SHAPES.filter(k => shapeOf(candidate, k) && shapeOf(it, k) && shapeOf(candidate, k) !== shapeOf(it, k));
    const knownSub = !!(sub && itSub);
    // 소분류를 모르면 기장·핏·소매 중 하나라도 같아야 비슷하다고 본다
    if (!knownSub && !sameShape.length) continue;
    const why = [knownSub ? `같은 ${sub}` : `같은 ${categoryGroup(it.seg).label}`, `같은 ${family} 계열`];
    for (const k of sameShape) why.push(`${SHAPE_LABEL[k]} ${shapeOf(it, k)}`);
    for (const k of diffShape) why.push(`${SHAPE_LABEL[k]}는 다름 (${shapeOf(it, k)})`);
    // '거의 같음'은 종류가 같고, 모양 정보가 하나 이상 같으며, 다른 모양이 없을 때만
    out.push({ item: it, level: knownSub && sameShape.length && !diffShape.length ? 'same' : 'similar', why });
  }
  return out.sort((a, b) => (a.level === b.level ? 0 : a.level === 'same' ? -1 : 1));
}

/** 이 역할의 옷과 같이 입을 상대 역할 */
const PARTNERS: Record<Role, Role[]> = {
  top: ['bottom'], bottom: ['top'], dress: ['outer', 'shoes'], outer: ['dress', 'top', 'bottom'],
  shoes: ['dress', 'bottom'], bag: ['dress', 'top', 'bottom'], acc: ['dress', 'top'],
};
const ROLE_LABEL: Record<Role, string> = { outer: '아우터', dress: '원피스', top: '상의', bottom: '하의', shoes: '신발', bag: '가방', acc: '소품' };

export type Pairing = { total: number; byRole: { role: Role; label: string; count: number }[]; samples: Item[] };

/** 새 옷과 같이 입을 수 있는 보유 옷 수 (계절 기준) */
export function pairing(candidate: Item, owned: Item[]): Pairing {
  const pool = owned.filter(it => !it.hidden && it.id !== candidate.id && compatible(candidate, it));
  const byRole = PARTNERS[role(candidate)].map(r => {
    const list = pool.filter(it => role(it) === r);
    return { role: r, label: ROLE_LABEL[r], count: list.length, list };
  });
  return {
    total: byRole.reduce((n, r) => n + r.count, 0),
    byRole: byRole.map(({ role, label, count }) => ({ role, label, count })),
    samples: byRole.flatMap(r => r.list.filter(it => it.prepared).slice(0, 3)),
  };
}

/** 고른 옷에 비어 있는 역할 (원피스가 있으면 상·하의는 채우지 않는다) */
export function missingRoles(chosen: Item[]): Role[] {
  const roles = new Set(chosen.map(role)), needs: Role[] = [];
  if (!roles.has('dress')) { if (!roles.has('top')) needs.push('top'); if (!roles.has('bottom')) needs.push('bottom'); }
  for (const r of ['outer', 'shoes', 'bag', 'acc'] as Role[]) if (!roles.has(r)) needs.push(r);
  return needs;
}

/** 조합 후보: 비어 있는 역할마다 고른 옷 전부와 어울리는 보유 옷을 무드·용도 순으로 최대 perRole개 */
export function candidatePool(chosen: Item[], owned: Item[], ctx: { mood?: string; tpo?: string; avoid?: string[] }, perRole = 8) {
  const ids = new Set(chosen.map(x => x.id));
  const score = (it: Item) => (ctx.mood && String(it.attrs.mood || '').includes(ctx.mood) ? 2 : 0) + (ctx.tpo && String(it.attrs.tpo || '').includes(ctx.tpo) ? 1 : 0);
  const usable = owned.filter(it => !it.hidden && it.prepared && !ids.has(it.id)
    && !(ctx.avoid || []).some(a => a && it.name.includes(a))
    && chosen.every(c => compatible(c, it)));
  return Object.fromEntries(missingRoles(chosen).map(r => [r, usable.filter(it => role(it) === r).sort((a, b) => score(b) - score(a)).slice(0, perRole)])) as Partial<Record<Role, Item[]>>;
}

/** AI에 넘길 짧은 옷 설명 (이름·색·종류·계절 등). 사진 경로·구매 정보는 넣지 않는다 */
export function brief(it: Item) {
  const a = it.attrs;
  return {
    id: it.id, role: ROLE_LABEL[role(it)], name: it.name, subtype: guessSubtype(it) || undefined, color: colorOf(it) || undefined,
    season: a.season, tpo: a.tpo, mood: a.mood, length: a.length, fit: a.fit, material: a.material,
  };
}
