// 로컬 모드 화면 확인용 찜한 옷 예시 (src/lib/holding.ts). 예시 옷 몇 벌을 아직 사지 않은 후보 옷처럼 보이게 한다.
// 번호는 예시 구매 상담 요청(src/data/demo-jobs.ts)과 겹치지 않는 값이다.
// 진행 · 판정 · 메모(이슈 #160)와 맞지 않았던 옷의 기록도 한두 건씩 둔다
import { candidateItem, type HeldItem, type HoldInfo } from '@/lib/candidate';
import type { MisfitView } from '@/lib/misfit-options';
import type { Item } from '@/lib/wardrobe';

const PICKS: [number, number, HoldInfo][] = [
  [72, 901, { stage: 'thinking', notes: '', refs: [], source_url: '' }],
  [106, 902, { stage: 'asking', notes: '판매자 실측 총장 53cm · 가슴단면 45cm', refs: ['https://blog.example.com/post/1'], source_url: 'https://shop.example.com/item/902',
    verdict: { job: 911, verdict: 'think', headline: '기장을 한 번 더 봐요' } }],
  [-1033, 903, { stage: 'ordered', notes: '', refs: [], source_url: '' }],
  [55, 904, { stage: 'thinking', notes: '', refs: [], source_url: '', judging: 912 }],
];

export function demoHeld(items: Item[]): HeldItem[] {
  return PICKS.map(([id, job, hold]) => {
    const it = items.find(x => x.id === id);
    return it && { ...candidateItem({ name: it.name, seg: it.seg, subtype: String(it.attrs.subtype ?? ''), image: it.image ?? '', bounds: it.bounds, attrs: it.attrs }, job, it.src ?? ''), hold };
  }).filter((x): x is HeldItem => !!x);
}

/** 안 입는 옷 기록 예시: 받아 보니 맞지 않아 반품한 것 · 가지고 있는 것(수거함), 입다가 수거함에 넣은 것, 폐기한 것 */
export function demoMisfits(items: Item[]): MisfitView[] {
  // 사유가 그 옷에 맞도록 번호가 아니라 종류로 고른다. 진열의 뒤쪽 옷부터 겹치지 않게 쓴다
  const rest = items.filter(x => x.prepared).reverse(), used = new Set<number>();
  const pick = (seg: string, has?: RegExp) => {
    const it = rest.find(x => x.seg === seg && !used.has(x.id) && (!has || has.test(`${x.name} ${x.attrs.material ?? ''}`)));
    if (it) used.add(it.id);
    return it;
  };
  const a = pick('outer'), b = pick('top'), c = pick('bottom'), d = pick('top', /니트|울/);
  const list: (MisfitView | undefined)[] = [
    a && { id: 'demo-a', name: a.name, seg: a.seg, subtype: String(a.attrs.subtype ?? ''), image: a.image ?? null, src: a.src, reasons: ['기장', '소재'] as MisfitView['reasons'],
      note: '원단이 사진보다 얇고 소매가 손등까지 내려와요', returned: true, at: '2026-11-27T10:00:00.000Z' },
    b && { id: 'demo-b', name: b.name, seg: b.seg, subtype: String(b.attrs.subtype ?? ''), image: b.image ?? null, src: b.src, reasons: ['품'] as MisfitView['reasons'],
      note: '', returned: false, at: '2026-11-20T10:00:00.000Z', clothes_id: b.id, bin: ['사이즈'] },
    c && { id: 'demo-c', name: c.name, seg: c.seg, subtype: String(c.attrs.subtype ?? ''), image: c.image ?? null, src: c.src, reasons: [],
      note: '살이 빠지면 다시 입을 수 있어요', returned: false, at: '2026-12-02T10:00:00.000Z', clothes_id: c.id, from: 'closet', bin: ['사이즈', '취향 변화'] },
    d && { id: 'demo-d', name: d.name, seg: d.seg, subtype: String(d.attrs.subtype ?? ''), image: d.image ?? null, src: d.src, reasons: [],
      note: '보풀이 심해요', returned: false, at: '2026-10-11T10:00:00.000Z', clothes_id: d.id, from: 'closet', bin: ['손상'], discarded_at: '2026-12-08T10:00:00.000Z' },
  ];
  return list.filter((x): x is MisfitView => !!x);
}
