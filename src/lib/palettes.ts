// 코디 추천의 팔레트: 주인이 고르는 색 조합. 화면 · 서버 · 작업자(scripts/auto-register)가 같은 목록을 쓴다.
// 작업자가 바로 불러 쓰므로 '@/' 경로를 쓰지 않는다. key는 의뢰(input.palette)에 저장되므로 바꾸지 않는다.
import type { COLORS } from './attr-options';

type Color = (typeof COLORS)[number];
/** 테마 순서와 이름. season은 시즌마다 색과 이름을 함께 바꾼다 (다음: 2027 S/S) */
export const PALETTE_THEMES = { season: '26 F/W', modern: '모던', classic: '클래식', romantic: '로맨틱', elegance: '엘레강스', natural: '내추럴', casual: '캐주얼' } as const;
export type PaletteTheme = keyof typeof PALETTE_THEMES;
export type Palette = { key: string; theme: PaletteTheme; colors: readonly Color[] };
/**
 * 테마별 대표 색, 테마마다 열다섯 조합 (서식이 다섯 칸씩 세 줄이다). 옷장에 그 색이 있는지와 상관없이 모두 보인다 (2026-12-25 주인).
 * - 26 F/W: 팬톤 뉴욕 패션위크 A/W 2026/27 · WGSN×Coloro · 런던 런웨이와 2026년 9월 국내 검색에서 함께 꼽힌 색
 *   (정리: https://home.buy-now.kr/blog/articles/2026fw-trend-color)
 * - 나머지 테마: 의류학 문헌 13권의 이미지별 색을 센 연구 (박숙현 외, 「패션 이미지별 평가용어, 색상 및 분류체계」, 한국생활과학회지 12(4), 2003)
 * 그 색을 COLORS의 이름으로 옮기고, 받쳐 주는 기본색을 더해 세 색씩 묶은 것은 이 서비스에서 정했다.
 * 색 묶음은 전체에서 겹치지 않게 둔다 (전표의 이름으로 되찾는다)
 */
