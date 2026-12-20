import type { Metadata } from 'next';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { TourGuide } from '@/components/site/TourGuide';
import { tourFresh, tourLooks } from '@/lib/tour-items';
import '@/styles/tour.css';

export const metadata: Metadata = { title: '매장 안내' };

async function Guide() {
  await connection(); // 사진 주소가 배포 환경의 키에 따라 달라지므로 요청 때 그린다
  return <TourGuide fresh={tourFresh()} look={tourLooks()[0]} />;
}

// 안내 카드는 옷장 · 컨시어지 · 갤러리를 옮겨도 이어지도록 레이아웃에 한 번만 둔다
export default function TourLayout({ children }: LayoutProps<'/tour'>) {
  return <>{children}<Suspense fallback={null}><Guide /></Suspense></>;
}
