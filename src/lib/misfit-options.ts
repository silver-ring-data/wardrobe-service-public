// 안 입는 옷의 기록: 수거함(이슈 #180)과 받아 보니 맞지 않은 옷(이슈 #160)을 한 기록으로 둔다.
// 서버(src/lib/misfits.ts)와 화면이 같이 쓰므로 서버 전용 코드를 두지 않는다.

/** 맞지 않은 까닭. 고르기 쉽게 자주 나오는 것만 버튼으로 두고, 나머지는 메모에 적는다 */
export const MISFIT_REASONS = ['기장', '품', '어깨', '소매', '허리', '소재', '색', '상태', '사진과 다름'] as const;
export type MisfitReason = typeof MISFIT_REASONS[number];

/** 수거함에 넣는 까닭 (안 입게 된 이유 통계의 기준). 사이즈는 체형 변화 · 받아 보니 맞지 않음을 함께 센다 */
/** 취향 변화에는 유행이 지났거나 손이 안 가게 된 옷이 들어간다(2026-12-11, 따로 두던 「유행 지남」 · 「손이 안 감」을 합쳤다) */
export const BIN_REASONS = ['사이즈', '손상', '취향 변화', '기타'] as const;
export type BinReason = typeof BIN_REASONS[number];

/**
 * 기록 한 건. image는 Storage 경로(옷장 옷이면 그 옷의 상품컷, 찜한 옷에서 온 옷이면 복사해 둔 상품컷).
 * from: 받아 보니 맞지 않음(buy, 예전 기록은 칸이 없다) · 입다가 수거함에 넣음(closet).
 * bin: 안 입는 까닭, reasons: 맞지 않은 곳(기장 · 품 등, 사이즈일 때의 자세한 점).
 * returned: 반품했는지, discarded_at: 폐기한 때(옷은 목록에서 빠지고 기록은 남는다). 둘 다 아니고 clothes_id가 있으면 수거함에 있는 옷이다
 */
export type Misfit = {
  id: string; name: string; seg: string; subtype: string; image: string | null;
  reasons: MisfitReason[]; note: string; returned: boolean; at: string;
  clothes_id?: number; source_url?: string;
  from?: 'buy' | 'closet'; bin?: BinReason[]; discarded_at?: string;
};
export type MisfitState = 'bin' | 'discarded' | 'returned';
export const stateOf = (m: Misfit): MisfitState => (m.returned ? 'returned' : m.discarded_at ? 'discarded' : 'bin');
/** 수거함에 있는 옷장 옷인지 */
export const inBin = (m: Misfit) => stateOf(m) === 'bin' && m.clothes_id != null;
/** 안 입는 까닭. 예전 기록(받아 보니 맞지 않음)은 사이즈로 본다 */
export const binOf = (m: Misfit): BinReason[] => (m.bin?.length ? m.bin : ['사이즈']);
export const cleanBin = (raw: unknown): BinReason[] =>
  [...new Set((Array.isArray(raw) ? raw : []).map(String))].filter((r): r is BinReason => (BIN_REASONS as readonly string[]).includes(r));
/** 화면에 넘길 때는 사진 주소를 붙인다 */
export type MisfitView = Misfit & { src?: string };

export const MISFIT_NOTE_MAX = 300;
export const cleanReasons = (raw: unknown): MisfitReason[] =>
  [...new Set((Array.isArray(raw) ? raw : []).map(String))].filter((r): r is MisfitReason => (MISFIT_REASONS as readonly string[]).includes(r));
