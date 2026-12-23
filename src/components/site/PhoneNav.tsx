'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { isTourPath, TOUR } from '@/lib/tour';
import { PhoneIcon, type PhoneIconName } from './PhoneIcon';

const TABS: [href: string, label: string, icon: PhoneIconName][] = [
  ['/ai', '컨시어지', 'bell'],
  ['/wardrobe', '옷장', 'hanger'],
  ['/lookbook', '갤러리', 'picture'],
  ['/profile', '내 정보', 'person'],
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
      {tabs.map(([href, label, icon]) => (
        <Link key={href} href={touring ? TOUR + href : href} aria-current={on(href) ? 'page' : undefined}>
          <PhoneIcon name={icon} size={22} />
          {label}
        </Link>
      ))}
    </nav>
  );
}
