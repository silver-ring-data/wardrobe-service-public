import type { Metadata } from 'next';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { listLooks } from '@/app/actions';
import { dataRole } from '@/lib/auth-server';
import { getItems, getMisfits } from '@/lib/data';
import { computeInsights } from '@/lib/insights';
import { Insights } from '@/components/site/Insights';
import { PageFade } from '@/components/site/PageFade';

export const metadata: Metadata = { title: '옷장 기록' };

// 옷 목록과 룩북 룩, 안 입는 옷 기록(수거함 · 폐기 · 반품)으로 통계를 낸다. 로컬 모드 개발 서버에서는 룩북 예시로 계산한다
async function InsightsData() {
  await connection();
  const [{ items, mode }, looks, misfits, role] = await Promise.all([getItems(), listLooks(), getMisfits(), dataRole()]);
  const demo = mode === 'local' && process.env.NODE_ENV === 'development' ? await import('@/data/demo-looks') : null;
  const lookIds = (looks ?? demo?.demoLooks() ?? []).map(l => l.item_ids ?? []);
  return <Insights data={computeInsights(items, lookIds, misfits)} readOnly={role === 'guest'} />;
}

export default function InsightsPage() {
  return <PageFade><Suspense fallback={<p className="route-loading" role="status">옷장 기록을 정리하는 중…</p>}><InsightsData /></Suspense></PageFade>;
}
