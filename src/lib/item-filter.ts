// Boutique 진열 필터. 조건이 비어 있으면 거르지 않는다.
import { colorOf, inSeason, itemSubtype, type Item } from './wardrobe';

export type BoutiqueFilter = { subtype: string; season: string; tpo: string; mood: string; color: string };
export const EMPTY_FILTER: BoutiqueFilter = { subtype: '', season: '', tpo: '', mood: '', color: '' };

export const activeCount = (f: BoutiqueFilter) => Object.values(f).filter(Boolean).length;

export function matchesFilter(it: Item, f: BoutiqueFilter) {
  const a = it.attrs;
  return (!f.subtype || itemSubtype(it) === f.subtype)
    && (!f.season || inSeason(a, f.season))
    && (!f.tpo || String(a.tpo || '').includes(f.tpo))
    && (!f.mood || String(a.mood || '').includes(f.mood))
    && (!f.color || colorOf(it) === f.color);
}
