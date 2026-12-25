// 코디 규칙 (이슈 #242). 작업자 프롬프트의 문장과 결과 검사가 같은 파일을 쓴다. 규칙을 고치면 둘을 함께 고친다.
// 답이 하나로 정해지는 것(계절 · 구성 · 쓸 수 있는 옷)만 코드로 검사하고, 색 · 분위기 · 취향은 프롬프트에만 둔다.
// 작업자가 바로 불러 쓰므로 서버 전용 모듈과 '@/' 경로를 쓰지 않는다.
import type { Extra } from '../example-items';
import type { Item, Role } from '../wardrobe';
import { styleTilt, type StyleKey } from '../styles';
import { paletteLabel } from '../palettes';
import { outOfMonth, seasonClash } from './rules';
export { needsInner } from './rules';

// ── 프롬프트 문장 ────────────────────────────────────
/** 한 벌의 구성 (코디를 만드는 프롬프트) */
export const PARTS_RULE = '- 한 코디는 상의+하의 또는 원피스·셋업 하나, 신발 하나를 갖춘다. 하의 · 신발 · 가방은 하나씩만 넣고, 아우터·가방·소품은 어울릴 때만 넣는다 (소품은 2개까지). inner: true인 옷(뷔스티에처럼 안에 받쳐 입는 옷)에는 이너 상의(티셔츠 · 블라우스 · 셔츠 · 얇은 니트)를 한 벌 함께 넣는다. 모자와 머리띠 · 헤어밴드처럼 머리 위를 덮는 소품은 함께 넣지 않는다(헤어핀 · 리본 · 집게핀은 모자와 함께 써도 된다)';
/**
 * 분위기 (코디를 만드는 모든 프롬프트, 이슈 #292). 12-16 주인: 테일러드 코트에 하트 크롭 니트 · 자수 데님백처럼 격식과 캐주얼이 섞인 코디가 가장 별로였다.
 * 같은 공식(블라우스 · 스타킹 · 롱부츠)의 반복과 색 섞임은 막지 않는다
 */
