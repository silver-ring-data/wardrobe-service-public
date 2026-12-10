// 컨시어지 상담 시안. 로컬 모드 개발 서버에서만 열리며 예시 상담으로 화면 배치를 확인한다.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { getItems } from '@/lib/data';
import { supabaseEnabled } from '@/lib/supabase/admin';
import { Consult, type ProtoItem } from '@/components/site/Consult';
import { SHORT } from '@/components/site/ConsultParts';
import '@/styles/letters.css';

export const metadata: Metadata = { title: '컨시어지 · 상담 시안' };

async function LettersData() {
  const { items: wardrobe } = await getItems();
  const items: Record<number, ProtoItem> = {};
  // 예시 옷 목록의 상품명이 길어 시안에서는 짧은 이름(SHORT)을 쓴다
  for (const i of wardrobe) if (i.image) items[i.id] = { name: SHORT[i.id] ?? i.name, img: '/local-assets/' + i.image };
  return <Consult items={items} wardrobe={wardrobe} />;
}

export default function LettersPage() {
  if (supabaseEnabled() || process.env.NODE_ENV !== 'development') notFound();
  return <Suspense fallback={<p className="route-loading" role="status">상담을 여는 중…</p>}><LettersData /></Suspense>;
}
