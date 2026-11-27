// 로컬 모드 화면 확인용 Hold 예시 (src/lib/holding.ts). 예시 옷 몇 벌을 아직 사지 않은 후보 옷처럼 보이게 한다.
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

/** 맞지 않았던 옷 예시 두 건 (반품한 것 · 가지고 있는 것) */
export function demoMisfits(items: Item[]): MisfitView[] {
  const pick = (id: number) => items.find(x => x.id === id);
  const a = pick(8), b = pick(13);
  const list: (MisfitView | undefined)[] = [
    a && { id: 'demo-a', name: a.name, seg: a.seg, subtype: String(a.attrs.subtype ?? ''), image: a.image ?? null, src: a.src, reasons: ['기장', '소재'] as MisfitView['reasons'],
      note: '퍼가 사진보다 빈약하고 밑단이 골반 아래로 내려와요', returned: true, at: '2026-11-27T10:00:00.000Z' },
    b && { id: 'demo-b', name: b.name, seg: b.seg, subtype: String(b.attrs.subtype ?? ''), image: b.image ?? null, src: b.src, reasons: ['품'] as MisfitView['reasons'],
      note: '', returned: false, at: '2026-11-20T10:00:00.000Z', clothes_id: b.id },
  ];
  return list.filter((x): x is MisfitView => !!x);
}
