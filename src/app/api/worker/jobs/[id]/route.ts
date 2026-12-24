import { NextResponse } from 'next/server';
import { cardFor, cleanProfileChanges, type CardState } from '@/lib/customer-card';
import { cleanHandoff, runHandoff } from '@/lib/handoff';
import { isFill } from '@/lib/example-items';
import { cleanConflict } from '@/lib/attr-conflict';
import { addToModelLibrary, cleanAttempts, cleanCandidate, dropBase, cleanCompare, cleanLookImage, cleanModelSamples, cleanOutfit, cleanPurchase, cleanQuestion, cleanVersus, failJob, finishJob, getJob, JobError, jobImage, startJob } from '@/lib/ai-jobs';
import { isCandidateId } from '@/lib/candidate';
import { cleanCritiqueAsk } from '@/lib/critique-ask';
import { holdFromJob, HoldError, setHeldVerdict } from '@/lib/holding';
import { asWorker, inboxFailure } from '@/lib/inbox-auth';
import { getAllItems, getAllItemsWithHeld, restingIds } from '@/lib/worker-wardrobe';

// AI 작업 하나 (PC 작업자 전용)
// GET: 입력 사진 · POST: { action: 'start' | 'done' | 'fail', result?, error?, conflict? }

/** 입을 달 (날짜가 없으면 오늘, 한국 시각) */
const wearMonth = (date: unknown) => Number((/^\d{4}-\d{2}/.test(String(date)) ? String(date) : new Date(Date.now() + 9 * 3600_000).toISOString()).slice(5, 7));

/** 수거함에 둔 옷을 뺀 내 옷 (구매 판단의 겹치는 옷) */
const activeItems = async () => { const [all, resting] = await Promise.all([getAllItems(), restingIds()]); return all.filter(it => !resting.has(it.id)); };

const idOf = async (ctx: RouteContext<'/api/worker/jobs/[id]'>) => {
  const id = Number((await ctx.params).id);
  return Number.isInteger(id) && id > 0 ? id : null;
};

export const GET = asWorker(async (req: Request, ctx: RouteContext<'/api/worker/jobs/[id]'>) => {
  const id = await idOf(ctx);
  if (!id) return NextResponse.json({ error: 'id가 올바르지 않습니다.' }, { status: 400 });
  try {
    const blob = await jobImage(id);
    return new NextResponse(blob.stream(), { headers: { 'Content-Type': blob.type || 'application/octet-stream', 'Cache-Control': 'no-store' } });
  } catch (e) { return inboxFailure(e); }
});

