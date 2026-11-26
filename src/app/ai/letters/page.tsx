// 컨시어지 상담 시안. 로컬 모드 개발 서버에서만 열리며 예시 상담으로 화면 배치를 확인한다.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { getItems } from '@/lib/data';
import { supabaseEnabled } from '@/lib/supabase/admin';
import { Letters, type ProtoItem } from '@/components/site/Letters';
import { Consult } from '@/components/site/Consult';
import { SHORT } from '@/components/site/ConsultParts';
import '@/styles/letters.css';

export const metadata: Metadata = { title: '컨시어지 · 상담 시안' };

// 기본은 최종 방향(Consult). 지난 시안은 ?layout=으로 본다: free = 확인 카드로 되묻기 · bottom = 아래 의뢰서 · column = 대화 오른쪽에 의뢰서 칸 · bench = 오른쪽 한 칸에 Styling room과 의뢰서, 받은 결과물은 왼쪽 목록
const LAYOUTS = ['free', 'bottom', 'column', 'bench'] as const;
async function LettersData({ layout }: { layout: Promise<string | undefined> }) {
  const { items: wardrobe } = await getItems();
  const items: Record<number, ProtoItem> = {};
  // 예시 옷 목록의 상품명이 길어 시안에서는 짧은 이름(SHORT)을 쓴다
  for (const i of wardrobe) if (i.image) items[i.id] = { name: SHORT[i.id] ?? i.name, img: '/local-assets/' + i.image };
  const asked = await layout;
  const old = LAYOUTS.find(l => l === asked);
  return old ? <Letters items={items} wardrobe={wardrobe} layout={old} /> : <Consult items={items} wardrobe={wardrobe} />;
}

export default function LettersPage({ searchParams }: { searchParams: Promise<{ layout?: string }> }) {
  if (supabaseEnabled() || process.env.NODE_ENV !== 'development') notFound();
  return <Suspense fallback={<p className="route-loading" role="status">상담을 여는 중…</p>}><LettersData layout={searchParams.then(q => q.layout)} /></Suspense>;
}
