import type { Metadata } from 'next';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { getAiStatus, getConsultShelf, listAiJobs, listConsultViews } from '@/app/ai-job-actions';
import { homeRegion } from '@/lib/customer-card';
import { getHeld, getItems } from '@/lib/data';
import { todayWeather } from '@/lib/weather';
import { supabaseEnabled } from '@/lib/supabase/admin';
import { Consult, type ProtoItem } from '@/components/site/Consult';
import { PageFade } from '@/components/site/PageFade';
import '@/styles/letters.css';

export const metadata: Metadata = { title: '컨시어지' };

// 컨시어지: 담당 스타일리스트와의 상담. 요청(ai_jobs)을 상담 대화로 보이고, 맡기면 부서(PC 작업자)에 의뢰한다.
// 예전 화면(방 네 칸)은 /ai/classic. ?open=<요청 번호>: 그 요청이 든 상담을 연다 (상단바 컨시어지 벨)
async function AiData({ scene, open }: { scene: Promise<string | undefined>; open: Promise<string | undefined> }) {
  await connection();
  const openId = Number(await open) || undefined;
  // 무대 창의 오늘 날씨: 기다리지 않고 넘겨 창만 받는 대로 채운다 (사는 곳이 없거나 로컬 모드면 서울)
  const weather = (supabaseEnabled() ? homeRegion().catch(() => '서울') : Promise.resolve('서울')).then(todayWeather).catch(() => null);
  // Hold에 둔 옷도 결과에 나오면 사진으로 보이게 함께 넘긴다
  const [status, jobs, consults, { items: owned }, held, shelf] = await Promise.all([getAiStatus(), listAiJobs(), listConsultViews(), getItems(), getHeld(), getConsultShelf()]);
  const wardrobe = [...owned, ...held];
  const items: Record<number, ProtoItem> = {};
  for (const it of wardrobe) {
    const img = it.src ?? (it.image ? '/local-assets/' + it.image : '');
    if (img) items[it.id] = { name: it.name, img };
  }
  // 로컬 모드 개발 서버에서는 예시 요청으로 화면 배치를 확인한다 (?demo=busy·away·guest·empty로 장면을 고른다)
  if (!supabaseEnabled() && process.env.NODE_ENV === 'development') {
    const demo = await import('@/data/demo-jobs');
    const name = await scene;
    return <Consult items={items} wardrobe={wardrobe} live={{ jobs: demo.demoJobs(name), status: demo.demoStatus(name), open: openId }} weather={weather} />;
  }
  return <Consult items={items} wardrobe={wardrobe} live={{ jobs, status, open: openId, consults, shelf }} weather={weather} />;
}

export default function AiPage({ searchParams }: { searchParams: Promise<{ demo?: string; open?: string }> }) {
  return <PageFade><Suspense fallback={<p className="route-loading" role="status">컨시어지를 여는 중…</p>}><AiData scene={searchParams.then(q => q.demo)} open={searchParams.then(q => q.open)} /></Suspense></PageFade>;
}
