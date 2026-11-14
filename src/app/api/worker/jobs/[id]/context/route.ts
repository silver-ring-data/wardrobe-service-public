import { NextResponse } from 'next/server';
import { getJob, getModelFace } from '@/lib/ai-jobs';
import { inboxAuthorized, inboxFailure, unauthorized } from '@/lib/inbox-auth';
import { bodyProfile, getAllItems } from '@/lib/worker-wardrobe';
import { itemSubtype, role } from '@/lib/wardrobe';

// 착샷 작업에 필요한 정보: 코디 옷(상품컷 경로 포함), 내 체형, 매장 모델 얼굴 (PC 작업자 전용)
export async function GET(req: Request, ctx: RouteContext<'/api/worker/jobs/[id]/context'>) {
  if (!inboxAuthorized(req)) return unauthorized();
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: 'id가 올바르지 않습니다.' }, { status: 400 });
  try {
    const job = await getJob(id);
    const ids = Array.isArray(job.input.item_ids) ? (job.input.item_ids as unknown[]).map(Number) : [];
    const all = await getAllItems();
    const items = ids.map(i => all.find(it => it.id === i)).filter(it => it?.prepared && it.image)
      .map(it => ({ id: it!.id, name: it!.name, role: role(it!), subtype: itemSubtype(it!), color: it!.attrs.color, image: it!.image }));
    // 요청 때 고른 얼굴이 있으면 그 얼굴, 없으면 기본 얼굴
    const chosen = job.input.face as { image?: unknown; style?: unknown } | undefined;
    const [body, face] = await Promise.all([bodyProfile(),
      chosen && typeof chosen.image === 'string' && typeof chosen.style === 'string' ? { image: chosen.image, style: chosen.style } : getModelFace()]);
    return NextResponse.json({ items, body, face });
  } catch (e) { return inboxFailure(e); }
}
