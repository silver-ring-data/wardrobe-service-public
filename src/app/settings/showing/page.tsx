import type { Metadata } from 'next';
import { connection } from 'next/server';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { listLooks } from '@/app/actions';
import { getItems, imgUrl } from '@/lib/data';
import { isAdmin } from '@/lib/auth-server';
import { listJobs } from '@/lib/ai-jobs';
import { listConsults } from '@/lib/consults';
import { supabaseEnabled } from '@/lib/supabase/admin';
import { ITEM_FLOORS, floorOf } from '@/lib/wardrobe';
import { talksFromJobs } from '@/components/site/consult-jobs';
import { Showing, type ShowGroup, type ShowTalk } from '@/components/site/Showing';
import { PageFade } from '@/components/site/PageFade';
import '@/styles/showing.css';

export const metadata: Metadata = { title: '시연용 공개' };

// 시연용 계정에 보일 옷 · 룩 · 상담을 고르는 관리자 화면 (docs/adr/0023). 로컬 모드 개발 서버에서는 예시로 배치만 확인한다
async function ShowingData() {
  await connection();
  const local = !supabaseEnabled();
  if (local ? process.env.NODE_ENV !== 'development' : !(await isAdmin())) notFound();
  const demo = local ? { looks: (await import('@/data/demo-looks')).demoLooks(), jobs: (await import('@/data/demo-jobs')).demoJobs() } : null;
  const [{ items: all }, looks, consults, jobs] = await Promise.all([getItems(), listLooks(), local ? [] : listConsults(300), demo?.jobs ?? listJobs(500)]);
  type Flag = { in_demo?: boolean };
  const on = (x: unknown) => (local ? true : !!(x as Flag).in_demo);

  // 숨긴 옷 · 상품컷이 없는 옷은 켜도 시연용에 나가지 않으므로 목록에 넣지 않는다
  const items = all.filter(it => !it.hidden && it.prepared && it.src);
  const floors: ShowGroup[] = ITEM_FLOORS.map(([f, label]) => ({
    key: String(f), label: `${f}F ${label}`, cells: items.filter(it => floorOf(it) === f).map(it => ({ id: it.id, name: it.name, src: it.src, on: on(it) })),
  })).filter(g => g.cells.length);
  const lookCells = (looks ?? demo?.looks ?? []).map(l => ({ id: l.id, name: l.title, src: l.src ?? (l.image ? imgUrl(l.image) : undefined), on: on(l) }));
  const name = new Map(all.map(it => [it.id, it.name]));
  const rows = new Map(consults.map(c => [c.id, c]));
  const talks: ShowTalk[] = talksFromJobs(jobs, id => name.get(id), consults).filter(t => local || rows.has(t.id)).map(t => ({
    id: t.id, title: t.title, when: t.started ?? '', text: t.msgs.find(m => m.by === 'me')?.text ?? '', count: t.msgs.length, on: !local && on(rows.get(t.id)),
  }));
  return <Showing floors={floors} looks={lookCells} talks={talks} />;
}

export default function ShowingPage() {
  return <PageFade><Suspense fallback={<p className="route-loading" role="status">공개 목록을 여는 중…</p>}><ShowingData /></Suspense></PageFade>;
}