export const MOOD_RULE = '- 분위기: 한 코디 안의 격식과 분위기를 맞춘다. 테일러드 코트 · 정장 자켓 · 펌프스처럼 격식 있는 옷에 어그부츠 · 스니커즈 · 후드 · 귀여운 무늬(하트 · 캐릭터 · 과일 자수) 옷이나 가방처럼 캐주얼한 옷을 함께 넣지 않는다. 기준 옷이나 주인이 고른 옷이 있으면 그 옷의 격식에 나머지를 맞춘다. 같은 조합을 여러 코디에 되풀이하는 것은 괜찮다';
/** 계절 (옷을 권하는 모든 프롬프트) */
export const SEASON_RULE = '- 계절: 간절기(봄·가을) 옷은 유연하게 섞는다. 단, 여름 전용 옷(계절이 여름뿐)과 겨울 옷(겨울이 있고 봄·여름이 없음), 겨울 전용 옷(겨울뿐)과 여름 옷(여름이 있고 가을·겨울이 없음)은 함께 입히지 않는다';
/** 입을 날 (날짜가 있는 코디 추천) */
export const DAY_RULE = '- 한겨울(12~2월)에는 여름 전용 옷을, 한여름(7~8월)에는 겨울 전용 옷을 쓰지 않는다. 입을 날이 있으면 그날, 없으면 오늘이 기준이다';
/** 쓸 수 있는 옷 (옷을 권하는 모든 프롬프트) */
export const USABLE_RULE = '- 옷은 목록에 있는 id만 쓴다. held(아직 사지 않은 옷)와 resting(수거함에 둔 옷)은 주인이 직접 고른 옷이거나 주인이 물을 때만 쓴다';
/** 옷을 바꿔 권할 때의 취향 (이어서 묻기 · 내 코디 평가 · 옷장 점검) */
export const AVOID_RULE = '- 주인의 스타일 정보에서 avoid(비선호)에 드는 옷은 권하지 않는다';
/** 안 쓰던 옷 살리기: 주인이 채우기에서 고른 때만 (input.fill = 'fresh') */
export const FRESH_RULE = '- 주인이 안 쓰던 옷을 살리고 싶어 한다: 코디마다 unused인 옷(상의 · 하의 · 원피스 · 아우터 · 신발 먼저)을 한 벌 이상 중심에 두고, often인 옷은 되도록 쓰지 않는다. 그래도 어울림이 먼저다. 요청 · 계절 · 날씨 · 취향에 맞는 unused가 없으면 억지로 넣지 말고 reason에 그렇다고 알린다. 안 쓰던 옷이라는 말은 세 코디를 통틀어 한 번만 하고, 안 입었다고 단정하지 않는다';
/** 주인이 고른 색 조합 (input.palette, src/lib/palettes.ts). 고르지 않았으면 빈 목록 */
export const paletteRule = (key?: string): string[] => {
  const label = paletteLabel(key);
  return label ? [
    `- 팔레트: 주인이 ${label} 조합을 골랐다. 분위기도 이 테마에 가깝게 하되 주인의 요청과 입을 자리가 먼저다. 상의 · 하의 · 원피스 · 아우터는 color가 괄호 안의 색인 옷(예시 옷도 이 색)으로 고르고, 한 코디에 이 가운데 두 색 이상을 쓴다. 남은 한 색은 이너나 소품의 작은 포인트로 써도 된다. 신발 · 가방 · 주얼리 · 소품은 이 색들과 어울리면 된다. 기준 옷은 색이 달라도 그대로 넣는다`,
    '- 세 코디는 같은 팔레트 안에서 색을 두는 자리와 조합을 바꿔 서로 다르게 만든다',
    '- 맞는 색의 옷이 모자라면 계절 · 구성 · 분위기를 어기면서 색을 맞추지 않는다. 그 자리는 가장 잘 어울리는 다른 색으로 채우고, reason에 어느 자리가 고른 색이 아닌지 짧게 알린다',
  ] : [];
};
/** 옷장 목록에 붙이는 사용 표시의 뜻. 주인이 원하지 않으면 잘 어울리는 옷이 되풀이되어도 그대로 둔다 */
export const USE_NOTE = '「unused」는 룩북에도 최근 추천에도 아직 쓰지 않은 옷, 「often」은 최근 추천에 자주 나온 옷이라는 참고 표시다. 주인이 안 쓰던 옷을 활용하고 싶다고 할 때만 고르는 기준으로 쓰고, 그 밖에는 이 표시와 상관없이 가장 잘 어울리는 옷을 고른다';

// ── 결과 검사 ────────────────────────────────────────
/** inner: 안에 받쳐 입어야 하는 옷(뷔스티에 원피스 등). 다른 상의가 한 벌 있어야 한 벌이 된다 (이슈 #292) */
export type Piece = { id: number; role: Role; season?: string; inner?: boolean; head?: Head };
/** 머리 위를 덮는 것: hat 모자 · band 머리띠 · 헤어밴드. 둘은 함께 쓰지 않는다 (2026-12-16 주인) */
export type Head = 'hat' | 'band';
const HAT = /모자|베레모|비니|버킷햇|볼캡|페도라|\bcap\b|\bhat\b|\bberet\b/i;
const BAND = /머리띠|헤어\s?밴드|헤드\s?밴드|headband/i;
/** 소분류 · 이름으로 머리 위를 덮는 소품인지 본다 */
export const headOf = (name: string, subtype?: string): Head | undefined => {
  const t = `${subtype ?? ''} ${name}`;
  return BAND.test(t) ? 'band' : HAT.test(t) ? 'hat' : undefined;
};
/** season 다른 옷과 계절이 부딪힘 · day 입을 날과 계절이 맞지 않음 · double 같은 자리에 두 벌 · head 모자와 머리띠를 함께 씀 */
export type Drop = { id: number; rule: 'season' | 'day' | 'double' | 'head' };
export type LookCheck = { ids: number[]; dropped: Drop[]; missing: ('상의' | '하의' | '신발' | '이너')[] };
export type LookContext = {
  /** 주인이 직접 고른 옷. 규칙에 어긋나도 빼지 않는다 */
  keep?: number[];
  /** 원래 코디의 옷 (룩북 코디 상담). 같은 자리에 두 벌이면 새로 넣은 옷 대신 이 옷을 뺀다 */
  original?: number[];
  /** 사려는 옷처럼 결과에는 적지 않지만 함께 입는 옷 */
  worn?: Piece[];
  extras?: Extra[];
  /** 입을 달 (1~12). 없으면 날짜는 보지 않는다 */
  month?: number;
};

