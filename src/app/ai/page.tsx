import type { Metadata } from 'next';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { getAiStatus, listAiJobs } from '@/app/ai-job-actions';
import { getItems } from '@/lib/data';
import { supabaseEnabled } from '@/lib/supabase/admin';
import { AiDesk } from '@/components/site/AiDesk';

export const metadata: Metadata = { title: '컨시어지' };

async function AiData() {
  await connection();
  const [status, jobs, { items }] = await Promise.all([getAiStatus(), listAiJobs(), getItems()]);
  // 로컬 모드 개발 서버에서는 예시 요청으로 화면 배치를 확인한다
  if (!supabaseEnabled() && process.env.NODE_ENV === 'development') {
    const demo = await import('@/data/demo-jobs');
    return <AiDesk status={demo.demoStatus()} jobs={demo.demoJobs()} items={items} />;
  }
  return <AiDesk status={status} jobs={jobs} items={items} />;
}

export default function AiPage() {
  return <Suspense fallback={<p className="route-loading" role="status">컨시어지를 여는 중…</p>}><AiData /></Suspense>;
}
