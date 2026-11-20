// 옷장 정렬. 목록 보기와 진열 보기가 같은 기준을 쓴다.
import { COLORS } from './attr-options';
import { CATS, colorOf, type Item } from './wardrobe';

export const SORTS: [string, string][] = [
  ['recent', '최근 구매순'], ['added', '최근 등록순'], ['category', '중분류순'], ['color', '색상순'], ['name', '상품명순'],
];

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
const SORT_FNS: Record<string, (a: Item, b: Item) => number> = {
  recent: (a, b) => String(b.bought_at || '').localeCompare(String(a.bought_at || '')) || byName(a, b),
  // 새로 넣은 옷일수록 번호가 크다
  added: (a, b) => b.id - a.id,
  category: (a, b) => segRank(a) - segRank(b) || colorRank(a) - colorRank(b) || byName(a, b),
  color: (a, b) => colorRank(a) - colorRank(b) || byName(a, b),
  name: byName,
};

/** key에 맞게 정렬한 새 배열. 모르는 key(진열 보기의 「진열 순서」 등)는 그대로 돌려준다 */
export function sortItems(items: Item[], key: string): Item[] {
  const fn = SORT_FNS[key];
  return fn ? [...items].sort(fn) : items;
}
