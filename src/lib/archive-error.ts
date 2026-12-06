// 아카이브(DB · 사진 보관)를 읽고 쓰다 실패했을 때 화면에 보일 응대 문구를 만든다.
// DB 오류 원문은 화면에 보이지 않고 서버 로그에만 남긴다 (문구 원칙은 docs/adr/0019).

/** 꺼내 오기 · 남기기 · 지우기 */
export type ArchiveAct = 'read' | 'save' | 'remove';

/** 받침 유무로 목적격 조사(을/를)를 고른다. 한글이 아니면 「을」 */
function obj(word: string): string {
  const c = word.charCodeAt(word.length - 1);
  if (c < 0xac00 || c > 0xd7a3) return `${word}을`;
  return (c - 0xac00) % 28 ? `${word}을` : `${word}를`;
}

/** 아카이브 실패 문구. detail(오류 원문)은 서버 로그로만 보낸다 */
export function archiveMessage(act: ArchiveAct, what: string, detail?: unknown): string {
  if (detail !== undefined) console.error(`[archive] ${act} ${what}:`, detail instanceof Error ? detail.message : (detail as { message?: string })?.message ?? detail);
  const head = act === 'read' ? `아카이브에서 ${obj(what)} 꺼내 오지 못했어요.`
    : act === 'save' ? `${obj(what)} 아카이브에 남기지 못했어요.`
    : `아카이브에서 ${obj(what)} 지우지 못했어요.`;
  return `${head} 잠시 뒤에 다시 부탁드려요.`;
}
