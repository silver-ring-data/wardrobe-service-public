// 코디 추천의 팔레트: 주인이 고르는 색 조합. 화면 · 서버 · 작업자(scripts/auto-register)가 같은 목록을 쓴다.
// 작업자가 바로 불러 쓰므로 '@/' 경로를 쓰지 않는다. key는 의뢰(input.palette)에 저장되므로 바꾸지 않는다.
import type { COLORS } from './attr-options';

type Color = (typeof COLORS)[number];
/** 테마 순서와 이름. season은 시즌마다 색과 이름을 함께 바꾼다 (다음: 2027 S/S) */
export const PALETTE_THEMES = { season: '26 F/W', modern: '모던', classic: '클래식', romantic: '로맨틱', elegance: '엘레강스', natural: '내추럴', casual: '캐주얼' } as const;
export type PaletteTheme = keyof typeof PALETTE_THEMES;
export type Palette = { key: string; theme: PaletteTheme; colors: readonly Color[] };
/**
 * 테마별 대표 색. 옷장에 그 색이 있는지와 상관없이 모두 보인다 (2026-12-25 주인).
 * - 26 F/W: 팬톤 뉴욕 패션위크 A/W 2026/27 · WGSN×Coloro · 런던 런웨이와 2026년 9월 국내 검색에서 함께 꼽힌 색
 *   (정리: https://home.buy-now.kr/blog/articles/2026fw-trend-color)
 * - 나머지 테마: 의류학 문헌 13권의 이미지별 색을 센 연구 (박숙현 외, 「패션 이미지별 평가용어, 색상 및 분류체계」, 한국생활과학회지 12(4), 2003)
 * 그 색을 COLORS의 이름으로 옮기고, 받쳐 주는 기본색을 더해 세 색씩 묶은 것은 이 서비스에서 정했다.
 * 색 묶음은 전체에서 겹치지 않게 둔다 (전표의 이름으로 되찾는다)
 */
export const PALETTES: readonly Palette[] = [
  // 올해 가을 · 겨울에 함께 꼽힌 버건디 · 퍼플 · 카키 · 브라운
  { key: 'wine-gray-ivory', theme: 'season', colors: ['버건디', '그레이', '아이보리'] },
  { key: 'purple-gray-black', theme: 'season', colors: ['퍼플', '그레이', '블랙'] },
  { key: 'khaki-brown-ivory', theme: 'season', colors: ['카키', '브라운', '아이보리'] },
  // 무채색과 차가운 색
  { key: 'black-gray-white', theme: 'modern', colors: ['블랙', '그레이', '화이트'] },
  { key: 'navy-gray-white', theme: 'modern', colors: ['네이비', '그레이', '화이트'] },
  { key: 'charcoal-gray-sky', theme: 'modern', colors: ['차콜', '그레이', '스카이블루'] },
  // 감색 · 와인 · 갈색 · 짙은 초록
  { key: 'wine-navy-ivory', theme: 'classic', colors: ['버건디', '네이비', '아이보리'] },
  { key: 'navy-beige-white', theme: 'classic', colors: ['네이비', '베이지', '화이트'] },
  { key: 'green-brown-ivory', theme: 'classic', colors: ['그린', '브라운', '아이보리'] },
  // 흰색 · 분홍 · 파스텔
  { key: 'pink-white-sky', theme: 'romantic', colors: ['핑크', '화이트', '스카이블루'] },
  { key: 'pink-ivory-lavender', theme: 'romantic', colors: ['핑크', '아이보리', '라벤더'] },
  { key: 'sky-ivory-yellow', theme: 'romantic', colors: ['스카이블루', '아이보리', '옐로'] },
  // 회색 기운의 색 · 옅은 색 · 자주
  { key: 'gray-pink-ivory', theme: 'elegance', colors: ['그레이', '핑크', '아이보리'] },
  { key: 'wine-beige-gray', theme: 'elegance', colors: ['버건디', '베이지', '그레이'] },
  { key: 'lavender-gray-white', theme: 'elegance', colors: ['라벤더', '그레이', '화이트'] },
  // 흙빛: 갈색 · 베이지 · 아이보리 · 카키
  { key: 'brown-beige-ivory', theme: 'natural', colors: ['브라운', '베이지', '아이보리'] },
  { key: 'khaki-beige-ivory', theme: 'natural', colors: ['카키', '베이지', '아이보리'] },
  { key: 'green-beige-ivory', theme: 'natural', colors: ['그린', '베이지', '아이보리'] },
  // 선명한 빨강 · 노랑 · 푸른색과 데님
  { key: 'red-blue-white', theme: 'casual', colors: ['레드', '블루', '화이트'] },
  { key: 'denim-white-black', theme: 'casual', colors: ['중청', '화이트', '블랙'] },
  { key: 'yellow-navy-white', theme: 'casual', colors: ['옐로', '네이비', '화이트'] },
];
export const paletteOf = (key: unknown): Palette | undefined => PALETTES.find(p => p.key === key);
const labelOf = (p: Palette) => `${PALETTE_THEMES[p.theme]} (${p.colors.join(' · ')})`;
/** 전표 · 의뢰서에 적는 이름: 「로맨틱 (핑크 · 화이트 · 스카이블루)」 */
export const paletteLabel = (key: unknown): string => { const p = paletteOf(key); return p ? labelOf(p) : ''; };
const colorsIn = (label = '') => label.replace(/^.*\(|\)$/g, '');
/** 전표에 적힌 이름으로 되찾는다 (같은 조건으로 다시 맡길 때, 전표의 견본). 시즌 이름이 바뀌어도 찾도록 색만 견준다 */
export const paletteByLabel = (label?: string): string | undefined => PALETTES.find(p => p.colors.join(' · ') === colorsIn(label))?.key;
