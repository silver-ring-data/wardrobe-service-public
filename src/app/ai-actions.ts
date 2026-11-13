'use server';
// AI 기능 (① 이해 · ② 판단). 무료 사용량을 지키기 위해 주인만 쓸 수 있다.
import { isOwner } from '@/lib/auth-server';
import { getItems } from '@/lib/data';
import { CATS, role, type Attrs, type Item, type Role, type Seg } from '@/lib/wardrobe';
import { analyze } from '@/lib/ai/analyze';
import { AiError, aiEnabled, generateJson, imagePart, type Part } from '@/lib/ai/gemini';
import { readProductLink } from '@/lib/ai/product-link';
import { brief, candidatePool, findDuplicates, pairing } from '@/lib/ai/rules';
import type { AiResult, Analysis, LookSuggestion, PurchaseJudgement, Thumb, Verdict } from '@/lib/ai/types';

const GUEST = '구경 모드에서는 AI 기능을 쓸 수 없어요.';
const fail = (e: unknown): { ok: false; error: string } => {
  if (e instanceof AiError) return { ok: false, error: e.message };
  console.error('[ai]', e);
  return { ok: false, error: 'AI 처리 중 문제가 생겼어요.' };
};
const thumb = (it: Item): Thumb => ({ id: it.id, name: it.name, src: it.src });

/** 폼 입력(사진 또는 링크) → 분석 */
async function analyzeForm(form: FormData): Promise<Analysis> {
  const file = form.get('image'), link = String(form.get('url') || '').trim();
  if (file instanceof File && file.size) return analyze({ image: await imagePart(file) });
  if (link) {
    const page = await readProductLink(link);
    const result = await analyze({ image: page.image, text: `${page.title}\n${page.description}`.slice(0, 2000) });
    return { ...result, image_url: page.image_url, source_url: page.url };
  }
  throw new AiError('사진이나 링크를 넣어 주세요.');
}

/** 화면이 이미 분석해 넘긴 값(JSON). 정해진 모양의 짧은 문자열만 받고, 아니면 null */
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

/** ① 옷 등록용 분석 */
export async function analyzeItem(form: FormData): Promise<AiResult<{ analysis: Analysis }>> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  try { return { ok: true, analysis: await analyzeForm(form) }; } catch (e) { return fail(e); }
}

