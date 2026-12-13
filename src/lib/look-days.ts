// 갤러리 벽 달력의 날짜 계산과 저장 값 (account_state key 'look_days'). 서버와 화면이 함께 쓴다. 날짜는 한국 날짜 YYYY-MM-DD다

/**
 * look: 그날 입을(입은) 룩 번호, why: 그 룩을 고른 이유 (주인이 적는다),
 * plan: 일정이 여럿인 날 옷을 맞출 일정. 이름을 저장하지 않으려고 시작 시각으로 가리킨다 (planKeys)
 */
export type DayPick = { look?: string; why?: string; plan?: string };
/** 그날 일정마다의 열쇠: 「18:30」, 같은 시각이 또 있으면 「18:30#2」 */
export const planKeys = (plans: { time: string }[]) => plans.map((p, i) => { const n = plans.slice(0, i + 1).filter(x => x.time === p.time).length; return n > 1 ? `${p.time}#${n}` : p.time; });
export type LookDays = Record<string, DayPick>;
const MAX_DAYS = 1500;
export const WHY_MAX = 120;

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

/** 일정이 여럿인 날 벽 달력의 칸에 먼저 적을 특별한 날: 결혼식 · 데이트 · 면접 · 친구들 약속. 앱에서 AI를 부르지 않으므로 일정 제목의 낱말로 가린다 */
const SPECIAL = /결혼|웨딩|예식|데이트|기념일|면접|인터뷰|약속|모임|친구|동창|생일|파티|송년회|신년회|집들이/;
export const isSpecial = (title: string) => SPECIAL.test(title);

/** 저장된 값을 거른다. 오래된 날부터 버리고, 지운 룩은 화면이 읽을 때 걸러 낸다 */
export function cleanLookDays(value: unknown): LookDays {
  if (!value || typeof value !== 'object') return {};
  return Object.fromEntries(Object.entries(value).flatMap(([date, v]): [string, DayPick][] => {
    const o = (v ?? {}) as Partial<DayPick>, why = typeof o.why === 'string' ? o.why.replace(/\s+/g, ' ').trim().slice(0, WHY_MAX) : '';
    const look = typeof o.look === 'string' && /^[0-9a-z-]{1,40}$/.test(o.look) ? o.look : '', plan = typeof o.plan === 'string' && /^(\d{2}:\d{2}|종일|전날부터)(#\d{1,2})?$/.test(o.plan) ? o.plan : '';
    return isDate(date) && (look || plan) ? [[date, { ...(look ? { look } : {}), ...(look && why ? { why } : {}), ...(plan ? { plan } : {}) }]] : [];
  })
    .sort(([a], [b]) => a.localeCompare(b)).slice(-MAX_DAYS));
}
