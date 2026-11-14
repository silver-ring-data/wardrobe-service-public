import { NextResponse } from 'next/server';
import { adminClient, BUCKET, supabaseEnabled } from '@/lib/supabase/admin';
import { isAuthed } from '@/lib/auth-server';

// 상품컷을 고정 주소(/img/products/…)로 내보낸다.
// 서명 URL은 열 때마다 바뀌어 브라우저 캐시가 안 먹어서, 주소를 고정하고 캐시한다.
//
// Supabase 무료 플랜은 Storage 전송량(Cached Egress)이 월 5GB라, 매 요청 Storage에서 받으면 금방 넘는다.
// Storage 경로는 덮어쓰지 않으므로(새 사진은 새 이름) 같은 주소의 내용은 바뀌지 않는다. 그래서 오래 캐시한다.
// - 브라우저: 30일
// - Vercel CDN: 상품컷만 1년. 집에서 찍은 원본(inbox)·살까 말까 사진(jobs)은 CDN에 두지 않는다.
//   잠금(proxy)은 쿠키 없는 요청을 이 경로 앞에서 로그인으로 돌린다.
const SAFE = /^products\/[\w\-/.]+\.(webp|png|jpe?g)$/;
const PRIVATE_ONLY = /^products\/(inbox|jobs)\//;

export async function GET(_req: Request, ctx: RouteContext<'/img/[...path]'>) {
  const key = (await ctx.params).path.join('/');
  if (!supabaseEnabled() || !(await isAuthed())) return new NextResponse(null, { status: 401 });
  if (!SAFE.test(key) || key.includes('..')) return new NextResponse(null, { status: 404 });
  const { data, error } = await adminClient().storage.from(BUCKET).download(key);
  if (error || !data) return new NextResponse(null, { status: 404 });
  const headers: Record<string, string> = {
    'Content-Type': data.type || 'image/webp',
    'Cache-Control': 'private, max-age=2592000, immutable',
  };
  if (!PRIVATE_ONLY.test(key)) headers['Vercel-CDN-Cache-Control'] = 'max-age=31536000, immutable';
  return new NextResponse(data.stream(), { headers });
}
