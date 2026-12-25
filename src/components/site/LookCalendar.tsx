'use client';
import { useRouter } from 'next/navigation';
import { startTransition, useEffect, useRef, useState } from 'react';
import { setLookDay } from '@/app/actions';
import { inTour, roomPath, tellTour } from '@/lib/tour';
import { tourHungDate } from './tour-story';
import { previewDiaryWeather, previewMonth } from '@/app/ai-job-actions';
import type { MonthPlans, Plan } from '@/lib/calendar';
import type { DiaryWeather } from '@/lib/weather';
import { regionOf } from '@/lib/region';
import { askForDay } from '@/lib/consult-return';
import { cleanLookDays, datesIn, isSpecial, monthAfter, planKeys, todayKst, weekdayOf, WHY_MAX, type DayPick, type LookDays } from '@/lib/look-days';
import { KEYS, readLS, writeLS } from '@/components/wardrobe/storage';
import type { Extra } from '@/lib/example-items';
import { askConfirm } from './ConfirmDialog';
import { ICON } from './EntranceWeather';
import { NAV } from './PageFade';

// 갤러리 벽 달력 (docs/screens/lookbook.md). 벽에는 이번 달 한 장이 걸려 있고, 누르면 한 달의 일정과 그날 입을(입은) 룩을 펼친다.
// 룩은 착용컷이 있는 것만 건다. 일정은 구글 달력에서 읽기만 한다 (src/lib/calendar.ts)
type DayLook = { id: string; title: string; src?: string; reason?: string; extras?: Extra[] | null };
/** 자주 쓰는 이유. 옷을 바꿔 달라고 할 때 컨시어지에도 전해진다 */
const WHYS = ['많이 걸어요', '활동적인 날이에요', '격식 있는 자리예요', '사진을 찍어요', '비가 와요', '추워요'];
const WHY_SEP = ' · ';
/** 달력은 오늘에서 앞뒤로 한 해까지만 넘긴다 */
const MONTHS_AWAY = 12;
const WEEK = ['일', '월', '화', '수', '목', '금', '토'];
const monthName = (month: string) => new Date(month + '-01T00:00:00Z').toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });
const dayLabel = (date: string) => new Date(date + 'T00:00:00Z').toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'long', timeZone: 'UTC' });

