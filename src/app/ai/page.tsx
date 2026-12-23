import type { Metadata } from 'next';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { getAiStatus, getConsultShelf, listAiJobs, listConsultViews } from '@/app/ai-job-actions';
import { getHeld, getItems, imgUrl } from '@/lib/data';
import { SAMPLE_PREFIX } from '@/lib/samples';
import { supabaseEnabled } from '@/lib/supabase/admin';
import { Consult, type ProtoItem } from '@/components/site/Consult';
import { PageArrive, PageFade } from '@/components/site/PageFade';
import { getPhone } from '@/lib/phone-server';
import '@/styles/letters.css';

export const metadata: Metadata = { title: '컨시어지' };

// 컨시어지: 담당 스타일리스트와의 상담. 요청(ai_jobs)을 상담 대화로 보이고, 맡기면 부서(PC 작업자)에 의뢰한다.
// ?open=<요청 번호>: 그 요청이 든 상담을 연다 (상단바 컨시어지 벨)
async function AiData({ scene, open }: { scene: Promise<string | undefined>; open: Promise<string | undefined> }) {
  await connection();
  const openId = Number(await open) || undefined, phone = await getPhone();
  // 찜해 둔 옷도 결과에 나오면 사진으로 보이게 함께 넘긴다
  const [status, jobs, consults, { items: owned }, held, shelf] = await Promise.all([getAiStatus(), listAiJobs(), listConsultViews(), getItems(), getHeld(), getConsultShelf()]);
  const wardrobe = [...owned, ...held];
  const items: Record<number, ProtoItem> = {};
  for (const it of wardrobe) {
    const img = it.src ?? (it.image ? '/local-assets/' + it.image : '');
    if (img) items[it.id] = { name: it.name, img };
  }
  // 로컬 모드 개발 서버에서는 예시 요청으로 화면 배치를 확인한다 (?demo=busy·away·guest·empty로 장면을 고른다)
  if (!supabaseEnabled() && process.env.NODE_ENV === 'development' && status?.owner !== false) {
    const demo = await import('@/data/demo-jobs');
    const name = await scene;
    return <Consult items={items} wardrobe={wardrobe} live={{ jobs: demo.demoJobs(name), status: demo.demoStatus(name), open: openId }} cardDemo phone={phone} />;
  }
  return <Consult items={items} wardrobe={wardrobe} live={{ jobs, status, open: openId, consults, shelf }} sampleBase={imgUrl(SAMPLE_PREFIX)} phone={phone} />;
}

export default function AiPage({ searchParams }: { searchParams: Promise<{ demo?: string; open?: string }> }) {
  return <PageFade><Suspense fallback={<p className="route-loading" role="status">컨시어지를 여는 중…</p>}><PageArrive><AiData scene={searchParams.then(q => q.demo)} open={searchParams.then(q => q.open)} /></PageArrive></Suspense></PageFade>;
}
