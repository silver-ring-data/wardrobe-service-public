import { NextResponse } from 'next/server';
import { saveAttemptCut, saveCandidateCut, saveJobImage, stageRepair } from '@/lib/ai-jobs';
import { inboxAuthorized, inboxFailure, unauthorized } from '@/lib/inbox-auth';

// PC 작업자가 만든 이미지(착샷·얼굴 샘플·후보 옷 상품컷·수선 상품컷)를 올린다. 돌려준 경로를 결과에 넣는다(수선은 서버가 결과에 확인 대기로 담는다)
export async function POST(req: Request, ctx: RouteContext<'/api/worker/jobs/[id]/upload'>) {
  if (!inboxAuthorized(req)) return unauthorized();
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: 'id가 올바르지 않습니다.' }, { status: 400 });
  try {
    const form = await req.formData();
    const file = form.get('image'), folder = form.get('folder');
    if (!(file instanceof File) || !/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 20 * 1024 * 1024) {
      return NextResponse.json({ error: '20MB 이하 PNG·JPG·WebP만 받습니다.' }, { status: 400 });
    }
    const buf = Buffer.from(await file.arrayBuffer());
    // 후보 옷 상품컷은 진열 규격으로 줄이고 상품 영역(bounds)도 돌려준다
    if (folder === 'candidates') return NextResponse.json(await saveCandidateCut(id, buf));
    if (folder === 'repair') return NextResponse.json(await stageRepair(id, buf));
    // 검수에서 떨어진 상품컷 시도 (주인이 컨시어지에서 보고 고른다)
    if (folder === 'attempt') return NextResponse.json(await saveAttemptCut(id, buf));
    if (folder !== 'looks' && folder !== 'models') return NextResponse.json({ error: 'folder가 올바르지 않습니다.' }, { status: 400 });
    return NextResponse.json({ path: await saveJobImage(id, buf, folder) });
  } catch (e) { return inboxFailure(e); }
}
