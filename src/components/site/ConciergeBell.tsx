'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { getConciergeBell, setAiConnection, type BellData } from '@/app/ai-job-actions';
import type { JobSummary } from '@/lib/ai-jobs';
import { KEYS, readLS, writeLS } from '@/components/wardrobe/storage';
import { aiPresence } from './AiConnection';
import { KIND_ICON } from './ConciergeRequest';
import { NAV } from './PageFade';

/**
 * 상단바 알림 벨. 이 사이트에서 기다리는 일(코디 추천 · 착샷 · 살까 말까 · 옷 등록 · 쪽지 답장)의 알림을 어느 화면에서든 본다.
 * 탭 셋: 할 일(확인 전 · 답장 · 보류 · 다시 요청) / 진행 중(준비 · 대기, 자리 비움 경고) / 최근 기록(날짜별).
 * 줄마다 그 아이템의 사진(착샷 · 상품컷 · 후보 사진 · 기준 옷)을 두고, 오른쪽 아래 배지의 아이콘이 종류, 색이 상태다. 줄을 누르면 컨시어지에서 그 요청을 연다(/ai?open=번호).
 * 「확인 전」은 컨시어지와 같은 브라우저 저장값(KEYS.seen)을 쓰고, 바뀌면 SEEN_EVENT로 서로 알린다.
 */
export const SEEN_EVENT = 'maison:seen';
/** 요청을 맡기거나 상태를 바꾼 화면이 보내는 신호. 알림 벨이 바로 새로 받는다 */
export const JOBS_EVENT = 'maison:jobs';
/** 요청을 맡기거나 바꾼 뒤 부른다 (컨시어지·옷장·룩북 어디서든) */
export const announceJobs = () => window.dispatchEvent(new Event(JOBS_EVENT));
// 1분마다, 화면이 보일 때만 새로 받는다 (Supabase 무료 전송량)
// 맡김·손질 중인 요청이 있으면 5초마다, 없으면 1분마다 새로 받는다 (요약 몇 KB라 부하는 작다)
const POLL_MS = 60_000, ACTIVE_POLL_MS = 5_000;

type Kind = JobSummary['kind'];
type Tone = 'ready' | 'reply' | 'alert' | 'work' | 'quiet';
type Tab = 'todo' | 'work' | 'log';

