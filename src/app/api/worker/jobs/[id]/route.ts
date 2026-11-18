import { NextResponse } from 'next/server';
import { addToModelLibrary, attachLookImage, cleanCompare, pressedResult, cleanLookImage, cleanModelSamples, cleanOutfit, cleanPurchase, cleanQuestion, failJob, finishJob, getJob, jobImage, startJob } from '@/lib/ai-jobs';
import { inboxAuthorized, inboxFailure, unauthorized } from '@/lib/inbox-auth';
import { getAllItems } from '@/lib/worker-wardrobe';

// AI 작업 하나 (PC 작업자 전용)
// GET: 입력 사진 · POST: { action: 'start' | 'done' | 'fail', result?, error? }

const idOf = async (ctx: RouteContext<'/api/worker/jobs/[id]'>) => {
  const id = Number((await ctx.params).id);
  return Number.isInteger(id) && id > 0 ? id : null;
};

export async function GET(req: Request, ctx: RouteContext<'/api/worker/jobs/[id]'>) {
  if (!inboxAuthorized(req)) return unauthorized();
  const id = await idOf(ctx);
  if (!id) return NextResponse.json({ error: 'id가 올바르지 않습니다.' }, { status: 400 });
  try {
    const blob = await jobImage(id);
    return new NextResponse(blob.stream(), { headers: { 'Content-Type': blob.type || 'application/octet-stream', 'Cache-Control': 'no-store' } });
  } catch (e) { return inboxFailure(e); }
}

export async function POST(req: Request, ctx: RouteContext<'/api/worker/jobs/[id]'>) {
  if (!inboxAuthorized(req)) return unauthorized();
  const id = await idOf(ctx);
  if (!id) return NextResponse.json({ error: 'id가 올바르지 않습니다.' }, { status: 400 });
  try {
    const body = await req.json() as { action?: string; kind?: string; result?: unknown; error?: string };
    if (body.action === 'start') return NextResponse.json({ ok: await startJob(id) });
    if (body.action === 'fail') { await failJob(id, String(body.error || '처리하지 못했습니다.')); return NextResponse.json({ ok: true }); }
    if (body.action === 'done' && body.kind === 'purchase') {
      await finishJob(id, cleanPurchase(body.result, await getAllItems()));
      return NextResponse.json({ ok: true });
    }
    if (body.action === 'done' && body.kind === 'compare') {
      const job = await getJob(id);
      const count = Array.isArray(job.input.candidates) ? job.input.candidates.length : 0;
      await finishJob(id, cleanCompare(body.result, await getAllItems(), count));
      return NextResponse.json({ ok: true });
    }
    if (body.action === 'done' && body.kind === 'question') {
      await finishJob(id, cleanQuestion(body.result, await getAllItems()));
      return NextResponse.json({ ok: true });
    }
    if (body.action === 'done' && body.kind === 'outfit') {
      const job = await getJob(id);
      const base = Array.isArray(job.input.base_ids) ? (job.input.base_ids as unknown[]).map(Number) : [];
      const result = cleanOutfit(body.result, await getAllItems(), base);
      if (!result.looks.length) { await failJob(id, '옷장에 있는 옷으로 코디를 만들지 못했습니다.'); return NextResponse.json({ ok: true }); }
      await finishJob(id, result);
      return NextResponse.json({ ok: true });
    }
    if (body.action === 'done' && body.kind === 'look_image') {
      const job = await getJob(id);
      const lookId = typeof job.input.look_id === 'string' ? job.input.look_id : undefined;
      const result = cleanLookImage(body.result, lookId);
      if (lookId) await attachLookImage(lookId, result.image);
      await finishJob(id, result);
      return NextResponse.json({ ok: true });
    }
    if (body.action === 'done' && body.kind === 'pressing') {
      // 작업자가 /api/inbox/[id]로 상품컷을 올린 뒤 부른다. 결과는 DB에서 진열을 확인해 만든다
      const job = await getJob(id);
      await finishJob(id, await pressedResult(Number(job.input.clothes_id)));
      return NextResponse.json({ ok: true });
    }
    if (body.action === 'done' && body.kind === 'model_samples') {
      const result = cleanModelSamples(body.result);
      await addToModelLibrary(result.samples);
      await finishJob(id, result);
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: '알 수 없는 요청입니다.' }, { status: 400 });
  } catch (e) {
    if (e instanceof SyntaxError) return NextResponse.json({ error: 'JSON 형식이 올바르지 않습니다.' }, { status: 400 });
    return inboxFailure(e);
  }
}
