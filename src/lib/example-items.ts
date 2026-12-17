// 예시 옷: 옷장에 없는 옷을 코디 · 착용컷에 넣을 때 쓰는 설명 (사진 없이 글자만). 서버 · 화면 · 작업자가 같은 모양을 쓴다.
// 코디 추천 · 착용컷의 「나머지는」(fill): 꼭 넣을 옷 밖의 자리를 무엇으로 채울지.

/** 예시 옷 한 벌. slot은 자리(예: 벨트 · 상의 · 신발), name은 모습(색 · 소재 · 길이 · 모양을 담은 짧은 이름) */
export type Extra = { slot: string; name: string };

/**
 * 나머지는: none 채우지 않기 · wardrobe 옷장 옷으로만 · fresh 옷장에서 안 입던 옷부터(코디 추천에만) · example 옷장에 없는 옷으로만(착용컷에만) · mixed 옷장 옷과 없는 옷을 섞어서
 * 화면에서는 「채우지 않기 / 채우기」를 먼저 묻고, 채우기를 고르면 나머지를 묻는다 (Consult.tsx의 fillMore)
 * 코디 추천의 기본은 wardrobe, 착용컷의 기본은 none
 */
export type Fill = 'none' | 'wardrobe' | 'fresh' | 'example' | 'mixed';
export const FILLS: [Fill, string][] = [
  ['none', '채우지 않기'], ['wardrobe', '옷장 옷으로만'], ['fresh', '옷장 옷 + 안 입던 옷 살리기'], ['example', '없는 옷으로만 추천'], ['mixed', '옷장 옷 + 없는 옷도 추천'],
];
export const fillLabel = (f?: string) => FILLS.find(([k]) => k === f)?.[1] ?? '';
export const isFill = (v: unknown): v is Fill => FILLS.some(([k]) => k === v);

const MAX_EXTRAS = 4;
/** 예시 옷 목록을 다듬는다 (자리 · 이름이 있는 것만, 최대 4벌) */
export function cleanExtras(raw: unknown): Extra[] {
  return (Array.isArray(raw) ? raw : []).flatMap((x): Extra[] => {
    const o = (x ?? {}) as Record<string, unknown>;
    const slot = String(o.slot ?? '').trim().slice(0, 12), name = String(o.name ?? '').trim().slice(0, 60);
    return name ? [{ slot: slot || '소품', name }] : [];
  }).slice(0, MAX_EXTRAS);
}
