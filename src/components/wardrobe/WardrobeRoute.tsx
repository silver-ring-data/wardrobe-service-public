import { connection } from 'next/server';
import { Suspense } from 'react';
import { getItems } from '@/lib/data';
import { Wardrobe } from './Wardrobe';

// 옷 목록·서명 URL은 요청마다 새로 받아야 해서 요청 시점에 렌더 (Cache Components)
async function WardrobeData({ floor }: { floor: number }) {
  await connection();
  const { items, mode } = await getItems();
  return <Wardrobe initialItems={items} initialFloor={floor} dataMode={mode} />;
}

export function WardrobeRoute({ floor }: { floor: number }) {
  return (
    <Suspense fallback={<p className="route-loading" role="status">옷장을 여는 중…</p>}>
      <WardrobeData floor={floor} />
    </Suspense>
  );
}
