'use client';
// 매장 안내의 이야기: 새로 산 옷 한 벌이 옷장에 걸리고, 코디와 착용컷을 거쳐 달력에 걸린다 (docs/screens/tour.md).
// 화면을 옮겨도 이어지도록 결과를 이 탭의 메모리(storage.ts의 안내용 저장소)에 둔다. 서버에는 아무것도 보내지 않는다.
import type { Look } from '@/app/actions';
import { KEYS, readLS, writeLS } from '@/components/wardrobe/storage';
import { cleanLookDays } from '@/lib/look-days';
import { inTour, tellTour } from '@/lib/tour';
import type { Item } from '@/lib/wardrobe';

const SHOT = 'tour-shot';
const added = () => readLS<Item[]>(KEYS.userItems, []);
/** 안내에서 새로 건 옷. useSyncExternalStore가 같은 값으로 알아보도록 글자로 준다 */
export const tourAddedText = () => JSON.stringify(added());

/** 진열한 상품컷을 안내의 옷장에 건다. 준비한 예시 옷이 아니면 그 사진과 이름으로 건다. 건 옷의 번호를 돌려준다 */
export function tourAdd(fresh: Item, made?: { title: string; src: string }) {
  const list = added();
  const it = !made || made.title === fresh.name ? fresh : { ...fresh, id: fresh.id + 1000 + list.length, name: made.title, src: made.src, bounds: null };
  if (!list.some(x => x.id === it.id)) writeLS(KEYS.userItems, [it, ...list]);
  tellTour({ step: 'added' });
  return it.id;
}

/** 착용컷을 안내의 갤러리에 싣고, 날짜가 있으면 그날 달력에 건다 */
export function tourHang(look: Pick<Look, 'title' | 'item_ids' | 'reason' | 'src'>, day?: { date: string; plan?: string }) {
  writeLS(KEYS.looks, [{ ...look, id: SHOT, created_at: new Date().toISOString() }, ...readLS<Look[]>(KEYS.looks, []).filter(l => l.id !== SHOT)]);
  if (day) writeLS(KEYS.lookDays, { ...readLS(KEYS.lookDays, {}), [day.date]: { look: SHOT, ...(day.plan ? { plan: day.plan } : {}) } });
  tellTour({ step: 'hung', day: !!day });
}

/** 안내에서 착용컷을 건 날. 달력을 이날로 펼친다 */
export const tourHungDate = () => (inTour() ? Object.entries(cleanLookDays(readLS(KEYS.lookDays, {}))).find(([, d]) => d.look === SHOT)?.[0] : undefined);
