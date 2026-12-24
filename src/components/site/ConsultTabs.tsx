'use client';
// 작업 목차: 편지지 왼쪽 가장자리에 서류철 칸막이처럼 튀어나온 인덱스 탭. 상담 안에서 맡긴 일마다 탭이 하나씩 붙는다(그만둔 일 포함).
// 탭에는 상담 종류(작은 글자)와 그 일의 제목(코디 이름 · 옷 이름 · 점검 범위)을 두 줄로 적어 나중에 찾기 쉽게 한다.
// 대화 칸의 스크롤바 대신 위치를 알려 주는 몫이다: 지금 보고 있는 일의 탭이 앞으로 나오고, 탭을 누르면 진행 막대를 건너뛰고 그 일의 결과로 간다.
// 맡기기 전에 고르고 있는 일이 있으면 맨 아래에 「작성 중」 탭이 붙고, 그 일을 보고 있는 동안에만 아래에 단계 지도(지나온 단계 · 지금 단계 · 남은 단계)를 편다.
// 맡긴 일도 그 일을 보고 있는 동안에는 지난 단계 지도를 다시 편다.
import { useEffect, useRef, useState, type RefObject } from 'react';
import { KindIcon, type KIND_ICON } from './KindIcon';

/** 단계 지도의 한 칸: at은 그 단계를 물은 말풍선 번호 (아직 묻지 않았으면 null) */
export type TabStep = { label: string; state: 'done' | 'now' | 'todo' | 'skip'; at: number | null };
/** at: 대화에서 그 일의 말 번호(data-i). 「작성 중」은 그 일을 꺼낸 내 말(찾지 못하면 null). label: 상담 종류, sub: 그 일의 제목(결과 이름 · 맡긴 조건, 쓰는 중이면 「작성 중」). from: 그 일이 시작되는 말 번호(「다음엔 무엇을 도와드릴까요?」에서 골랐으면 그 말풍선, 아니면 그 일을 꺼낸 내 말). res: 결과가 다른 말로 오는 일(코디 평가 · 옷장 점검)의 답 번호. steps: 지금 보고 있는 일의 탭 아래에 펴는 단계 지도(작성 중이면 지금 단계, 맡긴 일이면 지난 단계) */
export type TaskTab = { at: number | null; from?: number; res?: number; key: string; label: string; sub?: string; icon: keyof typeof KIND_ICON; state: 'draft' | 'work' | 'done' | 'fail' | 'stop'; title: string; steps?: TabStep[] };

const STATE_KO: Record<TaskTab['state'], string> = { draft: '작성 중', work: '준비 중', done: '받음', fail: '못 받음', stop: '그만둠' };

/** 대화 칸에서 탭의 자리 (작성 중은 쓰는 칸) */
const spot = (feed: HTMLElement, at: number | null) =>
  feed.querySelector<HTMLElement>(at === null ? ':scope > li.composing' : `:scope > [data-i="${at}"]`);

/** 그 일의 결과 말풍선. 아직 결과가 없으면 마지막 말풍선(준비 중 진행 막대 · 못 받은 까닭)이다 */
const resultOf = (feed: HTMLElement, t: TaskTab) => {
  const li = t.at === null ? null : spot(feed, t.res ?? t.at);
  return li ? [...li.querySelectorAll<HTMLElement>(':scope > .bubble, :scope > .dispatch > .bubble, :scope > .dispatch > .msg-stylist > .bubble')].at(-1) ?? null : null;
};

