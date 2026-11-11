import type { Metadata } from 'next';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { listLooks } from '@/app/actions';
import { getItems } from '@/lib/data';
import { getRole } from '@/lib/auth-server';
import { Lookbook } from '@/components/site/Lookbook';

export const metadata: Metadata = { title: '룩북' };

async function LookbookData() {
  await connection();
  const [{ items, mode }, looks, role] = await Promise.all([getItems(), listLooks(), getRole()]);
  return <Lookbook items={items} initialLooks={looks} dataMode={mode} readOnly={role === 'guest'} />;
}

export default function LookbookPage() {
  return <Suspense fallback={<p className="route-loading" role="status">룩북을 여는 중…</p>}><LookbookData /></Suspense>;
}
