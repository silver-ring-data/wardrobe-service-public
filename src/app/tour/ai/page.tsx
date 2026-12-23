import { connection } from 'next/server';
import { Suspense } from 'react';
import type { ProtoItem } from '@/components/site/Consult';
import { PageArrive, PageFade } from '@/components/site/PageFade';
import { TourConsult } from '@/components/site/TourConsult';
import { tourFresh, tourItems, tourLooks, tourSampleBase } from '@/lib/tour-items';
import { getPhone } from '@/lib/phone-server';
import '@/styles/letters.css';

// 컨시어지 리허설을 샘플 옷으로 연다: 맡기면 몇 초 뒤 예시 결과가 도착한다
async function TourDesk() {
  await connection(); // 상담 화면이 지금 시각을 쓰므로 미리 그려 두지 않는다
  const wardrobe = tourItems(), fresh = tourFresh();
  const items: Record<number, ProtoItem> = Object.fromEntries([fresh, ...wardrobe].map(it => [it.id, { name: it.name, img: it.src! }]));
  return <TourConsult items={items} wardrobe={wardrobe} fresh={fresh} tour={tourLooks()} sampleBase={tourSampleBase()} phone={await getPhone()} />;
}

export default function TourConsultPage() {
  return <PageFade><Suspense fallback={<p className="route-loading" role="status">컨시어지를 여는 중…</p>}><PageArrive><TourDesk /></PageArrive></Suspense></PageFade>;
}
