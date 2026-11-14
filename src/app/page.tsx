import { connection } from 'next/server';
import { Suspense } from 'react';
import { listLooks } from '@/app/actions';
import { Entrance } from '@/components/site/Entrance';

// 첫 화면: 매장 입구. 쇼윈도에 최근 착샷을 걸고, 부티크(옷장)와 컨시어지 중에 고른다
async function EntranceData() {
  await connection();
  const looks = (await listLooks()) ?? [];
  return <Entrance looks={looks} />;
}

export default function Home() {
  return <Suspense fallback={<Entrance looks={[]} />}><EntranceData /></Suspense>;
}
