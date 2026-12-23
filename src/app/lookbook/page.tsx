import type { Metadata } from 'next';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { getLookDays, getShowcase, getVolumes, listLooks } from '@/app/actions';
import { getHeld, getItems } from '@/lib/data';
import { getRole } from '@/lib/auth-server';
import { getPhone } from '@/lib/phone-server';
import { DEMO_TODAY } from '@/data/demo-story';
import { Lookbook } from '@/components/site/Lookbook';
import { PageArrive, PageFade } from '@/components/site/PageFade';

export const metadata: Metadata = { title: '갤러리' };

// ?look=<룩 id>: 그 룩의 쪽을 펼친 채로 연다 (컨시어지 「룩북에서 보기」)
async function LookbookData({ look }: { look: Promise<string | undefined> }) {
  await connection();
  const openLook = await look;
  const [{ items, mode }, held, looks, role, showcase, volumes, days, phone] = await Promise.all([getItems(), getHeld(), listLooks(), getRole(), getShowcase(), getVolumes(), getLookDays(), getPhone()]);
  // 찜한 옷을 입은 착용컷도 실리므로 찜한 옷까지 함께 넘긴다
  // 로컬 모드 개발 서버에서는 브라우저에 저장한 룩·권 뒤에 예시를 붙여 화면 배치를 확인한다
  const demo = mode === 'local' && process.env.NODE_ENV === 'development' ? await import('@/data/demo-looks') : null;
  return <Lookbook items={[...items, ...held]} initialLooks={looks ?? demo?.demoLooks() ?? null} initialShowcase={showcase} initialVolumes={demo ? demo.demoVolumes() : volumes} initialDays={demo ? demo.demoDays() : days} openLook={openLook} dataMode={mode} readOnly={role === 'guest'} phone={phone} today={role === 'guest' ? DEMO_TODAY : undefined} />;
}

export default function LookbookPage({ searchParams }: { searchParams: Promise<{ look?: string }> }) {
  return <PageFade><Suspense fallback={<p className="route-loading" role="status">갤러리를 여는 중…</p>}><PageArrive><LookbookData look={searchParams.then(q => q.look)} /></PageArrive></Suspense></PageFade>;
}
