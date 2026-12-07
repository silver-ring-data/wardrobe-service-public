import type { Metadata } from 'next';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { getShowcase, getVolumes, listLooks } from '@/app/actions';
import { getItems } from '@/lib/data';
import { getRole } from '@/lib/auth-server';
import { Lookbook } from '@/components/site/Lookbook';
import { PageFade } from '@/components/site/PageFade';

export const metadata: Metadata = { title: '갤러리 · 룩북' };

// ?look=<룩 id>: 그 룩의 쪽을 펼친 채로 연다 (컨시어지 「룩북에서 보기」)
async function LookbookData({ look }: { look: Promise<string | undefined> }) {
  await connection();
  const openLook = await look;
  const [{ items, mode }, looks, role, showcase, volumes] = await Promise.all([getItems(), listLooks(), getRole(), getShowcase(), getVolumes()]);
  // 로컬 모드 개발 서버에서는 브라우저에 저장한 룩·권 뒤에 예시를 붙여 화면 배치를 확인한다
  const demo = mode === 'local' && process.env.NODE_ENV === 'development' ? await import('@/data/demo-looks') : null;
  return <Lookbook items={items} initialLooks={looks ?? demo?.demoLooks() ?? null} initialShowcase={showcase} initialVolumes={demo ? demo.demoVolumes() : volumes} openLook={openLook} dataMode={mode} readOnly={role === 'guest'} />;
}

export default function LookbookPage({ searchParams }: { searchParams: Promise<{ look?: string }> }) {
  return <PageFade><Suspense fallback={<p className="route-loading" role="status">룩북을 여는 중…</p>}><LookbookData look={searchParams.then(q => q.look)} /></Suspense></PageFade>;
}
