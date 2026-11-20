// 페이지 전환 페이드. 페이지 이동 링크에 NAV 전환 종류를 붙이고, 각 page.tsx의 본문을 PageFade로 감싼다.
// 전환 종류가 nav일 때만 움직이므로 router.refresh()·브라우저 뒤로 가기·Suspense 표시에는 움직이지 않는다.
// 움직임은 boutique.css의 ::view-transition-old(.page-out) · ::view-transition-new(.page-in).
import { ViewTransition, type ReactNode } from 'react';

/** 페이지 이동 링크에 붙이는 전환 종류: <Link transitionTypes={NAV}> */
export const NAV = ['nav'];

export function PageFade({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter={{ nav: 'page-in', default: 'none' }} exit={{ nav: 'page-out', default: 'none' }} default="none">
      {children}
    </ViewTransition>
  );
}
