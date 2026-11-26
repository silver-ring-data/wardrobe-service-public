import 'server-only';
// 대화 중 맡기기 (docs/adr/0017): 상담에서 주인이 「그렇게 맡겨 줘」처럼 분명히 부탁하면, 작업자가 답과 함께 맡길 일(handoff)을 보내고
// 서버가 그 자리에서 같은 상담에 의뢰를 넣는다. 사진 · 링크가 필요한 일(구매 상담 · 새 옷 맡기기)은 맡기지 않는다.
import { createJob, createRepair, getModelFace, JobError, type AiJob } from '@/lib/ai-jobs';
import type { Item } from '@/lib/wardrobe';
import { cleanExtras, isFill, type Extra, type Fill } from '@/lib/example-items';

/** fill · extras: 코디 추천 · 착샷의 나머지 자리 채우기와 예시 옷 (src/lib/example-items.ts) */
export type Handoff = { flow: 'atelier' | 'studio' | 'repair'; request: string; item_ids: number[]; title: string; fill: Fill; extras: Extra[] };
/** 맡긴 결과: 만든 의뢰 번호, 또는 맡기지 못한 까닭 (질문의 result.handoff로 남는다) */
export type HandoffDone = { flow: Handoff['flow']; job?: number; error?: string };

/** 작업자가 보낸 값을 다듬는다. flow가 none이거나 형식이 맞지 않으면 undefined */
export function cleanHandoff(raw: unknown): Handoff | undefined {
  const o = (raw ?? null) as Record<string, unknown> | null;
  if (!o || !['atelier', 'studio', 'repair'].includes(String(o.flow))) return undefined;
  const item_ids = [...new Set((Array.isArray(o.item_ids) ? o.item_ids : []).map(Number).filter(n => Number.isInteger(n) && n !== 0))].slice(0, 10);
  return { flow: o.flow as Handoff['flow'], request: String(o.request ?? '').trim().slice(0, 300), item_ids, title: String(o.title ?? '').trim().slice(0, 40), fill: isFill(o.fill) ? o.fill : 'none', extras: cleanExtras(o.extras) };
}

/** 같은 상담에 의뢰를 넣는다. owned: 진열 중인 내 옷 (옷장에 없는 옷은 맡기지 않는다) */
export async function runHandoff(question: AiJob, h: Handoff, owned: Item[]): Promise<HandoffDone> {
  const consult = Number(question.input.consult) || undefined;
  const mine = new Set(owned.filter(it => it.prepared && !it.hidden).map(it => it.id));
  const ids = h.item_ids.filter(id => mine.has(id));
  try {
    if (h.flow === 'atelier') {
      if (!h.request && !ids.length) return { flow: h.flow, error: '어떤 코디를 원하시는지 알려 주세요.' };
      const fill = h.fill === 'none' ? 'wardrobe' : h.fill;
      return { flow: h.flow, job: await createJob('outfit', { consult, request: h.request, base_ids: ids.slice(0, 6), ...(fill !== 'wardrobe' ? { fill } : {}) }) };
    }
    if (h.flow === 'studio') {
      // 고른 옷으로만 찍으면 옷(예시 옷 포함)이 두 벌 이상이어야 한다. 나머지를 채우게 했으면 작업자가 먼저 고른다
      if (h.fill === 'none' && ids.length + h.extras.length < 2) return { flow: h.flow, error: '착샷은 옷 두 벌 이상으로 찍을 수 있어요. 나머지를 옷장이나 예시 옷으로 채우게 하실 수도 있어요.' };
      // 얼굴은 설정의 매장 모델 얼굴, 없으면 얼굴 없는 모델로 찍는다
      const face = await getModelFace();
      return {
        flow: h.flow,
        job: await createJob('look_image', {
          consult, title: h.title || '상담 착샷', item_ids: ids, model: face ? 'face' : 'faceless', hair: 'auto', background: 'studio', ...(face ? { face } : {}),
          ...(h.request ? { memo: h.request.slice(0, 200) } : {}), ...(h.extras.length ? { extras: h.extras } : {}), ...(h.fill !== 'none' ? { fill: h.fill } : {}),
        }),
      };
    }
    if (!ids[0]) return { flow: h.flow, error: '손볼 옷을 옷장에서 찾지 못했어요.' };
    return { flow: h.flow, job: await createRepair(ids[0], h.request, undefined, consult ? { consult } : {}) };
  } catch (e) {
    return { flow: h.flow, error: e instanceof JobError ? e.message : '맡기지 못했어요.' };
  }
}