/** 작은 선 그림 (펼치기 · 내리기 · 고치기) */
const glyph = (d: string) => <svg viewBox="0 0 16 16" width={14} height={14} fill="none" stroke="currentColor" strokeWidth={1.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
/** 일정 한 줄: 시각 · 이름, 오른쪽 끝에 장소 */
const planRow = (p: Plan) => <><b>{p.time}</b><span>{p.title}</span>{p.place && <small title={p.place}>{p.place}</small>}</>;

/** today: 달력의 오늘 (없으면 실제 오늘), itemIds: 그 룩에 입은 내 옷, onShot: 컨시어지 새 상담에서 그 룩의 착용컷을 다시 만든다 */
export function LookCalendar<L extends DayLook>({ today = todayKst(), looks, initialDays, dataMode, readOnly, onOpenLook, onShot, itemIds, flat = false }: { today?: string; looks: L[]; initialDays: LookDays; dataMode: 'supabase' | 'local'; readOnly: boolean; onOpenLook: (id: string) => void; onShot: (l: L) => void; itemIds: (id: string) => number[]; /** 핸드폰: 벽 달력 대신 화면에 바로 펼쳐 둔다 */ flat?: boolean }) {
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const [days, setDays] = useState<LookDays>(initialDays);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [date, setDate] = useState(today);
  const [picking, setPicking] = useState(false);
  /** 일정 고르는 목록을 펼쳤는지 */
  const [choosing, setChoosing] = useState(false);
  /** 고치는 중인 이유. null이면 보기만 한다 */
  const [why, setWhy] = useState<string | null>(null);
  /** 저장하지 못한 까닭. 화면의 알림 띠는 펼친 창에 가리므로 창 안에 보인다 */
  const [failed, setFailed] = useState('');
  const [busy, setBusy] = useState(false);
  const [plans, setPlans] = useState<Record<string, MonthPlans>>({});
  const [weather, setWeather] = useState<Record<string, DiaryWeather | null>>({});
  // 다시 들어오면 서버가 준 값으로 맞춘다. 로컬 모드는 브라우저에 남긴 값을 예시 위에 얹는다
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 서버 값(과 브라우저 저장값)으로 다시 맞춘다
    setDays(dataMode === 'local' ? { ...initialDays, ...cleanLookDays(readLS(KEYS.lookDays, {})) } : initialDays);
  }, [dataMode, initialDays]);

  const byId = new Map(looks.map(l => [l.id, l]));
  const lookOn = (d: string) => byId.get(days[d]?.look ?? '');
  const current = plans[month];
  const planned = (d: string) => (current?.state === 'ok' ? current.days[d] ?? [] : []);

  /** 그날 옷을 맞출 일정 하나: 주인이 고른 것, 없으면 첫 특별한 날, 그것도 없으면 첫 일정. 옷은 하루에 한 번 입으므로 칸에는 이것만 적는다 */
  const mainOf = (d: string) => {
    const list = planned(d), picked = planKeys(list).indexOf(days[d]?.plan ?? '');
    return list[picked] ?? list.find(p => isSpecial(p.title)) ?? list[0];
  };

  const loadMonth = (m: string) => {
    if (plans[m]?.state === 'ok') return;
    void previewMonth(m).catch((): MonthPlans => ({ state: 'error' })).then(r => setPlans(p => ({ ...p, [m]: r })));
  };
  // 일정이 있는 날은 늘, 없는 날은 예보가 있는 보름 안에만 날씨를 찾는다. 달력을 펼쳐 그달 일정을 받은 뒤에 묻는다
  const ahead = (Date.parse(date) - Date.parse(today)) / 86_400_000;
  const main = mainOf(date);
  const region = regionOf(main?.place ?? ''), wkey = `${date} ${region}`;
  const wants = !!current && !(wkey in weather) && (planned(date).length > 0 || (ahead >= 0 && ahead < 15));
  useEffect(() => {
    if (wants) void previewDiaryWeather(date, region).catch(() => null).then(w => setWeather(x => ({ ...x, [wkey]: w })));
  }, [wants, date, region, wkey]);
  const [touring, setTouring] = useState(false);
  /** 매장 안내에서 날짜 없이 저장한 룩: 달력에 직접 걸기 전에는 안내를 마친 것으로 치지 않는다 */
  const [tourHung, setTourHung] = useState(false);
  const pick = (d: string) => { setDate(d); setPicking(false); setChoosing(false); setWhy(null); setFailed(''); };
  const turn = (m: string) => { setMonth(m); loadMonth(m); pick(today.startsWith(m) ? today : m + '-01'); };
  const tomorrow = new Date(Date.parse(today) + 86_400_000).toISOString().slice(0, 10);
  const open = () => {
    const hung = tourHungDate(), tour = inTour(); // 매장 안내에서는 방금 착용컷을 건 날로 펼친다. 아직 걸지 않았으면 내일이 있는 달을 편다
    if (hung || !tour) { turn((hung ?? today).slice(0, 7)); pick(hung ?? today); } else turn(tomorrow.slice(0, 7));
    ref.current?.showModal(); setTouring(tour);
    if (hung || tourHung) { setTourHung(true); tellTour({ step: 'opened' }); }
  };

  // 펼쳐 둔 달력은 누르지 않아도 이번 달 일정을 받는다
  useEffect(() => { if (flat) loadMonth(today.slice(0, 7)); }, [flat]); // eslint-disable-line react-hooks/exhaustive-deps

  const put = async (d: string, pick: DayPick | null) => {
    setBusy(true); setFailed('');
    const next = { ...days };
    if (pick) next[d] = pick; else delete next[d];
    if (dataMode === 'local') writeLS(KEYS.lookDays, next);
    else {
      const r = await setLookDay(d, pick).catch(() => ({ ok: false as const, error: '연결이 끊겼어요.' }));
      if (!r.ok) { setBusy(false); setFailed('달력에 걸지 못했어요: ' + (('error' in r && r.error) || '')); return false; }
    }
    setDays(next); setBusy(false); setPicking(false); setChoosing(false); setWhy(null);
    return true;
  };
  /** 룩을 걸면 이어서 이유를 적을 수 있게 칸을 연다. 매장 안내에서는 그 칸이 다음으로 가는 버튼을 가려 열지 않는다 */
  const hang = async (id: string) => { if (await put(date, { look: id, plan: days[date]?.plan })) { if (inTour()) { setTourHung(true); tellTour({ step: 'opened' }); } else setWhy(''); } };
  const clear = async (d: string, look: L) => {
    if (await askConfirm({ title: `${dayLabel(d)}의 룩을 내릴까요?`, body: `「${look.title}」 룩을 이날 달력에서만 내려요. 갤러리에는 그대로 있어요.`, confirm: '내리기' })) await put(d, days[d]?.plan ? { plan: days[d].plan } : null);
  };
  /** 컨시어지에 부탁한다. 옷을 바꿀 룩이면 그 옷을 Styling room에 담아 가서, 바꿀 옷만 빼면 되게 한다 */
  const ask = async (l?: L) => {
    const ids = l ? itemIds(l.id) : [];
    if (l) {
      const lost = readLS<number[]>(KEYS.selection, []).filter(id => !ids.includes(id)).length;
      if (lost && !(await askConfirm({ title: 'Styling room을 이 룩으로 바꿀까요?', body: `지금 Styling room에 담긴 옷 중 ${lost}벌이 빠져요. 빠진 옷은 옷장에서 다시 담으실 수 있어요.`, confirm: '바꾸고 가기' }))) return;
      writeLS(KEYS.selection, ids);
    }
    askForDay({ date, plan: main, ...(l ? { look: { title: l.title, ids, extras: l.extras ?? undefined }, why: days[date]?.why } : {}) });
    ref.current?.close();
    startTransition(() => router.push(roomPath('/ai'), { transitionTypes: NAV }));
  };

  const sky = weather[wkey];
  const look = lookOn(date), past = date < today, list = planned(date);
  // 주인이 적은 이유가 없으면 스타일리스트가 코디를 고르며 적은 이유를 보인다
  const reason = days[date]?.why || look?.reason?.trim(), worn = look ? itemIds(look.id) : [];
  const parts = (why ?? '').split(WHY_SEP).map(x => x.trim()).filter(Boolean);
  const wall = today.slice(0, 7);
  const blanks = (m: string) => Array.from({ length: weekdayOf(m + '-01') }, (_, i) => <li key={'b' + i} aria-hidden="true" />);

  const content = <>
      <div className="diary-month">
        <header>
          <h2>{monthName(month)} <small>{month.slice(0, 4)}</small></h2>
          <button type="button" aria-label="이전 달" disabled={month <= monthAfter(today.slice(0, 7), -MONTHS_AWAY)} onClick={() => turn(monthAfter(month, -1))}>‹</button>
          <button type="button" aria-label="다음 달" disabled={month >= monthAfter(today.slice(0, 7), MONTHS_AWAY)} onClick={() => turn(monthAfter(month, 1))}>›</button>
        </header>
        <ol className="diary-grid">
          {WEEK.map(w => <li key={w} className="is-week">{w}</li>)}
          {blanks(month)}
          {datesIn(month).map(d => {
            const l = lookOn(d), p = mainOf(d);
            return <li key={d}><button type="button" className="diary-day" aria-pressed={d === date} data-today={d === today || undefined} onClick={() => pick(d)}
              aria-label={[dayLabel(d), l && `룩 ${l.title}`, p && `일정 ${p.title}`].filter(Boolean).join(', ')}>
              <span className="diary-cap"><span className="diary-no">{Number(d.slice(8))}</span>{p && <span className="diary-plan" title={p.title}>{p.title}</span>}</span>
              {l && <img src={l.src} alt="" loading="lazy" />}
            </button></li>;
          })}
        </ol>
      </div>

      <section className="diary-side" aria-live="polite">
        <header>
          <h3>{dayLabel(date)}</h3>
          <button type="button" className="close" aria-label="닫기" onClick={() => ref.current?.close()}>×</button>
        </header>
        {sky && <p className="diary-weather"><b>날씨</b>
          {ICON[sky.sky] && <img src={`/interiors/entrance-weather-icon-${ICON[sky.sky]}-v1.webp`} alt="" width={24} height={24} />}
          <span>{sky.kind === 'usual' ? '예년 이맘때' : sky.sky} {sky.min}~{sky.max}°</span><small>{sky.place.split(' ')[0]}{sky.rain > 0 && ` · 강수 ${sky.rain}%`}</small>
        </p>}
        {sky === null && list.length > 0 && <p className="diary-note">날씨를 가져오지 못했어요.</p>}
        {touring && !tourHung && <p className="diary-note tour-note" role="status">{date === tomorrow ? '' : `내일(${dayLabel(tomorrow)}) 날짜를 누르고, `}「갤러리에서 고르기」에서 방금 저장한 룩을 골라 주세요.</p>}
        {failed && <p className="diary-note" role="alert">{failed}</p>}
        {picking ? <>
          <ul className="diary-picks">{looks.map(l => <li key={l.id}><button type="button" disabled={busy} aria-pressed={l.id === days[date]?.look} onClick={() => hang(l.id)} title={l.title} aria-label={l.title}><img src={l.src} alt="" loading="lazy" /></button></li>)}</ul>
          <div className="diary-actions"><button type="button" className="button" onClick={() => setPicking(false)}>돌아가기</button></div>
        </> : <>
          {current?.state === 'error' ? <p className="diary-note">달력을 읽지 못했어요. 잠시 뒤에 다시 열어 주세요.</p>
            : main && <div className="diary-plans">
              {list.length > 1 ? <button type="button" className="diary-line" aria-expanded={choosing} title={`일정 ${list.length}개 중에서 고르기`} onClick={() => setChoosing(!choosing)}><em>일정</em>{planRow(main)}{glyph('M4 6l4 4 4-4')}</button>
                : <div className="diary-line"><em>일정</em>{planRow(main)}</div>}
              {choosing && <ul>{list.map((p, i) => <li key={i}>
                <button type="button" disabled={busy || readOnly} aria-pressed={p === main} onClick={() => void put(date, { ...days[date], plan: planKeys(list)[i] })}>{planRow(p)}</button>
              </li>)}</ul>}
            </div>}
          {look ? <div className="diary-wear">
            <figure className="diary-look">
              <button type="button" className="diary-shot" onClick={() => { ref.current?.close(); onOpenLook(look.id); }} aria-label={`「${look.title}」 룩북에서 펼치기`}><img src={look.src} alt="" /></button>
              <figcaption><span title={look.title}>{look.title}</span>{!readOnly && <button type="button" onClick={() => setPicking(true)}>다른 룩</button>}</figcaption>
              {!readOnly && <button type="button" className="diary-off" disabled={busy} title="이날에서 내리기" aria-label="이날에서 내리기" onClick={() => clear(date, look)}>{glyph('M4 4l8 8M12 4l-8 8')}</button>}
            </figure>
            {why !== null ? <form className="diary-why" onSubmit={e => { e.preventDefault(); void put(date, { ...days[date], why: why.trim() || undefined }); }}>
              <label htmlFor="diary-why">이 룩을 고른 이유</label>
              <div>{WHYS.map(w => { const on = parts.includes(w); return <button key={w} type="button" aria-pressed={on} onClick={() => setWhy((on ? parts.filter(x => x !== w) : [...parts, w]).join(WHY_SEP))}>{w}</button>; })}</div>
              <textarea id="diary-why" value={why} rows={2} maxLength={WHY_MAX} placeholder="예: 많이 걸어서 굽 낮은 신발로" onChange={e => setWhy(e.target.value)} />
              <p className="diary-acts"><button type="submit" className="button primary" disabled={busy}>저장</button><button type="button" className="button" onClick={() => setWhy(null)}>취소</button></p>
            </form> : <div className="diary-why">
              {(reason || !readOnly) && <span>이 룩을 고른 이유{!readOnly && <button type="button" title="이유 고치기" aria-label="이유 고치기" onClick={() => setWhy(days[date]?.why ?? '')}>{glyph('M3 13l.7-2.8 7-7a1.4 1.4 0 0 1 2 2l-7 7L3 13z')}</button>}</span>}
              {reason && <p>{reason}</p>}
              {!readOnly && <div className="diary-acts">
                {!worn.length && <small>착용컷만 있는 룩이라 옷을 바꾸거나 다시 찍을 수 없어요.</small>}
                {worn.length > 0 && !past && <button type="button" className="button" onClick={() => ask(look)}>옷 바꾸기</button>}
                {worn.length > 0 && <button type="button" className="button" onClick={() => { ref.current?.close(); onShot(look); }}>착용컷 다시 만들기</button>}
              </div>}
            </div>}
          </div> : <>
            <p className="diary-empty">{readOnly ? '걸어 둔 룩이 없어요.' : past ? '이날 입으신 룩을 남겨 둘까요?' : '이날 입을 룩을 골라 둘까요?'}</p>
            {!readOnly && <div className="diary-actions">
              {!past && <button type="button" className="button primary" onClick={() => ask()}>이날 코디 부탁하기</button>}
              {looks.length > 0 && <button type="button" className="button" onClick={() => setPicking(true)}>갤러리에서 고르기</button>}
            </div>}
          </>}
        </>}
      {/* 매장 안내: 펼친 달력이 안내 카드를 가리므로 여기서 다음으로 이어 준다 */}
        {touring && tourHung && <button type="button" className="button primary tour-next" onClick={() => ref.current?.close()}>달력 닫고 안내 이어 가기</button>}
      </section>
  </>;
  if (flat) return <div className="diary phone-diary">{content}</div>;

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
      {content}
    </dialog>
  </>;
}
