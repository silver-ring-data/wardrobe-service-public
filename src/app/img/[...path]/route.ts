import { NextResponse } from 'next/server';
import { adminClient, BUCKET, supabaseEnabled } from '@/lib/supabase/admin';
import { isAuthed } from '@/lib/auth-server';

// 상품컷을 고정 주소(/img/products/…)로 내보낸다.
// 서명 URL은 열 때마다 바뀌어 브라우저 캐시가 안 먹어서, 주소를 고정하고 하루 캐시한다.
const SAFE = /^products\/[\w\-/.]+\.(webp|png|jpe?g)$/;

export async function GET(_req: Request, ctx: RouteContext<'/img/[...path]'>) {
  const key = (await ctx.params).path.join('/');
  if (!supabaseEnabled() || !(await isAuthed())) return new NextResponse(null, { status: 401 });
  if (!SAFE.test(key) || key.includes('..')) return new NextResponse(null, { status: 404 });
  const { data, error } = await adminClient().storage.from(BUCKET).download(key);
  if (error || !data) return new NextResponse(null, { status: 404 });
  return new NextResponse(data.stream(), {
    headers: {
      'Content-Type': data.type || 'image/webp',
      // 하루는 그대로 쓰고, 그 뒤 한 달까지는 일단 보여주면서 뒤에서 새로 받음. 로그인한 사람 것이라 private
      'Cache-Control': 'private, max-age=86400, stale-while-revalidate=2592000',
    },
  });
}
