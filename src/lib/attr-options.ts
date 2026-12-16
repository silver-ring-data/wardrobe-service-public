// 옷 속성 선택지. 정보 수정 화면·필터·AI 분석이 같이 쓴다. 여기 없는 세부 내용은 비고(notes)에 적는다.
// 속성은 코디에 쓰는 것만 둔다 (옷 정보 분석이 목적이 아니다). 기준은 AGENTS.md 「옷 속성 기준」.
import { MOODS, SEASONS, TPOS, categoryGroup, itemSubtype, type Item } from './wardrobe';

/** 옷에 자주 쓰는 색만. 팔레트 순서대로 보여 준다 */
export const COLORS = [
  '블랙', '차콜', '그레이', '화이트', '아이보리', '베이지', '브라운', '카키',
  '네이비', '블루', '스카이블루', '연청', '중청', '진청', '흑청',
  '핑크', '레드', '버건디', '라벤더', '퍼플', '옐로', '민트', '그린', '실버', '골드', '로즈골드', '멀티',
] as const;

/** 데님 색: 팔레트에서는 블루 계열과 떼어 끝에 따로 둔다 (정렬 순서는 COLORS 그대로) */
export const DENIM: readonly string[] = ['연청', '중청', '진청', '흑청'];
/** 데님 견본: 능직(사선) 결 위에 물 빠진 듯한 밝은 가운데 */
const denim = (light: string, dark: string, line: string) => `repeating-linear-gradient(135deg,${line} 0 1px,transparent 1px 3px),radial-gradient(circle at 38% 32%,${light},${dark} 75%)`;

/** 팔레트 견본 색 (CSS background 값) */
export const COLOR_SWATCH: Record<(typeof COLORS)[number], string> = {
  블랙: '#1d1c1b', 차콜: '#4a494b', 그레이: '#9c9b98', 화이트: '#fbfaf7', 아이보리: '#f1e9d6', 베이지: '#d8c3a2', 브라운: '#7b5337', 카키: '#77714b',
  네이비: '#1f2b45', 블루: '#2f5eae', 스카이블루: '#a5c8e8', 연청: denim('#d3deea', '#8fa9c6', '#ffffff40'), 중청: denim('#8ba6c6', '#4d6d97', '#ffffff30'),
  진청: denim('#4b6390', '#1f3257', '#ffffff24'), 흑청: denim('#5a606b', '#23262d', '#ffffff1f'),
  핑크: '#eaa8b9', 레드: '#bf2a2f', 버건디: '#6b1b2b', 라벤더: '#c4b3df', 퍼플: '#8c6db2', 옐로: '#e8cd4c', 민트: '#a9dcc9', 그린: '#5d8a5b',
  실버: 'linear-gradient(135deg,#eceef0,#a9adb2 55%,#e3e5e8)', 골드: 'linear-gradient(135deg,#f0dc9a,#b98f35 55%,#e9d08a)',
  로즈골드: 'linear-gradient(135deg,#f3d3c4,#c08a76 55%,#ecc7b6)',
  멀티: 'conic-gradient(#bf2a2f,#e8cd4c,#5d8a5b,#2f5eae,#8c6db2,#bf2a2f)',
};

// 디테일: 옷은 디자인 요소, 가방은 몸통 생김새·장식
const CLOTHING_DETAILS = ['랩', '셔링', '벨트', '플리츠', '티어드', '러플', '리본', '레이스', '셔츠 카라', '퍼프 소매'] as const;
const BAG_DETAILS = ['박스', '플랩', '버킷', '호보', '퀼팅', '체인', '태슬'] as const;

/** single: 하나만 고름 · multi: 여러 개 고름 (쉼표로 저장, 계절은 '·') */
export type AttrOption = { label: string; values: readonly string[]; multi?: boolean };

