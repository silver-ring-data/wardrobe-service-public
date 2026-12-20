import 'server-only';
// 매장 안내의 옷장: 모든 계정이 함께 읽는 샘플 옷 (src/lib/samples.ts). 누구의 옷장도 읽지 않는다
import { imgUrl } from '@/lib/img-url';
import { SAMPLE_PREFIX, SAMPLES } from '@/lib/samples';
import { supabaseEnabled } from '@/lib/supabase/admin';
import type { Item } from '@/lib/wardrobe';
import type { Look, Volume } from '@/app/actions';
import { todayKst, type LookDays } from '@/lib/look-days';

/** 실제 옷 번호와 겹치지 않는 자리 */
const FIRST_ID = 900_000_001;

export const tourSampleBase = () => (supabaseEnabled() ? imgUrl(SAMPLE_PREFIX) : '/local-assets/samples/');
/** 안내에서 새로 산 옷. 처음에는 옷장에 걸려 있지 않고, 옷 추가를 마치면 걸린다 */
const FRESH = 'outer-trench-beige';
function everyItem(): Item[] {
  const base = tourSampleBase();
  return SAMPLES.map((s, i) => ({
    id: FIRST_ID + i, seg: s.seg, name: s.name, option: '', shop: '', bought_at: null, source: 'photo', source_url: null,
    prepared: true, image: null, thumb_url: null, original: null, bounds: s.bounds, fit: null, attrs: s.attrs, hidden: false, src: `${base}${s.key}.webp`,
  }));
}

const isFresh = (it: Item) => !!it.src?.endsWith(`/${FRESH}.webp`);
export const tourItems = () => everyItem().filter(it => !isFresh(it));
export const tourFresh = (): Item => everyItem().find(isFresh)!;

// 예시 룩: 사진은 샘플 옷을 입는 자리대로 늘어놓은 것(public/interiors/tour-look-*)이다. 모델이 입은 사진이 아니므로 이름을 「예시 룩」으로 둔다
const LOOKS: [string, string, string, string[]][] = [
  ['weekend', '공원 산책 예시 룩', '많이 걷는 날이라 스니커즈에 가벼운 트렌치코트를 맞췄어요.', ['outer-trench-beige', 'top-tee-stripe', 'bottom-denim-mid', 'shoes-sneakers-white', 'bag-eco-ivory']],
  ['office', '단정한 출근 예시 룩', '셔츠와 슬랙스에 갈색 가방으로 부드러움을 더했어요.', ['outer-blazer-black', 'top-shirt-white', 'bottom-slacks-gray', 'shoes-loafer-black', 'bag-tote-brown']],
  ['dinner', '저녁 약속 예시 룩', '검정으로 맞추고 진주 귀걸이로 얼굴을 밝혔어요.', ['outer-coat-black', 'dress-midi-black', 'shoes-pumps-black', 'bag-shoulder-black', 'jewel-pearl']],
  ['walk', '전시 보는 날 예시 룩', '터틀넥과 미디스커트에 회색 머플러로 포근하게 맞췄어요.', ['outer-cardigan-gray', 'top-turtleneck-black', 'bottom-skirt-black', 'shoes-ankle-black', 'acc-muffler-gray']],
];
export const tourLooks = (): Look[] => LOOKS.map(([key, title, reason, keys], i) => ({
  id: `demo-tour-${key}`, title, reason, item_ids: keys.map(k => FIRST_ID + SAMPLES.findIndex(s => s.key === k)),
  created_at: new Date(Date.UTC(2026, 11, 20 - i)).toISOString(), src: `/interiors/tour-look-${key}-v1.webp`,
}));
/** 첫 룩은 안내에서 직접 만드는 것이라, 갤러리에는 걸기 전까지 싣지 않는다 */
export const tourGallery = () => tourLooks().slice(1);
/** 예시 일정이 있는 날(src/lib/calendar.ts의 examplesOn)에 걸어 둔 룩 */
export const tourDays = (): LookDays => {
  const month = todayKst().slice(0, 7);
  return { [`${month}-05`]: { look: 'demo-tour-dinner', why: '격식 있는 자리예요' }, [`${month}-19`]: { look: 'demo-tour-walk' } };
};
export const tourVolumes = (): Volume[] => [
  { id: 'demo-tour-neat', title: '단정한 자리', look_ids: ['demo-tour-office', 'demo-tour-dinner'] },
];
