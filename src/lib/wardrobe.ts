// 옷장 공통 타입·상수·도우미. 화면·서버·스크립트가 같이 쓴다.

export type Seg =
  | 'outer' | 'dress' | 'top' | 'bottom'
  | 'heels' | 'casual' | 'bigbag' | 'minibag'
  | 'jewel' | 'eyewatch' | 'belthat' | 'scarfleg';

export type Attrs = Partial<Record<
  'subtype' | 'color' | 'point' | 'season' | 'tpo' | 'mood' | 'formality' | 'pattern' | 'material' | 'length' | 'fit' | 'sleeve' | 'neckline' | 'category_detail' | 'heel_height' | 'sheerness' | 'detail' | 'set_pieces' | 'waist_rise' | 'heel_shape' | 'toe_shape' | 'boot_height' | 'bag_size' | 'bag_strap' | 'belt_width' | 'wear_height' | 'metal_color' | 'motif' | 'drop_length' | 'pairing' | 'purchase_size' | 'notes'
  // 실측(cm)과 기준 옷 표시 (src/lib/measures.ts, 이슈 #152)
  | 'm_length' | 'm_chest' | 'm_shoulder' | 'm_sleeve' | 'm_waist' | 'm_thigh' | 'm_rise' | 'fit_ref',
  string
>>;

/** 이미지 안 실제 옷 영역 (0~1 비율) */
export type Bounds = { x: number; y: number; w: number; h: number; aspect: number };
/** 원피스 크기 보정용 허리·어깨 위치 (0~1 비율) */
export type Fit = { waistX: number; waistWidth: number; shoulderY: number; shoulderWidth: number };

export type Item = {
  id: number;
  seg: Seg;
  name: string;
  option: string;
  shop: string;
  bought_at: string | null;
  source: 'ably' | 'photo' | 'link' | 'shown'; // shown: 시연용에 공개한 옷 (들어온 길을 알리지 않는다)
  source_url: string | null;
  prepared: boolean;
  image: string | null;     // Storage 경로 (products/...)
  thumb_url: string | null; // 상품컷이 없을 때 쇼핑몰 썸네일
  original: string | null;
  bounds: Bounds | null;
  fit: Fit | null;
  attrs: Attrs;
  hidden: boolean;          // 목록에서 삭제 (복원 가능)
  src?: string;             // 화면에서 쓸 이미지 주소 (서버가 채움)
};

// [키, 한글 이름, 층, 영문 이름]
export const CATS: [Seg, string, number, string][] = [
  ['outer', '아우터', 2, 'Outerwear'], ['dress', '원피스 · 셋업', 2, 'Dresses & set-ups'],
  ['top', '상의', 2, 'Tops'], ['bottom', '하의', 2, 'Bottoms'],
  ['heels', '힐 · 플랫', 3, 'Heels & flats'], ['casual', '부츠 · 스니커즈', 3, 'Boots & sneakers'],
  // 가방은 중분류 하나(백)에 소분류를 여러 개 고른다(이슈 #298, 2026-12-15 주인). minibag은 예전 「미니 · 클러치」로, 운영 DB를 bigbag으로 옮긴 뒤 지운다
  ['bigbag', '백', 3, 'Bags'], ['minibag', '백', 3, 'Bags'],
  ['jewel', '주얼리', 5, 'Jewelry'], ['eyewatch', '안경 · 시계', 4, 'Eyewear & watches'],
  ['belthat', '모자 · 헤어 소품 · 벨트', 4, 'Hats, hair & belts'], ['scarfleg', '스카프 · 레그웨어', 4, 'Scarves & legwear'],
];
export const cat = (k: string) => CATS.find(c => c[0] === k);
export const floorOf = (it: Pick<Item, 'seg'>) => cat(it.seg)?.[2] ?? 0;