export const ATTR_OPTIONS = {
  color: { label: '색상', values: COLORS },
  point: { label: '포인트 색', values: COLORS },
  season: { label: '계절', values: SEASONS, multi: true },
  tpo: { label: '용도', values: TPOS, multi: true },
  mood: { label: '분위기', values: MOODS, multi: true },
  material: { label: '소재', values: ['코튼', '린넨', '울', '울 혼방', '캐시미어', '니트', '골지 니트', '저지', '레이온/모달', '폴리', '나일론', '쉬폰', '오간자', '새틴', '벨벳', '레이스', '거즈', '데님', '코듀로이', '트위드', '부클', '기모', '매쉬', '가죽', '합성피혁', '스웨이드', '페이턴트', '무스탕', '퍼', '메탈', '진주', '큐빅'] },
  pattern: { label: '무늬', values: ['무지', '체크', '헤링본', '스트라이프', '플라워', '도트', '레터링', '프린트', '자수', '니트 패턴', '오픈워크'] },
  length: { label: '기장', values: ['크롭', '숏', '미니', '5부', '7부', '기본', '미디', '롱', '맥시'] },
  fit: { label: '핏 · 실루엣', values: ['슬림', '레귤러', '루즈', '오버핏', '와이드', '스트레이트', '부츠컷', '플레어', 'A라인', 'H라인', '머메이드'] },
  detail: { label: '디테일', values: [...CLOTHING_DETAILS, ...BAG_DETAILS], multi: true },
  sleeve: { label: '소매', values: ['민소매', '반팔', '7부', '긴팔'] },
  neckline: { label: '넥라인', values: ['라운드', '유넥', '브이넥', '스퀘어넥', '하트넥', '반목', '하이넥', '터틀넥', '오프숄더', '홀터'] },
  waist_rise: { label: '허리 높이', values: ['하이', '미드', '로우'] },
  heel_shape: { label: '굽 형태', values: ['플랫', '블록힐', '키튼힐', '스틸레토', '웨지', '플랫폼', '가보시'] },
  toe_shape: { label: '앞코 형태', values: ['라운드', '스퀘어', '포인티드', '오픈토'] },
  boot_height: { label: '부츠 높이', values: ['앵클', '미들', '롱', '니하이', '사이하이'] },
  bag_size: { label: '가방 크기', values: ['미니', '스몰', '미디엄', '라지'] },
  // 긴 끈의 생김새: 기본 끈 · 탈착형은 상품컷에서 몸체 뒤로 숨기고, 체인 · 장식 끈은 디자인이라 보이게 둔다 (image-rules.ts)
  bag_strap: { label: '끈', values: ['기본 끈', '체인', '장식 끈', '탈착형'] },
  belt_width: { label: '벨트 폭', values: ['얇음', '보통', '넓음'] },
  wear_height: { label: '착용 높이', values: ['발목', '종아리', '무릎', '허벅지'] },
  sheerness: { label: '비침', values: ['없음', '약간', '비침'] },
  metal_color: { label: '금속 색상', values: ['실버', '골드', '로즈골드', '건메탈', '혼합'] },
  motif: { label: '모티프', values: ['하트', '별', '리본', '플라워', '나비', '진주', '동물', '날개', '기하학'], multi: true },
  drop_length: { label: '드롭 길이', values: ['스터드', '숏 드롭', '미디 드롭', '롱 드롭'] },
  pairing: { label: '구성', values: ['한쪽', '한 쌍'] },
} as const satisfies Record<string, AttrOption>;

export type OptionKey = keyof typeof ATTR_OPTIONS;

// 종류마다 말이 되는 기장·핏만 보여 준다 (상의에 부츠컷 같은 값이 나오지 않게)
const SHAPE_BY_KIND: Record<string, { length?: string[]; fit?: string[] }> = {
  top: { length: ['크롭', '기본', '롱'], fit: ['슬림', '레귤러', '루즈', '오버핏'] },
  outer: { length: ['크롭', '기본', '미디', '롱'], fit: ['슬림', '레귤러', '오버핏'] },
  dress: { length: ['미니', '미디', '롱', '맥시'], fit: ['슬림', '레귤러', '루즈', 'A라인', 'H라인', '플레어', '머메이드'] },
  skirt: { length: ['미니', '미디', '롱', '맥시'], fit: ['A라인', 'H라인', '플레어', '머메이드'] },
  shorts: { length: ['숏'], fit: ['슬림', '와이드', 'A라인'] },
  pants: { length: ['숏', '5부', '7부', '기본', '롱'], fit: ['슬림', '스트레이트', '와이드', '부츠컷'] },
};
/** 종류(top · skirt 등)의 기장 · 핏 선택지. 구매 상담에서 찾는 옷의 모양을 물을 때도 쓴다 */
export const shapeOf = (kind: string) => SHAPE_BY_KIND[kind];
export function kindOf(it: Pick<Item, 'seg' | 'name' | 'attrs'>) {
  const group = categoryGroup(it.seg).key, sub = itemSubtype(it as Item);
  if (group === 'bottom') return sub === '스커트' ? 'skirt' : sub === '쇼츠' ? 'shorts' : 'pants';
  return group;
}

/** 이 옷에서 고를 수 있는 값 */
export function optionValues(key: OptionKey, it?: Pick<Item, 'seg' | 'name' | 'attrs'>): readonly string[] {
  if (it && key === 'detail') return categoryGroup(it.seg).key === 'bags' ? BAG_DETAILS : CLOTHING_DETAILS;
  if (it && (key === 'length' || key === 'fit')) {
    const own = SHAPE_BY_KIND[kindOf(it)]?.[key];
    if (own) return own;
  }
  return ATTR_OPTIONS[key].values;
}

/** 저장 형식: 계절은 '봄·가을', 4계절이면 '사계절'. 나머지 여러 값은 ', ' */
export function joinValues(key: OptionKey, values: string[]) {
  if (key === 'season') return values.length === 4 ? '사계절' : values.join('·');
  return values.join(', ');
}
export function splitValues(key: OptionKey, value: string | undefined) {
  if (!value) return [];
  if (key === 'season' && value.includes('사계절')) return [...SEASONS];
  const opts = ATTR_OPTIONS[key].values as readonly string[];
  return opts.filter(v => value.split(key === 'season' ? '·' : /,\s*/).map(s => s.trim()).includes(v));
}

/** 여러 개를 고르는 속성인지 */
export const isMulti = (key: OptionKey) => (ATTR_OPTIONS[key] as AttrOption).multi === true;
