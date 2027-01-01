import 'server-only';
// PC 작업자에게 넘기는 옷장 요약. 구매 정보는 넣지 않는다. 상품컷 경로(image)는 구매 상담에서 같은 옷인지 사진으로 견줄 때만 쓴다.
import { ownedDb } from '@/lib/supabase/owned';
import { brief, traitsOf } from '@/lib/ai/rules';
import { role, type Item } from '@/lib/wardrobe';
import { listHeld } from '@/lib/holding';
import { BODY_KEYS, cleanCm, isFitRef, measuresOf } from '@/lib/measures';
import { MEMO_PROMPT, cardOf } from '@/lib/card-profile';
import { restingReasons } from '@/lib/misfits';

/** 수거함에 있는 옷 번호 (코디 · 착용컷 결과에서 빼고, 구매 판단의 겹치는 옷에서 뺀다) */
export const restingIds = async () => new Set((await restingReasons()).keys());

/** 숨기지 않은 옷 전체 (상품컷 대기 중인 옷 포함) */
export async function getAllItems(): Promise<Item[]> {
  const { data, error } = await (await ownedDb()).from('clothes').select('*').eq('hidden', false).order('id');
  if (error) throw new Error('옷 목록을 불러오지 못했습니다: ' + error.message);
  return data as Item[];
}

/** 내 옷 + 찜해 둔 옷(아직 사지 않은 옷). 작업 결과를 검사할 때 찜한 옷 id도 받게 한다 */
export async function getAllItemsWithHeld(): Promise<Item[]> {
  const [owned, held] = await Promise.all([getAllItems(), listHeld()]);
  return [...owned, ...held];
}

/** 추천을 돌아보는 의뢰 수와, 그중 몇 번 나오면 자주 쓴 옷으로 볼지 */
const RECENT_JOBS = 12, OFTEN = 4;
/**
 * 룩북과 최근 추천(코디 추천 · 구매 상담)에 얼마나 썼는지. 추천이 같은 옷만 되풀이하지 않게 작업자에게 알린다.
 * 주인이 고른 기준 옷은 추천한 횟수로 세지 않는다. 소품은 겹쳐 쓰는 일이 자연스러워 표시하지 않는다. 읽지 못하면 표시 없이 넘긴다
 */
async function usage(): Promise<(it: Item) => 'unused' | 'often' | undefined> {
  const db = await ownedDb();
  const [looks, jobs] = await Promise.all([
    db.from('outfits').select('item_ids'),
    db.from('ai_jobs').select('base:input->base_ids,looks:result->looks').in('kind', ['outfit', 'purchase', 'compare']).eq('status', 'done')
      .not('result->looks', 'is', null).order('id', { ascending: false }).limit(RECENT_JOBS),
  ]);
  if (looks.error || jobs.error) { console.error('[usage]', looks.error ?? jobs.error); return () => undefined; }
  const worn = new Set((looks.data as { item_ids: number[] | null }[]).flatMap(l => l.item_ids ?? []));
  const times = new Map<number, number>();
  for (const j of jobs.data as unknown as { base: number[] | null; looks: { item_ids?: number[] }[] | null }[]) {
    const base = new Set(j.base ?? []);
    for (const id of new Set((j.looks ?? []).flatMap(l => l.item_ids ?? []))) {
      if (base.has(id)) worn.add(id); else times.set(id, (times.get(id) ?? 0) + 1);
    }
  }
  return it => (role(it) === 'acc' ? undefined : (times.get(it.id) ?? 0) >= OFTEN ? 'often' : !worn.has(it.id) && !times.has(it.id) ? 'unused' : undefined);
}

