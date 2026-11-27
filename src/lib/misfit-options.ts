// 받아 보니 맞지 않은 옷의 기록 (이슈 #160). 서버(src/lib/misfits.ts)와 화면이 같이 쓰므로 서버 전용 코드를 두지 않는다.

/** 맞지 않은 까닭. 고르기 쉽게 자주 나오는 것만 버튼으로 두고, 나머지는 메모에 적는다 */
export const MISFIT_REASONS = ['기장', '품', '어깨', '소매', '허리', '소재', '색', '상태', '사진과 다름'] as const;
export type MisfitReason = typeof MISFIT_REASONS[number];

/**
 * 기록 한 건. image는 Storage 경로(옷장 옷이면 그 옷의 상품컷, Hold에서 온 옷이면 복사해 둔 상품컷).
 * returned: 반품했는지. 가지고 있으면 clothes_id에 옷장 옷 번호가 있다
 */
export type Misfit = {
  id: string; name: string; seg: string; subtype: string; image: string | null;
  reasons: MisfitReason[]; note: string; returned: boolean; at: string;
  clothes_id?: number; source_url?: string;
};
/** 화면에 넘길 때는 사진 주소를 붙인다 */
export type MisfitView = Misfit & { src?: string };

export const MISFIT_NOTE_MAX = 300;
export const cleanReasons = (raw: unknown): MisfitReason[] =>
  [...new Set((Array.isArray(raw) ? raw : []).map(String))].filter((r): r is MisfitReason => (MISFIT_REASONS as readonly string[]).includes(r));
