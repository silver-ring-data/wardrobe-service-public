import 'server-only';
// PC 작업자에게 넘기는 옷장 요약. 사진 경로·구매 정보는 넣지 않는다.
import { adminClient } from '@/lib/supabase/admin';
import { brief } from '@/lib/ai/rules';
import type { Item } from '@/lib/wardrobe';
import { listHeld } from '@/lib/holding';
import { BODY_KEYS, cleanCm, isFitRef, measuresOf } from '@/lib/measures';
import { MEMO_PROMPT, cardOf } from '@/lib/card-profile';
import { restingReasons } from '@/lib/misfits';

/** 수거함에 있는 옷 번호 (코디 · 착샷 결과에서 빼고, 구매 판단의 겹치는 옷에서 뺀다) */
export const restingIds = async () => new Set((await restingReasons()).keys());

/** 숨기지 않은 옷 전체 (상품컷 대기 중인 옷 포함) */
export async function getAllItems(): Promise<Item[]> {
  const { data, error } = await adminClient().from('clothes').select('*').eq('hidden', false).order('id');
  if (error) throw new Error('옷 목록을 불러오지 못했습니다: ' + error.message);
  return data as Item[];
}

/** 내 옷 + 찜해 둔 옷(아직 사지 않은 옷). 작업 결과를 검사할 때 찜한 옷 id도 받게 한다 */
export async function getAllItemsWithHeld(): Promise<Item[]> {
  const [owned, held] = await Promise.all([getAllItems(), listHeld()]);
  return [...owned, ...held];
}

/**
 * 진열 중인 옷의 짧은 설명 목록. 찜해 둔 옷은 held: true로 표시한다(기준 옷으로 고른 때만 쓰게 한다).
 * 실측을 적은 옷은 measures(cm), 잘 맞는 기준 옷은 fit_ref: true, 수거함에 둔 옷은 resting(까닭)을 붙인다 (이슈 #152 · #180)
 */
export async function wardrobeBriefs() {
  const [owned, held, resting] = await Promise.all([getAllItems(), listHeld(), restingReasons()]);
  // resting: 수거함에 둔 옷의 까닭 (src/lib/misfits.ts, 이슈 #180)
  const withFit = (it: Item) => {
    const m = measuresOf(it);
    return { ...brief(it), ...(Object.keys(m).length ? { measures: m } : {}), ...(isFitRef(it) ? { fit_ref: true } : {}), ...(resting.has(it.id) ? { resting: resting.get(it.id) } : {}) };
  };
  return [...owned.filter(it => it.prepared).map(withFit), ...held.map(it => ({ ...brief(it), held: true }))];
}

/**
 * 코디 판단에 참고할 내 정보 (스타일 메모 · 요즘 관심 · 선호 분위기 · 피하는 것 · 퍼스널 컬러 · 체형 메모 · 최근 상담 메모).
 * 사이즈 숫자와 고객 카드의 적은 날은 넣지 않는다(오래전 취향도 지금과 같을 수 있다). 고객 카드 칸은 card-profile.ts의 cardOf로 다듬어 넣는다
 */
export async function styleProfile(): Promise<Record<string, unknown>> {
  const { data } = await adminClient().from('profile').select('data').is('owner', null).limit(1).maybeSingle();
  const p = ((data?.data as { profile?: Record<string, unknown> } | undefined)?.profile) ?? {};
  const card = cardOf(p);
  const all = { style_note: p.style_note, interest: card.interest, moods: card.moods, avoid: card.avoid, personal_color: p.personal_color, body_note: p.body_note, memos: card.memos.slice(-MEMO_PROMPT).map(m => m.text) };
  return Object.fromEntries(Object.entries(all).filter(([, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)));
}

/**
 * 구매 판단에 쓰는 체형 (이슈 #152): 키 · 상의 사이즈 · 허리(inch) · 신발 · 체형 메모와 옷 종류별 치수(body_*, cm).
 * 코디 추천에는 넘기지 않는다(styleProfile은 사이즈 숫자를 넣지 않는다)
 */
export async function fitProfile(): Promise<Record<string, unknown>> {
  const { data } = await adminClient().from('profile').select('data').is('owner', null).limit(1).maybeSingle();
  const p = ((data?.data as { profile?: Record<string, unknown> } | undefined)?.profile) ?? {};
  const base = Object.entries({ height: p.height, top_size: p.top_size, waist_inch: p.waist, shoe: p.shoe, body_note: p.body_note }).filter(([, v]) => v !== undefined && v !== '');
  const cm = BODY_KEYS.map(k => [k.replace(/^body_/, '') + '_cm', Number(cleanCm(p[k]))] as const).filter(([, v]) => v);
  return Object.fromEntries([...base, ...cm]);
}

/** 착샷 모델 체형에 쓰는 내 정보 (키·상의 사이즈·허리·신발·체형 메모) */
export async function bodyProfile(): Promise<Record<string, unknown>> {
  const { data } = await adminClient().from('profile').select('data').is('owner', null).limit(1).maybeSingle();
  const p = ((data?.data as { profile?: Record<string, unknown> } | undefined)?.profile) ?? {};
  return Object.fromEntries(['height', 'top_size', 'waist', 'shoe', 'body_note'].map(k => [k, p[k]]).filter(([, v]) => v !== undefined && v !== ''));
}
