// 옷 비교·조합 규칙. AI 없이도 돌고, AI는 이 규칙이 거른 후보 안에서만 고른다.
import { SEASONS, SUBTYPES, colorOf, itemSubtype, role, type Item, type Role } from '../wardrobe';

/** 계절 문자열 → 집합. 비어 있으면 모름(null) */
export function seasonSet(season: string | undefined): Set<string> | null {
  if (!season?.trim()) return null;
  if (season.includes('사계절')) return new Set(SEASONS);
  const s = new Set(SEASONS.filter(v => season.includes(v)));
  return s.size ? s : null;
}

// 간절기(봄·가을) 옷은 유연하게 섞고, 한여름 옷과 한겨울 옷만 함께 입지 않는다.
// - 여름 전용: 계절이 여름뿐 / 겨울 전용: 겨울뿐
// - 추운 쪽: 겨울이 있고 봄·여름이 없음 / 더운 쪽: 여름이 있고 가을·겨울이 없음
const only = (s: Set<string> | null, v: string) => !!s && s.size === 1 && s.has(v);
const coldSide = (s: Set<string> | null) => !!s && s.has('겨울') && !s.has('봄') && !s.has('여름');
const warmSide = (s: Set<string> | null) => !!s && s.has('여름') && !s.has('가을') && !s.has('겨울');

/** 한여름 전용 옷과 추운 쪽 옷, 한겨울 전용 옷과 더운 쪽 옷은 함께 입을 수 없다. 계절을 모르면 부딪히지 않는 것으로 본다 */
export function seasonClash(a: string | undefined, b: string | undefined) {
  const x = seasonSet(a), y = seasonSet(b);
  return (only(x, '여름') && coldSide(y)) || (only(y, '여름') && coldSide(x))
    || (only(x, '겨울') && warmSide(y)) || (only(y, '겨울') && warmSide(x));
}

/** 그 달에 입을 수 없는 옷: 한겨울(12~2월)의 여름 전용 옷, 한여름(7~8월)의 겨울 전용 옷 */
export function outOfMonth(season: string | undefined, month: number) {
  const s = seasonSet(season);
  return (only(s, '여름') && [12, 1, 2].includes(month)) || (only(s, '겨울') && [7, 8].includes(month));
}

// 소분류가 비어 있는 옷(구매내역 import 등)은 상품명으로 추정한다. 앞의 규칙이 우선한다
const NAME_SUBTYPES: [RegExp, string][] = [
  [/스커트|치마(?!바지)|\bsk\b|skirt/i, '스커트'], [/쇼츠|반바지|숏팬츠|shorts/i, '쇼츠'], [/데님|청바지|jean/i, '데님'],
  [/팬츠|슬랙스|바지|pants|조거|트레이닝|부츠컷|와이드/i, '팬츠'],
  [/민소매|나시|슬리브리스|sleeveless|홀터/i, '민소매'],
  [/패딩|다운|puffer/i, '패딩'], [/코트|coat/i, '코트'], [/재킷|자켓|블레이저|jacket/i, '재킷'], [/가디건|cardigan/i, '가디건'],
  [/점퍼|바람막이|jumper/i, '점퍼'], [/베스트|조끼|vest/i, '베스트'],
  [/티셔츠|t-?shirt|\btee\b|반팔티/i, '티셔츠'], [/블라우스|blouse/i, '블라우스'], [/셔츠|shirt/i, '셔츠'], [/니트|스웨터|knit|sweater/i, '니트'],
  [/맨투맨|스웨트셔츠/i, '맨투맨'], [/후드|hood/i, '후드'], [/반팔|반소매|긴팔|골지/i, '티셔츠'],
  [/점프\s*슈트|jumpsuit/i, '점프슈트'], [/셋업|set-?up/i, '셋업'], [/원피스|dress/i, '원피스'],
  [/볼\s*캡|야구\s*모자|ball\s*cap/i, '볼캡'], [/버킷/i, '버킷햇'], [/베레/i, '베레모'], [/비니|beanie/i, '비니'], [/페도라|fedora/i, '페도라'],
  [/캡|모자|hat|cap/i, '모자'], [/체인\s*벨트/i, '체인 벨트'], [/벨트|belt/i, '벨트'],
  [/머리띠|헤어\s*밴드/i, '머리띠'], [/집게/i, '집게핀'], [/곱창|스크런치|scrunchie/i, '스크런치'], [/핀/i, '헤어핀'], [/리본/i, '리본'], [/헤어|hair/i, '헤어 소품'],
  [/숄|shawl/i, '숄'],
  [/선글라스|sunglass/i, '선글라스'], [/안경|glasses/i, '안경'], [/시계|watch/i, '시계'],
  [/머플러|목도리|muffler/i, '머플러'], [/스카프|scarf/i, '스카프'], [/삭스|양말|socks/i, '양말'], [/스타킹|타이즈|tights/i, '스타킹'], [/레그\s*워머|leg\s*warmer/i, '레그워머'],
  [/이어\s*커프|ear\s*cuff/i, '이어커프'], [/귀찌|clip-?on/i, '귀찌'], [/귀걸이|이어링|earring/i, '귀걸이'], [/초커|choker/i, '초커'], [/목걸이|네크리스|necklace|펜던트/i, '목걸이'],
  [/팔찌|뱅글|bracelet|bangle/i, '팔찌'], [/반지|ring/i, '반지'],
];
export function guessSubtype(it: Item) {
  const known = itemSubtype(it);
  if (known) return known;
  const byKeyword = NAME_SUBTYPES.find(([re, sub]) => SUBTYPES[it.seg].includes(sub) && re.test(it.name))?.[1];
  if (byKeyword) return byKeyword;
  const name = it.name.replace(/\s/g, '');
  return SUBTYPES[it.seg].find(v => v !== '기타' && name.includes(v)) || '';
}

