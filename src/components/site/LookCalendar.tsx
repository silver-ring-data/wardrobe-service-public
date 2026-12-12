'use client';
import { useRouter } from 'next/navigation';
import { startTransition, useEffect, useRef, useState } from 'react';
import { setLookDay } from '@/app/actions';
import { previewMonth, previewWeather } from '@/app/ai-job-actions';
import type { MonthPlans } from '@/lib/calendar';
import type { DayWeather } from '@/lib/weather';
import { askWearDay } from '@/lib/consult-return';
import { cleanLookDays, datesIn, isSpecial, monthAfter, todayKst, weekdayOf, type LookDays } from '@/lib/look-days';
import { KEYS, readLS, writeLS } from '@/components/wardrobe/storage';
import { askConfirm } from './ConfirmDialog';
import { ICON } from './EntranceWeather';
import { NAV } from './PageFade';

// 갤러리 벽 달력 (docs/screens/lookbook.md). 벽에는 이번 달 한 장이 걸려 있고, 누르면 한 달의 일정과 그날 입을(입은) 룩을 펼친다.
// 룩은 착샷이 있는 것만 건다. 일정은 구글 달력에서 읽기만 한다 (src/lib/calendar.ts)
type DayLook = { id: string; title: string; src?: string };
const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
const monthName = (month: string) => new Date(month + '-01T00:00:00Z').toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });
const dayLabel = (date: string) => new Date(date + 'T00:00:00Z').toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'long', timeZone: 'UTC' });

