'use client';
// 작업 목차: 편지지 왼쪽 가장자리에 서류철 칸막이처럼 튀어나온 인덱스 탭. 상담 안에서 맡긴 일마다 탭이 하나씩 붙는다(그만둔 일 포함).
// 대화 칸의 스크롤바 대신 위치를 알려 주는 몫이다: 지금 보고 있는 일의 탭이 앞으로 나오고, 탭을 누르면 대화의 그 자리로 간다.
// 맡기기 전에 고르고 있는 일이 있으면 맨 아래에 「작성 중」 탭이 붙는다.
import { useEffect, useState, type RefObject } from 'react';
import { KindIcon, type KIND_ICON } from './ConciergeRequest';

/** at: 대화에서 그 일의 말 번호(data-i). 「작성 중」은 null */
export type TaskTab = { at: number | null; key: string; label: string; icon: keyof typeof KIND_ICON; state: 'work' | 'done' | 'fail' | 'stop'; title: string };

const STATE_KO: Record<TaskTab['state'], string> = { work: '준비 중', done: '받음', fail: '못 받음', stop: '그만둠' };

/** 대화 칸에서 탭의 자리 (작성 중은 쓰는 칸) */
const spot = (feed: HTMLElement, at: number | null) =>
  feed.querySelector<HTMLElement>(at === null ? ':scope > li.composing' : `:scope > [data-i="${at}"]`);

export function ConsultTabs({ tabs, feed, gap }: { tabs: TaskTab[]; feed: RefObject<HTMLElement | null>; gap: number }) {
  const [now, setNow] = useState<string | null>(null);
  // 대화 칸 위쪽 1/3 지점을 지난 마지막 일이 지금 보고 있는 일이다. 맨 아래까지 내려오면 마지막 일
  useEffect(() => {
    const el = feed.current;
    if (!el || !tabs.length) return;
    let raf = 0;
    const look = () => {
      raf = 0;
      const line = el.scrollTop + el.clientHeight / 3;
      const atEnd = el.scrollHeight - el.scrollTop - el.clientHeight < 8;
      let cur: string | null = null;
      for (const t of tabs) { const li = spot(el, t.at); if (li && li.offsetTop - el.offsetTop <= line) cur = t.key; }
      setNow(atEnd ? tabs.at(-1)!.key : cur ?? tabs[0].key);
    };
    const later = () => { if (!raf) raf = requestAnimationFrame(look); };
    look();
    el.addEventListener('scroll', later, { passive: true });
    const ro = new ResizeObserver(later);
    ro.observe(el);
    return () => { cancelAnimationFrame(raf); el.removeEventListener('scroll', later); ro.disconnect(); };
  }, [feed, tabs]);
  if (!tabs.length) return null;
  // 같은 이름의 일이 여럿이면 차례 번호를 붙인다 (착샷 1 · 착샷 2)
  const many = (label: string) => tabs.filter(x => x.label === label).length > 1;
  const nth = (t: TaskTab) => tabs.filter(x => x.label === t.label).indexOf(t) + 1;
  const go = (t: TaskTab) => {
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
              <KindIcon kind={t.icon} /><span>{many(t.label) ? `${t.label} ${nth(t)}` : t.label}</span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}
