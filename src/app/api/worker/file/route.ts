import { NextResponse } from 'next/server';
import { ownedDb } from '@/lib/supabase/owned';
import { asWorker } from '@/lib/inbox-auth';

// PC 작업자가 상품컷·매장 모델 얼굴을 참고 이미지로 받는다 (?path=products/...). 작업자 주인의 사진만 준다
const SAFE = /^products\/[\w\-/.]+\.(webp|png|jpe?g)$/;

export const GET = asWorker(async (req: Request) => {
  const path = new URL(req.url).searchParams.get('path') || '';
  if (!SAFE.test(path) || path.includes('..')) return NextResponse.json({ error: '경로가 올바르지 않습니다.' }, { status: 400 });
  const { data, error } = await (await ownedDb()).files.download(path);
  if (error || !data) return NextResponse.json({ error: '파일이 없습니다.' }, { status: 404 });
  return new NextResponse(data.stream(), { headers: { 'Content-Type': data.type || 'application/octet-stream', 'Cache-Control': 'no-store' } });
});
