// 체형 · 실측 (이슈 #152). 화면 · 서버 · PC 작업자 문맥이 같이 쓰므로 서버 전용 코드를 두지 않는다.
// 신체 치수는 내 정보(profile.data)의 body_* 키, 옷의 실측은 옷 속성(clothes.attrs)의 m_* 키에 cm 숫자 글자로 둔다.
// 이미 가진 옷에 실측을 일괄로 넣지는 않는다. 잘 맞는 옷을 「기준 옷」(attrs.fit_ref = '1')으로 표시하고 그 옷에 실측을 적으면,
// 구매 상담이 같은 종류 후보의 실측과 견준다.
import type { Item } from './wardrobe';

/** 신체 치수. 둘레 · 너비 · 길이 모두 cm. 허리(waist, inch)는 예전 칸이라 그대로 두고 둘레 cm를 따로 받는다 */
export const BODY_FIELDS = {
  top: [['body_bust', '가슴둘레'], ['body_shoulder', '어깨너비'], ['body_arm', '팔 길이']],
  bottom: [['body_waist', '허리둘레'], ['body_hip', '엉덩이 둘레'], ['body_thigh', '허벅지 둘레'], ['body_inseam', '다리 안쪽 길이']],
} as const;
export const BODY_KEYS = [...BODY_FIELDS.top, ...BODY_FIELDS.bottom].map(([k]) => k);

/** 옷의 실측 칸: 상의 · 아우터 · 원피스는 위 넷, 하의는 아래 넷. 단면은 평평하게 놓고 잰 한쪽 너비 */
const TOP_MEASURES = [['m_length', '총장'], ['m_chest', '가슴 단면'], ['m_shoulder', '어깨'], ['m_sleeve', '소매']] as const;
const BOTTOM_MEASURES = [['m_waist', '허리 단면'], ['m_thigh', '허벅지 단면'], ['m_rise', '밑위'], ['m_length', '총장']] as const;
export const MEASURE_KEYS = ['m_length', 'm_chest', 'm_shoulder', 'm_sleeve', 'm_waist', 'm_thigh', 'm_rise'] as const;
export const FIT_REF_KEY = 'fit_ref';

/** 이 옷에 적을 수 있는 실측 칸 ([키, 이름]). 옷이 아닌 것(신발 · 가방 · 소품)은 없다 */
export function measureFields(it: { seg: string }): readonly (readonly [string, string])[] {
  if (it.seg === 'bottom') return BOTTOM_MEASURES;
  return ['top', 'outer', 'dress'].includes(it.seg) ? TOP_MEASURES : [];
}

/** cm 숫자 글자로 맞춘다 (1~300, 소수 한 자리). 맞지 않으면 빈 글자 */
export function cleanCm(v: unknown): string {
  const n = Number(String(v ?? '').replace(/cm$/i, '').trim());
  return Number.isFinite(n) && n >= 1 && n <= 300 ? String(Math.round(n * 10) / 10) : '';
}

export const isFitRef = (it: Pick<Item, 'attrs'>) => it.attrs?.[FIT_REF_KEY] === '1';

/** 옷의 실측만 모은다 ({ 총장: 53, … }). 작업자 요약 · 상세 보기에서 쓴다 */
export function measuresOf(it: Pick<Item, 'seg' | 'attrs'>): Record<string, number> {
  return Object.fromEntries(measureFields(it).map(([k, l]) => [l, Number(cleanCm(it.attrs?.[k as keyof Item['attrs']]))]).filter(([, v]) => v));
}
