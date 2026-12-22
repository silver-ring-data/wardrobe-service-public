// 페이지 전환 페이드. 페이지 이동 링크에 NAV 전환 종류를 붙이고, 각 page.tsx의 본문을 PageFade로 감싼다.
// 상단 메뉴로 층을 옮기면(컨시어지 1F · 옷장 2~5F · 갤러리 RF) 옷장의 층 이동처럼 위아래로 움직인다(floor-up · floor-down).
// 전환 종류가 있을 때만 움직이므로 router.refresh()·브라우저 뒤로 가기·Suspense 표시에는 움직이지 않는다.
// 움직임은 boutique.css의 ::view-transition-old(.page-out) · ::view-transition-new(.page-in).
import { ViewTransition, type ReactNode } from 'react';

/** 페이지 이동 링크에 붙이는 전환 종류: <Link transitionTypes={NAV}> */
export const NAV = ['nav'];
/** 층을 오르내리는 링크에 붙이는 전환 종류 */
export const FLOOR_UP = ['floor-up'], FLOOR_DOWN = ['floor-down'];

/**
 * 데이터를 기다린 뒤 나타나는 본문. 「여는 중」 화면의 Suspense 안쪽을 감싼다.
 * 층을 옮길 때는 빈 「여는 중」 화면이 아니라 준비된 새 층이 움직이며 들어온다. 도구 줄과 양옆 조각은 boutique.css에서 따로 움직인다 (방향은 SiteHeader가 html의 data-page-move에 적는다)
 */
export function PageArrive({ children }: { children: ReactNode }) {
  return <ViewTransition enter="floor-arrive" default="none">{children}</ViewTransition>;
}

export function PageFade({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter={{ nav: 'page-in', 'floor-up': 'floor-in-up', 'floor-down': 'floor-in-down', default: 'none' }}
      exit={{ nav: 'page-out', 'floor-up': 'floor-out-up', 'floor-down': 'floor-out-down', default: 'none' }} default="none">
      {children}
    </ViewTransition>
  );
}
