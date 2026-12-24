'use client';

import { useEffect } from 'react';

/**
 * 사진이 다 받아지면 서서히 나타나게 한다(전역, 루트 레이아웃에서 한 번 둔다). 진열 벽 액자의 SVG 상품컷(image)도 같다.
 * 처음 그릴 때 이미 받아진 사진은 그대로 두고, 그 뒤에 받아지는 사진만 페이드인한다.
 * 사진 요소의 속성은 바꾸지 않는다(하이드레이션 전 요소를 건드리면 서버 HTML과 어긋난다). Web Animations로 투명도만 움직이므로
 * 그림 자체의 CSS 애니메이션(나뭇잎 흔들림 등)과 겹치지 않는다. 움직임 줄이기 설정에서는 하지 않는다.
 * 컨시어지 무대는 뺀다: 투명도로 짙기를 정한 그늘과 감춰 둔 걷는 자세가 페이드하는 동안 완전히 보였다가 돌아가기 때문이다.
 */
export function ImageFade() {
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const fade = (e: Event) => {
      const img = e.target;
      if (img instanceof Element && img.closest('.consult-stage')) return;
      if (img instanceof HTMLImageElement || img instanceof SVGImageElement) img.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 350, easing: 'ease-out' });
    };
    document.addEventListener('load', fade, true);
    return () => document.removeEventListener('load', fade, true);
  }, []);
  return null;
}
