import { accGroupOf, categoryGroup, hasLongStrap, itemSubtype, type Attrs, type Item } from './wardrobe';

export const STYLING_LABELS = {
  "length": "기장",
  "fit": "핏 · 실루엣",
  "detail": "디테일",
  "neckline": "넥라인",
  "sleeve": "소매",
  "set_pieces": "셋업 구성",
  "waist_rise": "허리 높이",
  "heel_height": "굽높이",
  "heel_shape": "굽 형태",
  "toe_shape": "앞코 형태",
  "boot_height": "부츠 높이",
  "bag_size": "가방 크기",
  "bag_strap": "끈",
  "belt_width": "벨트 폭",
  "wear_height": "착용 높이",
  "sheerness": "비침",
  "metal_color": "금속 색상",
  "motif": "모티프",
  "drop_length": "드롭 길이",
  "pairing": "구성"
} as const;
type Field = keyof typeof STYLING_LABELS;

export function stylingFields(item: Item): [Field, string][] {
  const group = categoryGroup(item.seg).key;
  const subtype = itemSubtype(item);
  const keys: Field[] = [];
  if (group === 'outer') keys.push('length', 'fit', 'detail');
  if (group === 'dress' || group === 'top') keys.push('length', 'fit', 'neckline', 'sleeve', 'sheerness', 'detail');
  if (subtype === '셋업') keys.push('set_pieces');
  if (group === 'bottom') keys.push('length', 'waist_rise', 'fit', 'detail');
  if (group === 'shoes') {
    keys.push('heel_height', 'toe_shape', 'heel_shape');
    if (subtype === '부츠') keys.push('boot_height');
  }
  if (group === 'bags') keys.push('bag_size', ...(hasLongStrap(subtype) ? ['bag_strap' as const] : []), 'detail');
  const acc = accGroupOf(subtype, item.seg)?.key;
  if (acc === 'belt') keys.push('belt_width');
  if (subtype === '양말' || subtype === '레그워머') keys.push('wear_height');
  if (subtype === '스타킹') keys.push('sheerness');
  if (group === 'jewel') keys.push('metal_color', 'motif');
  if (acc === 'ear') keys.push('drop_length', 'pairing');
  return keys.map(key => [key, STYLING_LABELS[key]]);
}

export function stylingAttrs(item: Item): Attrs {
  const attrs = { ...item.attrs };
  const detail = attrs.category_detail || '';
  const group = categoryGroup(item.seg).key;
  if (group === 'shoes') {
    attrs.heel_height ??= detail.match(/(?:^|·)\s*굽\s*(\d+(?:\.\d+)?\s*cm)\b/i)?.[1];
    attrs.heel_shape ??= detail.match(/(?:^|·)\s*굽\s*(플랫폼|통굽|웨지|블록힐|스틸레토)/)?.[1];
    attrs.purchase_size ??= (item.option + ' · ' + detail).match(/\b\d{3}\s*mm\b/i)?.[0];
  }
  if (group === 'bottom') {
    attrs.waist_rise ??= detail.match(/(?:^|·)\s*허리\s*(하이|미드|로우)(?:\s*라이즈)?/)?.[1];
  }
  if (group === 'jewel') {
    attrs.metal_color ??= detail.match(/(?:^|·)\s*금속\s*(로즈골드|실버|골드)/)?.[1];
    attrs.pairing ??= item.option.match(/한쪽|한 쌍/)?.[0];
  }
  return attrs;
}


/** 분류와 상관없이 늘 두는 속성 칸 (정보 수정 창의 색·소재·스타일 열, 구매 사이즈) */
const COMMON_LABELS: [string, string][] = [
  ['color', '색상'], ['point', '포인트'], ['material', '소재'], ['pattern', '무늬'],
  ['season', '계절'], ['tpo', '용도'], ['mood', '분위기'], ['purchase_size', '구매 사이즈'],
];

/** 분류에 맞는 속성 칸 이름표. 프레싱 룸 확인 화면에서 값 목록을 보일 때 쓴다 */
export function attrLabels(seg: string, subtype = ''): [string, string][] {
  // 분류를 고르지 않았으면(seg 없음) 분류마다 다른 칸은 없다
  return [...COMMON_LABELS, ...(seg ? stylingFields({ seg, attrs: { subtype } } as Item) : [])];
}
