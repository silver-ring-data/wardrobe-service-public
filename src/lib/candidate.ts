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
    id: -(CANDIDATE_ID_BASE + jobId), seg: c.seg, name: c.name, option: '', shop: '', bought_at: null, source: 'photo', source_url: null,
    prepared: true, image: c.image, thumb_url: null, original: null, bounds: c.bounds, fit: null,
    attrs: { ...c.attrs, subtype: c.subtype }, hidden: false, src,
  };
}

export const isCandidateId = (id: number) => id <= -CANDIDATE_ID_BASE;
export const isCandidate = (it: Pick<Item, 'id'>) => isCandidateId(it.id);
