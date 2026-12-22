import 'server-only';
// 대화 중 맡기기 (docs/adr/0017): 상담에서 주인이 「그렇게 맡겨 줘」처럼 분명히 부탁하면, 작업자가 답과 함께 맡길 일(handoff)을 보내고
// 서버가 그 자리에서 같은 상담에 의뢰를 넣는다. 사진 · 링크가 필요한 일(구매 상담 · 새 옷 맡기기)은 맡기지 않는다.
import { createJob, createRepair, getJob, getModelFace, JobError, listJobs, type AiJob, type LookImageResult } from '@/lib/ai-jobs';
import { heldByIds } from '@/lib/holding';
import type { Item } from '@/lib/wardrobe';
import { cleanExtras, isFill, type Extra, type Fill } from '@/lib/example-items';

/** fill · extras: 코디 추천 · 착용컷의 나머지 자리 채우기와 예시 옷 (src/lib/example-items.ts) */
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

/** 다시 찍을 때 이어 쓰는 촬영 조건 (requestLookImage가 input에 담는 값과 같다) */
const SHOT_KEYS = ['model', 'body', 'hair', 'bangs', 'side', 'face', 'expression', 'background', 'background_note', 'time', 'pose', 'date', 'weather'] as const;

/** 이어 물은 착용컷(parent_id), 없으면 같은 상담에서 그 앞의 마지막 착용컷. 없으면 undefined */
async function lastShotOf(question: AiJob, consult?: number): Promise<AiJob | undefined> {
  const parent = Number(question.input.parent_id);
  if (parent) {
    const p = await getJob(parent).catch(() => null);
    if (p?.kind === 'look_image') return p;
  }
  if (!consult) return undefined;
  return (await listJobs(40)).find(j => j.kind === 'look_image' && j.id < question.id && Number(j.input.consult) === consult);
}

/** 같은 상담에 의뢰를 넣는다. owned: 진열 중인 내 옷. 옷장에 없는 옷은 맡기지 않되, 찜한 옷(아직 사지 않은 옷)은 넣는다 */
export async function runHandoff(question: AiJob, h: Handoff, owned: Item[]): Promise<HandoffDone> {
  const consult = Number(question.input.consult) || undefined;
  const mine = new Set(owned.filter(it => it.prepared && !it.hidden).map(it => it.id));
  for (const it of await heldByIds(h.item_ids)) mine.add(it.id);
  const ids = h.item_ids.filter(id => mine.has(id));
  try {
    if (h.flow === 'atelier') {
      if (!h.request && !ids.length) return { flow: h.flow, error: '어떤 코디를 원하시는지 알려 주세요.' };
      const fill = h.fill === 'none' ? 'wardrobe' : h.fill;
      return { flow: h.flow, job: await createJob('outfit', { consult, request: h.request, base_ids: ids, ...(fill !== 'wardrobe' ? { fill } : {}) }) };
    }
    if (h.flow === 'studio') {
      // 지난 착용컷을 고쳐 달라는 말이면 그 착용컷의 촬영 조건(모델 · 배경 · 시간 · 자세)을 그대로 쓰고, 배경 · 빛은 그 사진을 참고하게 한다(input.scene).
      // 작업자가 옷을 고르지 않았으면 지난 착용컷의 옷과 예시 옷을 그대로 입힌다
      const prev = await lastShotOf(question, consult);
      const same = !!prev && !ids.length && !h.extras.length;
      const shotIds = same ? (prev.input.item_ids as number[] | undefined) ?? [] : ids;
      const extras = same ? (prev.input.extras as Extra[] | undefined) ?? [] : h.extras;
      // 고른 옷으로만 찍으면 옷(예시 옷 포함)이 두 벌 이상이어야 한다. 나머지를 채우게 했으면 작업자가 먼저 고른다
      if (h.fill === 'none' && shotIds.length + extras.length < 2) return { flow: h.flow, error: '착용컷은 옷 두 벌 이상으로 찍을 수 있어요. 나머지를 옷장이나 예시 옷으로 채우게 하실 수도 있어요.' };
      const keep = prev ? Object.fromEntries(SHOT_KEYS.filter(k => prev.input[k] != null && prev.input[k] !== '').map(k => [k, prev.input[k]])) : {};
      const scene = prev?.status === 'done' ? (prev.result as LookImageResult | null)?.image : undefined;
      // 지난 착용컷이 없으면 설정의 매장 모델 얼굴, 그것도 없으면 얼굴 없는 모델로 스튜디오에서 찍는다
      const face = prev ? undefined : await getModelFace();
      const shot = prev ? keep : { model: face ? 'face' : 'faceless', hair: 'auto', background: 'studio', ...(face ? { face } : {}) };
      return {
        flow: h.flow,
        job: await createJob('look_image', {
          consult, title: h.title || (prev?.result as LookImageResult | null)?.title || (prev?.input.title as string | undefined) || '상담 착용컷', item_ids: shotIds, ...shot, ...(scene ? { scene } : {}),
          ...(h.request ? { memo: h.request.slice(0, 200) } : {}), ...(extras.length ? { extras } : {}), ...(h.fill !== 'none' ? { fill: h.fill } : {}),
        }),
      };
    }
    if (!ids[0]) return { flow: h.flow, error: '손볼 옷을 옷장에서 찾지 못했어요.' };
    return { flow: h.flow, job: await createRepair(ids[0], h.request, undefined, consult ? { consult } : {}) };
  } catch (e) {
    return { flow: h.flow, error: e instanceof JobError ? e.message : '맡기지 못했어요.' };
  }
}