// 종류: 이름과 아이콘. 컨시어지의 요청 아이콘을 쓰고, 없는 것(옷 등록 · 쪽지 · 모델 얼굴)은 같은 굵기로 그린다
const KIND: Record<Kind, { label: string; icon: string }> = {
  pressing: { label: '옷 등록', icon: 'M3.5 17.5h14.5l1.3-3.6A5 5 0 0 0 14.6 7.5H8.5M3.5 17.5l1.8-4.5h11.2M9 7.5V5.5' },
  outfit: { label: '코디 추천', icon: KIND_ICON.outfit },
  look_image: { label: '착샷', icon: KIND_ICON.look_image },
  model_samples: { label: '모델 얼굴', icon: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8c0-3.3 3.1-6 7-6s7 2.7 7 6' },
  purchase: { label: '구매 상담', icon: KIND_ICON.purchase },
  compare: { label: '구매 상담', icon: KIND_ICON.purchase },
  question: { label: '쪽지', icon: 'M4 6.5h16v11H4v-11Zm0 0 8 6 8-6' },
};
const WARN_ICON = 'M12 4 21 19.5H3L12 4Zm0 6v4.5m0 2.5v.5';

const two = (n: number) => String(n).padStart(2, '0');
// 시각은 한국 시간(UTC+9)으로 만든다 (컨시어지와 같은 방식)
const kst = (iso: string) => new Date(new Date(iso).getTime() + 9 * 3600_000);
const dayKey = (iso: string) => kst(iso).toISOString().slice(0, 10);
const clock = (iso: string) => { const d = kst(iso); return `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`; };
const ago = (iso: string, now: number) => {
  const m = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
  return m < 1 ? '방금' : m < 60 ? `${m}분 전` : m < 1440 ? `${Math.round(m / 60)}시간 전` : `${Math.round(m / 1440)}일 전`;
};
/** 손질·준비를 시작한 뒤 지난 시간: 방금 시작 / n분째 / n시간째 */
const since = (iso: string, now: number) => {
  const m = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
  return m < 1 ? '방금 시작' : m < 60 ? `${m}분째` : `${Math.round(m / 60)}시간째`;
};
const dayLabel = (key: string, now: number) => {
  const today = dayKey(new Date(now).toISOString());
  const yesterday = dayKey(new Date(now - 86_400_000).toISOString());
  return key === today ? '오늘' : key === yesterday ? '어제' : `${Number(key.slice(5, 7))}월 ${Number(key.slice(8, 10))}일`;
};

const finished = (j: JobSummary) => j.status === 'done' || j.status === 'failed';
const parentOf = (j: JobSummary, all: JobSummary[]) => j.kind === 'question' ? all.find(x => String(x.id) === j.parent_id) : undefined;
const titleOf = (j: JobSummary, all: JobSummary[]): string => {
  const p = parentOf(j, all);
  // 상담에 바로 물은 질문(원래 요청 없음)은 「상담 답장」
  if (j.kind === 'question') return p ? titleOf(p, all) : j.parent_id ? '쪽지' : '상담 답장';
  return j.title || j.request || j.name || (j.kind === 'compare' ? '후보 비교' : j.kind === 'model_samples' ? '매장 모델 얼굴' : '요청');
};
// 끝난 상태의 이름과 색
const outcome = (j: JobSummary): { text: string; tone: Tone } => {
  if (j.kind === 'question') return { text: j.status === 'failed' ? '답장 실패' : '답장 도착', tone: j.status === 'failed' ? 'alert' : 'reply' };
  if (j.status === 'failed') return { text: j.try0 ? '확인 필요' : j.kind === 'pressing' ? '보류' : '다시 요청 필요', tone: 'alert' };
  if (j.kind === 'pressing' && j.applied === 'false') return { text: '확인 대기', tone: 'reply' };
  return { text: j.kind === 'pressing' ? '진열 완료' : '도착', tone: 'ready' };
};

const Icon = ({ d, size = 16 }: { d: string; size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round" /></svg>
);

type Row = { key: string; ids: number[]; open: number; kind: Kind; title: string; text: string; tone: Tone; at: string; thumb: string | null };

export function ConciergeBell() {
  const router = useRouter();
  const pathname = usePathname();
  const [data, setData] = useState<BellData | null>(null);
  const [seen, setSeen] = useState<number[] | null>(null);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>('todo');
  const [now, setNow] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  // 카드는 body에 따로 그린다. 상단바 안에 두면 옷장의 Styling room(상단바보다 위 층)에 가려진다
  const [pos, setPos] = useState<{ top: number; right: number } | null>(null);

  const load = useCallback(async () => {
    const d = await getConciergeBell().catch(() => null);
    setData(d);
    setNow(Date.now());
    // 처음이면 지금 끝나 있는 것은 모두 본 것으로 둔다 (컨시어지와 같은 규칙)
    const saved = readLS<number[] | null>(KEYS.seen, null);
    if (!saved && d) { const first = d.jobs.filter(finished).map(j => j.id); writeLS(KEYS.seen, first); setSeen(first); }
    else setSeen(saved);
  }, []);
  // 처음, 화면을 옮길 때, 다시 보일 때, 요청이 바뀌었다는 신호(JOBS_EVENT)를 받을 때 바로 새로 받는다.
  // 그 밖에는 보일 때만 처리 중이면 5초, 아니면 1분마다
  // eslint-disable-next-line react-hooks/set-state-in-effect -- 서버에서 알림을 받아 온다
  useEffect(() => { load(); setOpen(false); }, [load, pathname]);
  const active = !!data?.jobs.some(j => j.status === 'pending' || j.status === 'running');
  useEffect(() => {
    const tick = window.setInterval(() => { if (document.visibilityState === 'visible') load(); }, active ? ACTIVE_POLL_MS : POLL_MS);
    return () => window.clearInterval(tick);
  }, [load, active]);
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible') load(); };
    const onSeen = () => setSeen(readLS<number[] | null>(KEYS.seen, null));
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener(JOBS_EVENT, load);
    window.addEventListener(SEEN_EVENT, onSeen);
    window.addEventListener('storage', onSeen);
    return () => { document.removeEventListener('visibilitychange', onVisible); window.removeEventListener(JOBS_EVENT, load); window.removeEventListener(SEEN_EVENT, onSeen); window.removeEventListener('storage', onSeen); };
  }, [load]);
  // 밖을 누르거나 Esc로 닫는다
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { const t = e.target as Node; if (!boxRef.current?.contains(t) && !cardRef.current?.contains(t)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const jobs = data?.jobs ?? [];
  const isSeen = (id: number) => !seen || seen.includes(id);
  // 이어 묻기는 원래 요청을, 상담에 바로 물은 질문은 그 질문을 연다 (컨시어지가 그 요청이 든 상담을 연다)
  const openOf = (j: JobSummary) => j.kind === 'question' && j.parent_id ? Number(j.parent_id) : j.id;
  // 쪽지는 원래 요청의 사진을 쓴다
  const thumbOf = (j: JobSummary) => j.kind === 'question' ? parentOf(j, jobs)?.thumb ?? null : j.thumb;
  // 할 일: 확인하지 않은 완료 · 실패와 답장, 진열에 걸기를 기다리는 상품컷. 얼굴 샘플은 설정에서 보므로 뺀다
  const todo: Row[] = jobs
    // 프레싱 확인 대기는 열어 봤어도 진열에 걸 때까지 할 일로 남긴다
    .filter(j => finished(j) && (!isSeen(j.id) || (j.kind === 'pressing' && j.applied === 'false')) && j.kind !== 'model_samples')
    .map(j => ({ key: 'todo-' + j.id, ids: [j.id], open: openOf(j), kind: parentOf(j, jobs)?.kind ?? j.kind, title: titleOf(j, jobs), ...outcome(j), at: j.updated_at, thumb: thumbOf(j) }))
    .sort((a, b) => b.at.localeCompare(a.at));
  // 진행 중: 준비 중을 먼저, 그다음 대기를 맡긴 순서로
  const working: Row[] = jobs
    .filter(j => j.status === 'running' || j.status === 'pending')
    .sort((a, b) => (a.status === 'running' ? 0 : 1) - (b.status === 'running' ? 0 : 1) || a.id - b.id)
    .map(j => ({ key: 'work-' + j.id, ids: [], open: openOf(j), kind: j.kind === 'question' ? (parentOf(j, jobs)?.kind ?? 'question') : j.kind, title: j.kind === 'question' ? '쪽지 · ' + titleOf(j, jobs) : titleOf(j, jobs), text: j.status === 'running' ? '준비 중' : '대기', tone: j.status === 'running' ? 'work' : 'quiet', at: j.status === 'running' ? j.updated_at : j.created_at, thumb: thumbOf(j) }));
  const presence = data && now ? aiPresence(data.status, now) : null;
  const away = data && presence && (!data.status.enabled || !presence.online) ? (data.status.enabled ? presence.text : 'AI 연결이 꺼져 있어요. 왼쪽 전원 버튼에서 켤 수 있어요.') : '';
  // 최근 기록: 맡긴 때와 끝난 때를 시간순으로, 날짜별로 묶는다
  const log: Row[] = jobs.flatMap(j => [
    { key: j.id + '-a', ids: [], open: openOf(j), kind: j.kind, title: titleOf(j, jobs), text: j.kind === 'question' ? '보냄' : '맡김', tone: 'quiet' as Tone, at: j.created_at, thumb: null },
    ...(finished(j) ? [{ key: j.id + '-b', ids: [], open: openOf(j), kind: j.kind, title: titleOf(j, jobs), ...outcome(j), at: j.updated_at, thumb: null }] : []),
  ]).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 20);
  const days = log.reduce<{ key: string; rows: Row[] }[]>((acc, r) => {
    const k = dayKey(r.at);
    if (acc.at(-1)?.key === k) acc.at(-1)!.rows.push(r); else acc.push({ key: k, rows: [r] });
    return acc;
  }, []);

  const count = todo.length;
  // 다른 탭을 보고 있어도 알 수 있게 탭 제목 앞에 할 일 수를 붙인다
  useEffect(() => {
    const strip = (t: string) => t.replace(/^\(\d+\) /, '');
    const apply = () => { const base = strip(document.title); const next = count ? `(${count}) ${base}` : base; if (document.title !== next) document.title = next; };
    apply();
    const t = window.setTimeout(apply, 300); // 화면을 옮기면 Next가 제목을 다시 쓰므로 한 번 더
    return () => window.clearTimeout(t);
  }, [count, pathname]);

  const markSeen = (ids: number[]) => {
    const base = readLS<number[]>(KEYS.seen, []);
    const next = [...base, ...ids.filter(id => !base.includes(id))].slice(-500);
    writeLS(KEYS.seen, next); setSeen(next);
    window.dispatchEvent(new Event(SEEN_EVENT));
  };
  const go = (r: Row) => {
    if (r.ids.length) markSeen(r.ids);
    setOpen(false);
    router.push(`/ai?open=${r.open}`);
  };
  const toggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    setPos({ top: b.bottom + 10, right: window.innerWidth - b.right - 6 });
    // 열 때는 할 일 → 진행 중 → 기록 중 내용이 있는 첫 탭
    if (!open) setTab(todo.length ? 'todo' : working.length ? 'work' : 'log');
    setOpen(o => !o);
  };

  // 한 줄: 행택(컨시어지 진행 줄과 같은 네모, 오른쪽 아래 배지 = 종류 아이콘 · 상태 색) · 제목 · 상태 · 종류 · 시각. 사진이 없으면 네모 가운데 아이콘
  const row = (r: Row, meta: string) => (
    <li key={r.key}><button type="button" className="bell-row" data-tone={r.tone} onClick={() => go(r)}>
      {r.thumb
        // eslint-disable-next-line @next/next/no-img-element -- 사진은 고정 주소(/img)라 next/image 최적화를 쓰지 않는다
        ? <span className="bell-thumb"><img src={r.thumb} alt="" loading="lazy" /><span className="bell-badge"><Icon d={KIND[r.kind].icon} size={11} /></span></span>
        : <span className="bell-icon"><Icon d={KIND[r.kind].icon} size={18} /></span>}
      <span className="bell-text">
        <span className="bell-title">{r.title}</span>
        <span className="bell-meta"><b>{r.text}</b>{KIND[r.kind].label} · {meta}</span>
      </span>
    </button></li>
  );

  if (!data) return null;
  const tabs: [Tab, string, number | null][] = [['todo', '할 일', count], ['work', '진행 중', working.length], ['log', '최근 기록', null]];
  // AI 연결 켜기·끄기 (주인만). 켜짐·응대 중 / 켜짐·자리 비움 / 꺼짐을 점 색으로 보인다
  const power = !data.status.enabled ? 'off' : presence?.online ? 'on' : 'away';
  const powerLabel = power === 'off' ? 'AI 연결 꺼짐 · 누르면 켜요' : power === 'on' ? `AI 연결 켜짐 · ${presence?.text ?? ''} · 누르면 꺼요` : `AI 연결 켜짐 · ${presence?.text ?? ''} · 누르면 꺼요`;
  const togglePower = async () => {
    const next = !data.status.enabled;
    setData({ ...data, status: { ...data.status, enabled: next } });
    const r = await setAiConnection(next);
    if (!r.ok) setData({ ...data, status: { ...data.status, enabled: !next } });
    // 벨과 컨시어지·새 옷 넣기 창의 안내가 바로 따라오게 알린다. 서버에서 그리는 화면(컨시어지)은 새로 받는다
    announceJobs();
    router.refresh();
  };
  return (
    <div className="bell" ref={boxRef}>
      {data.status.owner && (
        <button type="button" className="topbar-icon ai-power" data-power={power} aria-pressed={data.status.enabled} aria-label={powerLabel} title={powerLabel} onClick={togglePower}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 4v7M7.8 7.2a6.5 6.5 0 1 0 8.4 0" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" /></svg>
          <span className="ai-power-dot" aria-hidden="true" />
        </button>
      )}
      <button type="button" className="topbar-icon bell-button" aria-haspopup="dialog" aria-expanded={open}
        aria-label={count ? `알림, 확인할 것 ${count}개` : '알림'} title="알림" onClick={toggle}>
        {/* 호텔 프런트의 탁상 벨 */}
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4.5 16.5h15M5.5 19.5h13M6 16.5a6 6 0 0 1 12 0M12 10.5V9M10.5 8.6h3" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" /></svg>
        {count > 0 && <span className="bell-count" aria-hidden="true">{count > 9 ? '9+' : count}</span>}
      </button>
      {open && pos && createPortal(
        <div className="bell-card" ref={cardRef} role="dialog" aria-label="알림" style={{ top: pos.top, right: pos.right }}>
          <div className="bell-tabs" role="tablist">
            {tabs.map(([key, label, n]) => (
              <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>
                {label}{n ? <span className="bell-tab-count" data-tab={key}>{n}</span> : null}
              </button>
            ))}
          </div>

          <div className="bell-panel" role="tabpanel">
            {tab === 'todo' && (count ? <>
              <div className="bell-panel-top"><button type="button" className="quiet" onClick={() => markSeen(todo.flatMap(r => r.ids))}>모두 확인</button></div>
              <ul className="bell-list">{todo.map(r => row(r, ago(r.at, now)))}</ul>
            </> : <p className="bell-empty">새로 확인할 것이 없어요.</p>)}

            {tab === 'work' && <>
              {away && <p className="bell-away"><Icon d={WARN_ICON} size={15} />{away}</p>}
              {working.length ? <ul className="bell-list">{working.map(r => row(r, r.tone === 'work' ? since(r.at, now) : ago(r.at, now) + ' 맡김'))}</ul>
                : <p className="bell-empty">맡긴 일이 모두 끝났어요.</p>}
            </>}

            {tab === 'log' && <>
              {days.map(d => (
                <section key={d.key} className="bell-day">
                  <h3>{dayLabel(d.key, now)}</h3>
                  <ol className="bell-log">{d.rows.map(r => (
                    <li key={r.key}><button type="button" data-tone={r.tone} onClick={() => go(r)}>
                      <time dateTime={r.at}>{clock(r.at)}</time>
                      <span className="bell-dot" aria-hidden="true" />
                      <span className="bell-log-text"><b>{KIND[r.kind].label} {r.text}</b>{r.title}</span>
                    </button></li>
                  ))}</ol>
                </section>
              ))}
              <Link transitionTypes={NAV} className="bell-more" href="/ai" onClick={() => setOpen(false)}>컨시어지에서 모두 보기 ›</Link>
            </>}
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