export const PALETTES: readonly Palette[] = [
  // 올해 가을 · 겨울에 함께 꼽힌 버건디 · 퍼플 · 카키 · 브라운과 런웨이의 레드
  { key: 'wine-gray-ivory', theme: 'season', colors: ['버건디', '그레이', '아이보리'] },
  { key: 'wine-brown-ivory', theme: 'season', colors: ['버건디', '브라운', '아이보리'] },
  { key: 'wine-khaki-beige', theme: 'season', colors: ['버건디', '카키', '베이지'] },
  { key: 'wine-charcoal-pink', theme: 'season', colors: ['버건디', '차콜', '핑크'] },
  { key: 'wine-purple-gray', theme: 'season', colors: ['버건디', '퍼플', '그레이'] },
  { key: 'purple-gray-black', theme: 'season', colors: ['퍼플', '그레이', '블랙'] },
  { key: 'purple-brown-beige', theme: 'season', colors: ['퍼플', '브라운', '베이지'] },
  { key: 'purple-khaki-ivory', theme: 'season', colors: ['퍼플', '카키', '아이보리'] },
  { key: 'purple-navy-gray', theme: 'season', colors: ['퍼플', '네이비', '그레이'] },
  { key: 'khaki-brown-ivory', theme: 'season', colors: ['카키', '브라운', '아이보리'] },
  { key: 'khaki-brown-black', theme: 'season', colors: ['카키', '브라운', '블랙'] },
  { key: 'khaki-wine-black', theme: 'season', colors: ['카키', '버건디', '블랙'] },
  { key: 'brown-gray-sky', theme: 'season', colors: ['브라운', '그레이', '스카이블루'] },
  { key: 'brown-wine-pink', theme: 'season', colors: ['브라운', '버건디', '핑크'] },
  { key: 'red-brown-gray', theme: 'season', colors: ['레드', '브라운', '그레이'] },
  // 무채색과 차가운 색
  { key: 'black-gray-white', theme: 'modern', colors: ['블랙', '그레이', '화이트'] },
  { key: 'black-charcoal-gray', theme: 'modern', colors: ['블랙', '차콜', '그레이'] },
  { key: 'charcoal-gray-white', theme: 'modern', colors: ['차콜', '그레이', '화이트'] },
  { key: 'black-ivory-gray', theme: 'modern', colors: ['블랙', '아이보리', '그레이'] },
  { key: 'black-charcoal-ivory', theme: 'modern', colors: ['블랙', '차콜', '아이보리'] },
  { key: 'navy-gray-white', theme: 'modern', colors: ['네이비', '그레이', '화이트'] },
  { key: 'navy-black-white', theme: 'modern', colors: ['네이비', '블랙', '화이트'] },
  { key: 'navy-charcoal-gray', theme: 'modern', colors: ['네이비', '차콜', '그레이'] },
  { key: 'blue-black-gray', theme: 'modern', colors: ['블루', '블랙', '그레이'] },
  { key: 'blue-charcoal-white', theme: 'modern', colors: ['블루', '차콜', '화이트'] },
  { key: 'sky-charcoal-gray', theme: 'modern', colors: ['스카이블루', '차콜', '그레이'] },
  { key: 'sky-black-white', theme: 'modern', colors: ['스카이블루', '블랙', '화이트'] },
  { key: 'sky-navy-gray', theme: 'modern', colors: ['스카이블루', '네이비', '그레이'] },
  { key: 'blackdenim-gray-white', theme: 'modern', colors: ['흑청', '그레이', '화이트'] },
  { key: 'blackdenim-black-charcoal', theme: 'modern', colors: ['흑청', '블랙', '차콜'] },
  // 감색 · 와인 · 갈색 · 겨자 · 짙은 초록
  { key: 'wine-navy-ivory', theme: 'classic', colors: ['버건디', '네이비', '아이보리'] },
  { key: 'wine-navy-gray', theme: 'classic', colors: ['버건디', '네이비', '그레이'] },
  { key: 'wine-black-beige', theme: 'classic', colors: ['버건디', '블랙', '베이지'] },
  { key: 'wine-green-ivory', theme: 'classic', colors: ['버건디', '그린', '아이보리'] },
  { key: 'navy-beige-white', theme: 'classic', colors: ['네이비', '베이지', '화이트'] },
  { key: 'navy-brown-ivory', theme: 'classic', colors: ['네이비', '브라운', '아이보리'] },
  { key: 'navy-brown-beige', theme: 'classic', colors: ['네이비', '브라운', '베이지'] },
  { key: 'navy-green-ivory', theme: 'classic', colors: ['네이비', '그린', '아이보리'] },
  { key: 'green-brown-ivory', theme: 'classic', colors: ['그린', '브라운', '아이보리'] },
  { key: 'green-brown-beige', theme: 'classic', colors: ['그린', '브라운', '베이지'] },
  { key: 'green-navy-wine', theme: 'classic', colors: ['그린', '네이비', '버건디'] },
  { key: 'yellow-brown-navy', theme: 'classic', colors: ['옐로', '브라운', '네이비'] },
  { key: 'yellow-brown-ivory', theme: 'classic', colors: ['옐로', '브라운', '아이보리'] },
  { key: 'brown-black-ivory', theme: 'classic', colors: ['브라운', '블랙', '아이보리'] },
  { key: 'wine-yellow-navy', theme: 'classic', colors: ['버건디', '옐로', '네이비'] },
  // 흰색 · 분홍 · 파스텔
  { key: 'pink-white-sky', theme: 'romantic', colors: ['핑크', '화이트', '스카이블루'] },
  { key: 'pink-ivory-lavender', theme: 'romantic', colors: ['핑크', '아이보리', '라벤더'] },
  { key: 'pink-white-ivory', theme: 'romantic', colors: ['핑크', '화이트', '아이보리'] },
  { key: 'pink-white-lavender', theme: 'romantic', colors: ['핑크', '화이트', '라벤더'] },
  { key: 'pink-ivory-sky', theme: 'romantic', colors: ['핑크', '아이보리', '스카이블루'] },
  { key: 'pink-ivory-mint', theme: 'romantic', colors: ['핑크', '아이보리', '민트'] },
  { key: 'pink-white-yellow', theme: 'romantic', colors: ['핑크', '화이트', '옐로'] },
  { key: 'pink-lavender-sky', theme: 'romantic', colors: ['핑크', '라벤더', '스카이블루'] },
  { key: 'lightdenim-pink-white', theme: 'romantic', colors: ['연청', '핑크', '화이트'] },
  { key: 'lightdenim-pink-ivory', theme: 'romantic', colors: ['연청', '핑크', '아이보리'] },
  { key: 'sky-ivory-yellow', theme: 'romantic', colors: ['스카이블루', '아이보리', '옐로'] },
  { key: 'sky-white-lavender', theme: 'romantic', colors: ['스카이블루', '화이트', '라벤더'] },
  { key: 'lavender-ivory-yellow', theme: 'romantic', colors: ['라벤더', '아이보리', '옐로'] },
  { key: 'lavender-white-mint', theme: 'romantic', colors: ['라벤더', '화이트', '민트'] },
  { key: 'mint-ivory-yellow', theme: 'romantic', colors: ['민트', '아이보리', '옐로'] },
  // 회색 기운의 색 · 옅은 색 · 자주
  { key: 'gray-pink-ivory', theme: 'elegance', colors: ['그레이', '핑크', '아이보리'] },
  { key: 'gray-pink-white', theme: 'elegance', colors: ['그레이', '핑크', '화이트'] },
  { key: 'gray-pink-beige', theme: 'elegance', colors: ['그레이', '핑크', '베이지'] },
  { key: 'wine-beige-gray', theme: 'elegance', colors: ['버건디', '베이지', '그레이'] },
  { key: 'wine-beige-ivory', theme: 'elegance', colors: ['버건디', '베이지', '아이보리'] },
  { key: 'wine-pink-gray', theme: 'elegance', colors: ['버건디', '핑크', '그레이'] },
  { key: 'wine-pink-ivory', theme: 'elegance', colors: ['버건디', '핑크', '아이보리'] },
  { key: 'lavender-gray-white', theme: 'elegance', colors: ['라벤더', '그레이', '화이트'] },
  { key: 'lavender-gray-ivory', theme: 'elegance', colors: ['라벤더', '그레이', '아이보리'] },
  { key: 'lavender-beige-ivory', theme: 'elegance', colors: ['라벤더', '베이지', '아이보리'] },
  { key: 'purple-lavender-gray', theme: 'elegance', colors: ['퍼플', '라벤더', '그레이'] },
  { key: 'mint-gray-white', theme: 'elegance', colors: ['민트', '그레이', '화이트'] },
  { key: 'beige-gray-white', theme: 'elegance', colors: ['베이지', '그레이', '화이트'] },
  { key: 'brown-gray-pink', theme: 'elegance', colors: ['브라운', '그레이', '핑크'] },
  { key: 'brown-beige-gray', theme: 'elegance', colors: ['브라운', '베이지', '그레이'] },
  // 흙빛: 갈색 · 베이지 · 아이보리 · 카키
  { key: 'brown-beige-ivory', theme: 'natural', colors: ['브라운', '베이지', '아이보리'] },
  { key: 'khaki-beige-ivory', theme: 'natural', colors: ['카키', '베이지', '아이보리'] },
  { key: 'green-beige-ivory', theme: 'natural', colors: ['그린', '베이지', '아이보리'] },
  { key: 'brown-beige-white', theme: 'natural', colors: ['브라운', '베이지', '화이트'] },
  { key: 'brown-khaki-beige', theme: 'natural', colors: ['브라운', '카키', '베이지'] },
  { key: 'khaki-beige-white', theme: 'natural', colors: ['카키', '베이지', '화이트'] },
  { key: 'khaki-ivory-white', theme: 'natural', colors: ['카키', '아이보리', '화이트'] },
  { key: 'beige-ivory-white', theme: 'natural', colors: ['베이지', '아이보리', '화이트'] },
  { key: 'green-khaki-ivory', theme: 'natural', colors: ['그린', '카키', '아이보리'] },
  { key: 'green-khaki-beige', theme: 'natural', colors: ['그린', '카키', '베이지'] },
  { key: 'green-brown-khaki', theme: 'natural', colors: ['그린', '브라운', '카키'] },
  { key: 'yellow-beige-ivory', theme: 'natural', colors: ['옐로', '베이지', '아이보리'] },
  { key: 'yellow-khaki-ivory', theme: 'natural', colors: ['옐로', '카키', '아이보리'] },
  { key: 'yellow-brown-beige', theme: 'natural', colors: ['옐로', '브라운', '베이지'] },
  { key: 'brown-ivory-white', theme: 'natural', colors: ['브라운', '아이보리', '화이트'] },
  // 선명한 빨강 · 노랑 · 초록 · 보라 · 푸른색과 데님
  { key: 'red-blue-white', theme: 'casual', colors: ['레드', '블루', '화이트'] },
  { key: 'red-navy-white', theme: 'casual', colors: ['레드', '네이비', '화이트'] },
  { key: 'red-gray-black', theme: 'casual', colors: ['레드', '그레이', '블랙'] },
  { key: 'red-denim-white', theme: 'casual', colors: ['레드', '중청', '화이트'] },
  { key: 'yellow-navy-white', theme: 'casual', colors: ['옐로', '네이비', '화이트'] },
  { key: 'yellow-blue-white', theme: 'casual', colors: ['옐로', '블루', '화이트'] },
  { key: 'yellow-gray-denim', theme: 'casual', colors: ['옐로', '그레이', '중청'] },
  { key: 'green-white-navy', theme: 'casual', colors: ['그린', '화이트', '네이비'] },
  { key: 'green-denim-ivory', theme: 'casual', colors: ['그린', '중청', '아이보리'] },
  { key: 'purple-gray-denim', theme: 'casual', colors: ['퍼플', '그레이', '중청'] },
  { key: 'purple-black-white', theme: 'casual', colors: ['퍼플', '블랙', '화이트'] },
  { key: 'denim-white-black', theme: 'casual', colors: ['중청', '화이트', '블랙'] },
  { key: 'denim-white-gray', theme: 'casual', colors: ['중청', '화이트', '그레이'] },
  { key: 'lightdenim-white-gray', theme: 'casual', colors: ['연청', '화이트', '그레이'] },
  { key: 'deepdenim-white-red', theme: 'casual', colors: ['진청', '화이트', '레드'] },
];
export const paletteOf = (key: unknown): Palette | undefined => PALETTES.find(p => p.key === key);
const labelOf = (p: Palette) => `${PALETTE_THEMES[p.theme]} (${p.colors.join(' · ')})`;
/** 전표 · 의뢰서에 적는 이름: 「로맨틱 (핑크 · 화이트 · 스카이블루)」 */
export const paletteLabel = (key: unknown): string => { const p = paletteOf(key); return p ? labelOf(p) : ''; };
const colorsIn = (label = '') => label.replace(/^.*\(|\)$/g, '');
/** 전표에 적힌 이름으로 되찾는다 (같은 조건으로 다시 맡길 때, 전표의 견본). 시즌 이름이 바뀌어도 찾도록 색만 견준다 */
export const paletteByLabel = (label?: string): string | undefined => PALETTES.find(p => p.colors.join(' · ') === colorsIn(label))?.key;
