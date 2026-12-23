'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { isTourPath, TOUR } from '@/lib/tour';

const TABS: [href: string, label: string, icon: string][] = [
  ['/ai', '컨시어지', 'M4 17.5h16M6 17.5a6 6 0 0 1 12 0M12 11.500V9M10 9h4'],
  ['/wardrobe', '옷장', 'M12 6a2 2 0 1 1 2 2c-1 .4-2 1-2 2v1M12 11 3.5 17.5c-.6.5-.3 1.5.5 1.5h16c.8 0 1.1-1 .5-1.5L12 11Z'],
  ['/lookbook', '갤러리', 'M4 5h16v14H4zM7 15.500l3.500-4 2.500 3 2-2 2.500 3'],
  ['/profile', '내 정보', 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8c0-3.3 3.1-6 7-6s7 2.7 7 6'],
];

/** 핸드폰의 아래 메뉴. PC에서는 phone.css가 숨긴다. 설정은 내 정보 안에서 연다 */
export function PhoneNav() {
  const path = usePathname() ?? '', touring = isTourPath(path);
  const here = touring ? path.slice(TOUR.length) : path;
  const tabs = touring ? TABS.slice(0, 3) : TABS;
  if (!/^\/(ai|wardrobe|lookbook|profile|settings|insights)?(\/|$)/.test(here)) return null;
  const on = (href: string) => here.startsWith(href) || (href === '/profile' && here.startsWith('/settings')) || (href === '/wardrobe' && here.startsWith('/insights'));
  return (
    <nav className="phone-nav" aria-label="아래 메뉴">
      {tabs.map(([href, label, d]) => (
        <Link key={href} href={touring ? TOUR + href : href} aria-current={on(href) ? 'page' : undefined}>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" /></svg>
          {label}
        </Link>
      ))}
    </nav>
  );
}
