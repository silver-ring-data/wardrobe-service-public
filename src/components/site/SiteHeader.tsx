'use client';
import Link from 'next/link';
import { useEffect, type ReactNode } from 'react';
import { getSettings } from './settings';
import { applyNotes, applyTheme } from './theme';

export type Page = 'home' | 'wardrobe' | 'lookbook' | 'ai' | 'profile' | 'settings';
// 쇼윈도(1층)는 로고와 옷장의 층 탭으로 가므로 메뉴에는 두지 않는다
const LINKS: [Page, string, string][] = [['wardrobe', '/wardrobe', '옷장'], ['ai', '/ai', '컨시어지'], ['lookbook', '/lookbook', '룩북']];
// 내 정보·설정은 개인 화면이라 메뉴가 아니라 로고 옆 아이콘으로 둔다
const ICONS: [Page, string, string, string][] = [
  ['profile', '/profile', '내 정보', 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8c0-3.3 3.1-6 7-6s7 2.7 7 6'],
  ['settings', '/settings', '설정', 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-3a7.4 7.4 0 0 0-.1-1.2l2-1.5-2-3.4-2.3.9a7.6 7.6 0 0 0-2-1.2L14.6 3h-4.2l-.4 2.6a7.6 7.6 0 0 0-2 1.2l-2.3-.9-2 3.4 2 1.5a7.4 7.4 0 0 0 0 2.4l-2 1.5 2 3.4 2.3-.9a7.6 7.6 0 0 0 2 1.2l.4 2.6h4.2l.4-2.6a7.6 7.6 0 0 0 2-1.2l2.3.9 2-3.4-2-1.5c.1-.4.1-.8.1-1.2Z'],
];

/** 상단 메뉴. 옷장 화면 안에서는 쇼윈도·옷장 링크가 페이지 이동 대신 층 이동이 된다.
 * side: 오른쪽 자리 (옷장 화면은 옷 검색). 로그아웃은 설정 화면에 있다 */
export function SiteHeader({ active, onFloor, side }: { active: Page; onFloor?: (floor: number) => void; side?: ReactNode }) {
  useEffect(() => {
    // 브라우저에 기억해둔 테마를 먼저 칠하고, 저장된 값이 다르면 바꾼다
    try {
      applyTheme(localStorage.getItem('boutique-theme') || 'natural');
      applyNotes(localStorage.getItem('maison-notes-v1') !== 'off');
    } catch { /* 무시 */ }
    getSettings().then(s => {
      const notes = s?.data.notes;
      if (typeof notes === 'boolean') {
        applyNotes(notes);
        try { localStorage.setItem('maison-notes-v1', notes ? 'on' : 'off'); } catch { /* 무시 */ }
      }
      const t = s?.data.theme;
      if (!t) return;
      applyTheme(t);
      try { localStorage.setItem('boutique-theme', t); } catch { /* 무시 */ }
    });
  }, []);
  return (
    <header className="topbar" id="site-header">
      <div className="topbar-start">
        <Link className="brand" href="/" onClick={e => { if (onFloor) { e.preventDefault(); onFloor(1); } }}>MAISON EUN</Link>
        <span className="topbar-icons">
          {ICONS.map(([p, href, label, d]) => (
            <Link key={p} href={href} className="topbar-icon" aria-label={label} title={label} aria-current={active === p ? 'page' : undefined}>
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" /></svg>
            </Link>
          ))}
        </span>
      </div>
      <nav aria-label="주 메뉴">
        {LINKS.map(([p, href, label]) => (
          <Link key={p} href={href} aria-current={active === p || (p === 'wardrobe' && active === 'home') ? 'page' : undefined}
            onClick={e => { if (onFloor && (p === 'home' || p === 'wardrobe')) { e.preventDefault(); onFloor(p === 'home' ? 1 : 2); } }}>{label}</Link>
        ))}
      </nav>
      <div className="topbar-side">{side ?? <span className="account">PRIVATE WARDROBE</span>}</div>
    </header>
  );
}

export function Footer() {
  return <footer className="footer"><span>MAISON EUN · PRIVATE WARDROBE</span><span>옷을 모으고, 나다운 조합을 찾는 곳.</span></footer>;
}
