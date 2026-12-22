import 'server-only';
// 코디 상담에 붙일 그날 일정 (docs/adr/0022). 구글 달력의 비공개 iCal 주소를 서버가 읽는다.
// 일정을 어디서 가져오는지는 이 파일만 안다. OAuth로 바꿀 때 dayPlans의 모양을 그대로 두면 화면과 상담은 고치지 않는다.
// 주소를 아는 사람은 그 달력을 모두 볼 수 있으므로, 주소와 일정 내용을 기록(console)에 남기지 않는다.
import ICAL from 'ical.js';
import { getAccount, getRole, isTouring } from '@/lib/auth-server';
import { demo } from '@/lib/demo';
import { supabaseEnabled } from '@/lib/supabase/admin';
import { datesIn, isMonth, todayKst } from '@/lib/look-days';

/** time은 「14:00」, 하루 종일이면 「종일」, 밤을 넘겨 이어진 일정이면 「전날부터」 */
export type Plan = { time: string; title: string; place: string };
/** off: 이 계정에 연결한 달력이 없다. error: 연결했는데 읽지 못했다 */
export type DayPlans = { state: 'ok'; plans: Plan[] } | { state: 'off' } | { state: 'error' };
/** days는 일정이 있는 날만 담는다 */
export type MonthPlans = { state: 'ok'; days: Record<string, Plan[]> } | { state: 'off' } | { state: 'error' };

const DAY = 86_400_000, KST = 9 * 3_600_000;
const MAX_PLANS = 12, KEEP_MS = 5 * 60_000;
const GOOGLE = /^https:\/\/calendar\.google\.com\/calendar\/ical\/[^/\s]+\/[^/\s]+\/[\w-]+\.ics$/;

/**
 * 관리자는 자기 달력. 시연용은 달력을 읽지 않고 예시 이야기의 일정을 본다 (src/lib/demo.ts).
 * 달력을 종류별로 나눠 쓰면 읽을 달력의 주소를 쉼표나 줄바꿈으로 이어 적는다
 */
function addressesOf(kind: string): string[] {
  const value = (kind === 'admin' ? process.env.CALENDAR_ICAL_URL : '') ?? '';
  return [...new Set(value.split(/[\s,]+/).filter(Boolean))];
}

// 날짜를 바꿔 누를 때마다 달력 전체를 다시 받지 않게 잠깐 기억한다. 일정이 파일로 남지 않게 Next의 저장 캐시는 쓰지 않는다
const kept = new Map<string, { calendar: Promise<ICAL.Component>; until: number }>();
function load(url: string): Promise<ICAL.Component> {
  const hit = kept.get(url);
  if (hit && hit.until > Date.now()) return hit.calendar;
  const calendar = (async () => {
    if (!GOOGLE.test(url)) throw new Error('구글 달력의 비공개 iCal 주소가 아닙니다.');
    const res = await fetch(url, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`달력 응답 ${res.status}`);
    return parseCalendar(await res.text());
  })();
  kept.set(url, { calendar, until: Date.now() + KEEP_MS });
  calendar.catch(() => kept.delete(url));
  return calendar;
}

export const parseCalendar = (text: string) => new ICAL.Component(ICAL.parse(text));

/** 밀리초 시각. 날짜만 있거나 시간대가 없는 값은 한국 시각으로 본다 */
const ms = (t: ICAL.Time) => t.toUnixTime() * 1000 - (t.isDate || t.zone === ICAL.Timezone.localTimezone ? KST : 0);
/** 다른 사람이 보낸 초대의 글도 들어온다. 줄바꿈을 없애고 길이를 자른다 */
const line = (v: unknown, max: number) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

