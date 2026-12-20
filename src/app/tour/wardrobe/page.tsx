import { connection } from 'next/server';
import { Suspense } from 'react';
import { Wardrobe } from '@/components/wardrobe/Wardrobe';
import { PageArrive, PageFade } from '@/components/site/PageFade';
import { tourItems } from '@/lib/tour-items';

// 빈 찜 · 수거함도 넘긴다: Wardrobe의 기본값은 그릴 때마다 새 배열이라 서버 목록이 바뀐 것으로 본다
async function TourWardrobe() {
  await connection(); // 사진 주소가 배포 환경의 키에 따라 달라지므로 요청 때 그린다
  return <Wardrobe initialItems={tourItems()} initialHeld={[]} initialMisfits={[]} initialFloor={2} dataMode="local" />;
}

export default function TourWardrobePage() {
  return <PageFade><Suspense fallback={<p className="route-loading" role="status">옷장을 여는 중…</p>}><PageArrive><TourWardrobe /></PageArrive></Suspense></PageFade>;
}