export const POST = asWorker(async (req: Request, ctx: RouteContext<'/api/worker/jobs/[id]'>) => {
  const id = await idOf(ctx);
  if (!id) return NextResponse.json({ error: 'id가 올바르지 않습니다.' }, { status: 400 });
  try {
    const body = await req.json() as { action?: string; kind?: string; result?: unknown; error?: string; ver?: string; again?: boolean; retried?: boolean; conflict?: unknown };
    if (body.action === 'start') return NextResponse.json({ ok: await startJob(id, String(body.ver ?? '')) });
    // 검수 불통과면 시도한 사진과 의견(result.attempts)을 함께 남긴다
    if (body.action === 'fail') {
      // 수선 요청과 옷 정보가 부딪힌 항목(conflict)은 맡긴 옷 정보와 견줘 거른다
      const conflict = body.conflict ? cleanConflict(body.conflict, (await getJob(id)).input.attrs as Record<string, string> | undefined) : [];
      await failJob(id, String(body.error || '준비를 마치지 못했어요.'), cleanAttempts(body.result), [], conflict);
      return NextResponse.json({ ok: true });
    }
    // 찜 준비(purchase, input.mode = 'hold'): 후보 상품컷만 만들어 오면 결과로 남기고 이어서 찜한 옷에 담는다
    if (body.action === 'done' && body.kind === 'purchase' && (await getJob(id)).input.mode === 'hold') {
      const r = (body.result ?? {}) as { candidate?: unknown };
      const candidate = cleanCandidate(r.candidate);
      if (!candidate) { await failJob(id, '상품컷을 만들지 못했어요. 다시 맡겨 주세요.'); return NextResponse.json({ ok: true }); }
      await finishJob(id, { name: candidate.name, seg: candidate.seg, subtype: candidate.subtype, candidate, hold: true });
      try { await holdFromJob(id); } catch (e) { await failJob(id, e instanceof HoldError ? e.message : '찜하지 못했어요. 다시 맡겨 주세요.'); }
      return NextResponse.json({ ok: true });
    }
    if (body.action === 'done' && body.kind === 'purchase') {
      // 수거함에 둔 옷은 겹치는 옷으로 세지 않는다 (작업자가 reason에서 따로 짚는다)
      const broken: string[] = [];
      const result = cleanPurchase(body.result, await activeItems(), broken);
      await finishJob(id, result, 'done', broken);
      // 찜한 옷에서 다시 맡긴 판정이면 그 찜한 옷에 판정을 남긴다 (src/lib/holding.ts의 rejudgeHeld)
      const from = Number((await getJob(id)).input.held_from);
      if (Number.isInteger(from) && from > 0) await setHeldVerdict(from, id, result).catch(e => console.error('[holding]', e));
      return NextResponse.json({ ok: true });
    }
    if (body.action === 'done' && body.kind === 'compare') {
      const job = await getJob(id);
      const count = Array.isArray(job.input.candidates) ? job.input.candidates.length : 0;
      const broken: string[] = [];
      const result = cleanCompare(body.result, await activeItems(), count, broken);
      await finishJob(id, result, 'done', broken);
      return NextResponse.json({ ok: true });
    }
    // 착용컷 비교 (question, input.mode = 'shots'): 장마다 한 줄 평과 권하는 장. 모양이 어긋나면 실패로 남겨 다시 맡길 수 있게 한다
    const asked = body.action === 'done' && body.kind === 'question' ? (await getJob(id)).input : null;
    if (asked?.mode === 'shots') {
      const count = Array.isArray(asked.images) ? asked.images.length : 0;
      try { await finishJob(id, await withCard(cleanVersus(body.result, await getAllItemsWithHeld(), count), body.result)); }
      catch (e) { if (!(e instanceof JobError)) throw e; await failJob(id, e.message); }
      return NextResponse.json({ ok: true });
    }
    if (body.action === 'done' && body.kind === 'question') {
      const worn = asked?.mode === 'critique' && Array.isArray(asked.item_ids) ? (asked.item_ids as unknown[]).map(Number) : undefined;
      const result = await withCard(cleanQuestion(body.result, await getAllItemsWithHeld(), worn && { worn, ask: cleanCritiqueAsk(asked?.ask, worn) }), body.result);
      // 주인이 대화 중에 맡겨 달라고 했으면 같은 상담에 바로 맡긴다 (src/lib/handoff.ts)
      const h = cleanHandoff((body.result as { handoff?: unknown } | null)?.handoff);
      const handoff = h ? await runHandoff(await getJob(id), h, await getAllItems()) : undefined;
      await finishJob(id, handoff ? { ...result, handoff } : result);
      return NextResponse.json({ ok: true });
    }
    if (body.action === 'done' && body.kind === 'outfit') {
      const job = await getJob(id);
      const base = Array.isArray(job.input.base_ids) ? (job.input.base_ids as unknown[]).map(Number) : [];
      // 찜한 옷(아직 사지 않은 옷) · 수거함에 둔 옷은 기준 옷으로 고른 때만 코디에 넣는다
      const [all, resting] = await Promise.all([getAllItemsWithHeld(), restingIds()]);
      const fill = isFill(job.input.fill) ? job.input.fill : 'wardrobe';
      // 룩북 코디 상담은 원래 코디의 계절을 따르므로 입을 달을 보지 않는다
      const original = job.input.mode === 'review' && Array.isArray(job.input.item_ids) ? (job.input.item_ids as unknown[]).map(Number) : undefined;
      const picked = original ?? base;
      const usable = all.filter(it => (!isCandidateId(it.id) && !resting.has(it.id)) || picked.includes(it.id));
      const { result, broken, why, retry } = cleanOutfit(body.result, usable, { base, fill, original, ...(original ? {} : { month: wearMonth(job.input.date) }) });
      // 한 번 다시 고른 결과면 처음 답이 통째로 어긋났다는 것을 함께 남긴다
      if (body.retried) broken.unshift('retried');
      if (!result.looks.length) {
        // 규칙에 어긋나 남은 코디가 없으면 까닭을 돌려주고 한 번만 다시 고르게 한다. 다시 고를 수 있는 작업자만 again을 보낸다
        if (body.again && why.length) return NextResponse.json({ ok: true, again: why });
        await failJob(id, '옷장에 있는 옷으로는 어울리는 코디를 찾지 못했어요. 원하시는 내용을 조금 바꿔 다시 맡겨 주세요.', undefined, broken);
        return NextResponse.json({ ok: true });
      }
      // 새 옷을 제안하라고 했는데 한 벌도 없으면 한 번만 다시 고르게 한다. 다시 고른 뒤에도 없으면 있는 코디로 끝낸다
      if (retry && body.again) return NextResponse.json({ ok: true, again: why });
      await finishJob(id, await withCard(result, body.result), 'done', broken);
      return NextResponse.json({ ok: true });
    }
    if (body.action === 'done' && body.kind === 'look_image') {
      // 완성돼도 룩북에 붙이지 않는다. 주인이 컨시어지에서 보고 저장한다 (saveShotToLookbook)
      const result = cleanLookImage(body.result);
      await finishJob(id, result);
      await dropBase(await getJob(id), result.image);
      return NextResponse.json({ ok: true });
    }
    if (body.action === 'done' && body.kind === 'pressing') {
      // 작업자가 /api/inbox/[id]로 상품컷을 올린 뒤 부른다. 올린 상품컷은 이미 결과에 확인 대기로 담겨 있다
      const job = await getJob(id);
      const staged = job.result as { applied?: boolean } | null;
      if (staged?.applied !== false) { await failJob(id, '만든 상품컷을 받지 못했어요. 다시 맡겨 주세요.'); return NextResponse.json({ ok: true }); }
      await finishJob(id, staged);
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
});

/** 답과 함께 온 치수 · 취향(profile_changes)을 고객 카드로 붙인다 (src/lib/customer-card.ts). 카드를 만들지 못해도 답은 저장한다 */
async function withCard<T extends object>(result: T, raw: unknown): Promise<T & { card?: CardState }> {
  try {
    const card = await cardFor(cleanProfileChanges((raw as { profile_changes?: unknown } | null)?.profile_changes));
    return card ? { ...result, card } : result;
  } catch (e) { console.error('[customer-card]', e); return result; }
}
