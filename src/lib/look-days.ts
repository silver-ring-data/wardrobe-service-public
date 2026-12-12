// 갤러리 벽 달력의 날짜 계산과 저장 값 (account_state key 'look_days'). 서버와 화면이 함께 쓴다. 날짜는 한국 날짜 YYYY-MM-DD다

/** 날짜 → 그날 입을(입은) 룩 번호 */
export type LookDays = Record<string, string>;
const MAX_DAYS = 1500;

export const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(v + 'T00:00:00Z').toJSON()?.slice(0, 10) === v;
export const isMonth = (v: string) => /^\d{4}-\d{2}$/.test(v) && isDate(v + '-01');
export const todayKst = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });
/** 그달(YYYY-MM)의 날짜 전부 */
export const datesIn = (month: string) => {
  const [y, m] = month.split('-').map(Number);
  return Array.from({ length: new Date(Date.UTC(y, m, 0)).getUTCDate() }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
};
/** n달 뒤(앞) */
export const monthAfter = (month: string, n: number) => {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
};
/** 일요일이 0 */
export const weekdayOf = (date: string) => new Date(date + 'T00:00:00Z').getUTCDay();

/** 벽 달력의 칸에 적을 특별한 날: 결혼식 · 데이트 · 면접 · 친구들 약속. 앱에서 AI를 부르지 않으므로 일정 제목의 낱말로 가린다 */
const SPECIAL = /결혼|웨딩|예식|데이트|기념일|면접|인터뷰|약속|모임|친구|동창|생일|파티|송년회|신년회|집들이/;
export const isSpecial = (title: string) => SPECIAL.test(title);

/** 저장된 값을 거른다. 오래된 날부터 버리고, 지운 룩은 화면이 읽을 때 걸러 낸다 */
export function cleanLookDays(value: unknown): LookDays {
  if (!value || typeof value !== 'object') return {};
  return Object.fromEntries(Object.entries(value).filter((e): e is [string, string] => isDate(e[0]) && typeof e[1] === 'string' && /^[0-9a-z-]{1,40}$/.test(e[1]))
    .sort(([a], [b]) => a.localeCompare(b)).slice(-MAX_DAYS));
}
