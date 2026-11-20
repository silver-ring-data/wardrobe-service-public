import { connection } from 'next/server';
import { Suspense } from 'react';
import { getShowcase, listLooks } from '@/app/actions';
import { Entrance } from '@/components/site/Entrance';
import { PageFade } from '@/components/site/PageFade';

// 첫 화면: 매장 입구. 쇼윈도에 최근 착샷을 걸고, 부티크(옷장)와 컨시어지 중에 고른다
async function EntranceData() {
  await connection();
  const [looks, showcase] = await Promise.all([listLooks(), getShowcase()]);
  return <Entrance looks={looks ?? []} showcase={showcase} />;
}

export default function Home() {
  return <PageFade><Suspense fallback={<Entrance looks={[]} />}><EntranceData /></Suspense></PageFade>;
}
