// 코디 평가의 「궁금한 점」 (이슈 #397): 주인이 고른 물음 하나와 그 물음의 옷 · 자리를 화면, 서버, PC 작업자가 같은 모양으로 쓴다.
import { role, type Item, type Seg } from '@/lib/wardrobe';

/** all 전체 · fit 이 옷이 어울리는지(item_ids) · find 한 자리에 어울리는 내 옷(slot) · scene 때와 장소에 맞는지(자리는 질문 글에) */
export type CritiqueKind = 'all' | 'fit' | 'find' | 'scene';
export type CritiqueAsk = { kind: CritiqueKind; item_ids?: number[]; slot?: string };
/** 코디에 더하거나 바꿔 넣자고 권한 내 옷 */
export type CritiquePick = { id: number; why: string };

/** 답 버튼의 이름. 질문 글은 「이름: 고른 것」으로 적는다 */
export const CRITIQUE_LABEL: Record<CritiqueKind, string> = {
  all: '전체적으로 봐 주세요', fit: '이 옷이 어울리는지', find: '어울리는 아이템 찾기', scene: '때와 장소에 맞는지',
};
/** 한 번에 물을 수 있는 옷 수 · 권하는 옷 수 */
export const FIT_MAX = 2, PICK_MAX = 3;
/** 어울리는 아이템을 찾을 자리와 그 자리에 드는 대분류 */
export const FIND_SLOTS: Record<string, Seg[]> = {
  가방: ['bigbag'], 신발: ['heels', 'casual'], 아우터: ['outer'], 주얼리: ['jewel'], '모자 · 소품': ['belthat', 'eyewatch', 'scarfleg'],
};

/** 받은 값에서 아는 물음만 남긴다. 옷은 평가할 코디에 든 것만, 자리는 목록에 있는 것만 받는다 */
export function cleanCritiqueAsk(raw: unknown, worn: number[]): CritiqueAsk | undefined {
  const o = (raw ?? {}) as Record<string, unknown>, kind = o.kind as CritiqueKind;
  if (typeof kind !== 'string' || !Object.hasOwn(CRITIQUE_LABEL, kind)) return undefined;
  const item_ids = kind === 'fit' && Array.isArray(o.item_ids) ? [...new Set(o.item_ids.map(Number))].filter(id => worn.includes(id)).slice(0, FIT_MAX) : [];
  const slot = kind === 'find' && typeof o.slot === 'string' && Object.hasOwn(FIND_SLOTS, o.slot) ? o.slot : undefined;
  return { kind, ...(item_ids.length ? { item_ids } : {}), ...(slot ? { slot } : {}) };
}

/** 권한 옷을 다듬는다: 가진 옷이고 코디에 없는 것만, 자리를 정해 물었으면 그 자리의 옷만 */
export function cleanCritiquePicks(raw: unknown, owned: Pick<Item, 'id' | 'seg'>[], worn: number[], ask?: CritiqueAsk): CritiquePick[] {
  const segs = ask?.slot ? FIND_SLOTS[ask.slot] : undefined, seen = new Set(worn);
  return (Array.isArray(raw) ? raw : []).flatMap((x): CritiquePick[] => {
    const v = (x ?? {}) as Record<string, unknown>, id = Number(v.item_id), it = owned.find(w => w.id === id);
    if (!it || seen.has(id) || (segs && !segs.includes(it.seg))) return [];
    seen.add(id);
    return [{ id, why: typeof v.why === 'string' ? v.why.trim().slice(0, 200) : '' }];
  }).slice(0, PICK_MAX);
}

/**
 * 권한 옷을 코디에 넣는다. 물어본 옷과 같은 자리면 그 옷과 바꾸고, 하나만 입는 자리(아우터 · 하의 · 신발 · 가방 등)도 바꾼다.
 * 소품 · 주얼리는 함께 할 수 있어 더하기만 한다
 */
export function withCritiquePick(ids: number[], pick: number, find: (id: number) => Pick<Item, 'seg'> | undefined, asked: number[] = []): number[] {
  const it = find(pick);
  if (!it) return ids;
  const same = ids.filter(id => { const w = find(id); return !!w && (role(it) === 'acc' ? w.seg === it.seg : role(w) === role(it)); });
  const target = same.filter(id => asked.includes(id));
  const out = target.length ? target : role(it) === 'acc' ? [] : same;
  return [...ids.filter(id => !out.includes(id)), pick];
}
