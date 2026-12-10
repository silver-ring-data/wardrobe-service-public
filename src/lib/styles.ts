// 스타일 분류 v1 (이슈 #148). 국내 쇼핑몰(무신사 스냅 · 지그재그 · 에이블리)과 K-Fashion(AI Hub)에서
// 두 곳 이상 쓰는 스타일을 모았다. 스타일 목록 · 묶음 · 그래프 자리는 이 파일에만 두고 화면 · 작업자 · 규칙이 여기서 읽는다.
// 옷의 스타일 기울기는 저장하지 않고 옷 속성에서 그때그때 계산한다. 저장하는 곳(코디의 스타일)은 키만 둔다.
// 화면과 서버가 같이 쓰므로 서버 전용 코드를 두지 않는다.
import type { Item } from './wardrobe';

export type StyleKey =
  | 'minimal' | 'chic'
  | 'feminine' | 'romantic' | 'lovely' | 'sexy'
  | 'classic' | 'preppy'
  | 'casual' | 'street' | 'sporty'
  | 'resort'
  | 'retro' | 'ethnic' | 'unique';

/** 기본 스타일 묶음: 레이더 축 */
export const STYLE_GROUPS = [
  { key: 'modern', label: '모던', styles: ['minimal', 'chic'] },
  { key: 'feminine', label: '페미닌', styles: ['feminine', 'romantic', 'lovely', 'sexy'] },
  { key: 'classic', label: '클래식', styles: ['classic', 'preppy'] },
  { key: 'casual', label: '캐주얼', styles: ['casual', 'street', 'sporty'] },
  { key: 'natural', label: '내추럴', styles: ['resort'] },
] as const satisfies readonly { key: string; label: string; styles: readonly StyleKey[] }[];
export type StyleGroupKey = (typeof STYLE_GROUPS)[number]['key'];

/** 포인트 스타일: 느낌이 강한 독립 스타일이지만 흔하지 않아 레이더 대신 옆 막대에 둔다 */
export const POINT_STYLES = ['retro', 'ethnic', 'unique'] as const satisfies readonly StyleKey[];

/**
 * 속성 단서. attr의 값이 values 중 하나면(여러 값은 쉼표 · 가운뎃점으로 나눔), 이름에 name이 보이면 w점을 더한다.
 * 한 스타일 안에서 같은 단서는 한 번만 센다
 */
type Cue = { attr?: string; values?: readonly string[]; name?: RegExp; seg?: readonly string[]; w: number };
type StyleDef = { label: string; desc: string; cues: Cue[] };

const DARK = ['블랙', '차콜', '그레이', '네이비'];
const NEUTRAL = ['블랙', '차콜', '그레이', '화이트', '아이보리', '베이지'];
const PASTEL = ['핑크', '라벤더', '스카이블루', '민트'];

