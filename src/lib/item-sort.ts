// 옷장 정렬: 기준(key)과 방향(dir). 바둑판과 표 보기가 같은 정렬을 쓴다.
import { COLORS } from './attr-options';
import { isCandidate } from './candidate';
import { CATS, colorOf, type Item } from './wardrobe';

export type SortKey = 'shelf' | 'bought' | 'added' | 'category' | 'color' | 'name';
export type SortDir = 'asc' | 'desc';
export type Sort = { key: SortKey; dir: SortDir };

/** 기준마다 방향 이름과, 고를 때 먼저 잡히는 방향(dir) */
export const SORT_KEYS: { key: SortKey; label: string; asc: string; desc: string; dir: SortDir }[] = [
  { key: 'shelf', label: '진열 순서', asc: '기본', desc: '거꾸로', dir: 'asc' },
  { key: 'bought', label: '구매일', asc: '오래된 것부터', desc: '최근 것부터', dir: 'desc' },
  { key: 'added', label: '등록일', asc: '오래된 것부터', desc: '최근 것부터', dir: 'desc' },
  { key: 'category', label: '분류', asc: '2F → 5F', desc: '5F → 2F', dir: 'asc' },
  { key: 'color', label: '색상', asc: '무채색부터', desc: '유채색부터', dir: 'asc' },
  { key: 'name', label: '이름', asc: '가 → 하', desc: '하 → 가', dir: 'asc' },
];
export const DEFAULT_SORT: Sort = { key: 'shelf', dir: 'asc' };

/** 저장해 둔 값을 정렬로 읽는다. 모르는 값이면 기본 정렬 */
export function parseSort(v: unknown): Sort {
  const o = v as Partial<Sort> | null;
  return o && SORT_KEYS.some(k => k.key === o.key) && (o.dir === 'asc' || o.dir === 'desc') ? { key: o.key!, dir: o.dir } : DEFAULT_SORT;
}

// 상품명에서 읽은 색(wardrobe.ts의 COLOR_WORDS) 중 팔레트(COLORS)에 없는 것은 가까운 팔레트 색으로 본다
const COLOR_ALIAS: Record<string, string> = {
  오프화이트: '화이트', 크림: '아이보리', 라이트베이지: '베이지', 오트밀: '베이지', 카멜: '브라운', 모카: '브라운', 올리브: '카키',
  연그레이: '그레이', 아쿠아블루: '스카이블루', 라이트블루: '스카이블루', 데님: '중청', 빈티지연청: '연청', 핫핑크: '핑크', 인디핑크: '핑크',
  와인: '버건디', 다크퍼플: '퍼플', 옐로우: '옐로', 오렌지: '옐로',
  BLACK: '블랙', WHITE: '화이트', IVORY: '아이보리', BEIGE: '베이지', GRAY: '그레이', GREY: '그레이', NAVY: '네이비', PINK: '핑크', BROWN: '브라운',
};

/** 팔레트 순서(무채색 → 뉴트럴 → 블루 → 그 밖의 색)에서의 자리. 색을 모르면 맨 뒤 */
export function colorRank(it: Item): number {
  const c = colorOf(it);
  const i = (COLORS as readonly string[]).indexOf(COLOR_ALIAS[c] ?? c);
  return i < 0 ? COLORS.length : i;
}

const byName = (a: Item, b: Item) => a.name.localeCompare(b.name, 'ko');
/** 등록(찜한 옷은 찜한) 시각. 모르면 0 */
const addedAt = (it: Item) => (it.created_at && Date.parse(it.created_at)) || 0;
const segRank = (it: Item) => CATS.findIndex(c => c[0] === it.seg);
/** 오름차순 비교 (내림차순은 뒤집는다) */
const ASC: Record<Exclude<SortKey, 'shelf'>, (a: Item, b: Item) => number> = {
  bought: (a, b) => String(a.bought_at || '').localeCompare(String(b.bought_at || '')) || byName(a, b),
  // 같은 때 넣은 옷과 시각이 없는 옷(로컬 모드)은 번호로 가린다. 새로 넣은 옷일수록 번호가 크다
  added: (a, b) => addedAt(a) - addedAt(b) || a.id - b.id,
  category: (a, b) => segRank(a) - segRank(b) || colorRank(a) - colorRank(b) || byName(a, b),
  color: (a, b) => colorRank(a) - colorRank(b) || byName(a, b),
  name: byName,
};

/**
 * 정렬한 새 배열. 진열 순서는 받은 순서(거꾸로면 뒤집는다)에서 찜한 옷을 맨 앞, 수거함 옷(resting)을 맨 끝에 둔다.
 * 다른 기준은 찜 · 수거함을 가르지 않고 섞는다. 구매일을 모르는 옷(찜한 옷 포함)은 방향과 상관없이 맨 끝에 둔다
 */
export function sortItems(items: Item[], sort: Sort, resting: ReadonlySet<number>): Item[] {
  if (sort.key === 'shelf') {
    const all = sort.dir === 'desc' ? [...items].reverse() : items;
    const place = (it: Item) => (isCandidate(it) ? 0 : resting.has(it.id) ? 2 : 1);
    return [0, 1, 2].flatMap(n => all.filter(it => place(it) === n));
  }
  const cmp = ASC[sort.key], m = sort.dir === 'desc' ? -1 : 1;
  const sorted = [...items].sort((a, b) => m * cmp(a, b));
  return sort.key === 'bought' ? [...sorted.filter(it => it.bought_at), ...sorted.filter(it => !it.bought_at)] : sorted;
}
