// 코디 추천의 팔레트: 주인이 고르는 색 조합. 화면 · 서버 · 작업자(scripts/auto-register)가 같은 목록을 쓴다.
// 작업자가 바로 불러 쓰므로 '@/' 경로를 쓰지 않는다. key는 의뢰(input.palette)에 저장되므로 바꾸지 않는다.
import type { COLORS } from './attr-options';
import { seasonClash, seasonSet } from './ai/rules';
import { colorOf, role, type Item } from './wardrobe';

type Color = (typeof COLORS)[number];
/** 테마 순서와 이름. 옷의 스타일 분류(src/lib/styles.ts)와 같은 말을 쓴다 */
export const PALETTE_THEMES = { modern: '모던', classic: '클래식', romantic: '로맨틱', elegance: '엘레강스', natural: '내추럴', casual: '캐주얼' } as const;
export type PaletteTheme = keyof typeof PALETTE_THEMES;
export type Palette = { key: string; theme: PaletteTheme; colors: readonly Color[] };
/**
 * 테마별 대표 색. 테마마다 어떤 색을 쓰는지는 의류학 문헌 13권의 이미지별 색을 센 연구를 따른다:
 * 박숙현 외, 「패션 이미지별 평가용어, 색상 및 분류체계」, 한국생활과학회지 12(4), 2003 (표 6과 본문의 부적절한 색 정리).
 * 그 색을 COLORS의 이름으로 옮기고 두세 색씩 묶은 것은 이 서비스에서 정했다. 색 묶음은 전체에서 겹치지 않게 둔다 (paletteByLabel)
 */
export const PALETTES: readonly Palette[] = [
  // 모던: 무채색과 차가운 색
  { key: 'black-white', theme: 'modern', colors: ['블랙', '화이트'] },
  { key: 'black-gray-white', theme: 'modern', colors: ['블랙', '그레이', '화이트'] },
  { key: 'charcoal-gray', theme: 'modern', colors: ['차콜', '그레이'] },
  { key: 'black-gray-blue', theme: 'modern', colors: ['블랙', '그레이', '블루'] },
  { key: 'navy-gray-white', theme: 'modern', colors: ['네이비', '그레이', '화이트'] },
  { key: 'charcoal-sky', theme: 'modern', colors: ['차콜', '스카이블루'] },
  { key: 'blackdenim-gray', theme: 'modern', colors: ['흑청', '그레이'] },
  // 클래식: 갈색 · 와인 · 겨자 · 짙은 초록 · 감색
  { key: 'wine-black', theme: 'classic', colors: ['버건디', '블랙'] },
  { key: 'brown-black', theme: 'classic', colors: ['브라운', '블랙'] },
  { key: 'wine-navy', theme: 'classic', colors: ['버건디', '네이비'] },
  { key: 'wine-brown', theme: 'classic', colors: ['버건디', '브라운'] },
  { key: 'navy-brown', theme: 'classic', colors: ['네이비', '브라운'] },
  { key: 'green-brown', theme: 'classic', colors: ['그린', '브라운'] },
  { key: 'yellow-brown', theme: 'classic', colors: ['옐로', '브라운'] },
  { key: 'navy-ivory', theme: 'classic', colors: ['네이비', '아이보리'] },
  // 로맨틱: 흰색 · 분홍 · 파스텔
  { key: 'pink-ivory', theme: 'romantic', colors: ['핑크', '아이보리'] },
  { key: 'pink-white', theme: 'romantic', colors: ['핑크', '화이트'] },
  { key: 'pink-sky', theme: 'romantic', colors: ['핑크', '스카이블루'] },
  { key: 'sky-ivory', theme: 'romantic', colors: ['스카이블루', '아이보리'] },
  { key: 'pink-lavender', theme: 'romantic', colors: ['핑크', '라벤더'] },
  { key: 'lightdenim-pink', theme: 'romantic', colors: ['연청', '핑크'] },
  { key: 'lavender-ivory', theme: 'romantic', colors: ['라벤더', '아이보리'] },
  // 엘레강스: 회색 기운의 색 · 옅은 색 · 자주
  { key: 'gray-pink', theme: 'elegance', colors: ['그레이', '핑크'] },
  { key: 'gray-beige', theme: 'elegance', colors: ['그레이', '베이지'] },
  { key: 'wine-gray', theme: 'elegance', colors: ['버건디', '그레이'] },
  { key: 'wine-beige', theme: 'elegance', colors: ['버건디', '베이지'] },
  { key: 'lavender-gray', theme: 'elegance', colors: ['라벤더', '그레이'] },
  { key: 'brown-gray', theme: 'elegance', colors: ['브라운', '그레이'] },
  { key: 'mint-gray', theme: 'elegance', colors: ['민트', '그레이'] },
  { key: 'navy-beige', theme: 'elegance', colors: ['네이비', '베이지'] },
  // 내추럴: 흙빛: 갈색 · 베이지 · 아이보리 · 카키
  { key: 'brown-beige-ivory', theme: 'natural', colors: ['브라운', '베이지', '아이보리'] },
  { key: 'beige-ivory', theme: 'natural', colors: ['베이지', '아이보리'] },
  { key: 'brown-ivory', theme: 'natural', colors: ['브라운', '아이보리'] },
  { key: 'khaki-ivory', theme: 'natural', colors: ['카키', '아이보리'] },
  { key: 'khaki-beige', theme: 'natural', colors: ['카키', '베이지'] },
  { key: 'khaki-brown', theme: 'natural', colors: ['카키', '브라운'] },
  { key: 'green-ivory', theme: 'natural', colors: ['그린', '아이보리'] },
  // 캐주얼: 빨강 · 노랑 · 초록 · 보라 · 푸른색과 데님
  { key: 'blue-white', theme: 'casual', colors: ['블루', '화이트'] },
  { key: 'blue-black', theme: 'casual', colors: ['블루', '블랙'] },
  { key: 'red-black', theme: 'casual', colors: ['레드', '블랙'] },
  { key: 'denim-white', theme: 'casual', colors: ['중청', '화이트'] },
  { key: 'denim-ivory', theme: 'casual', colors: ['중청', '아이보리'] },
  { key: 'deepdenim-black', theme: 'casual', colors: ['진청', '블랙'] },
  { key: 'lightdenim-white', theme: 'casual', colors: ['연청', '화이트'] },
  { key: 'purple-black', theme: 'casual', colors: ['퍼플', '블랙'] },
  { key: 'khaki-black', theme: 'casual', colors: ['카키', '블랙'] },
  { key: 'green-black', theme: 'casual', colors: ['그린', '블랙'] },
  { key: 'red-deepdenim', theme: 'casual', colors: ['레드', '진청'] },
  { key: 'yellow-blue', theme: 'casual', colors: ['옐로', '블루'] },
];
/** 한 테마에 보이는 조합 수 */
export const PALETTE_SHOW = 2;
export const paletteOf = (key: unknown): Palette | undefined => PALETTES.find(p => p.key === key);
const labelOf = (p: Palette) => `${PALETTE_THEMES[p.theme]} (${p.colors.join(' · ')})`;
/** 전표 · 의뢰서에 적는 이름: 「로맨틱 (핑크 · 아이보리)」 */
export const paletteLabel = (key: unknown): string => { const p = paletteOf(key); return p ? labelOf(p) : ''; };
/** 전표에 적힌 이름으로 되찾는다 (같은 조건으로 다시 맡길 때, 전표의 견본) */
export const paletteByLabel = (label?: string): string | undefined => PALETTES.find(p => labelOf(p) === label)?.key;