export const STYLES: Record<StyleKey, StyleDef> = {
  minimal: { label: '미니멀', desc: '장식을 덜어 낸 무채색 · 단색, 곧은 실루엣', cues: [
    { attr: 'color', values: NEUTRAL, w: 1 }, { attr: 'pattern', values: ['무지'], w: 1 },
    { attr: 'fit', values: ['H라인', '스트레이트', '레귤러'], w: 1 }, { name: /미니멀|슬랙스|무지|심플/, w: 1 },
  ] },
  chic: { label: '시크', desc: '어두운 색과 매끈하거나 단단한 소재, 날렵한 선', cues: [
    { attr: 'color', values: DARK, w: 1 }, { attr: 'material', values: ['가죽', '합성피혁', '새틴', '페이턴트'], w: 1 },
    { attr: 'toe_shape', values: ['포인티드'], w: 1 }, { attr: 'heel_shape', values: ['스틸레토'], w: 1 },
    { name: /시크|블레이저|테일러드|레더|롱\s?코트|모던/, w: 2 },
  ] },
  feminine: { label: '페미닌', desc: '허리선 · 흐르는 소재 · 퍼지는 실루엣으로 여성스러운 선', cues: [
    { attr: 'fit', values: ['플레어', 'A라인', '머메이드'], w: 1 }, { attr: 'detail', values: ['랩', '셔링', '티어드'], w: 1 },
    { attr: 'material', values: ['쉬폰', '새틴', '레이온/모달'], w: 1 }, { seg: ['dress'], w: 1 },
    { name: /페미닌|원피스|블라우스|플레어|셔링|랩\s|드레스/, w: 1 },
  ] },
  romantic: { label: '로맨틱', desc: '러플 · 레이스 · 꽃무늬처럼 부드럽고 장식적인', cues: [
    { attr: 'detail', values: ['러플', '레이스', '퍼프 소매'], w: 2 }, { attr: 'material', values: ['레이스', '오간자', '쉬폰'], w: 1 },
    { attr: 'pattern', values: ['플라워'], w: 1 }, { name: /로맨틱|러플|프릴|레이스|플라워|퍼프|오간자/, w: 2 },
  ] },
  lovely: { label: '러블리', desc: '하트 · 리본 · 파스텔처럼 귀엽고 사랑스러운', cues: [
    { attr: 'motif', values: ['하트', '리본', '나비'], w: 2 }, { attr: 'detail', values: ['리본'], w: 1 },
    { attr: 'color', values: PASTEL, w: 1 }, { name: /러블리|하트|리본|큐빅|베이비|걸리시/, w: 2 },
  ] },
  sexy: { label: '섹시', desc: '어깨 · 등 · 몸선을 드러내는', cues: [
    { attr: 'neckline', values: ['오프숄더', '홀터', '하트넥'], w: 2 }, { attr: 'sheerness', values: ['비침'], w: 1 },
    { attr: 'fit', values: ['머메이드', '슬림'], w: 1 }, { name: /섹시|글램|오프숄더|슬립|딥\s?브이|홀터|뷔스티에|시스루|백리스/, w: 2 },
  ] },
  classic: { label: '클래식', desc: '트위드 · 울 · 헤링본처럼 오래 입는 정통 소재와 형태', cues: [
    { attr: 'material', values: ['트위드', '울', '울 혼방', '캐시미어'], w: 2 }, { attr: 'pattern', values: ['헤링본'], w: 1 },
    { attr: 'metal_color', values: ['골드'], w: 1 }, { name: /클래식|트위드|트렌치|더블|금장|메리제인|로퍼|진주/, w: 2 },
  ] },
  preppy: { label: '프레피', desc: '학생복에서 온 카라 · 플리츠 · 체크 · 니트 조끼', cues: [
    { attr: 'detail', values: ['플리츠', '셔츠 카라'], w: 1 }, { attr: 'pattern', values: ['체크', '스트라이프'], w: 1 },
    { name: /프레피|테니스|플리츠|니트\s?조끼|베스트|아가일|세일러|스쿨|카라/, w: 2 },
  ] },
  casual: { label: '캐주얼', desc: '면 · 저지 · 데님처럼 편하게 입는 일상복', cues: [
    { attr: 'material', values: ['코튼', '저지', '데님'], w: 1 }, { attr: 'fit', values: ['루즈'], w: 1 },
    { name: /캐주얼|티셔츠|맨투맨|청바지|데님|스니커즈|캔버스|가디건/, w: 2 },
  ] },
  street: { label: '스트릿', desc: '오버핏 · 그래픽 · 카고처럼 거리 문화에서 온', cues: [
    { attr: 'fit', values: ['오버핏', '와이드'], w: 1 }, { attr: 'pattern', values: ['레터링', '프린트'], w: 1 },
    { name: /스트릿|스트리트|후드|카고|조거|오버핏|그래픽|볼캡|트러커/, w: 2 },
  ] },
  sporty: { label: '스포티', desc: '나일론 · 메시 · 트랙처럼 운동복에서 온 (고프코어 · 워크웨어 포함)', cues: [
    { attr: 'material', values: ['나일론', '매쉬'], w: 2 },
    { name: /스포티|스포츠|트랙|레깅스|바람막이|윈드|러닝|요가|아노락|고프코어|워크웨어/, w: 2 },
  ] },
  resort: { label: '리조트', desc: '린넨 · 거즈 · 라탄처럼 휴양지의 가볍고 밝은', cues: [
    { attr: 'material', values: ['린넨', '거즈'], w: 2 }, { attr: 'color', values: ['옐로', '그린', '민트'], w: 1 },
    { name: /리조트|린넨|리넨|라탄|비치|밀짚|휴양|하와이|스윔|비키니/, w: 2 },
  ] },
  retro: { label: '레트로', desc: '도트 · 코듀로이 · 부츠컷처럼 지난 시대를 떠올리는', cues: [
    { attr: 'pattern', values: ['도트'], w: 1 }, { attr: 'material', values: ['코듀로이', '벨벳'], w: 1 },
    { attr: 'fit', values: ['부츠컷'], w: 1 }, { name: /레트로|빈티지|폴카|코듀로이|부츠컷|Y2K|90s|70s/i, w: 2 },
  ] },
  ethnic: { label: '에스닉', desc: '자수 · 페이즐리 · 술 장식처럼 민속 · 전통에서 온', cues: [
    { attr: 'pattern', values: ['자수'], w: 2 }, { attr: 'detail', values: ['태슬'], w: 1 },
    { name: /에스닉|자수|페이즐리|보헤미안|프린지|한복|철릭|오리엔탈/, w: 2 },
  ] },
  unique: { label: '유니크', desc: '비대칭 · 컷아웃 · 과감한 장식처럼 실험적인', cues: [
    { attr: 'material', values: ['페이턴트', '메탈'], w: 1 },
    { name: /유니크|언발|비대칭|아방|키치|컷아웃|디스트로이드|해체/, w: 2 },
  ] },
};