export function LookCalendar({ looks, initialDays, dataMode, readOnly, onOpenLook, say }: { looks: DayLook[]; initialDays: LookDays; dataMode: 'supabase' | 'local'; readOnly: boolean; onOpenLook: (id: string) => void; say: (msg: string) => void }) {
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const today = todayKst();
  const [days, setDays] = useState<LookDays>(initialDays);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [date, setDate] = useState(today);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [plans, setPlans] = useState<Record<string, MonthPlans>>({});
  const [weather, setWeather] = useState<Record<string, DayWeather>>({});
  // 다시 들어오면 서버가 준 값으로 맞춘다. 로컬 모드는 브라우저에 남긴 값을 예시 위에 얹는다
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 서버 값(과 브라우저 저장값)으로 다시 맞춘다
    setDays(dataMode === 'local' ? { ...initialDays, ...cleanLookDays(readLS(KEYS.lookDays, {})) } : initialDays);
  }, [dataMode, initialDays]);

  const byId = new Map(looks.map(l => [l.id, l]));
  const lookOn = (d: string) => byId.get(days[d]);
  const current = plans[month];
  const planned = (d: string) => (current?.state === 'ok' ? current.days[d] ?? [] : []);

  const loadMonth = (m: string) => {
    if (plans[m]?.state === 'ok') return;
    void previewMonth(m).catch((): MonthPlans => ({ state: 'error' })).then(r => setPlans(p => ({ ...p, [m]: r })));
  };
  // 예보는 오늘부터 보름 안에만 있다
  const loadWeather = (d: string) => {
    const ahead = (Date.parse(d) - Date.parse(today)) / 86_400_000;
    if (readOnly || d in weather || ahead < 0 || ahead > 14) return;
    void previewWeather(d, '').catch(() => null).then(w => w && setWeather(x => ({ ...x, [d]: w })));
  };
  const pick = (d: string) => { setDate(d); setPicking(false); loadWeather(d); };
  const turn = (m: string) => { setMonth(m); loadMonth(m); pick(today.startsWith(m) ? today : m + '-01'); };
  const open = () => { turn(today.slice(0, 7)); ref.current?.showModal(); };

  const put = async (d: string, id: string | null) => {
    setBusy(true);
    const next = { ...days };
    if (id) next[d] = id; else delete next[d];
    if (dataMode === 'local') writeLS(KEYS.lookDays, next);
    else {
      const r = await setLookDay(d, id).catch(() => ({ ok: false as const, error: '연결이 끊겼어요.' }));
      if (!r.ok) { setBusy(false); return say('달력에 걸지 못했어요: ' + (('error' in r && r.error) || '')); }
    }
    setDays(next); setBusy(false); setPicking(false);
  };
  const clear = async (d: string, look: DayLook) => {
    if (await askConfirm({ title: `${dayLabel(d)}의 룩을 내릴까요?`, body: `「${look.title}」을 이날에서만 내려요. 룩은 갤러리에 그대로 있어요.`, confirm: '내리기' })) await put(d, null);
  };
  const ask = () => { askWearDay(date); ref.current?.close(); startTransition(() => router.push('/ai', { transitionTypes: NAV })); };

  const sky = weather[date];
  const look = lookOn(date), past = date < today, list = planned(date);
  const wall = today.slice(0, 7);
  const blanks = (m: string) => Array.from({ length: weekdayOf(m + '-01') }, (_, i) => <li key={'b' + i} aria-hidden="true" />);

  return <>
    <button type="button" className="wall-calendar" onClick={open} aria-label={`${Number(wall.slice(5))}월 달력 펼치기`}>
      <span className="wall-month">{monthName(wall)}</span>
      <ol aria-hidden="true">
        {WEEK.map(w => <li key={w} className="is-week">{w}</li>)}
        {blanks(wall)}
        {datesIn(wall).map(d => <li key={d} data-today={d === today || undefined} data-look={lookOn(d) ? '' : undefined}>{Number(d.slice(8))}</li>)}
      </ol>
    </button>

    <dialog ref={ref} className="diary" aria-label="달력">
      <div className="diary-month">
        <header>
          <h2>{monthName(month)} <small>{month.slice(0, 4)}</small></h2>
          <button type="button" aria-label="이전 달" onClick={() => turn(monthAfter(month, -1))}>‹</button>
          <button type="button" aria-label="다음 달" onClick={() => turn(monthAfter(month, 1))}>›</button>
        </header>
        <ol className="diary-grid">
          {WEEK.map(w => <li key={w} className="is-week">{w}</li>)}
          {blanks(month)}
          {datesIn(month).map(d => {
            const l = lookOn(d), p = planned(d).filter(x => isSpecial(x.title));
            return <li key={d}><button type="button" className="diary-day" aria-pressed={d === date} data-today={d === today || undefined} onClick={() => pick(d)}
              aria-label={[dayLabel(d), l && `룩 ${l.title}`, p.length && `일정 ${p.length}개`].filter(Boolean).join(', ')}>
              {l && <img src={l.src} alt="" loading="lazy" />}
              <span className="diary-no">{Number(d.slice(8))}</span>
              {p.length > 0 && <span className="diary-plan">{p[0].title}{p.length > 1 && <b>+{p.length - 1}</b>}</span>}
            </button></li>;
          })}
        </ol>
      </div>

      <section className="diary-side" aria-live="polite">
        <header>
          <h3>{dayLabel(date)}</h3>
          <button type="button" className="close" aria-label="닫기" onClick={() => ref.current?.close()}>×</button>
        </header>
        {sky && <p className="diary-weather">
          {ICON[sky.sky] && <img src={`/interiors/entrance-weather-icon-${ICON[sky.sky]}-v1.webp`} alt="" width={24} height={24} />}
          <span>{sky.sky} {sky.min}~{sky.max}°</span><small>{sky.place}{sky.rain > 0 && ` · 강수 ${sky.rain}%`}</small>
        </p>}
        {picking ? <>
          <ul className="diary-picks">{looks.map(l => <li key={l.id}><button type="button" disabled={busy} aria-pressed={l.id === days[date]} onClick={() => put(date, l.id)} title={l.title} aria-label={l.title}><img src={l.src} alt="" loading="lazy" /></button></li>)}</ul>
          <div className="diary-actions"><button type="button" className="button" onClick={() => setPicking(false)}>돌아가기</button></div>
        </> : <>
          {current?.state === 'error' ? <p className="diary-note">달력을 읽지 못했어요. 잠시 뒤에 다시 열어 주세요.</p>
            : list.length > 0 && <ul className="diary-plans">{list.map((p, i) => <li key={i}><b>{p.time}</b><span>{p.title}</span>{p.place && <small title={p.place}>{p.place}</small>}</li>)}</ul>}
          {look ? <button type="button" className="diary-look" onClick={() => { ref.current?.close(); onOpenLook(look.id); }} aria-label={`「${look.title}」 룩북에서 펼치기`}><img src={look.src} alt="" /><span>{look.title}</span></button>
            : <p className="diary-empty">{readOnly ? '걸어 둔 룩이 없어요.' : past ? '이날 입으신 룩을 남겨 둘까요?' : '이날 입을 룩을 골라 둘까요?'}</p>}
          {!readOnly && <div className="diary-actions">
            {!past && !look && <button type="button" className="button primary" onClick={ask}>이날 코디 부탁하기</button>}
            {looks.length > 0 && <button type="button" className="button" onClick={() => setPicking(true)}>{look ? '다른 룩으로' : '갤러리에서 고르기'}</button>}
            {look && <button type="button" className="button" disabled={busy} onClick={() => clear(date, look)}>내리기</button>}
          </div>}
        </>}
      </section>
    </dialog>
  </>;
}
