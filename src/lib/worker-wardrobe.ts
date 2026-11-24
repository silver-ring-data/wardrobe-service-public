import 'server-only';
// PC 작업자에게 넘기는 옷장 요약. 사진 경로·구매 정보는 넣지 않는다.
import { adminClient } from '@/lib/supabase/admin';
import { brief } from '@/lib/ai/rules';
import type { Item } from '@/lib/wardrobe';
import { listHeld } from '@/lib/holding';

/** 숨기지 않은 옷 전체 (상품컷 대기 중인 옷 포함) */
export async function getAllItems(): Promise<Item[]> {
  const { data, error } = await adminClient().from('clothes').select('*').eq('hidden', false).order('id');
  if (error) throw new Error('옷 목록을 불러오지 못했습니다: ' + error.message);
  return data as Item[];
}

/** 내 옷 + Hold에 둔 옷(아직 사지 않은 옷). 작업 결과를 검사할 때 Hold 옷 id도 받게 한다 */
export async function getAllItemsWithHeld(): Promise<Item[]> {
  const [owned, held] = await Promise.all([getAllItems(), listHeld()]);
  return [...owned, ...held];
}

/** 진열 중인 옷의 짧은 설명 목록. Hold에 둔 옷은 held: true로 표시한다(기준 옷으로 고른 때만 쓰게 한다) */
export async function wardrobeBriefs() {
  const [owned, held] = await Promise.all([getAllItems(), listHeld()]);
  return [...owned.filter(it => it.prepared).map(brief), ...held.map(it => ({ ...brief(it), held: true }))];
}

/** 코디 판단에 참고할 내 정보 (스타일 메모·선호 분위기·피하는 것·퍼스널 컬러·체형 메모). 사이즈 숫자는 넣지 않는다 */
export async function styleProfile(): Promise<Record<string, unknown>> {
  const { data } = await adminClient().from('profile').select('data').is('owner', null).limit(1).maybeSingle();
  const p = ((data?.data as { profile?: Record<string, unknown> } | undefined)?.profile) ?? {};
  return Object.fromEntries(['style_note', 'moods', 'avoid', 'personal_color', 'body_note']
    .map(k => [k, p[k]]).filter(([, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)));
}

/** 착샷 모델 체형에 쓰는 내 정보 (키·상의 사이즈·허리·신발·체형 메모) */
export async function bodyProfile(): Promise<Record<string, unknown>> {
  const { data } = await adminClient().from('profile').select('data').is('owner', null).limit(1).maybeSingle();
  const p = ((data?.data as { profile?: Record<string, unknown> } | undefined)?.profile) ?? {};
  return Object.fromEntries(['height', 'top_size', 'waist', 'shoe', 'body_note'].map(k => [k, p[k]]).filter(([, v]) => v !== undefined && v !== ''));
}