/** 예전 「분위기」 값(주인이 직접 고른 것)은 그 스타일에 단서로 더한다. 오피스는 용도라 더하지 않는다 */
const LEGACY_MOOD: Record<string, StyleKey> = {
  미니멀: 'minimal', 시크: 'chic', 페미닌: 'feminine', 로맨틱: 'romantic', 러블리: 'lovely',
  클래식: 'classic', 캐주얼: 'casual', 스트릿: 'street',
};
/** 「내 정보」의 선호 분위기를 스타일로 (그래프에서 겹쳐 그린다) */
export const moodToStyle = (mood: string): StyleKey | undefined => LEGACY_MOOD[mood];

/** 이 점수에 못 미치면 스타일 단서가 약한 기본템(범용)으로 본다 */
export const BASIC_THRESHOLD = 2;

const valuesOf = (v: unknown) => String(v ?? '').split(/[,·]/).map(s => s.trim()).filter(Boolean);

/** 옷 한 벌의 스타일 점수 (단서 점수의 합) */
export function styleScores(it: Pick<Item, 'name' | 'seg' | 'attrs'>): Partial<Record<StyleKey, number>> {
  const out: Partial<Record<StyleKey, number>> = {};
  for (const [key, def] of Object.entries(STYLES) as [StyleKey, StyleDef][]) {
    let s = 0;
    for (const c of def.cues) {
      const hit = c.attr ? valuesOf(it.attrs[c.attr as keyof Item['attrs']]).some(v => c.values?.includes(v))
        : c.name ? c.name.test(it.name) : c.seg ? c.seg.includes(it.seg) : false;
      if (hit) s += c.w;
    }
    for (const m of valuesOf(it.attrs.mood)) if (LEGACY_MOOD[m] === key) s += 2;
    if (s > 0) out[key] = s;
  }
  return out;
}

/**
 * 옷 한 벌의 스타일 기울기: 합이 1이 되게 나눈 비율. 가장 높은 점수가 기준에 못 미치면 범용(basic)이다.
 * 점수가 낮은 스타일(가장 높은 점수의 절반 미만)은 버려 한 벌이 여기저기 조금씩 퍼지지 않게 한다
 */
export function styleTilt(it: Pick<Item, 'name' | 'seg' | 'attrs'>): { basic: boolean; tilt: Partial<Record<StyleKey, number>> } {
  const scores = styleScores(it);
  const top = Math.max(0, ...Object.values(scores));
  if (top < BASIC_THRESHOLD) return { basic: true, tilt: {} };
  const kept = Object.entries(scores).filter(([, s]) => s! >= top / 2) as [StyleKey, number][];
  const sum = kept.reduce((n, [, s]) => n + s, 0);
  return { basic: false, tilt: Object.fromEntries(kept.map(([k, s]) => [k, s / sum])) };
}

/** 스타일 → 묶음 (포인트 스타일은 'point') */
export const groupOf = (k: StyleKey): StyleGroupKey | 'point' =>
  (POINT_STYLES as readonly StyleKey[]).includes(k) ? 'point' : STYLE_GROUPS.find(g => (g.styles as readonly StyleKey[]).includes(k))!.key;

/** 「내 정보」의 선호 분위기를 묶음 비율로 바꾼다 (고른 분위기를 고르게 나눈다). 고른 것이 없으면 null */
export function prefGroups(moods: string[]): Record<StyleGroupKey, number> | null {
  const keys = moods.map(moodToStyle).filter((k): k is StyleKey => !!k);
  if (!keys.length) return null;
  const out = Object.fromEntries(STYLE_GROUPS.map(g => [g.key, 0])) as Record<StyleGroupKey, number>;
  for (const k of keys) { const g = groupOf(k); if (g !== 'point') out[g] += 1 / keys.length; }
  return out;
}
