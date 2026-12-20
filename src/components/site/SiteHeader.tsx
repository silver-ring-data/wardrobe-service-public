'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ConciergeBell } from './ConciergeBell';
import { getSettings } from './settings';
import { applyDesk, applyNotes, applyTheme } from './theme';
import { FLOOR_DOWN, FLOOR_UP, NAV } from './PageFade';
import { isTourPath, TOUR } from '@/lib/tour';

export type Page = 'home' | 'wardrobe' | 'lookbook' | 'insights' | 'ai' | 'profile' | 'settings';
// 매장 층 순서로 두고 이름 위에 층을 작게 적는다: 1층 컨시어지 | 2~5층 옷장의 각 층 | 옥상 갤러리. 입구는 로고로 간다.
// 옷장 기록(/insights)은 메뉴에 두지 않고 옷장 서랍 위 칸의 「옷장 기록」 버튼으로 옷장 진열 자리에 띄운다
// 무리마다 세로줄로 나눈다. 옷장 층(floor 숫자)은 옷장 안에서는 페이지를 다시 열지 않고 그 층으로 옮긴다
type NavLink = [Page, string, string, string?, number?];
const GROUPS: NavLink[][] = [
  [['ai', '/ai', '컨시어지', '1F']],
  [['wardrobe', '/wardrobe#floor-2', '의류', '2F', 2], ['wardrobe', '/wardrobe#floor-3', '슈즈 · 백', '3F', 3], ['wardrobe', '/wardrobe#floor-4', '패션 소품', '4F', 4], ['wardrobe', '/wardrobe#floor-5', '주얼리', '5F', 5]],
  [['lookbook', '/lookbook', '갤러리', 'RF']],
];
// 내 정보·설정은 개인 화면이라 메뉴가 아니라 오른쪽 끝 아이콘으로 둔다
const ICONS: [Page, string, string, string][] = [
  ['profile', '/profile', '내 정보', 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8c0-3.3 3.1-6 7-6s7 2.7 7 6'],
  ['settings', '/settings', '설정', 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-3a7.4 7.4 0 0 0-.1-1.2l2-1.5-2-3.4-2.3.9a7.6 7.6 0 0 0-2-1.2L14.6 3h-4.2l-.4 2.6a7.6 7.6 0 0 0-2 1.2l-2.3-.9-2 3.4 2 1.5a7.4 7.4 0 0 0 0 2.4l-2 1.5 2 3.4 2.3-.9a7.6 7.6 0 0 0 2 1.2l.4 2.6h4.2l.4-2.6a7.6 7.6 0 0 0 2-1.2l2.3.9 2-3.4-2-1.5c.1-.4.1-.8.1-1.2Z'],
];

/** 옷장 화면에 층 이동을 알린다 (옷장 화면 안에서는 로고·옷장 링크가 페이지 이동 대신 층 이동) */
export const FLOOR_EVENT = 'maison:floor';
/** 옷장이 지금 보고 있는 층을 알린다 (상단 메뉴가 그 층에 밑줄을 긋는다) */
export const FLOOR_NOW_EVENT = 'maison:floor-now';
/** 화면이 있는 층: 컨시어지 1층, 옷장은 보고 있는 층, 갤러리는 옥상. 그 밖의 화면은 층이 없다 */
const levelOf = (page: Page | null, floor?: number) => (page === 'ai' ? 1 : page === 'wardrobe' ? floor || 2 : page === 'lookbook' ? 6 : 0);
let moving: ReturnType<typeof setTimeout> | undefined;
/** 준비된 새 층이 들어올 방향을 html에 적어 둔다 (boutique.css의 floor-arrive). 다 옮긴 뒤에는 지운다 */
function markMove(move: string[]) {
  const root = document.documentElement;
  clearTimeout(moving);
  delete root.dataset.pageMove;
  if (move === NAV) return;
  root.dataset.pageMove = move === FLOOR_UP ? 'up' : 'down';
  moving = setTimeout(() => { delete root.dataset.pageMove; }, 5000);
}
const pageOf = (path: string): Page | null =>
  path === '/' ? 'home' : path.startsWith('/wardrobe') ? 'wardrobe' : path.startsWith('/ai') ? 'ai'
    : path.startsWith('/lookbook') ? 'lookbook' : path.startsWith('/insights') ? 'insights' : path.startsWith('/profile') ? 'profile' : path.startsWith('/settings') ? 'settings' : null;

/**
 * 상단 메뉴. 루트 레이아웃에서 한 번만 그려 페이지를 옮겨도 다시 그리지 않는다.
 * 로그인·연결 허용 화면처럼 메뉴가 없는 주소에서는 숨긴다. 로그아웃은 설정 화면에 있다
 */
export function SiteHeader() {
  const pathname = usePathname() ?? '';
  // 매장 안내(/tour)는 같은 화면을 예시로 여는 것이라 그 화면의 메뉴를 그대로 쓴다. 층 링크도 안내 안에 머문다
  const touring = isTourPath(pathname);
  const active = pageOf(touring ? pathname.slice(TOUR.length) : pathname);
  // 화면을 옮기면 떠난 화면은 지워지지 않고 숨겨진다(Cache Components). 그 안에 열려 있던 모달 창은 보이지 않은 채
  // 남아 새 화면 전체의 클릭을 막고, 돌아오면 다시 떠 있다. 주소가 바뀌면 보이지 않는 모달을 닫는다
  useEffect(() => {
    // 숨겨지는 것은 새 화면을 그린 뒤라서 한 프레임 기다린다
    const id = requestAnimationFrame(() => {
      document.querySelectorAll('dialog').forEach(d => { if (d.open && d.matches(':modal') && !d.checkVisibility()) d.close(); });
    });
    return () => cancelAnimationFrame(id);
  }, [pathname]);
  const onWardrobe = active === 'wardrobe';
  const [nowFloor, setNowFloor] = useState(0);
  useEffect(() => {
    const on = (e: Event) => setNowFloor(Number((e as CustomEvent<number>).detail));
    window.addEventListener(FLOOR_NOW_EVENT, on);
    return () => window.removeEventListener(FLOOR_NOW_EVENT, on);
  }, []);
  const toFloor = (e: React.MouseEvent, floor: number) => {
    if (!onWardrobe) return;
    e.preventDefault();
    window.dispatchEvent(new CustomEvent(FLOOR_EVENT, { detail: floor }));
  };
  useEffect(() => {
    // 브라우저에 기억해둔 테마를 먼저 칠하고, 저장된 값이 다르면 바꾼다
    try {
      applyTheme(localStorage.getItem('boutique-theme') || 'natural');
      applyNotes(localStorage.getItem('maison-notes-v1') !== 'off');
      applyDesk(localStorage.getItem('maison-desk-v1'));
    } catch { /* 무시 */ }
    getSettings().then(s => {
      const notes = s?.data.notes;
      if (typeof notes === 'boolean') {
        applyNotes(notes);
        try { localStorage.setItem('maison-notes-v1', notes ? 'on' : 'off'); } catch { /* 무시 */ }
      }
      const desk = s?.data.desk;
      if (desk) {
        applyDesk(desk);
        try { localStorage.setItem('maison-desk-v1', desk); } catch { /* 무시 */ }
      }
      const t = s?.data.theme;
      if (!t) return;
      applyTheme(t);
      try { localStorage.setItem('boutique-theme', t); } catch { /* 무시 */ }
    });
  }, []);
  // 층에서 층으로 가는 링크는 위아래로, 층이 없는 화면(입구 · 설정)을 오가면 흐려졌다 떠오른다
  const moveTo = (p: Page, floor?: number) => {
    const from = levelOf(active, nowFloor), to = levelOf(p, floor);
    return !from || !to ? NAV : to > from ? FLOOR_UP : FLOOR_DOWN;
  };
  if (!active) return null;
  return (
    <header className="topbar" id="site-header">
      <div className="topbar-start">
        <Link transitionTypes={NAV} className="brand" href="/">MAISON EUN</Link>
      </div>
      <nav aria-label="주 메뉴">
        {GROUPS.map((links, g) => [
          g > 0 && <span key={`sep-${g}`} className="nav-sep" aria-hidden />,
          ...links.map(([p, href, label, tag, floor]) => (
            <Link transitionTypes={moveTo(p, floor)} key={href} href={touring ? TOUR + href : href} aria-current={active === p && (!floor || floor === nowFloor) ? 'page' : undefined}
              onNavigate={() => markMove(active === p ? NAV : moveTo(p, floor))} onClick={e => { if (floor) toFloor(e, floor); }}>{tag && <small>{tag}</small>}{label}</Link>
          )),
        ])}
      </nav>
      <div className="topbar-side">
        <span className="account">PRIVATE WARDROBE</span>
        <span className="topbar-icons">
          {/* 컨시어지 벨: 주인에게만 보인다 (구경 모드·로그인 전에는 그리지 않는다) */}
          {!touring && <ConciergeBell />}
          {!touring && ICONS.map(([p, href, label, d]) => (
            <Link transitionTypes={NAV} key={p} href={href} className="topbar-icon" aria-label={label} title={label} aria-current={active === p ? 'page' : undefined}>
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" /></svg>
            </Link>
          ))}
        </span>
      </div>
    </header>
  );
}

export function Footer() {
  return <footer className="footer"><span>MAISON EUN · PRIVATE WARDROBE</span><span>옷을 모으고, 나다운 조합을 찾는 곳.</span></footer>;
}
