import { NextResponse } from 'next/server';
import { supabaseEnabled } from '@/lib/supabase/admin';
import { getRole } from '@/lib/auth-server';
import { demoPhoto } from '@/lib/demo';
import { ownedDb } from '@/lib/supabase/owned';

// 상품컷을 고정 주소(/img/products/…)로 내보낸다. 로그인한 계정의 사진만, 시연용 계정에는 함께 보는 샘플 옷의 사진만 준다 (docs/adr/0023).
// 서명 URL은 열 때마다 바뀌어 브라우저 캐시가 안 먹어서, 주소를 고정하고 캐시한다.
// Storage 경로는 덮어쓰지 않으므로(새 사진은 새 이름) 같은 주소의 내용은 바뀌지 않는다. 그래서 브라우저에 30일 둔다.
// 여러 사람이 함께 쓰는 CDN에는 두지 않는다: CDN은 이 파일을 거치지 않고 답해서, 주소만 알면 다른 계정에도 사진이 나간다.
const SAFE = /^products\/[\w\-/.]+\.(webp|png|jpe?g)$/;

export async function GET(_req: Request, ctx: RouteContext<'/img/[...path]'>) {
  const key = (await ctx.params).path.join('/');
  const role = supabaseEnabled() ? await getRole() : null;
  if (!role) return new NextResponse(null, { status: 401 });
  if (!SAFE.test(key) || key.includes('..')) return new NextResponse(null, { status: 404 });
  const data = role === 'guest' ? await demoPhoto(key) : (await (await ownedDb()).files.download(key)).data;
  if (!data) return new NextResponse(null, { status: 404 });
  return new NextResponse(data.stream(), { headers: { 'Content-Type': data.type || 'image/webp', 'Cache-Control': 'private, max-age=2592000, immutable' } });
}
