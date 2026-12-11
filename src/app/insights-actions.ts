'use server';
import { listLooks } from '@/app/actions';
import { supabaseEnabled } from '@/lib/supabase/admin';

/** 옷장 기록에 쓰는 룩북 룩의 옷 묶음. 로컬 모드 개발 서버에서는 룩북 예시로 계산한다(`/insights`와 같다) */
export async function insightLookIds(): Promise<number[][]> {
  const looks = await listLooks();
  const demo = !supabaseEnabled() && process.env.NODE_ENV === 'development' ? await import('@/data/demo-looks') : null;
  return (looks ?? demo?.demoLooks() ?? []).map(l => l.item_ids ?? []);
}