export const MOODS = ['로맨틱', '미니멀', '클래식', '캐주얼', '오피스', '시크', '페미닌', '러블리', '스트릿'];
/** 피하고 싶은 스타일 고르기 칸 (내 정보 · 고객 카드). 고객 카드에서는 직접 적은 말도 더할 수 있다 */
export const AVOID = ['크롭 기장', '미니 기장', '오버핏', '와이드 팬츠', '형광 컬러', '오프숄더'];
export const SEASONS = ['봄', '여름', '가을', '겨울'];
export const TPOS = ['데일리', '출근/오피스', '데이트', '하객/격식', '여행/휴양', '운동/홈웨어'];

const COLOR_WORDS = ['빈티지연청', '연청', '중청', '진청', '흑청', '다크퍼플', '아쿠아블루', '스카이블루', '라이트블루', '네이비', '블루', '오프화이트', '화이트', '블랙', '아이보리', '크림', '라이트베이지', '베이지', '오트밀', '카멜', '브라운', '모카', '카키', '올리브', '그린', '민트', '연그레이', '그레이', '차콜', '핫핑크', '인디핑크', '핑크', '레드', '버건디', '와인', '퍼플', '라벤더', '옐로우', '오렌지', '실버', '골드', '데님', 'BLACK', 'WHITE', 'IVORY', 'BEIGE', 'GRAY', 'GREY', 'NAVY', 'PINK', 'BROWN'];
const findColor = (v: string | null | undefined) => {
  const s = String(v || '').toUpperCase();
  return COLOR_WORDS.filter(c => s.includes(c.toUpperCase())).sort((a, b) => b.length - a.length)[0] || '';
};
/** 속성 색 → 구매 옵션 → 상품명 순으로 색을 찾는다 */
export const colorOf = (it: Item) => ('color' in it.attrs ? it.attrs.color || '' : findColor(it.option) || findColor(it.name));

export const inSeason = (a: Attrs, v: string) => !!a.season && (a.season.includes(v) || a.season.includes('사계절'));
/** 직접 등록한 옷 (사진·쇼핑몰 링크). 에이블리 구매내역에서 가져온 옷이 아니다 */
export const isAttached = (it: Item) => it.source !== 'ably';
/** 상품컷 대기열에서 자동 등록을 기다리는 옷 (원본만 products/inbox/에 있다) */
export const isPendingCut = (it: Pick<Item, 'prepared' | 'image'>) => !it.prepared && !!it.image?.startsWith('products/inbox/');

export type Role = 'outer' | 'dress' | 'top' | 'bottom' | 'shoes' | 'bag' | 'acc';
export const role = (it: Pick<Item, 'seg'>): Role => ({
  outer: 'outer', dress: 'dress', top: 'top', bottom: 'bottom', heels: 'shoes', casual: 'shoes',
  bigbag: 'bag', minibag: 'bag', jewel: 'acc', eyewatch: 'acc', belthat: 'acc', scarfleg: 'acc',
} as const)[it.seg];

/** 새로 고를 수 있는 대분류 키. 예전 키(minibag)는 저장된 옷을 읽을 때만 쓴다 */
export const SEG_KEYS: Seg[] = CATS.map(c => c[0]).filter(seg => seg !== 'minibag');

export const ITEM_FLOORS = [[2, '의류'], [3, '슈즈 · 백'], [4, '패션 소품'], [5, '주얼리']] as const;

/**
 * 4 · 5층의 중분류와 소분류 (2026-12-16 주인). DB의 대분류(seg)는 그대로 두고, 저장된 소분류로 중분류를 정한다.
 * base: 중분류만 정하고 소분류는 아직 고르지 않은 옷의 저장 값. 예전 값(「모자」 · 「헤어 소품」 · 「벨트」)이 그대로 이 중분류로 읽힌다.
 * 진열 벽의 4 · 5층 면도 이 중분류다. key는 면 키로도 쓰므로 바꾸지 않는다.
 */
