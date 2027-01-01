/**
 * 구매 상담의 참고 사진(input.photos)이 어느 후보의 것인지 (input.photo_of).
 * photo_of는 photos와 같은 순서로 후보 번호(0부터)를 두고, 상담 전체에 붙인 사진은 -1이다. 없으면 모두 전체에 붙인 사진이다.
 * 화면 · 서버 · 작업자가 함께 쓴다.
 */
/** 한 후보에 더할 수 있는 사진 수 (대표 사진 제외) */
export const CAND_PHOTO_MAX = 4;
/** 구매 상담 한 건의 참고 사진 수 (후보 사진과 전체에 붙인 사진을 더해서) */
export const BUY_PHOTO_MAX = 8;

/** i번째 참고 사진이 속한 후보. 모르면 -1 */
export const photoOf = (raw: unknown, i: number): number => {
  const v: unknown = Array.isArray(raw) ? raw[i] : undefined;
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : -1;
};

/**
 * 한 벌로 묶을 수 있는 후보 수 (뒤에서부터 센다). 없으면 0.
 * 마지막에 함께 올린 사진이 여러 장이면 그것만 묶는다(앞의 후보는 다른 옷이다). 한 장씩 올렸으면 모두 사진뿐일 때 모두 묶는다.
 * plain은 다른 사진을 더하지 않은 올린 사진, room은 상담에 더 붙일 수 있는 사진 수
 */
export function mergeable(cands: { plain: boolean; lot?: number }[], room: number): number {
  const lot = cands.at(-1)?.lot, last = lot == null ? [] : cands.filter(c => c.lot === lot);
  const group = last.length > 1 ? last : cands;
  return group.length > 1 && group.length <= Math.min(CAND_PHOTO_MAX, room) + 1 && group.every(c => c.plain) ? group.length : 0;
}

/** 작업자 프롬프트에 적을 참고 사진 설명. before는 앞에 붙은 후보 사진 수, of는 사진마다 속한 후보다 */
export function refPhotoLines(of: number[], before: number): string[] {
  const at = (want: (v: number) => boolean) => of.flatMap((v, i) => (want(v) ? [before + i + 1] : [])).join(' · ');
  const lines = [...new Set(of.filter(v => v >= 0))].sort((a, b) => a - b).map(v =>
    `- 첨부 사진 ${at(x => x === v)}번째는 ${before > 1 ? `후보 ${v + 1}` : '상담하는 옷'}의 다른 사진이다(다른 각도 · 디테일 · 사이즈표 · 상품 정보 캡처). 새 후보로 세지 않는다. 사진에 적힌 소재 · 실측 · 가격 · 색 이름은 ${before > 1 ? '그 후보' : '그 옷'}의 정보로 읽어 판단에 반영하고, 읽히지 않는 글자는 짐작하지 않는다`);
  const rest = at(v => v < 0);
  return [...lines, ...(rest ? [`- 첨부 사진 ${rest}번째는 주인이 고민 · 요청을 설명하려고 함께 올린 참고 사진이다(사이즈표 · 다른 각도 · 견주는 옷 등). 후보로 세지 않고, 무엇을 보여 주려는 사진인지 메모와 함께 읽어 판단과 reason에 반영한다`] : [])];
}
