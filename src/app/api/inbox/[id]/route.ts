import { NextResponse } from 'next/server';
import { completeInbox, inboxOriginal } from '@/lib/inbox';
import { inboxAuthorized, inboxFailure, unauthorized } from '@/lib/inbox-auth';

// 대기 중인 옷 하나 (자동 등록 스크립트 전용)
// GET: 원본 사진 · POST: 만든 상품컷과 분석 결과를 저장하고 진열 상태로 바꾼다

const idOf = async (ctx: RouteContext<'/api/inbox/[id]'>) => {
  const id = Number((await ctx.params).id);
  return Number.isInteger(id) && id > 0 ? id : null;
};

export async function GET(req: Request, ctx: RouteContext<'/api/inbox/[id]'>) {
  if (!inboxAuthorized(req)) return unauthorized();
  const id = await idOf(ctx);
  if (!id) return NextResponse.json({ error: 'id가 올바르지 않습니다.' }, { status: 400 });
  try {
    const blob = await inboxOriginal(id);
    return new NextResponse(blob.stream(), { headers: { 'Content-Type': blob.type || 'application/octet-stream', 'Cache-Control': 'no-store' } });
  } catch (e) { return inboxFailure(e); }
}

export async function POST(req: Request, ctx: RouteContext<'/api/inbox/[id]'>) {
  if (!inboxAuthorized(req)) return unauthorized();
  const id = await idOf(ctx);
  if (!id) return NextResponse.json({ error: 'id가 올바르지 않습니다.' }, { status: 400 });
  try {
    const form = await req.formData();
    const cut = form.get('cut');
    if (!(cut instanceof File) || cut.type !== 'image/png' || cut.size > 15 * 1024 * 1024) {
      return NextResponse.json({ error: '상품컷은 15MB 이하 PNG만 받습니다.' }, { status: 400 });
    }
    const meta = JSON.parse(String(form.get('meta') || '{}')) as { seg?: string; subtype?: string; name?: string; option?: string; attrs?: Record<string, string> };
    const r = await completeInbox(id, {
      cut: Buffer.from(await cut.arrayBuffer()), seg: String(meta.seg || ''), subtype: meta.subtype,
      name: String(meta.name || ''), option: meta.option, attrs: meta.attrs ?? {},
    });
    return NextResponse.json({ ok: true, ...r });
  } catch (e) {
    if (e instanceof SyntaxError) return NextResponse.json({ error: 'meta JSON 형식이 올바르지 않습니다.' }, { status: 400 });
    return inboxFailure(e);
  }
}