export type AccGroup = { key: string; label: string; segs: Seg[]; subs: readonly string[]; base: string };
export const ACC_GROUPS: AccGroup[] = [
  { key: 'hat', label: '모자', segs: ['belthat'], subs: ['볼캡', '버킷햇', '베레모', '비니', '페도라'], base: '모자' },
  { key: 'hair', label: '헤어 소품', segs: ['belthat'], subs: ['머리띠', '헤어핀', '집게핀', '리본', '스크런치'], base: '헤어 소품' },
  { key: 'belt', label: '벨트', segs: ['belthat'], subs: ['가죽 벨트', '체인 벨트'], base: '벨트' },
  { key: 'eyewatch', label: '안경 · 시계', segs: ['eyewatch'], subs: ['안경', '선글라스', '시계'], base: '안경 · 시계' },
  { key: 'scarf', label: '스카프 · 머플러', segs: ['scarfleg'], subs: ['스카프', '머플러', '숄'], base: '스카프 · 머플러' },
  { key: 'legwear', label: '레그웨어', segs: ['scarfleg'], subs: ['양말', '스타킹', '레그워머'], base: '레그웨어' },
  { key: 'acc-etc', label: '기타 소품', segs: ['belthat', 'scarfleg', 'eyewatch'], subs: [], base: '기타' },
  { key: 'neck', label: '목걸이', segs: ['jewel'], subs: ['목걸이', '초커'], base: '목걸이' },
  { key: 'ear', label: '귀걸이', segs: ['jewel'], subs: ['귀걸이', '귀찌', '이어커프'], base: '귀걸이' },
  { key: 'bracelet', label: '팔찌', segs: ['jewel'], subs: ['팔찌'], base: '팔찌' },
  { key: 'ring', label: '반지', segs: ['jewel'], subs: ['반지'], base: '반지' },
  { key: 'jewel-etc', label: '기타 주얼리', segs: ['jewel'], subs: [], base: '기타' },
];
/** 중분류에서 고를 수 있는 저장 값 (중분류만 정한 값 + 소분류) */
export const accGroupValues = (g: AccGroup) => [...new Set([g.base, ...g.subs])];
function accValues(seg: Seg) {
  return [...new Set(ACC_GROUPS.filter(g => g.segs.includes(seg)).flatMap(accGroupValues))];
}
/** 저장된 소분류가 속한 4 · 5층 중분류. seg 없이 부르면 소분류 이름만으로 찾는다(「기타」는 찾지 않는다) */
export function accGroupOf(subtype: string, seg?: Seg): AccGroup | undefined {
  if (!subtype) return undefined;
  return ACC_GROUPS.find(g => (seg ? g.segs.includes(seg) : g.base !== '기타') && accGroupValues(g).includes(subtype));
}
/** 중분류만 정하고 소분류는 아직인 값인지 (「모자」 · 「레그웨어」 등) */
export const isGroupOnly = (subtype: string, seg?: Seg) => {
  const g = accGroupOf(subtype, seg);
  return !!g && g.base === subtype && !g.subs.includes(subtype);
};

/** 가방의 소분류 (메는 방식 · 생김새). 크기(미니 등)는 「가방 크기」 속성이 맡는다 */
const BAG_KINDS = ['숄더백', '토트백', '크로스백', '백팩', '클러치', '파우치', '기타'] as const;

export const SUBTYPES: Record<Seg, readonly string[]> = {
  outer: ['점퍼', '코트', '재킷', '패딩', '가디건', '베스트', '기타'],
  dress: ['원피스', '셋업', '점프슈트', '기타'],
  top: ['티셔츠', '셔츠', '블라우스', '니트', '맨투맨', '후드', '민소매', '기타'],
  bottom: ['팬츠', '데님', '스커트', '쇼츠', '기타'],
  heels: ['힐', '플랫', '로퍼', '기타'],
  casual: ['부츠', '스니커즈', '샌들', '슬리퍼', '기타'],
  bigbag: BAG_KINDS,
  minibag: BAG_KINDS,
  eyewatch: accValues('eyewatch'),
  belthat: accValues('belthat'),
  scarfleg: accValues('scarfleg'),
  jewel: accValues('jewel'),
};

