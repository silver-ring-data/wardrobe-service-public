import type { Metadata } from 'next';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { getAiStatus, listAiJobs } from '@/app/ai-job-actions';
import { getItems } from '@/lib/data';
import { supabaseEnabled } from '@/lib/supabase/admin';
import { AiDesk } from '@/components/site/AiDesk';

export const metadata: Metadata = { title: '컨시어지' };

async function AiData({ scene }: { scene: Promise<string | undefined> }) {
  await connection();
  const [status, jobs, { items, mode }] = await Promise.all([getAiStatus(), listAiJobs(), getItems()]);
  // 로컬 모드 개발 서버에서는 예시 요청으로 화면 배치를 확인한다 (?demo=busy·away·guest·empty로 장면을 고른다)
  if (!supabaseEnabled() && process.env.NODE_ENV === 'development') {
    const demo = await import('@/data/demo-jobs');
    const name = await scene;
    return <AiDesk status={demo.demoStatus(name)} jobs={demo.demoJobs(name)} items={items} dataMode={mode} />;
  }
  return <AiDesk status={status} jobs={jobs} items={items} dataMode={mode} />;
}

export default function AiPage({ searchParams }: { searchParams: Promise<{ demo?: string }> }) {
  return <Suspense fallback={<p className="route-loading" role="status">컨시어지를 여는 중…</p>}><AiData scene={searchParams.then(q => q.demo)} /></Suspense>;
}
