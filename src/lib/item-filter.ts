// Boutique 진열 필터. 칸마다 여러 값을 고를 수 있다 (칸 안은 또는, 칸끼리는 그리고). 빈 칸은 거르지 않는다.
import { colorOf, inSeason, itemSubtype, type Item } from './wardrobe';

export type BoutiqueFilter = { subtype: string[]; season: string[]; tpo: string[]; mood: string[]; color: string[] };
export const EMPTY_FILTER: BoutiqueFilter = { subtype: [], season: [], tpo: [], mood: [], color: [] };

export const activeCount = (f: BoutiqueFilter) => Object.values(f).filter(v => v.length).length;

/** 고른 값이 없으면 통과, 있으면 하나라도 맞으면 통과 */
export const anyOf = (values: string[], test: (v: string) => boolean) => !values.length || values.some(test);

export function matchesFilter(it: Item, f: BoutiqueFilter) {
  const a = it.attrs;
  return anyOf(f.subtype, v => itemSubtype(it) === v)
    && anyOf(f.season, v => inSeason(a, v))
    && anyOf(f.tpo, v => String(a.tpo || '').includes(v))
    && anyOf(f.mood, v => String(a.mood || '').includes(v))
    && anyOf(f.color, v => colorOf(it) === v);
}
