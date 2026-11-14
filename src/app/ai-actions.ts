'use server';
// 옷장 판단 기능: 링크 읽기 · 조합 제안 · 살까 말까. 앱 안에서는 AI를 부르지 않고 규칙으로 판단한다.
// 사진 분석·상품컷 생성은 PC 자동 등록(scripts/auto-register)이, 자유로운 코디 대화는 ChatGPT(MCP)가 맡는다.
import { isOwner } from '@/lib/auth-server';
import { getItems } from '@/lib/data';
import { CATS, type Attrs, type Item, type Seg } from '@/lib/wardrobe';
import { LinkError, readProductLink } from '@/lib/ai/product-link';
import { candidatePool, findDuplicates, pairing } from '@/lib/ai/rules';
import type { AiResult, Analysis, LinkInfo, LookSuggestion, PurchaseJudgement, Thumb, Verdict } from '@/lib/ai/types';

const GUEST = '구경 모드에서는 쓸 수 없어요.';
const fail = (e: unknown): { ok: false; error: string } => {
  if (e instanceof LinkError) return { ok: false, error: e.message };
  console.error('[style]', e);
  return { ok: false, error: '처리 중 문제가 생겼어요.' };
};
const thumb = (it: Item): Thumb => ({ id: it.id, name: it.name, src: it.src });

/** 화면이 넘긴 분류 값(JSON). 정해진 모양의 짧은 문자열만 받고, 아니면 null */
function givenAnalysis(raw: FormDataEntryValue | null): Analysis | null {
  if (typeof raw !== 'string' || !raw) return null;
  try {
    const o = JSON.parse(raw) as Record<string, unknown>;
    const seg = String(o.seg || ''), name = String(o.name || '').trim().slice(0, 100);
    if (!CATS.some(c => c[0] === seg) || !name) return null;
    const attrs = Object.fromEntries(Object.entries((o.attrs as Record<string, unknown>) || {})
      .filter(([, v]) => typeof v === 'string').map(([k, v]) => [k.slice(0, 40), (v as string).slice(0, 300)])) as Attrs;
    const https = (v: unknown) => typeof v === 'string' && /^https:\/\//.test(v) ? v.slice(0, 1000) : undefined;
    return { seg: seg as Seg, name, option: String(o.option || '').slice(0, 100), attrs, image_url: https(o.image_url), source_url: https(o.source_url) };
  } catch { return null; }
}

/** 쇼핑몰 링크에서 상품명과 대표 사진 주소를 읽는다 (분석 없음) */
export async function readLink(url: string): Promise<AiResult<{ info: LinkInfo }>> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  try {
    const page = await readProductLink(url);
    return { ok: true, info: { name: page.title.slice(0, 100), image_url: page.image_url, source_url: page.url } };
  } catch (e) { return fail(e); }
}

/** 고른 옷(1벌 이상)을 기준으로 계절이 맞는 보유 옷에서 무드·용도 태그 순으로 조합한다 */
export async function recommendLooks(selection: number[], ctx: { mood?: string; tpo?: string; avoid?: string[] }): Promise<AiResult<{ looks: LookSuggestion[] }>> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  try {
    const { items } = await getItems();
    const chosen = selection.map(id => items.find(it => it.id === id && !it.hidden)).filter((x): x is Item => !!x);
    if (!chosen.length) return { ok: false, error: '기준이 될 옷을 먼저 담아 주세요.' };
    const pool = candidatePool(chosen, items, { mood: ctx.mood, tpo: ctx.tpo, avoid: ctx.avoid }, 6);
    const added = Object.values(pool).map(list => list?.[0]).filter((x): x is Item => !!x);
    if (!added.length) return { ok: false, error: '함께 입을 만한 옷을 찾지 못했어요. 계절 정보를 확인해 주세요.' };
    return { ok: true, looks: [{
      title: `${ctx.mood || '데일리'} 코디`,
      reason: '계절이 맞는 옷 중 무드와 용도 태그가 맞는 것을 먼저 골랐어요.',
      item_ids: [...chosen, ...added].map(x => x.id), added: added.map(x => x.id),
    }] };
  } catch (e) { return fail(e); }
}

/** 살까 말까: 화면에서 고른 분류·속성으로 겹치는 옷과 같이 입을 옷 수를 보고 판단한다 */
export async function judgePurchase(form: FormData): Promise<AiResult<{ judgement: PurchaseJudgement }>> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  try {
    const analysis = givenAnalysis(form.get('analysis'));
    if (!analysis) return { ok: false, error: '이름과 분류를 먼저 골라 주세요.' };
    const { items } = await getItems();
    const candidate: Item = {
      id: -1, seg: analysis.seg, name: analysis.name, option: analysis.option, shop: '', bought_at: null, source: 'link',
      source_url: analysis.source_url ?? null, prepared: false, image: null, thumb_url: analysis.image_url ?? null,
      original: null, bounds: null, fit: null, attrs: analysis.attrs, hidden: false,
    };
    const dups = findDuplicates(candidate, items), pair = pairing(candidate, items);
    const same = dups.filter(d => d.level === 'same');
    const verdict: Verdict = same.length ? 'skip' : dups.length || pair.total < 3 ? 'think' : 'buy';
    const headline = verdict === 'skip' ? '거의 같은 옷이 이미 있어요'
      : dups.length ? '비슷한 옷이 있어요' : pair.total < 3 ? '같이 입을 옷이 적어요' : '살 만한 옷이에요';
    const reason = [
      dups.length ? `겹치는 옷 ${dups.length}벌 (${dups.slice(0, 2).map(d => d.item.name).join(', ')})` : '겹치는 옷 없음',
      `같이 입을 수 있는 옷 ${pair.total}벌 (${pair.byRole.map(r => `${r.label} ${r.count}`).join(' · ')})`,
    ].join(' · ');
    return { ok: true, judgement: {
      analysis, verdict, headline, reason,
      duplicates: dups.slice(0, 6).map(d => ({ ...thumb(d.item), level: d.level, why: d.why })),
      pairing: { total: pair.total, byRole: pair.byRole.map(({ label, count }) => ({ label, count })), samples: pair.samples.slice(0, 6).map(thumb) },
    } };
  } catch (e) { return fail(e); }
}
