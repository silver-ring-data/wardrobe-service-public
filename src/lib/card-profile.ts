// 고객 카드에 적는 취향 칸 (docs/screens/concierge.md의 「고객 카드」). 화면 · 서버 · 작업자가 같은 모양을 쓴다.
// 값은 내 정보(profile 데이터의 profile)에 있다: interest(요즘 관심) · interest_at(적은 날) · moods(선호) · avoid(비선호) · memos(상담 메모).

/** 상담 메모 한 줄: 주인이 직접 한 말과 적은 날(YYYY-MM-DD) */
export type Memo = { text: string; at: string };
/** 고객 카드 값 */
export type CardProfile = { interest: string[]; interest_at: string; moods: string[]; avoid: string[]; memos: Memo[] };

/** 상담 메모 한 줄의 최대 글자 수, 남겨 두는 줄 수(오래된 것부터 지운다), 작업자에게 넘기는 줄 수 */
export const MEMO_MAX = 60;
export const MEMO_KEEP = 20;
export const MEMO_PROMPT = 5;
/** 요즘 관심 · 선호 · 비선호 한 항목의 최대 글자 수와 항목 수 */
export const CHIP_MAX = 30;
export const CHIP_KEEP = 12;

const listOf = (v: unknown) => (Array.isArray(v) ? v.map(String).map(x => x.trim()).filter(Boolean) : []);
export const memosOf = (v: unknown): Memo[] => (Array.isArray(v)
  ? v.flatMap(x => (x && typeof x === 'object' && typeof (x as Memo).text === 'string' && (x as Memo).text.trim() ? [{ text: (x as Memo).text.trim(), at: String((x as Memo).at ?? '') }] : []))
  : []);

/** 오늘 날짜(YYYY-MM-DD, 한국 시간) */
export const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });

/** 내 정보에서 고객 카드 값만 꺼내 다듬는다 (모르는 값은 버린다) */
export function cardOf(p: Record<string, unknown> | undefined): CardProfile {
  const x = p ?? {};
  const chips = (v: unknown) => [...new Set(listOf(v).map(s => s.slice(0, CHIP_MAX)))].slice(0, CHIP_KEEP);
  return {
    interest: chips(x.interest),
    interest_at: typeof x.interest_at === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x.interest_at) ? x.interest_at : '',
    moods: chips(x.moods),
    avoid: chips(x.avoid),
    memos: memosOf(x.memos).map(m => ({ text: m.text.slice(0, MEMO_MAX), at: /^\d{4}-\d{2}-\d{2}$/.test(m.at) ? m.at : '' })).slice(-MEMO_KEEP),
  };
}

/** 날짜 표시: 「12월 10일」, 올해가 아니면 「2025년 12월 10일」 */
export function dayLabel(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return `${y === Number(today().slice(0, 4)) ? '' : `${y}년 `}${m}월 ${d}일`;
}