export function ConsultTabs({ tabs, feed, gap, onJump }: { tabs: TaskTab[]; feed: RefObject<HTMLElement | null>; gap: number; onJump: () => void }) {
  const [now, setNow] = useState<string | null>(null);
  /** 방금 누른 탭과 갈 자리: 결과가 짧아 다음 일이 위쪽 1/3에 함께 보여도, 그 자리에 머무는 동안은 누른 탭을 앞에 둔다 */
  const held = useRef<{ key: string; top: number; there: boolean } | null>(null);
  // 일이 시작되는 말(from, 대화의 일 구분선 자리. 없으면 맡긴 말풍선)이 대화 칸 위쪽 1/3 지점을 지난 마지막 일이 지금 보고 있는 일이다.
  // 맨 아래까지 내려오면 마지막 일. 끝난 일도 그 자리로 올라가면 다시 앞에 나오고 단계 지도를 편다
  useEffect(() => {
    const el = feed.current;
    if (!el || !tabs.length) return;
    let raf = 0;
    const look = () => {
      raf = 0;
      const h = held.current;
      if (h) {
        const here = Math.abs(el.scrollTop - h.top) < 2;
        if (here) h.there = true;
        if ((here || !h.there) && tabs.some(t => t.key === h.key)) { setNow(h.key); return; }
        held.current = null;
      }
      const line = el.scrollTop + el.clientHeight / 3;
      const atEnd = el.scrollHeight - el.scrollTop - el.clientHeight < 8;
      let cur: string | null = null;
      const reached = (at: number | null, y: number) => { const li = spot(el, at); return !!li && li.offsetTop - el.offsetTop <= y; };
      for (const t of tabs) if (reached(t.from ?? t.at, line)) cur = t.key;
      setNow(atEnd ? tabs.at(-1)!.key : cur ?? tabs[0].key);
    };
    const later = () => { if (!raf) raf = requestAnimationFrame(look); };
    // 가는 중에 직접 스크롤하면 누른 탭을 놓는다
    const release = () => { held.current = null; };
    look();
    el.addEventListener('scroll', later, { passive: true });
    el.addEventListener('wheel', release, { passive: true });
    el.addEventListener('touchmove', release, { passive: true });
    const ro = new ResizeObserver(later);
    ro.observe(el);
    return () => { cancelAnimationFrame(raf); el.removeEventListener('scroll', later); el.removeEventListener('wheel', release); el.removeEventListener('touchmove', release); ro.disconnect(); };
  }, [feed, tabs, gap]);
  if (!tabs.length) return null;
  const go = (t: { at: number | null }) => {
    const el = feed.current;
    if (!el) return;
    onJump();
    held.current = null;
    const li = spot(el, t.at);
    el.scrollTo({ top: li ? li.offsetTop - el.offsetTop - gap : el.scrollHeight, behavior: 'smooth' });
  };
  const goResult = (t: TaskTab) => {
    const el = feed.current, box = el && resultOf(el, t);
    if (!el || !box) { go(t); return; }
    onJump();
    const top = el.scrollTop + box.getBoundingClientRect().top - el.getBoundingClientRect().top - gap;
    const to = Math.max(0, Math.min(top, el.scrollHeight - el.clientHeight));
    held.current = { key: t.key, top: to, there: false };
    setNow(t.key);
    el.scrollTo({ top: to, behavior: 'smooth' });
  };
  return (
    <nav className="task-tabs" aria-label="이 상담에서 맡긴 일">
      <ol>
        {tabs.map(t => (
          <li key={t.key}>
            <button type="button" data-state={t.state} aria-current={now === t.key || undefined} title={`${t.title} · ${STATE_KO[t.state]}`} onClick={() => goResult(t)}>
              <KindIcon kind={t.icon} /><span className="tab-text"><small>{t.label}</small><span>{t.sub ?? t.label}</span></span>
            </button>
            {/* 단계 지도는 늘 그려 두고 지금 보는 일에서만 연다: 탭 사이가 벌어진 뒤 단계가 떠오르고, 닫을 때는 사라진 뒤 좁아진다 */}
            {t.steps && <div className="tab-steps-wrap" data-open={now === t.key || undefined} inert={now !== t.key}><div>
              <ol className="tab-steps" aria-label="상담 단계">
                {t.steps.map((st, n) => <li key={n} data-state={st.state}>
                  <button type="button" disabled={st.at === null} title={st.state === 'skip' ? '해당하지 않아 건너뛴 단계' : undefined} aria-current={st.state === 'now' ? 'step' : undefined} onClick={() => go(st)}>{st.label}</button>
                </li>)}
              </ol>
            </div></div>}
          </li>
        ))}
      </ol>
    </nav>
  );
}
