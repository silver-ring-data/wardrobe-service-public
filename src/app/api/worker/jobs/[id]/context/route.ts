import { NextResponse } from 'next/server';
import { getJob, getModelFace, listQuestions } from '@/lib/ai-jobs';
import { consultContext } from '@/lib/consults';
import { asWorker, inboxFailure } from '@/lib/inbox-auth';
import { bodyProfile, getAllItemsWithHeld } from '@/lib/worker-wardrobe';
import { itemSubtype, role } from '@/lib/wardrobe';

/** 상품컷만으로는 몸에 견준 크기 · 입는 법을 알 수 없는 속성. 작업자가 착용컷 상품 줄(shotItem)에 글로 함께 적는다 */
const SHOT_SIZES = ['heel_height', 'waist_rise', 'wear_height', 'belt_width', 'drop_length', 'pairing', 'sheerness', 'sleeve', 'm_length', 'm_sleeve'] as const;

// 작업에 필요한 정보 (PC 작업자 전용)
// - 착용컷: 코디 옷(상품컷 경로와 기장 · 핏 · 부츠 높이 · 가방 크기처럼 상품컷만으로 알 수 없는 속성), 내 체형, 매장 모델 얼굴
// - 이어서 묻기: 원래 요청과 앞선 질문·답, 상담의 최근 대화와 그 상담에서 맡긴 일 (원래 요청 없이 상담에 바로 물은 질문은 parent가 null)
export const GET = asWorker(async (req: Request, ctx: RouteContext<'/api/worker/jobs/[id]/context'>) => {
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: 'id가 올바르지 않습니다.' }, { status: 400 });
  try {
    const job = await getJob(id);
    // 이어서 묻기: 원래 요청(입력·결과)과 앞서 주고받은 질문·답, 상담의 대화와 맡긴 일
    if (job.kind === 'question') {
      // 답장의 결론과 항목을 한 글로 넘긴다 (옷 표시 {{id}}는 작업자가 그대로 읽는다)
      const toThread = (q: { input: Record<string, unknown>; result: Record<string, unknown> | null }) => {
        const r = q.result as { answer?: unknown; points?: unknown; review?: Record<string, unknown>; shots?: { notes?: unknown } } | null;
        const points = [r?.points, ...Object.values(r?.review ?? {})].flatMap(v => (Array.isArray(v) ? v.map(String) : []));
        // 착용컷 비교는 장 이름과 평을 함께 적는다
        const shots = (q.input.shots ?? []) as { title?: unknown }[], notes = (Array.isArray(r?.shots?.notes) ? r.shots.notes : []) as unknown[];
        points.push(...notes.map((n, k) => `${k + 1}번 착용컷 「${String(shots[k]?.title ?? '')}」: ${String(n)}`));
        return { question: q.input.mode === 'shots' ? [`착용컷 ${shots.length}장 비교.`, String(q.input.question ?? ''), String((q.input.appeal as { text?: unknown } | undefined)?.text ?? '')].filter(Boolean).join(' ') : String(q.input.question ?? ''), answer: [String(r?.answer ?? ''), ...points.map(p => '- ' + p)].join('\n') };
      };
      // 판단에 쓰지 않는 값(사진 경로 · 기록 · 담당 · 고객 카드)은 뺀다
      const slim = (o: Record<string, unknown> | null) => o && Object.fromEntries(Object.entries(o).filter(([k]) => !['images', 'photos', 'fix_photos', 'fix_photos_new', 'face', 'log', 'stylist', 'card', 'consult', 'past'].includes(k)));
      const consultId = Number(job.input.consult) || 0;
      const ctxt = consultId ? await consultContext(consultId, id).catch(() => null) : null;
      const consult = ctxt && {
        messages: ctxt.messages.filter(m => m.text).map(m => ({ by: m.by, text: m.text })),
        jobs: ctxt.jobs.filter(j => j.kind !== 'question' && j.id !== Number(job.input.parent_id)).map(j => ({ kind: j.kind, status: j.status, input: slim(j.input), result: slim(j.result) })),
      };
      const parentId = Number(job.input.parent_id);
      if (!parentId) {
        const thread = (ctxt?.jobs ?? []).filter(q => q.kind === 'question' && q.status === 'done').map(toThread);
        return NextResponse.json({ parent: null, thread, consult });
      }
      const parent = await getJob(parentId);
      const thread = (await listQuestions(parentId)).filter(q => q.id < id && q.status === 'done').map(toThread);
      return NextResponse.json({ parent: { kind: parent.kind, input: slim(parent.input), result: parent.result }, thread, consult });
    }
    // ?ids=1,2,3: 작업자가 나머지 자리를 채워 입힐 옷을 새로 골랐을 때 그 옷들로 읽는다 (input.fill)
    const asked = new URL(req.url).searchParams.get('ids');
    const ids = asked ? asked.split(',').map(Number).filter(n => Number.isInteger(n) && n !== 0).slice(0, 10)
      : Array.isArray(job.input.item_ids) ? (job.input.item_ids as unknown[]).map(Number) : [];
    // 찜해 둔 옷(아직 사지 않은 옷)도 착용컷에 입힐 수 있다
    const all = await getAllItemsWithHeld();
    const usable = (it?: (typeof all)[number]) => !!it?.prepared && !!it.image;
    // 맡긴 옷 가운데 입힐 수 없는 옷(지웠거나, 찜을 정리했거나, 상품컷이 아직 없는 옷). 작업자는 빠진 채로 찍지 않고 알린다 (이슈 #289)
    const missing = ids.filter(i => !usable(all.find(it => it.id === i))).map(i => ({ id: i, name: all.find(it => it.id === i)?.name ?? '' }));
    const items = ids.map(i => all.find(it => it.id === i)).filter(usable)
      .map(it => ({ id: it!.id, name: it!.name, role: role(it!), subtype: itemSubtype(it!), color: it!.attrs.color, length: it!.attrs.length, fit: it!.attrs.fit, boot_height: it!.attrs.boot_height, bag_size: it!.attrs.bag_size, bag_strap: it!.attrs.bag_strap,
        ...Object.fromEntries(SHOT_SIZES.map(k => [k, it!.attrs[k]])), image: it!.image }));
    // 요청 때 고른 얼굴이 있으면 그 얼굴, 없으면 기본 얼굴
    const chosen = job.input.face as { image?: unknown; style?: unknown } | undefined;
    const [body, face] = await Promise.all([bodyProfile(),
      chosen && typeof chosen.image === 'string' && typeof chosen.style === 'string' ? { image: chosen.image, style: chosen.style } : getModelFace()]);
    return NextResponse.json({ items, missing, body, face });
  } catch (e) { return inboxFailure(e); }
});
