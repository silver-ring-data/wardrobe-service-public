// 착용컷에서 아우터의 총장 · 소매가 상품컷과 달라지지 않게, 끝나는 자리를 몸의 위치로 풀어 쓴다 (이슈 #448).
// PC 작업자가 만들 때와 검수할 때 같은 문구를 쓴다. 서버 전용 코드를 두지 않는다.
import { cleanCm } from './measures';

export type OuterSize = { name: string; role: string; length?: string; sleeve?: string; m_length?: string; m_sleeve?: string };

/** 총장 실측이 없을 때 기장 값(attr-options의 아우터 기장)마다 밑단이 닿는 자리 */
const HEM: Record<string, string> = {
  '크롭': '허리선 근처에서 끝나고 엉덩이를 덮지 않는다', '숏': '골반 근처에서 끝난다', '기본': '골반과 허벅지 중간 사이에서 끝난다',
  '미디': '무릎과 종아리 중간 사이에서 끝난다', '롱': '종아리 중간과 발목 사이에서 끝난다', '맥시': '발목 근처에서 끝난다',
};
const SLEEVE: Record<string, string> = {
  '민소매': '소매가 없고 어깨에서 끝난다', '반팔': '위팔 중간에서 팔꿈치 사이에서 끝난다', '7부': '팔꿈치와 손목 사이에서 끝나고 손목이 드러난다', '긴팔': '손목 근처까지 온다',
};
/** 몸의 자리: 바닥에서 잰 높이 ÷ 키 */
const SPOTS: [number, string][] = [[.6, '허리선'], [.53, '골반'], [.47, '엉덩이 바로 아래'], [.38, '허벅지 중간'], [.28, '무릎'], [.17, '종아리 중간'], [.05, '발목']];
/** 옆목점(총장을 재기 시작하는 곳)의 높이 ÷ 키 */
const NECK = .84;
const STANDARD_HEIGHT = 165;

/** 총장(cm)과 키(cm)로 밑단이 닿는 자리 */
export function hemSpot(length: number, height = STANDARD_HEIGHT): string {
  const at = NECK - length / height;
  return SPOTS.reduce((a, b) => (Math.abs(b[0] - at) < Math.abs(a[0] - at) ? b : a))[1];
}

/** 아우터마다 한 줄. height는 모델의 키(cm)이고 모르면 표준 체형으로 본다 */
export function outerLines(items: OuterSize[], height?: unknown): string[] {
  const h = Number(cleanCm(height)) || STANDARD_HEIGHT;
  return items.filter(it => it.role === 'outer').map(it => {
    const long = Number(cleanCm(it.m_length)), arm = Number(cleanCm(it.m_sleeve));
    const hem = long ? `총장 ${long}cm라 키 ${h}cm인 모델에게 밑단이 ${hemSpot(long, h)} 근처에서 끝난다` : it.length && HEM[it.length] ? `기장 ${it.length}: 밑단이 ${HEM[it.length]}` : '';
    const sleeve = it.sleeve && SLEEVE[it.sleeve] ? `소매 ${it.sleeve}${arm ? `(실측 ${arm}cm)` : ''}: ${SLEEVE[it.sleeve]}` : arm ? `소매 실측 ${arm}cm` : '';
    return `- 「${it.name}」: ${[hem, sleeve, `팔을 내렸을 때 소매 끝과 밑단의 높이 차이가 상품컷과 같다`].filter(Boolean).join('. ')}.`;
  });
}
