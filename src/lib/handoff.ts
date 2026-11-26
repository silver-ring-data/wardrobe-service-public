import 'server-only';
// 대화 중 맡기기 (docs/adr/0017): 상담에서 주인이 「그렇게 맡겨 줘」처럼 분명히 부탁하면, 작업자가 답과 함께 맡길 일(handoff)을 보내고
// 서버가 그 자리에서 같은 상담에 의뢰를 넣는다. 사진 · 링크가 필요한 일(구매 상담 · 새 옷 맡기기)은 맡기지 않는다.
import { createJob, createRepair, getModelFace, JobError, type AiJob } from '@/lib/ai-jobs';
import type { Item } from '@/lib/wardrobe';

export type Handoff = { flow: 'atelier' | 'studio' | 'repair'; request: string; item_ids: number[]; title: string };
/** 맡긴 결과: 만든 의뢰 번호, 또는 맡기지 못한 까닭 (질문의 result.handoff로 남는다) */
export type HandoffDone = { flow: Handoff['flow']; job?: number; error?: string };

/** 작업자가 보낸 값을 다듬는다. flow가 none이거나 형식이 맞지 않으면 undefined */
export function cleanHandoff(raw: unknown): Handoff | undefined {
  const o = (raw ?? null) as Record<string, unknown> | null;
  if (!o || !['atelier', 'studio', 'repair'].includes(String(o.flow))) return undefined;
  const item_ids = [...new Set((Array.isArray(o.item_ids) ? o.item_ids : []).map(Number).filter(n => Number.isInteger(n) && n !== 0))].slice(0, 10);
  return { flow: o.flow as Handoff['flow'], request: String(o.request ?? '').trim().slice(0, 300), item_ids, title: String(o.title ?? '').trim().slice(0, 40) };
}

/** 같은 상담에 의뢰를 넣는다. owned: 진열 중인 내 옷 (옷장에 없는 옷은 맡기지 않는다) */
export async function runHandoff(question: AiJob, h: Handoff, owned: Item[]): Promise<HandoffDone> {
  const consult = Number(question.input.consult) || undefined;
  const mine = new Set(owned.filter(it => it.prepared && !it.hidden).map(it => it.id));
  const ids = h.item_ids.filter(id => mine.has(id));
  try {
    if (h.flow === 'atelier') {
      if (!h.request && !ids.length) return { flow: h.flow, error: '어떤 코디를 원하시는지 알려 주세요.' };
      return { flow: h.flow, job: await createJob('outfit', { consult, request: h.request, base_ids: ids.slice(0, 6) }) };
    }
    if (h.flow === 'studio') {
      if (ids.length < 2) return { flow: h.flow, error: '착샷은 옷장에 있는 옷 두 벌 이상으로 찍을 수 있어요.' };
      // 얼굴은 설정의 매장 모델 얼굴, 없으면 얼굴 없는 모델로 찍는다
      const face = await getModelFace();
      return {
        flow: h.flow,
        job: await createJob('look_image', { consult, title: h.title || '상담 착샷', item_ids: ids, model: face ? 'face' : 'faceless', hair: 'auto', background: 'studio', ...(face ? { face } : {}), ...(h.request ? { memo: h.request.slice(0, 200) } : {}) }),
      };
    }
    if (!ids[0]) return { flow: h.flow, error: '손볼 옷을 옷장에서 찾지 못했어요.' };
    return { flow: h.flow, job: await createRepair(ids[0], h.request, undefined, consult ? { consult } : {}) };
  } catch (e) {
    return { flow: h.flow, error: e instanceof JobError ? e.message : '맡기지 못했어요.' };
  }
}
