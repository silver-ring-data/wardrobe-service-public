'use client';
import Link from 'next/link';
import { useEffect } from 'react';
import { logout } from '@/app/login/actions';
import { getSettings } from './settings';
import { applyNotes, applyTheme } from './theme';

export type Page = 'home' | 'wardrobe' | 'lookbook' | 'ai' | 'profile';
// 쇼윈도(1층)는 로고와 옷장의 층 탭으로 가므로 메뉴에는 두지 않는다
const LINKS: [Page, string, string][] = [['wardrobe', '/wardrobe', '옷장'], ['lookbook', '/lookbook', '룩북'], ['ai', '/ai', 'AI 작업함'], ['profile', '/profile', '내 정보']];

/** 상단 메뉴. 옷장 화면 안에서는 쇼윈도·옷장 링크가 페이지 이동 대신 층 이동이 된다. */
export function SiteHeader({ active, onFloor }: { active: Page; onFloor?: (floor: number) => void }) {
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
      <Link className="brand" href="/" onClick={e => { if (onFloor) { e.preventDefault(); onFloor(1); } }}>MAISON EUN</Link>
      <nav aria-label="주 메뉴">
        {LINKS.map(([p, href, label]) => (
          <Link key={p} href={href} aria-current={active === p || (p === 'wardrobe' && active === 'home') ? 'page' : undefined}
            onClick={e => { if (onFloor && (p === 'home' || p === 'wardrobe')) { e.preventDefault(); onFloor(p === 'home' ? 1 : 2); } }}>{label}</Link>
        ))}
      </nav>
      <div className="topbar-side">
        <span className="account">PRIVATE WARDROBE</span>
        <form action={logout} className="logout"><button type="submit">로그아웃</button></form>
      </div>
    </header>
  );
}

export function Footer() {
  return <footer className="footer"><span>MAISON EUN · PRIVATE WARDROBE</span><span>옷을 모으고, 나다운 조합을 찾는 곳.</span></footer>;
}
