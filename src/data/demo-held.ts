// 로컬 모드 화면 확인용 Hold 예시 (src/lib/holding.ts). 예시 옷 몇 벌을 아직 사지 않은 후보 옷처럼 보이게 한다.
// 번호는 예시 구매 상담 요청(src/data/demo-jobs.ts)과 겹치지 않는 값이다
import { candidateItem } from '@/lib/candidate';
import type { Item } from '@/lib/wardrobe';

const PICKS: [number, number][] = [[72, 901], [106, 902], [-1033, 903], [55, 904]];

export function demoHeld(items: Item[]): Item[] {
  return PICKS.map(([id]) => items.find(it => it.id === id))
    .map((it, i) => it && candidateItem({ name: it.name, seg: it.seg, subtype: String(it.attrs.subtype ?? ''), image: it.image ?? '', bounds: it.bounds, attrs: it.attrs }, PICKS[i][1], it.src ?? ''))
    .filter((x): x is Item => !!x);
}
