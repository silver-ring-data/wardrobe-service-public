import type { Metadata } from 'next';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { getAiStatus, listAiJobs } from '@/app/ai-job-actions';
import { getItems } from '@/lib/data';
import { AiDesk } from '@/components/site/AiDesk';

export const metadata: Metadata = { title: '컨시어지' };

async function AiData() {
  await connection();
  const [status, jobs, { items }] = await Promise.all([getAiStatus(), listAiJobs(), getItems()]);
  return <AiDesk status={status} jobs={jobs} items={items} />;
}

export default function AiPage() {
  return <Suspense fallback={<p className="route-loading" role="status">컨시어지를 여는 중…</p>}><AiData /></Suspense>;
}