/**
 * 진열 중인 옷의 짧은 설명 목록. 찜해 둔 옷은 held: true로 표시한다(기준 옷으로 고른 때만 쓰게 한다).
 * 실측을 적은 옷은 measures(cm), 잘 맞는 기준 옷은 fit_ref: true, 수거함에 둔 옷은 resting(까닭),
 * 룩북 · 최근 추천에 쓴 정도는 use(unused · often)를 붙인다 (이슈 #152 · #180 · #242).
 * 가방 · 신발 · 소품에는 크기 · 굽 같은 쓰임 값 traits를 붙인다 (구매 상담에서 역할이 겹치는지 볼 때)
 */
export async function wardrobeBriefs() {
  const [owned, held, resting, markOf] = await Promise.all([getAllItems(), listHeld(), restingReasons(), usage()]);
  // resting: 수거함에 둔 옷의 까닭 (src/lib/misfits.ts, 이슈 #180)
  const withFit = (it: Item) => {
    const m = measuresOf(it);
    return { ...brief(it), ...(it.image ? { image: it.image } : {}), ...(Object.keys(m).length ? { measures: m } : {}), ...(isFitRef(it) ? { fit_ref: true } : {}), ...(traitsOf(it) ? { traits: traitsOf(it) } : {}), ...(resting.has(it.id) ? { resting: resting.get(it.id) } : markOf(it) ? { use: markOf(it) } : {}) };
  };
  return [...owned.filter(it => it.prepared).map(withFit), ...held.map(it => ({ ...brief(it), held: true }))];
}

/**
 * 코디 판단에 참고할 내 정보 (스타일 메모 · 요즘 관심 · 선호 분위기 · 피하는 것 · 퍼스널 컬러 · 체형 메모 · 최근 상담 메모).
 * 사이즈 숫자와 고객 카드의 적은 날은 넣지 않는다(오래전 취향도 지금과 같을 수 있다). 고객 카드 칸은 card-profile.ts의 cardOf로 다듬어 넣는다
 */
export async function styleProfile(): Promise<Record<string, unknown>> {
  const { data } = await (await ownedDb()).from('profile').select('data').limit(1).maybeSingle();
  const p = ((data?.data as { profile?: Record<string, unknown> } | undefined)?.profile) ?? {};
  const card = cardOf(p);
  const all = { style_note: p.style_note, interest: card.interest, moods: card.moods, avoid: card.avoid, personal_color: p.personal_color, body_note: p.body_note, memos: card.memos.slice(-MEMO_PROMPT).map(m => m.text) };
  return Object.fromEntries(Object.entries(all).filter(([, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)));
}

/**
 * 구매 판단에 쓰는 체형 (이슈 #152): 키 · 상의 사이즈 · 허리(inch) · 신발 · 체형 메모와 옷 종류별 치수(body_*, cm).
 * 코디 추천에는 넘기지 않는다(styleProfile은 사이즈 숫자를 넣지 않는다)
 */
export async function fitProfile(): Promise<Record<string, unknown>> {
  const { data } = await (await ownedDb()).from('profile').select('data').limit(1).maybeSingle();
  const p = ((data?.data as { profile?: Record<string, unknown> } | undefined)?.profile) ?? {};
  const base = Object.entries({ height: p.height, top_size: p.top_size, waist_inch: p.waist, shoe: p.shoe, body_note: p.body_note }).filter(([, v]) => v !== undefined && v !== '');
  const cm = BODY_KEYS.map(k => [k.replace(/^body_/, '') + '_cm', Number(cleanCm(p[k]))] as const).filter(([, v]) => v);
  return Object.fromEntries([...base, ...cm]);
}

/** 착용컷 모델 체형에 쓰는 내 정보 (키·상의 사이즈·허리·신발·체형 메모) */
export async function bodyProfile(): Promise<Record<string, unknown>> {
  const { data } = await (await ownedDb()).from('profile').select('data').limit(1).maybeSingle();
  const p = ((data?.data as { profile?: Record<string, unknown> } | undefined)?.profile) ?? {};
  return Object.fromEntries(['height', 'top_size', 'waist', 'shoe', 'body_note'].map(k => [k, p[k]]).filter(([, v]) => v !== undefined && v !== ''));
}