const ONE_ROLES: Role[] = ['dress', 'bottom', 'shoes', 'bag'];
/** 예시 옷의 자리 이름(글자)이 상의 · 하의 · 신발을 채우는지 */
const EXTRA_FILLS: [RegExp, Role][] = [
  [/원피스|셋업|점프슈트|드레스/, 'dress'], [/아우터|겉옷|재킷|자켓|코트/, 'outer'], [/상의|니트|셔츠|블라우스|탑/, 'top'],
  [/하의|바지|팬츠|스커트|치마|데님/, 'bottom'], [/신발|슈즈|구두|부츠|스니커즈|로퍼|힐/, 'shoes'],
];
const extraRole = (e: Extra): Role => EXTRA_FILLS.find(([re]) => re.test(e.slot))?.[1] ?? 'acc';

/** 한 벌에 빠진 자리 */
export function missingParts(roles: Role[]): LookCheck['missing'] {
  const has = (r: Role) => roles.includes(r);
  return [...(has('dress') ? [] : [...(has('top') ? [] : ['상의' as const]), ...(has('bottom') ? [] : ['하의' as const])]), ...(has('shoes') ? [] : ['신발' as const])];
}

/**
 * 코디 하나를 검사해 어긋난 옷만 빼고, 남은 옷으로 한 벌이 되는지 알려 준다. 코디를 버릴지는 부르는 쪽이 missing을 보고 정한다.
 * 주인이 고른 옷과 부딪히는 옷부터 빼고, 남은 옷끼리 부딪히면 나중에 적힌 옷을 뺀다. 상의는 겹쳐 입으므로 두 벌도 둔다
 */
export function checkLook(pieces: Piece[], ctx: LookContext = {}): LookCheck {
  const keep = new Set(ctx.keep), original = new Set(ctx.original);
  const dropped: Drop[] = [];
  const worn = ctx.worn ?? [];
  const fixed = [...worn, ...pieces.filter(p => keep.has(p.id))];
  // 주인이 고른 옷이 이미 그 달의 옷이 아니면 그 옷의 계절을 따른다 (한겨울에 여름 치마로 코디를 부탁한 경우)
  const month = ctx.month && !fixed.some(p => outOfMonth(p.season, ctx.month!)) ? ctx.month : undefined;

  let left = pieces.filter(p => {
    if (keep.has(p.id)) return true;
    const rule = fixed.some(f => seasonClash(f.season, p.season)) ? 'season' : month && outOfMonth(p.season, month) ? 'day' : null;
    if (rule) dropped.push({ id: p.id, rule });
    return !rule;
  });
  // 원래 코디에 남긴 옷을 새로 넣은 옷보다 먼저 세워, 부딪히면 새 옷이 빠지게 한다
  const rank = (p: Piece) => (keep.has(p.id) ? 0 : original.has(p.id) ? 1 : 2);
  const bySeason: Piece[] = [];
  for (const p of [...left].sort((a, b) => rank(a) - rank(b))) {
    if (!keep.has(p.id) && bySeason.some(q => seasonClash(q.season, p.season))) dropped.push({ id: p.id, rule: 'season' });
    else bySeason.push(p);
  }
  // 같은 자리 두 벌: 원피스를 입으면 하의도 겹친 것으로 본다
  const slotOf = (p: Piece) => (p.role === 'dress' ? 'bottom' : p.role);
  const taken = new Set<Role>(fixed.filter(p => ONE_ROLES.includes(p.role)).map(slotOf));
  const order = bySeason.filter(p => !keep.has(p.id) && ONE_ROLES.includes(p.role)).sort((a, b) => Number(original.has(a.id)) - Number(original.has(b.id)));
  for (const p of order) {
    if (taken.has(slotOf(p))) dropped.push({ id: p.id, rule: 'double' });
    else taken.add(slotOf(p));
  }
  // 모자와 머리띠 · 헤어밴드: 주인이 고른 쪽(없으면 먼저 적힌 쪽)을 남기고 다른 쪽을 뺀다
  const heads = new Set(fixed.map(p => p.head).filter(Boolean));
  for (const p of bySeason.filter(p => p.head && !keep.has(p.id) && !dropped.some(d => d.id === p.id))) {
    if ([...heads].some(h => h !== p.head)) dropped.push({ id: p.id, rule: 'head' });
    else heads.add(p.head);
  }
  const gone = new Set(dropped.map(d => d.id));
  left = pieces.filter(p => !gone.has(p.id));
  const all = [...worn, ...left];
  const roles = all.map(p => p.role).concat((ctx.extras ?? []).map(extraRole));
  // 받쳐 입는 옷이 있으면 그 옷 말고 상의가 한 벌 더 있어야 한다 (예시 옷의 상의도 센다)
  const lacksInner = all.some(p => p.inner && !all.some(q => q !== p && q.role === 'top') && !(ctx.extras ?? []).some(e => extraRole(e) === 'top'));
  return { ids: left.map(p => p.id), dropped, missing: [...missingParts(roles), ...(lacksInner ? ['이너' as const] : [])] };
}

