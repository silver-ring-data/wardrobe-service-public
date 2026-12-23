import type { Metadata, Viewport } from 'next';
import '@/styles/boutique.css';
import '@/styles/building.css';
import '@/styles/ai.css';
import '@/styles/filters.css';
import '@/styles/attrs.css';
import '@/styles/room-tabs.css';
import '@/styles/catalog-grid.css';
import '@/styles/hold.css';
import '@/styles/lookbook.css';
import '@/styles/insights.css';
import '@/styles/concierge-bell.css';
import '@/styles/theme-bind.css';
import { SiteHeader } from '@/components/site/SiteHeader';
import { PreviewBar } from '@/components/site/PreviewBar';
import { ConfirmHost } from '@/components/site/ConfirmDialog';
import { ImageFade } from '@/components/site/ImageFade';

export const metadata: Metadata = {
  title: { default: 'Maison Eun', template: '%s · Maison Eun' },
  description: '내 옷을 부티크처럼 진열하고 코디를 만드는 개인 옷장',
  // 다크 모드 확장 프로그램(Dark Reader)이 색을 뒤집지 않게 한다
  other: { 'darkreader-lock': 'true' },
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="ko">
      {/* 상단 메뉴는 페이지를 옮겨도 그대로 둔다 */}
      {/* 삭제 확인 창 · 사진 페이드인은 한 번만 두고 어디서든 쓴다 */}
      {/* body의 data-page 등은 화면이 첫 칠 전에 붙이므로(InlineScript) 하이드레이션 비교에서 뺀다 */}
      <body suppressHydrationWarning><SiteHeader />{children}<ConfirmHost /><ImageFade /><PreviewBar /></body>
    </html>
  );
}
