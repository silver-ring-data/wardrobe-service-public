import type { COLORS } from '../attr-options';

type Color = (typeof COLORS)[number];
/**
 * 구매 상담에서 비슷한 색으로 보는 묶음 (2026-12-26 주인: 핑크 베이지 코트와 아이보리 코트를 색 이름이 달라 겹치지 않는 옷으로 봤다).
 * 한 색이 두 묶음에 들 수 있다. 묶음이 같아도 색 이름이 다르면 「거의 같은 옷」으로는 보지 않는다. 멀티는 묶음에 없고, 작업자 프롬프트가 사진으로 배색을 견준 때만 같은 계열로 보게 한다
 */
export const COLOR_GROUPS: { colors: Color[]; note?: string }[] = [
  // 무채색과 옅은 색은 색상 차이가 거의 없어 밝기와 따뜻함으로 더 잘게 나눈다 (2026-12-26 주인)
  { colors: ['화이트', '아이보리'] },
  { colors: ['아이보리', '베이지', '핑크'], note: '핑크는 핑크 베이지처럼 옅고 차분한 것만. 진하거나 선명한 핑크는 넣지 않는다' },
  { colors: ['블랙', '차콜', '흑청'] },
  { colors: ['차콜', '그레이'], note: '차콜에 가까운 짙은 그레이만' },
  { colors: ['그레이', '실버'], note: '밝은 그레이만' },
  // 색이 뚜렷한 쪽은 색상으로 나눈다
  { colors: ['브라운', '카키'] },
  { colors: ['네이비', '진청'] },
  { colors: ['블루', '중청'] },
  { colors: ['스카이블루', '연청'] },
  { colors: ['레드', '버건디'] },
  { colors: ['라벤더', '퍼플'] },
  { colors: ['민트', '그린'] },
  { colors: ['골드', '로즈골드'] },
];
export const sameColorGroup = (a: string, b: string) => COLOR_GROUPS.some(g => (g.colors as string[]).includes(a) && (g.colors as string[]).includes(b));
/** 작업자 프롬프트에 넣는 색 묶음 */
export const COLOR_GROUP_TEXT = COLOR_GROUPS.map(g => g.colors.join('·') + (g.note ? `(${g.note})` : '')).join(' / ');
