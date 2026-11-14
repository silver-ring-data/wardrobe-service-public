import type { Metadata } from 'next';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { getShowcase, listLooks } from '@/app/actions';
import { getItems } from '@/lib/data';
import { getRole } from '@/lib/auth-server';
import { Lookbook } from '@/components/site/Lookbook';

export const metadata: Metadata = { title: '룩북 · 살롱' };

async function LookbookData() {
  await connection();
  const [{ items, mode }, looks, role, showcase] = await Promise.all([getItems(), listLooks(), getRole(), getShowcase()]);
  return <Lookbook items={items} initialLooks={looks} initialShowcase={showcase} dataMode={mode} readOnly={role === 'guest'} />;
}

export default function LookbookPage() {
  return <Suspense fallback={<p className="route-loading" role="status">룩북을 여는 중…</p>}><LookbookData /></Suspense>;
}
