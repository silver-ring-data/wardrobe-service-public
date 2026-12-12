import 'server-only';
// 코디 상담에 붙일 그날 일정 (docs/adr/0022). 구글 달력의 비공개 iCal 주소를 서버가 읽는다.
// 일정을 어디서 가져오는지는 이 파일만 안다. OAuth로 바꿀 때 dayPlans의 모양을 그대로 두면 화면과 상담은 고치지 않는다.
// 주소를 아는 사람은 그 달력을 모두 볼 수 있으므로, 주소와 일정 내용을 기록(console)에 남기지 않는다.
import ICAL from 'ical.js';
import { getAccount } from '@/lib/auth-server';
import { supabaseEnabled } from '@/lib/supabase/admin';

/** time은 「14:00」, 하루 종일이면 「종일」, 밤을 넘겨 이어진 일정이면 「전날부터」 */
export type Plan = { time: string; title: string; place: string };
/** off: 이 계정에 연결한 달력이 없다. error: 연결했는데 읽지 못했다 */
export type DayPlans = { state: 'ok'; plans: Plan[] } | { state: 'off' } | { state: 'error' };

const DAY = 86_400_000, KST = 9 * 3_600_000;
const MAX_PLANS = 12, KEEP_MS = 5 * 60_000;
const GOOGLE = /^https:\/\/calendar\.google\.com\/calendar\/ical\/[^/\s]+\/[^/\s]+\/[\w-]+\.ics$/;

/** 관리자는 자기 달력, 시연용은 시연용으로 따로 만든 달력. 시연용 주소가 없을 때 관리자의 달력으로 대신하지 않는다 */
function addressOf(kind: string): string {
  return (kind === 'admin' ? process.env.CALENDAR_ICAL_URL : kind === 'demo' ? process.env.DEMO_CALENDAR_ICAL_URL : '')?.trim() ?? '';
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

/** 달력에서 그날(한국 날짜, YYYY-MM-DD)에 걸친 일정. 반복 일정을 펼치고, 옮기거나 지운 회차를 반영한다 */
export function plansOn(calendar: ICAL.Component, date: string): Plan[] {
  const from = Date.parse(date) - KST, to = from + DAY;
  const found: { at: number; plan: Plan }[] = [];
  const add = (item: ICAL.Event, start: ICAL.Time, end: ICAL.Time) => {
    const at = ms(start), until = ms(end);
    // 길이가 0인 일정도 시작한 날에는 보인다
    if (at >= to || (until <= from && at < from) || String(item.component.getFirstPropertyValue('status') ?? '') === 'CANCELLED') return;
    const time = start.isDate ? '종일' : at < from ? '전날부터' : new Date(at + KST).toISOString().slice(11, 16);
    found.push({ at: start.isDate ? 0 : at, plan: { time, title: line(item.summary, 60) || '제목 없는 일정', place: line(item.location, 60) } });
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
  return found.sort((a, b) => a.at - b.at).slice(0, MAX_PLANS).map(f => f.plan);
}

/** 로컬 모드(키 없음)에서 화면을 볼 예시 */
const EXAMPLES: Plan[] = [{ time: '11:00', title: '전시 관람', place: '서울 종로구' }, { time: '18:30', title: '저녁 모임', place: '' }];

/** 지금 로그인한 계정의 그날 일정 */
export async function dayPlans(date: string): Promise<DayPlans> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) return { state: 'error' };
  if (!supabaseEnabled()) return { state: 'ok', plans: EXAMPLES };
  const account = await getAccount();
  const url = account ? addressOf(account.kind) : '';
  if (!url) return { state: 'off' };
  try {
    return { state: 'ok', plans: plansOn(await load(url), date) };
  } catch (e) {
    console.error('[calendar] 달력을 읽지 못했습니다:', e instanceof Error ? e.name : '', e instanceof Error && /^(구글 달력의|달력 응답)/.test(e.message) ? e.message : '');
    return { state: 'error' };
  }
}