/** ② 고른 옷(1벌 이상)을 기준으로 보유 옷에서 조합 2~3개 */
export async function recommendLooks(selection: number[], ctx: { mood?: string; tpo?: string; request?: string; avoid?: string[] }): Promise<AiResult<{ looks: LookSuggestion[]; ai: boolean }>> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  try {
    const { items } = await getItems();
    const chosen = selection.map(id => items.find(it => it.id === id && !it.hidden)).filter((x): x is Item => !!x);
    if (!chosen.length) return { ok: false, error: '기준이 될 옷을 먼저 담아 주세요.' };
    const pool = candidatePool(chosen, items, { mood: ctx.mood, tpo: ctx.tpo, avoid: ctx.avoid }, 6);
    const poolItems = Object.values(pool).flat();
    if (!poolItems.length) return { ok: false, error: '함께 입을 만한 옷을 찾지 못했어요. 계절 정보를 확인해 주세요.' };

    // 규칙만으로 만든 기본 조합 (AI가 없거나 실패하면 이것을 보여 준다)
    const ruleLook = (): LookSuggestion => {
      const added = Object.values(pool).map(list => list?.[0]).filter((x): x is Item => !!x);
      return { title: `${ctx.mood || '데일리'} 코디`, reason: '계절이 맞는 옷 중 무드와 용도 태그가 맞는 것을 먼저 골랐어요. (AI 미연결 규칙 조합)', item_ids: [...chosen, ...added].map(x => x.id), added: added.map(x => x.id) };
    };
    if (!aiEnabled()) return { ok: true, looks: [ruleLook()], ai: false };

    type Raw = { looks: { title: string; reason: string; item_ids: number[] }[] };
    const raw = await generateJson<Raw>([{ text: JSON.stringify({
      기준_옷: chosen.map(brief),
      후보_옷: Object.fromEntries(Object.entries(pool).map(([r, list]) => [r, list!.map(brief)])),
      원하는_분위기: ctx.mood,용도: ctx.tpo, 요청: ctx.request?.slice(0, 300),
    }) }], {
      type: 'OBJECT', required: ['looks'],
      properties: { looks: { type: 'ARRAY', items: { type: 'OBJECT', required: ['title', 'reason', 'item_ids'], properties: {
        title: { type: 'STRING', description: '짧은 한국어 코디 이름' },
        reason: { type: 'STRING', description: '2문장 이내 한국어 해요체. 색·실루엣·용도 기준으로 왜 어울리는지' },
        item_ids: { type: 'ARRAY', items: { type: 'INTEGER' }, description: '후보 옷에서 고른 id만. 기준 옷 id는 넣지 않아도 된다' },
      } } } },
    }, {
      system: '너는 개인 옷장의 스타일리스트다. 기준 옷을 반드시 포함하고, 후보 옷 목록에 있는 id만 써서 서로 다른 코디 3개를 만든다. 역할(상의·하의·신발 등)마다 최대 1개, 소품은 최대 2개. 아우터·가방·소품은 어울릴 때만 넣는다.',
      temperature: 0.6,
    });

    const allowed = new Map(poolItems.map(it => [it.id, it]));
    const seen = new Set<string>();
    const looks: LookSuggestion[] = [];
    for (const look of raw.looks || []) {
      const added: Item[] = [], used = new Map<Role, number>();
      for (const it of chosen) used.set(role(it), (used.get(role(it)) || 0) + 1);
      for (const id of look.item_ids || []) {
        const it = allowed.get(id);
        if (!it || added.includes(it)) continue;
        const r = role(it), n = used.get(r) || 0;
        if (n >= (r === 'acc' ? 2 : 1)) continue;
        used.set(r, n + 1); added.push(it);
      }
      const ids = [...chosen, ...added].map(x => x.id), key = [...ids].sort().join(',');
      if (!added.length || seen.has(key)) continue;
      seen.add(key);
      looks.push({ title: String(look.title || '').slice(0, 40) || '추천 코디', reason: String(look.reason || '').slice(0, 300), item_ids: ids, added: added.map(x => x.id) });
    }
    return { ok: true, looks: looks.length ? looks.slice(0, 3) : [ruleLook()], ai: looks.length > 0 };
  } catch (e) { return fail(e); }
}

/** ① + ② 살까 말까: 새 옷 분석 → 겹치는 옷 · 같이 입을 옷 수 → 판단 */
export async function judgePurchase(form: FormData): Promise<AiResult<{ judgement: PurchaseJudgement }>> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  try {
    // 옷 분석 창에서 이미 분석했다면 그 값을 쓰고 AI를 다시 부르지 않는다
    const analysis = givenAnalysis(form.get('analysis')) ?? await analyzeForm(form);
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
    const ruleReason = [
      dups.length ? `겹치는 옷 ${dups.length}벌 (${dups.slice(0, 2).map(d => d.item.name).join(', ')})` : '겹치는 옷 없음',
      `같이 입을 수 있는 옷 ${pair.total}벌 (${pair.byRole.map(r => `${r.label} ${r.count}`).join(' · ')})`,
    ].join(' · ');

    let reason = ruleReason;
    if (aiEnabled()) {
      try {
        const facts: Part = { text: JSON.stringify({
          새_옷: brief(candidate), 판단: headline,
          겹치는_옷: dups.slice(0, 5).map(d => ({ ...brief(d.item), 정도: d.level === 'same' ? '거의 같음' : '비슷함', 이유: d.why })),
          같이_입을_옷_수: pair.byRole,
        }) };
        const r = await generateJson<{ reason: string }>([facts], { type: 'OBJECT', required: ['reason'], properties: { reason: { type: 'STRING' } } }, {
          system: '너는 개인 옷장 조언자다. 주어진 판단을 바꾸지 말고, 겹치는 옷과 같이 입을 옷 수를 근거로 3문장 이내 한국어 해요체로 이유를 쓴다. 없는 옷을 지어내지 않는다.',
        });
        if (r.reason?.trim()) reason = r.reason.trim().slice(0, 400);
      } catch { /* 규칙 설명으로 대신한다 */ }
    }
    return { ok: true, judgement: {
      analysis, verdict, headline, reason,
      duplicates: dups.slice(0, 6).map(d => ({ ...thumb(d.item), level: d.level, why: d.why })),
      pairing: { total: pair.total, byRole: pair.byRole.map(({ label, count }) => ({ label, count })), samples: pair.samples.slice(0, 6).map(thumb) },
    } };
  } catch (e) { return fail(e); }
}