type Wear = Pick<Item, 'id' | 'seg' | 'name' | 'option' | 'attrs'> & { hidden?: boolean };
const colorsOf = (it: Wear) => colorOf(it as Item).split(',').map(c => c.trim()).filter(Boolean);
/** 색을 맞추는 자리 (신발 · 가방 · 소품은 보지 않는다) */
const isMain = (it: Wear) => ['outer', 'dress', 'top', 'bottom'].includes(role(it));
const seasonOf = (month: number) => (month >= 3 && month <= 5 ? '봄' : month <= 8 && month >= 6 ? '여름' : month >= 9 && month <= 11 ? '가을' : '겨울');

/**
 * 이번 코디에 권할 색 조합. 넣을 옷의 색이 들고, 그 달에 입을 옷장 옷으로 한 벌(상의+하의 또는 원피스)이 되고 보이는 색의 옷이 모두 있는 것만,
 * 테마마다 세 코디가 같은 옷으로 몰리지 않게 가장 적은 색의 옷도 넉넉한 순서로 고른다. 맞는 조합이 없는 테마는 뺀다. 이미 고른 조합(picked)은 늘 함께 보인다
 */
export function palettesFor(closet: Wear[], o: { chosen?: number[]; month: number; picked?: string }): { theme: PaletteTheme; list: Palette[] }[] {
  const base = closet.filter(it => o.chosen?.includes(it.id) && isMain(it));
  const baseColors = new Set(base.flatMap(colorsOf));
  const rest = closet.filter(it => {
    if (it.hidden || !isMain(it) || o.chosen?.includes(it.id)) return false;
    // 넣을 옷이 철이 다르면 그 옷의 계절을 따른다 (코디 규칙과 같다)
    if (base.length) return !base.some(b => seasonClash(b.attrs?.season, it.attrs?.season)) && (base.some(b => !seasonSet(b.attrs?.season)?.has(seasonOf(o.month))) || (seasonSet(it.attrs?.season)?.has(seasonOf(o.month)) ?? true));
    return seasonSet(it.attrs?.season)?.has(seasonOf(o.month)) ?? true;
  });
  const has = (r: string) => base.some(b => role(b) === r);
  const scored = PALETTES.flatMap(p => {
    const inP = (it: Wear) => colorsOf(it).some(c => (p.colors as readonly string[]).includes(c));
    const fit = rest.filter(inP), n = (r: string) => fit.filter(it => role(it) === r).length;
    const tops = has('top') ? 1 : n('top'), bottoms = has('bottom') ? 1 : n('bottom'), dresses = has('dress') ? 1 : has('top') || has('bottom') ? 0 : n('dress');
    const sets = has('dress') ? 1 : tops * bottoms + dresses;
    // 조합에서 옷이 가장 적은 색의 벌 수 (넣을 옷이 이미 채운 색은 세지 않는다)
    const least = Math.min(8, ...p.colors.filter(c => !baseColors.has(c)).map(c => fit.filter(it => colorsOf(it).includes(c)).length));
    const hit = p.colors.filter(c => baseColors.has(c)).length;
    if (!sets || !least || (baseColors.size && !hit)) return [];
    // 옷 수가 많은 무채색만 앞서지 않게 벌 수는 완만하게 더한다
    return [{ p, score: hit * 2 + Math.log2(1 + least) * 2 + Math.log2(1 + sets + n('outer')) / 2 }];
  });
  scored.sort((a, b) => b.score - a.score);
  const picked = paletteOf(o.picked);
  return (Object.keys(PALETTE_THEMES) as PaletteTheme[]).flatMap(theme => {
    const top = scored.filter(x => x.p.theme === theme).slice(0, PALETTE_SHOW).map(x => x.p);
    const list = picked?.theme === theme && !top.includes(picked) ? [...top.slice(0, PALETTE_SHOW - 1), picked] : top;
    return list.length ? [{ theme, list }] : [];
  });
}
