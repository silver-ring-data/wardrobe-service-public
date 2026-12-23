import { connection } from 'next/server';
import { Suspense } from 'react';
import { getHeld, getItems, getMisfits } from '@/lib/data';
import { getRole } from '@/lib/auth-server';
import { getPhone } from '@/lib/phone-server';
import { PageArrive } from '@/components/site/PageFade';
import { Wardrobe } from './Wardrobe';

// 옷 목록·서명 URL은 요청마다 새로 받아야 해서 요청 시점에 렌더 (Cache Components)
async function WardrobeData({ floor }: { floor: number }) {
  await connection();
  const [{ items, mode }, held, misfits, role, phone] = await Promise.all([getItems(), getHeld(), getMisfits(), getRole(), getPhone()]);
  return <Wardrobe initialItems={items} initialHeld={held} initialMisfits={misfits} initialFloor={floor} dataMode={mode} readOnly={role === 'guest'} phone={phone} />;
}

export function WardrobeRoute({ floor }: { floor: number }) {
  return (
    <Suspense fallback={<p className="route-loading" role="status">옷장을 여는 중…</p>}>
      <PageArrive><WardrobeData floor={floor} /></PageArrive>
    </Suspense>
  );
}