type Found = { at: number; until: number; allDay: boolean; title: string; place: string };
/** from~to(밀리초)에 걸친 일정. 반복 일정을 펼치고, 옮기거나 지운 회차를 반영한다 */
function between(calendar: ICAL.Component, from: number, to: number): Found[] {
  const found: Found[] = [];
  const add = (item: ICAL.Event, start: ICAL.Time, end: ICAL.Time) => {
    const at = ms(start), until = ms(end);
    // 길이가 0인 일정도 시작한 날에는 보인다
    if (at >= to || (until <= from && at < from) || String(item.component.getFirstPropertyValue('status') ?? '') === 'CANCELLED') return;
    found.push({ at, until, allDay: start.isDate, title: line(item.summary, 60) || '제목 없는 일정', place: line(item.location, 60) });
  };
  const parts = calendar.getAllSubcomponents('vevent');
  // 회차 하나만 고친 일정(RECURRENCE-ID)은 따로 보고, 반복을 펼칠 때 원래 자리를 건너뛴다
  const moved = new Set<string>();
  for (const part of parts) {
    const id = part.getFirstPropertyValue('recurrence-id') as ICAL.Time | null;
    if (id) moved.add(`${part.getFirstPropertyValue('uid')} ${ms(id)}`);
  }
  for (const part of parts) {
    if (!part.hasProperty('dtstart')) continue;
    const event = new ICAL.Event(part, { exceptions: [] });
    if (part.hasProperty('recurrence-id') || !event.isRecurring()) { add(event, event.startDate, event.endDate); continue; }
    const each = event.iterator();
    for (let n = 0, t = each.next(); t && n < 20_000 && ms(t) < to; t = each.next(), n++) {
      if (moved.has(`${event.uid} ${ms(t)}`)) continue;
      const end = t.clone();
      end.addDuration(event.duration);
      if (ms(end) >= from) add(event, t, end);
    }
  }
  return found;
}
/** 찾아 둔 일정 가운데 그날(한국 날짜, YYYY-MM-DD)의 것을 시간 순서로. 하루 종일인 일정이 먼저다 */
function dayOf(found: Found[], date: string): Plan[] {
  const from = Date.parse(date) - KST, to = from + DAY;
  return found.filter(f => f.at < to && (f.until > from || f.at >= from)).sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.at - b.at).slice(0, MAX_PLANS)
    .map(f => ({ time: f.allDay ? '종일' : f.at < from ? '전날부터' : new Date(f.at + KST).toISOString().slice(11, 16), title: f.title, place: f.place }));
}
export const plansOn = (calendars: ICAL.Component[], date: string): Plan[] => dayOf(calendars.flatMap(c => between(c, Date.parse(date) - KST, Date.parse(date) - KST + DAY)), date);
/** 한 달(YYYY-MM)의 일정. 일정이 있는 날만 담는다 */
export function plansIn(calendars: ICAL.Component[], month: string): Record<string, Plan[]> {
  const dates = datesIn(month), from = Date.parse(dates[0]) - KST;
  const found = calendars.flatMap(c => between(c, from, from + dates.length * DAY));
  return Object.fromEntries(dates.map(d => [d, dayOf(found, d)] as const).filter(([, plans]) => plans.length));
}

/** 로컬 모드(키 없음)와 매장 안내에서 보이는 예시: 수요일마다의 수업과 달마다 며칠의 특별한 날 */
const examplesOn = (date: string): Plan[] => [
  ...(({
    5: [{ time: '12:30', title: '지은 결혼식', place: '서울 강남구' }],
    12: [{ time: '13:00', title: '지은 생일 파티', place: '서울 마포구' }, { time: '18:30', title: '친구들 약속', place: '서울 성동구' }],
    19: [{ time: '14:00', title: '전시 데이트', place: '서울 종로구' }],
    22: [{ time: '10:00', title: '면접', place: '서울 중구' }],
  } as Record<number, Plan[]>)[Number(date.slice(8))] ?? []),
  ...(new Date(date).getUTCDay() === 3 ? [{ time: '19:30', title: '요가 수업', place: '' }] : []),
];

/** 매장 안내의 일정: 언제 들어와도 내일 입을 옷을 준비해 볼 수 있게 내일 일정을 하나 둔다 */
const tourOn = (date: string): Plan[] => (Date.parse(date) - Date.parse(todayKst()) === 86_400_000 ? [{ time: '14:00', title: '친구와 공원 산책', place: '서울 성동구' }] : examplesOn(date));

/** 지금 로그인한 계정의 그날 일정 */
export async function dayPlans(date: string): Promise<DayPlans> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) return { state: 'error' };
  if (await isTouring()) return { state: 'ok', plans: tourOn(date) };
  if ((await getRole()) === 'guest') return { state: 'ok', plans: demo().plans[date] ?? [] };
  if (!supabaseEnabled()) return { state: 'ok', plans: examplesOn(date) };
  const read = await fromMine(calendars => plansOn(calendars, date));
  return 'value' in read ? { state: 'ok', plans: read.value } : read;
}

/** 지금 로그인한 계정의 한 달(YYYY-MM) 일정 */
export async function monthPlans(month: string): Promise<MonthPlans> {
  if (!isMonth(month)) return { state: 'error' };
  const touring = await isTouring();
  if (!touring && (await getRole()) === 'guest') return { state: 'ok', days: Object.fromEntries(Object.entries(demo().plans).filter(([d]) => d.startsWith(month))) };
  if (!supabaseEnabled() || touring) return { state: 'ok', days: Object.fromEntries(datesIn(month).map(d => [d, (touring ? tourOn : examplesOn)(d)] as const).filter(([, plans]) => plans.length)) };
  const read = await fromMine(calendars => plansIn(calendars, month));
  return 'value' in read ? { state: 'ok', days: read.value } : read;
}

/** 이 계정에 연결한 달력을 모두 읽는다. 하나라도 읽지 못하면 일정이 빠진 채 보이지 않게 error로 답한다. 실패한 까닭은 주소와 일정 없이 남긴다 */
async function fromMine<T>(pick: (calendars: ICAL.Component[]) => T): Promise<{ value: T } | { state: 'off' } | { state: 'error' }> {
  const account = await getAccount();
  const urls = account ? addressesOf(account.kind) : [];
  if (!urls.length) return { state: 'off' };
  try {
    return { value: pick(await Promise.all(urls.map(load))) };
  } catch (e) {
    console.error('[calendar] 달력을 읽지 못했습니다:', e instanceof Error ? e.name : '', e instanceof Error && /^(구글 달력의|달력 응답)/.test(e.message) ? e.message : '');
    return { state: 'error' };
  }
}
