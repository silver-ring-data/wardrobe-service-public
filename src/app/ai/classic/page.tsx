import type { Metadata } from 'next';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { getAiStatus, listAiJobs } from '@/app/ai-job-actions';
import { getHeld, getItems } from '@/lib/data';
import { supabaseEnabled } from '@/lib/supabase/admin';
import { AiDesk } from '@/components/site/AiDesk';
import { PageFade } from '@/components/site/PageFade';

export const metadata: Metadata = { title: '컨시어지 · 예전 화면' };

// 예전 컨시어지(방 네 칸 · 리본). 새 상담 화면(/ai)에 아직 없는 서식(정보 고치기 등)을 여기서 연다

// ?open=<요청 번호>: 그 요청의 펼친 창을 연다 (상단바 컨시어지 벨)
async function AiData({ scene, open }: { scene: Promise<string | undefined>; open: Promise<string | undefined> }) {
  await connection();
  const openId = Number(await open) || undefined;
  // Hold에 둔 옷도 결과에 나오면 사진으로 보이게 함께 넘긴다
  const [status, jobs, { items: owned, mode }, held] = await Promise.all([getAiStatus(), listAiJobs(), getItems(), getHeld()]);
  const items = [...owned, ...held];
  // 로컬 모드 개발 서버에서는 예시 요청으로 화면 배치를 확인한다 (?demo=busy·away·guest·empty로 장면을 고른다)
  if (!supabaseEnabled() && process.env.NODE_ENV === 'development') {
    const demo = await import('@/data/demo-jobs');
    const name = await scene;
    return <AiDesk status={demo.demoStatus(name)} jobs={demo.demoJobs(name)} items={items} dataMode={mode} openRequest={openId} />;
  }
  return <AiDesk status={status} jobs={jobs} items={items} dataMode={mode} openRequest={openId} />;
}

export default function AiPage({ searchParams }: { searchParams: Promise<{ demo?: string; open?: string }> }) {
  return <PageFade><Suspense fallback={<p className="route-loading" role="status">컨시어지를 여는 중…</p>}><AiData scene={searchParams.then(q => q.demo)} open={searchParams.then(q => q.open)} /></Suspense></PageFade>;
}
