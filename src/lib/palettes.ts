// 코디 추천의 팔레트: 주인이 고르는 색 조합. 화면 · 서버 · 작업자(scripts/auto-register)가 같은 목록을 쓴다.
// 작업자가 바로 불러 쓰므로 '@/' 경로를 쓰지 않는다. key는 의뢰(input.palette)에 저장되므로 바꾸지 않는다.
import type { COLORS } from './attr-options';
import { seasonClash, seasonSet } from './ai/rules';
import { colorOf, role, type Item } from './wardrobe';

type Color = (typeof COLORS)[number];
export type Palette = { key: string; colors: readonly Color[] };
/** 함께 입기 좋은 색 조합 전체. 이 가운데 지금 옷장으로 한 벌이 되는 것만 골라 보인다 (palettesFor) */
export const PALETTES: readonly Palette[] = [
  { key: 'mono', colors: ['블랙', '아이보리'] },
  { key: 'rose', colors: ['핑크', '아이보리'] },
  { key: 'earth', colors: ['브라운', '베이지', '아이보리'] },
  { key: 'marine', colors: ['네이비', '스카이블루', '화이트'] },
  { key: 'wine', colors: ['버건디', '블랙'] },
  { key: 'ash', colors: ['그레이', '차콜', '핑크'] },
  { key: 'stone', colors: ['블랙', '그레이', '화이트'] },
  { key: 'blush', colors: ['블랙', '핑크'] },
  { key: 'winecream', colors: ['버건디', '아이보리', '그레이'] },
  { key: 'navycream', colors: ['네이비', '아이보리'] },
  { key: 'navygray', colors: ['네이비', '그레이', '화이트'] },
  { key: 'mocha', colors: ['브라운', '블랙'] },
  { key: 'mocharose', colors: ['브라운', '핑크', '아이보리'] },
  { key: 'sky', colors: ['스카이블루', '아이보리'] },
  { key: 'skygray', colors: ['스카이블루', '그레이', '차콜'] },
  { key: 'camel', colors: ['베이지', '블랙'] },
  { key: 'bluemono', colors: ['블루', '블랙', '화이트'] },
  { key: 'khaki', colors: ['카키', '아이보리', '브라운'] },
  { key: 'red', colors: ['레드', '블랙', '아이보리'] },
  { key: 'lavender', colors: ['라벤더', '그레이', '화이트'] },
  { key: 'purple', colors: ['퍼플', '블랙'] },
  { key: 'butter', colors: ['옐로', '아이보리', '브라운'] },
  { key: 'mint', colors: ['민트', '화이트'] },
  { key: 'forest', colors: ['그린', '아이보리', '브라운'] },
  { key: 'lightdenim', colors: ['연청', '아이보리', '핑크'] },
  { key: 'denim', colors: ['중청', '화이트', '블랙'] },
  { key: 'deepdenim', colors: ['진청', '아이보리', '브라운'] },
  { key: 'winerose', colors: ['버건디', '핑크', '아이보리'] },
  { key: 'winebeige', colors: ['버건디', '베이지'] },
  { key: 'navyrose', colors: ['네이비', '핑크'] },
  { key: 'navybeige', colors: ['네이비', '베이지'] },
  { key: 'bluecream', colors: ['블루', '아이보리'] },
  { key: 'bluegray', colors: ['블루', '그레이'] },
  { key: 'khakiblack', colors: ['카키', '블랙'] },
  { key: 'denimcream', colors: ['중청', '아이보리'] },
  { key: 'denimnavy', colors: ['중청', '네이비'] },
  { key: 'greenblack', colors: ['그린', '블랙'] },
  { key: 'blackdenim', colors: ['흑청', '그레이', '블랙'] },
];
/** 한 번에 보이는 조합 수 */
export const PALETTE_SHOW = 6;
export const paletteOf = (key: unknown): Palette | undefined => PALETTES.find(p => p.key === key);
export const paletteLabel = (key: unknown): string => paletteOf(key)?.colors.join(' · ') ?? '';
/** 전표에 적힌 이름으로 되찾는다 (같은 조건으로 다시 맡길 때) */
export const paletteByLabel = (label?: string): string | undefined => PALETTES.find(p => p.colors.join(' · ') === label)?.key;

type Wear = Pick<Item, 'id' | 'seg' | 'name' | 'option' | 'attrs'> & { hidden?: boolean };
const colorsOf = (it: Wear) => colorOf(it as Item).split(',').map(c => c.trim()).filter(Boolean);
/** 색을 맞추는 자리 (신발 · 가방 · 소품은 보지 않는다) */
const isMain = (it: Wear) => ['outer', 'dress', 'top', 'bottom'].includes(role(it));
const seasonOf = (month: number) => (month >= 3 && month <= 5 ? '봄' : month <= 8 && month >= 6 ? '여름' : month >= 9 && month <= 11 ? '가을' : '겨울');

/**
 * 이번 코디에 권할 색 조합. 넣을 옷의 색이 들고, 그 달에 입을 옷장 옷으로 한 벌(상의+하의 또는 원피스)이 되고 보이는 색의 옷이 모두 있는 것만,
 * 세 코디가 같은 옷으로 몰리지 않게 가장 적은 색의 옷도 넉넉한 순서로 고르되 비슷한 조합이 몰리지 않게 한다. 이미 고른 조합(picked)은 늘 함께 보인다
 */
export function palettesFor(closet: Wear[], o: { chosen?: number[]; month: number; picked?: string }): Palette[] {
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
  const out: Palette[] = [];
  while (out.length < PALETTE_SHOW && scored.length) {
    const near = (p: Palette) => Math.max(0, ...out.map(q => q.colors.filter(c => p.colors.includes(c) && !baseColors.has(c)).length));
    scored.sort((a, b) => b.score - near(b.p) * 1.5 - (a.score - near(a.p) * 1.5));
    out.push(scored.shift()!.p);
  }
  const picked = paletteOf(o.picked);
  return picked && !out.includes(picked) ? [...out.slice(0, PALETTE_SHOW - 1), picked] : out;
}