/** 4 · 5층(패션 소품 · 주얼리)의 대분류. 중분류는 소분류로 정한다(`ACC_GROUPS`) */
export const ACC_SEGS: Seg[] = ['belthat', 'eyewatch', 'scarfleg', 'jewel'];

/** 가방인지. 가방은 소분류를 여러 개 고른다: 손잡이로 들고 긴 끈으로도 메는 가방은 「토트백, 크로스백」 */
export const isBagSeg = (seg: string) => seg === 'bigbag' || seg === 'minibag';

export function validSubtype(seg: Seg, value: string) {
  if (isBagSeg(seg)) return SUBTYPES[seg].filter(v => value.split(/,\s*/).map(s => s.trim()).includes(v)).join(', ');
  return SUBTYPES[seg].includes(value) ? value : '';
}

/** 긴 끈으로 메는 가방인지(크로스백). 「끈」 속성은 크로스백에만 둔다. 숄더백의 끈은 가방 디자인의 일부라 따로 고르지 않는다(2026-12-16 주인) */
export const hasLongStrap = (subtype: string) => /크로스백/.test(subtype);

/** 저장된 소분류를 하나씩 (가방은 여러 개일 수 있다) */
export const subtypesOf = (it: Pick<Item, 'seg' | 'attrs'>) => (it.attrs.subtype ?? '').split(/,\s*/).map(s => s.trim()).filter(Boolean);

export function categoryGroup(seg: Seg) {
  if (seg === 'heels' || seg === 'casual') return { key: 'shoes', label: '슈즈' };
  if (seg === 'bigbag' || seg === 'minibag') return { key: 'bags', label: '백' };
  return { key: seg, label: cat(seg)![1] };
}

/** 옷의 중분류. 4 · 5층은 소분류로 정하고, 소분류가 비어 있으면 대분류 이름을 쓴다 */
export function itemGroup(it: Pick<Item, 'seg' | 'attrs'>) {
  const g = ACC_SEGS.includes(it.seg) ? accGroupOf(it.attrs.subtype ?? '', it.seg) : undefined;
  return g ? { key: g.key, label: g.label } : categoryGroup(it.seg);
}
/** 화면에 보일 소분류. 중분류만 정한 값은 비운다(「미분류」로 보인다) */
export function subtypeLabel(it: Pick<Item, 'seg' | 'attrs'>) {
  const sub = it.attrs.subtype ?? '';
  return isGroupOnly(sub, it.seg) ? '' : sub;
}

/** 층의 중분류 목록. 2 · 3층은 대분류를 묶은 것(categoryGroup), 4 · 5층은 `ACC_GROUPS`. order는 층 안의 순서다 */
export type FloorGroup = { key: string; label: string; floor: number; segs: Seg[]; values: string[]; acc?: AccGroup };
export const FLOOR_GROUPS: FloorGroup[] = [
  ...[...new Map(CATS.filter(([seg]) => SEG_KEYS.includes(seg) && !ACC_SEGS.includes(seg)).map(([seg, , floor]) => [categoryGroup(seg).key, { ...categoryGroup(seg), floor }])).values()]
    .map(g => {
      const segs = CATS.filter(([seg]) => SEG_KEYS.includes(seg) && categoryGroup(seg).key === g.key).map(([seg]) => seg);
      return { ...g, segs, values: [...new Set(segs.flatMap(seg => SUBTYPES[seg]))] };
    }),
  ...ACC_GROUPS.map(g => ({ key: g.key, label: g.label, floor: cat(g.segs[0])![2], segs: g.segs, values: accGroupValues(g), acc: g })),
];
export const groupsOfFloor = (floor: number) => FLOOR_GROUPS.filter(g => g.floor === floor);

/** 저장된 소분류. 상품명으로 짐작하지 않는다(비어 있으면 미분류) */
export function itemSubtype(it: Item) {
  return it.attrs.subtype ?? '';
}
