import 'server-only';
// 시연용 계정이 보는 것: 코드에 적어 둔 가상의 한 사람의 옷 · 룩북 · 상담 · 달력 · 고객 카드 (src/data/demo-story.ts, 이슈 #449).
// 누구의 데이터도 읽지 않는다. 사진도 모든 계정이 함께 보는 샘플 옷만 내보낸다.
import { demoStory, type DemoStory } from '@/data/demo-story';
import { adminClient, BUCKET } from '@/lib/supabase/admin';
import { isShared } from '@/lib/supabase/owned';
import { tourSampleBase } from '@/lib/tour-items';

// 화면 하나가 여러 번 부르므로 만든 이야기를 기억한다
let kept: DemoStory | null = null;
export const demo = (): DemoStory => (kept ??= demoStory(tourSampleBase()));

/** 샘플 옷의 사진만 내려받는다 */
export async function demoPhoto(path: string): Promise<Blob | null> {
  return isShared(path) ? (await adminClient().storage.from(BUCKET).download(path)).data : null;
}