// ── 분위기 섞임 (기록만) ─────────────────────────────
// 분위기는 답이 하나로 정해지지 않아 코디를 빼거나 다시 고르게 하지 않고, 작업 기록에 mood-mix로만 남긴다.
// 며칠 모은 뒤 걸린 코디가 주인 눈에도 어색했는지 맞춰 보고, 맞으면 다시 고르기로 올린다 (이슈 #292)
const FORMAL: StyleKey[] = ['classic', 'chic'];
const CASUAL: StyleKey[] = ['casual', 'street', 'sporty'];
const share = (t: Partial<Record<StyleKey, number>>, keys: StyleKey[]) => keys.reduce((n, k) => n + (t[k] ?? 0), 0);
/** 한쪽으로만 기운 옷: 격식 쪽 절반 이상이고 캐주얼 쪽이 없으면 formal, 그 반대면 casual */
export function formality(it: Pick<Item, 'name' | 'seg' | 'attrs'>): 'formal' | 'casual' | null {
  const { tilt } = styleTilt(it);
  const f = share(tilt, FORMAL), c = share(tilt, CASUAL);
  return f >= 0.5 && !c ? 'formal' : c >= 0.5 && !f ? 'casual' : null;
}
/** 격식 쪽 옷과 캐주얼 쪽 옷이 한 코디에 함께 있는가 */
export const moodMix = (items: Pick<Item, 'name' | 'seg' | 'attrs'>[]) => {
  const sides = new Set(items.map(formality));
  return sides.has('formal') && sides.has('casual');
};

const DROP_LABEL: Record<Drop['rule'], string> = { season: '다른 옷과 계절이 맞지 않음', day: '입을 날의 계절과 맞지 않음', double: '같은 자리에 두 벌', head: '모자와 머리띠를 함께 씀' };
/** 다시 고르게 할 때 작업자에게 건네는 까닭 한 줄 */
export const whyBroken = (title: string, c: LookCheck) => [
  `「${title}」`, ...c.dropped.map(d => `옷 ${d.id}: ${DROP_LABEL[d.rule]}`), ...(c.missing.length ? [`빠진 자리: ${c.missing.join(' · ')}`] : []),
].join(' / ');

/** 뺀 옷을 말하는 문장을 설명에서 지운다 (표시 `{{id}}`가 있는 문장만 알 수 있다) */
export const dropSentences = (text: string, gone: number[]) =>
  !gone.length ? text : text.split(/(?<=[.!?])\s+/).filter(s => !gone.some(id => new RegExp(`\\{\\{\\s*${id}\\s*\\}\\}`).test(s))).join(' ');