/** 안에 받쳐 입는 옷인지 (이슈 #292): 상품명과 비고(notes)의 낱말로 본다. 주인이 비고에 「이너 필수」라고 적어도 된다 */
const INNER_WORDS = /뷔스티에|부스티에|bustier|코르셋|받쳐\s?입|이너\s?(필수|필요)|레이어드용/i;
export const needsInner = (name: string, notes?: string) => INNER_WORDS.test(`${name} ${notes ?? ''}`);

export const ROLE_LABEL: Record<Role, string> = { outer: '아우터', dress: '원피스', top: '상의', bottom: '하의', shoes: '신발', bag: '가방', acc: '소품' };

/** 가방 · 신발 · 소품이 옷장에서 맡는 역할을 가르는 값. 옷은 핏 · 기장 · 계절로 보지만 이것들은 크기 · 굽 · 자리로 본다 (2027-01-01 주인) */
const TRAITS: Partial<Record<Role, [keyof Item['attrs'], string][]>> = {
  bag: [['bag_size', '크기'], ['bag_strap', '끈']],
  shoes: [['heel_height', '굽'], ['heel_shape', '굽 형태'], ['boot_height', '부츠 높이']],
  acc: [['metal_color', '금속'], ['drop_length', '드롭'], ['wear_height', '높이'], ['belt_width', '폭']],
};
/** 적힌 값만 「크기 미니 · 끈 체인」처럼 잇는다. 적힌 것이 없거나 옷이면 undefined */
export function traitsOf(it: Item): string | undefined {
  const list = (TRAITS[role(it)] ?? []).flatMap(([k, label]) => { const v = String(it.attrs[k] ?? '').trim(); return v ? [`${label} ${v}`] : []; });
  return list.length ? list.join(' · ') : undefined;
}

/** AI에 넘길 짧은 옷 설명 (이름·색·종류·계절 등). 사진 경로·구매 정보는 넣지 않는다 */
export function brief(it: Item) {
  const a = it.attrs;
  return {
    id: it.id, role: ROLE_LABEL[role(it)], name: it.name, subtype: guessSubtype(it) || undefined, color: colorOf(it) || undefined,
    season: a.season, tpo: a.tpo, mood: a.mood, length: a.length, fit: a.fit, material: a.material,
    ...(needsInner(it.name, a.notes) ? { inner: true } : {}),
  };
}
