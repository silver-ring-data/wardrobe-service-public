import 'server-only';
// PC 작업자에게 넘기는 옷장 요약. 사진 경로·구매 정보는 넣지 않는다.
import { adminClient } from '@/lib/supabase/admin';
import { brief } from '@/lib/ai/rules';
import type { Item } from '@/lib/wardrobe';

/** 숨기지 않은 옷 전체 (상품컷 대기 중인 옷 포함) */
export async function getAllItems(): Promise<Item[]> {
  const { data, error } = await adminClient().from('clothes').select('*').eq('hidden', false).order('id');
  if (error) throw new Error('옷 목록을 불러오지 못했습니다: ' + error.message);
  return data as Item[];
}

/** 진열 중인 옷의 짧은 설명 목록 */
export async function wardrobeBriefs() {
  return (await getAllItems()).filter(it => it.prepared).map(brief);
}
