// 아직 사지 않은 옷(살까 말까·비교 후보). 작업자가 만든 상품컷으로 옷장 옷처럼 코디 보드에 올린다.
// 서버(결과 검증)와 화면(코디 보드)이 같이 쓰므로 서버 전용 코드를 두지 않는다.
import type { Item, Seg } from '@/lib/wardrobe';

export type Candidate = {
  name: string; seg: Seg; subtype: string;
  /** 상품컷 Storage 경로 (products/candidates/…) */
  image: string;
  bounds: Item['bounds'];
  /** 계절·색 등 코디 판단에 쓰는 속성 */
  attrs: Record<string, string>;
};
/** 후보 옷을 넣어 만든 코디. item_ids는 내 옷만 (후보 옷은 모든 코디에 들어간다) */
export type CandidateLook = { title: string; reason: string; item_ids: number[] };

export const CANDIDATE_PREFIX = 'products/candidates/';

/** 살까 말까 한 번에 받는 후보 수의 상한. 요청 창과 서버 액션이 같이 쓴다 */
export const MAX_CANDIDATES = 10;

/**
 * 후보 옷 id는 -(10억 + 요청 번호)로 둔다. 옷장에는 음수 id 옷도 있어(예전 가져오기) 단순한 음수로는 겹칠 수 있다.
 */
const CANDIDATE_ID_BASE = 1_000_000_000;

/** 코디 보드에 올릴 수 있게 옷장 옷 모양으로 바꾼다 */
export function candidateItem(c: Candidate, jobId: number, src: string): Item {
  return {
    id: candidateItemId(jobId), seg: c.seg, name: c.name, option: '', shop: '', bought_at: null, source: 'photo', source_url: null,
    prepared: true, image: c.image, thumb_url: null, original: null, bounds: c.bounds, fit: null,
    attrs: { ...c.attrs, subtype: c.subtype }, hidden: false, src,
  };
}

/** 그 요청으로 만든 후보 옷의 id */
export const candidateItemId = (jobId: number) => -(CANDIDATE_ID_BASE + jobId);
/** 후보 옷 id에서 그 옷을 만든 요청 번호를 되찾는다 (candidateItemId의 반대) */
export const jobOfCandidate = (id: number) => -id - CANDIDATE_ID_BASE;

export const isCandidateId = (id: number) => id <= -CANDIDATE_ID_BASE;
/**
 * 저장된 값(의뢰 · 대화) 속 찜한 옷 번호를 모두 산 옷의 번호로 바꾼다. 목록의 숫자와 글 속 옷 표시({{id}})를 함께 바꾸고,
 * 그 옷이 없으면 undefined를 돌려준다(저장할 것이 없다)
 */
export function swapCandidate<T>(value: T, jobId: number, next: number): T | undefined {
  const text = JSON.stringify(value) ?? '', swapped = text.replace(new RegExp(`${candidateItemId(jobId)}(?!\\d)`, 'g'), String(next));
  return swapped === text ? undefined : JSON.parse(swapped) as T;
}

// ── 찜한 옷의 진행 (src/lib/holding.ts, 이슈 #160) ──────
/** 고민 중 · 판매자 답 기다림 · 주문함. 주문한 옷이 오면 「샀어요」 또는 「맞지 않았어요」로 끝낸다 */
export type HoldStage = 'thinking' | 'asking' | 'ordered';
export const HOLD_STAGES: [HoldStage, string][] = [['thinking', '고민 중'], ['asking', '판매자 답 기다림'], ['ordered', '주문했어요']];
export const isHoldStage = (v: unknown): v is HoldStage => HOLD_STAGES.some(([k]) => k === v);
/** 참고 링크 수 · 메모 길이 상한. 화면과 서버가 같이 쓴다 */
export const MAX_REFS = 5;
export const HOLD_NOTE_MAX = 600;
/**
 * 찜한 옷마다 쌓는 기록. notes는 실측 · 판매자 답처럼 나중에 알게 된 것, refs는 같은 옷으로 보이는 다른 글 링크.
 * verdict는 찜한 옷에서 다시 맡긴 판정의 결과, judging은 판정을 맡겨 둔 요청 번호(결과가 오면 지운다)
 */
export type HoldInfo = {
  stage: HoldStage; notes: string; refs: string[]; source_url: string;
  verdict?: { job: number; verdict: 'buy' | 'think' | 'skip'; headline: string };
  judging?: number;
};
/** 화면에 넘기는 찜한 옷: 옷장 옷 모양에 찜한 옷 기록을 붙인다 */
export type HeldItem = Item & { hold: HoldInfo };
export const holdOf = (it: Item): HoldInfo | undefined => (it as Partial<HeldItem>).hold;

/** https 주소만, 중복 없이, 상한까지 */
export function cleanRefs(raw: unknown): string[] {
  const list = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(/\s+/) : [];
  return [...new Set(list.map(v => String(v ?? '').trim()).filter(v => /^https:\/\/\S+$/.test(v) && v.length <= 1000))].slice(0, MAX_REFS);
}
export const isCandidate = (it: Pick<Item, 'id'>) => isCandidateId(it.id);
