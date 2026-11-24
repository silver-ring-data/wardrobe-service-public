// 컨시어지 글 속 옷 표시. 작업자가 답장·코디 이유에서 옷을 처음 가리킬 때 `{{옷 id}}`를 쓰면
// 화면이 그 자리를 옷 칩(사진 + 이름, 누르면 상세)으로 바꾼다. 서버(결과 검증)와 화면이 같이 쓴다.

const MARK = /\{\{\s*(-?\d+)\s*\}\}/g;

/** 글을 글 조각과 옷 id로 나눈다 */
export function splitMarks(text: string): (string | number)[] {
  const out: (string | number)[] = [];
  let last = 0;
  for (const m of text.matchAll(MARK)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push(Number(m[1]));
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** 목록에 없는 옷 표시를 지운다 (작업자가 지어낸 id) */
export function keepMarks(text: string, ids: Set<number>): string {
  return text.replace(MARK, (all, id) => (ids.has(Number(id)) ? `{{${Number(id)}}}` : '')).replace(/\s{2,}/g, ' ').trim();
}

/** 표시를 옷 이름으로 바꾼다 (룩북 저장처럼 칩을 그리지 않는 곳) */
export function plainMarks(text: string, nameOf: (id: number) => string | undefined): string {
  return text.replace(MARK, (_, id) => nameOf(Number(id)) ?? '').replace(/\s{2,}/g, ' ').trim();
}

/** 글에 표시된 옷 id (나온 순서, 중복 없음) */
export const markedIds = (text: string) => [...new Set(splitMarks(text).filter((x): x is number => typeof x === 'number'))];
