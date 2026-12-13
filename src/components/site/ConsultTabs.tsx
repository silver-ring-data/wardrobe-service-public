'use client';
// 작업 목차: 편지지 왼쪽 가장자리에 서류철 칸막이처럼 튀어나온 인덱스 탭. 상담 안에서 맡긴 일마다 탭이 하나씩 붙는다(그만둔 일 포함).
// 탭에는 상담 종류(작은 글자)와 그 일의 제목(코디 이름 · 옷 이름 · 점검 범위)을 두 줄로 적어 나중에 찾기 쉽게 한다.
// 대화 칸의 스크롤바 대신 위치를 알려 주는 몫이다: 지금 보고 있는 일의 탭이 앞으로 나오고, 탭을 누르면 대화의 그 자리로 간다.
// 맡기기 전에 고르고 있는 일이 있으면 맨 아래에 「작성 중」 탭이 붙고, 그 일을 보고 있는 동안에만 아래에 단계 지도(지나온 단계 · 지금 단계 · 남은 단계)를 편다.
import { useEffect, useState, type RefObject } from 'react';
import { KindIcon, type KIND_ICON } from './ConciergeRequest';

/** 단계 지도의 한 칸: at은 그 단계를 물은 말풍선 번호 (아직 묻지 않았으면 null) */
export type TabStep = { label: string; state: 'done' | 'now' | 'todo' | 'skip'; at: number | null };
/** at: 대화에서 그 일의 말 번호(data-i). 「작성 중」은 그 일을 꺼낸 내 말(찾지 못하면 null). label: 상담 종류, sub: 그 일의 제목(결과 이름 · 맡긴 조건, 쓰는 중이면 「작성 중」). from: 맡기기 전에 그 일을 꺼낸 내 말 번호(물음 없이 바로 맡긴 일은 없다). steps: 「작성 중」 아래의 단계 지도 */
export type TaskTab = { at: number | null; from?: number; key: string; label: string; sub?: string; icon: keyof typeof KIND_ICON; state: 'draft' | 'work' | 'done' | 'fail' | 'stop'; title: string; steps?: TabStep[] };

const STATE_KO: Record<TaskTab['state'], string> = { draft: '작성 중', work: '준비 중', done: '받음', fail: '못 받음', stop: '그만둠' };

/** 대화 칸에서 탭의 자리 (작성 중은 쓰는 칸) */
const spot = (feed: HTMLElement, at: number | null) =>
  feed.querySelector<HTMLElement>(at === null ? ':scope > li.composing' : `:scope > [data-i="${at}"]`);

export function ConsultTabs({ tabs, feed, gap }: { tabs: TaskTab[]; feed: RefObject<HTMLElement | null>; gap: number }) {
  const [now, setNow] = useState<string | null>(null);
  // 대화 칸 위쪽 1/3 지점을 지난 마지막 일이 지금 보고 있는 일이다. 맨 아래까지 내려오면 마지막 일.
  // 그 일을 꺼낸 말(from)이 대화 칸 맨 위에 닿았으면 맡긴 말풍선이 아직 아래에 있어도 그 일이다.
  // 맡긴 직후에는 긴 확인 전표가 사이에 있어, 맡긴 말풍선만 보면 앞의 일이 앞에 나온다
  useEffect(() => {
    const el = feed.current;
    if (!el || !tabs.length) return;
    let raf = 0;
    const look = () => {
      raf = 0;
      const line = el.scrollTop + el.clientHeight / 3;
      const atEnd = el.scrollHeight - el.scrollTop - el.clientHeight < 8;
      let cur: string | null = null;
      const reached = (at: number | null, y: number) => { const li = spot(el, at); return !!li && li.offsetTop - el.offsetTop <= y; };
      for (const t of tabs) if (reached(t.at, line) || (t.from !== undefined && reached(t.from, el.scrollTop + gap + 8))) cur = t.key;
      setNow(atEnd ? tabs.at(-1)!.key : cur ?? tabs[0].key);
    };
    const later = () => { if (!raf) raf = requestAnimationFrame(look); };
    look();
    el.addEventListener('scroll', later, { passive: true });
    const ro = new ResizeObserver(later);
    ro.observe(el);
    return () => { cancelAnimationFrame(raf); el.removeEventListener('scroll', later); ro.disconnect(); };
  }, [feed, tabs, gap]);
  if (!tabs.length) return null;
  const go = (t: { at: number | null }) => {
    const el = feed.current;
    if (!el) return;
    const li = spot(el, t.at);
    el.scrollTo({ top: li ? li.offsetTop - el.offsetTop - gap : el.scrollHeight, behavior: 'smooth' });
  };
  return (
    <nav className="task-tabs" aria-label="이 상담에서 맡긴 일">
      <ol>
        {tabs.map(t => (
          <li key={t.key}>
            <button type="button" data-state={t.state} aria-current={now === t.key || undefined} title={`${t.title} · ${STATE_KO[t.state]}`} onClick={() => go(t)}>
              <KindIcon kind={t.icon} /><span className="tab-text"><small>{t.label}</small><span>{t.sub ?? t.label}</span></span>
            </button>
            {t.steps && now === t.key && <ol className="tab-steps" aria-label="상담 단계">
              {t.steps.map((st, n) => <li key={n} data-state={st.state}>
                <button type="button" disabled={st.at === null} title={st.state === 'skip' ? '해당하지 않아 건너뛴 단계' : undefined} aria-current={st.state === 'now' ? 'step' : undefined} onClick={() => go(st)}>{st.label}</button>
              </li>)}
            </ol>}
          </li>
        ))}
      </ol>
    </nav>
  );
}
