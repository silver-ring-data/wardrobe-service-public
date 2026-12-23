import type { Metadata } from 'next';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { getHeld, getItems } from '@/lib/data';
import { getPhone } from '@/lib/phone-server';
import { Consult, type ProtoItem } from '@/components/site/Consult';
import { PageFade } from '@/components/site/PageFade';
import '@/styles/letters.css';

export const metadata: Metadata = { title: '컨시어지 리허설' };

// 컨시어지 리허설: 실제 상담 화면과 내 옷장 사진으로 모든 흐름을 끝까지 눌러 본다.
// 맡기면 몇 초 뒤 예시 결과가 도착한다. 저장 · 이미지 생성 · 작업자 호출을 하지 않는다 (Consult의 rehearsal)
async function RehearsalData() {
  await connection();
  const [{ items: owned }, held, phone] = await Promise.all([getItems(), getHeld(), getPhone()]);
  const wardrobe = [...owned.filter(it => !it.hidden), ...held];
  const items: Record<number, ProtoItem> = {};
  for (const it of wardrobe) {
    const img = it.src ?? (it.image ? '/local-assets/' + it.image : '');
    if (img) items[it.id] = { name: it.name, img };
  }
  return <Consult items={items} wardrobe={wardrobe} phone={phone} rehearsal />;
}

export default function RehearsalPage() {
  return <PageFade><Suspense fallback={<p className="route-loading" role="status">리허설을 여는 중…</p>}><RehearsalData /></Suspense></PageFade>;
}
