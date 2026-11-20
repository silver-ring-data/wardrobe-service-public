// 옷장 정렬: 기준(key)과 방향(dir). 진열 보기와 목록 보기가 같은 정렬을 쓴다.
import { COLORS } from './attr-options';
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
const segRank = (it: Item) => CATS.findIndex(c => c[0] === it.seg);
/** 오름차순 비교 (내림차순은 뒤집는다) */
const ASC: Record<Exclude<SortKey, 'shelf'>, (a: Item, b: Item) => number> = {
  bought: (a, b) => String(a.bought_at || '').localeCompare(String(b.bought_at || '')) || byName(a, b),
  // 새로 넣은 옷일수록 번호가 크다
  added: (a, b) => a.id - b.id,
  category: (a, b) => segRank(a) - segRank(b) || colorRank(a) - colorRank(b) || byName(a, b),
  color: (a, b) => colorRank(a) - colorRank(b) || byName(a, b),
  name: byName,
};

/** 정렬한 새 배열. 진열 순서는 받은 순서 그대로(거꾸로면 뒤집는다) */
export function sortItems(items: Item[], sort: Sort): Item[] {
  if (sort.key === 'shelf') return sort.dir === 'desc' ? [...items].reverse() : items;
  const cmp = ASC[sort.key], m = sort.dir === 'desc' ? -1 : 1;
  return [...items].sort((a, b) => m * cmp(a, b));
}
