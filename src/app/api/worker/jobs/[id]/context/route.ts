import { NextResponse } from 'next/server';
import { getJob, getModelFace, listQuestions } from '@/lib/ai-jobs';
import { inboxAuthorized, inboxFailure, unauthorized } from '@/lib/inbox-auth';
import { bodyProfile, getAllItemsWithHeld } from '@/lib/worker-wardrobe';
import { itemSubtype, role } from '@/lib/wardrobe';

// 작업에 필요한 정보 (PC 작업자 전용)
// - 착샷: 코디 옷(상품컷 경로 포함), 내 체형, 매장 모델 얼굴
// - 이어서 묻기: 원래 요청과 앞선 질문·답
export async function GET(req: Request, ctx: RouteContext<'/api/worker/jobs/[id]/context'>) {
  if (!inboxAuthorized(req)) return unauthorized();
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: 'id가 올바르지 않습니다.' }, { status: 400 });
  try {
    const job = await getJob(id);
    // 이어서 묻기: 원래 요청(입력·결과)과 앞서 주고받은 질문·답
    if (job.kind === 'question') {
      const parentId = Number(job.input.parent_id);
      const parent = await getJob(parentId);
      const thread = (await listQuestions(parentId)).filter(q => q.id < id && q.status === 'done')
        .map(q => {
          // 답장의 결론과 항목을 한 글로 넘긴다 (옷 표시 {{id}}는 작업자가 그대로 읽는다)
          const r = q.result as { answer?: unknown; points?: unknown } | null;
          const points = Array.isArray(r?.points) ? r.points.map(String) : [];
          return { question: String(q.input.question ?? ''), answer: [String(r?.answer ?? ''), ...points.map(p => '- ' + p)].join('\n') };
        });
      return NextResponse.json({ parent: { kind: parent.kind, input: parent.input, result: parent.result }, thread });
    }
    const ids = Array.isArray(job.input.item_ids) ? (job.input.item_ids as unknown[]).map(Number) : [];
    // Hold에 둔 옷(아직 사지 않은 옷)도 착샷에 입힐 수 있다
    const all = await getAllItemsWithHeld();
    const items = ids.map(i => all.find(it => it.id === i)).filter(it => it?.prepared && it.image)
      .map(it => ({ id: it!.id, name: it!.name, role: role(it!), subtype: itemSubtype(it!), color: it!.attrs.color, image: it!.image }));
    // 요청 때 고른 얼굴이 있으면 그 얼굴, 없으면 기본 얼굴
    const chosen = job.input.face as { image?: unknown; style?: unknown } | undefined;
    const [body, face] = await Promise.all([bodyProfile(),
      chosen && typeof chosen.image === 'string' && typeof chosen.style === 'string' ? { image: chosen.image, style: chosen.style } : getModelFace()]);
    return NextResponse.json({ items, body, face });
  } catch (e) { return inboxFailure(e); }
}
