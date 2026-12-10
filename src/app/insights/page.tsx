import type { Metadata } from 'next';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { listLooks } from '@/app/actions';
import { getItems } from '@/lib/data';
import { computeInsights } from '@/lib/insights';
import { Insights } from '@/components/site/Insights';
import { PageFade } from '@/components/site/PageFade';

export const metadata: Metadata = { title: 'Client Book · 고객 카드' };

// 옷 목록과 룩북 룩으로 통계를 낸다. 로컬 모드 개발 서버에서는 룩북 예시로 계산한다
async function InsightsData() {
  await connection();
  const [{ items, mode }, looks] = await Promise.all([getItems(), listLooks()]);
  const demo = mode === 'local' && process.env.NODE_ENV === 'development' ? await import('@/data/demo-looks') : null;
  const lookIds = (looks ?? demo?.demoLooks() ?? []).map(l => l.item_ids ?? []);
  return <Insights data={computeInsights(items, lookIds)} />;
}

export default function InsightsPage() {
  return <PageFade><Suspense fallback={<p className="route-loading" role="status">고객 카드를 펼치는 중…</p>}><InsightsData /></Suspense></PageFade>;
}
