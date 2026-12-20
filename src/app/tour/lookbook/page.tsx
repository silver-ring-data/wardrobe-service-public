import { connection } from 'next/server';
import { Suspense } from 'react';
import { Lookbook } from '@/components/site/Lookbook';
import { PageArrive, PageFade } from '@/components/site/PageFade';
import { tourDays, tourFresh, tourGallery, tourItems, tourVolumes } from '@/lib/tour-items';

// 갤러리와 벽 달력: 예시 룩 세 벌과, 이번 달 예시 일정(calendar.ts의 examplesOn)에 맞춰 걸어 둔 룩
async function TourLookbook() {
  await connection(); // 이번 달을 오늘로 정하므로 미리 그려 두지 않는다
  return <Lookbook items={[tourFresh(), ...tourItems()]} initialLooks={tourGallery()} initialVolumes={tourVolumes()} initialDays={tourDays()} dataMode="local" />;
}

export default function TourLookbookPage() {
  return <PageFade><Suspense fallback={<p className="route-loading" role="status">갤러리를 여는 중…</p>}><PageArrive><TourLookbook /></PageArrive></Suspense></PageFade>;
}
