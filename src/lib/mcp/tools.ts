import 'server-only';
// ChatGPT에 연결하는 MCP 도구. 분석·추천은 ChatGPT가 하고, 여기서는 옷장 데이터를 읽고 쓴다.
// 접근 토큰은 주인에게만 발급되므로 모든 도구는 주인 권한으로 동작한다. 삭제 도구는 두지 않는다.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { supabaseEnabled } from '@/lib/supabase/admin';
import { ownedDb } from '@/lib/supabase/owned';
import { ATTR_OPTIONS, isMulti } from '@/lib/attr-options';
import { cleanAttrs, OPTION_KEYS } from '@/lib/clean-attrs';
import { addToInbox } from '@/lib/inbox';
import { CATS, SUBTYPES, cat, colorOf, floorOf, inSeason, validSubtype, type Attrs, type Item, type Seg } from '@/lib/wardrobe';
import { fetchProductImage, readProductLink } from '@/lib/ai/product-link';
import { HOLD_NOTE_MAX, HOLD_STAGES, isCandidateId, MAX_REFS, jobOfCandidate } from '@/lib/candidate';
import { heldByIds, holdFromPhoto, listHeld, rejudgeHeld, setHeldVerdict, updateHeld } from '@/lib/holding';
import { listMisfits, misfitFromClothes, misfitFromHeld, restingReasons } from '@/lib/misfits';
import { MISFIT_NOTE_MAX, MISFIT_REASONS } from '@/lib/misfit-options';
import { BODY_FIELDS, MEASURE_KEYS } from '@/lib/measures';
import { fitProfile } from '@/lib/worker-wardrobe';

const SEGS = CATS.map(c => c[0]) as [Seg, ...Seg[]];
const SEG_HELP = CATS.map(c => `${c[0]}=${c[1]}`).join(', ');
const MAX_IMAGE = 1_000_000;
const MEASURE_HELP: Record<(typeof MEASURE_KEYS)[number], string> = {
  m_length: '총장 (상의는 어깨 가장 높은 점부터 밑단, 하의는 허리부터 밑단)', m_chest: '가슴 단면 (상의 · 아우터 · 원피스)', m_shoulder: '어깨 너비', m_sleeve: '소매 길이',
  m_waist: '허리 단면 (하의)', m_thigh: '허벅지 단면 (하의)', m_rise: '밑위 (하의)',
};
const STAGES = HOLD_STAGES.map(([k]) => k) as ['thinking', 'asking', 'ordered'];
const STAGE_HELP = HOLD_STAGES.map(([k, l]) => `${k}=${l}`).join(', ');
const REASONS = [...MISFIT_REASONS] as [string, ...string[]];

const text = (data: unknown): CallToolResult => ({ content: [{ type: 'text', text: typeof data === 'string' ? data : JSON.stringify(data) }] });
const fail = (message: string): CallToolResult => ({ isError: true, content: [{ type: 'text', text: message }] });

async function db() {
  if (!supabaseEnabled()) throw new Error('Supabase가 설정되지 않아 옷장 데이터를 사용할 수 없습니다.');
  return ownedDb();
}

/** 도구 오류를 ChatGPT가 읽을 수 있는 결과로 바꾼다 */
const safe = <A,>(fn: (args: A) => Promise<CallToolResult>) => async (args: A) => {
  try { return await fn(args); } catch (e) { return fail(e instanceof Error ? e.message : '알 수 없는 오류가 발생했습니다.'); }
};

const attrsShape: Record<string, z.ZodOptional<z.ZodString>> = Object.fromEntries([
  ...OPTION_KEYS.map(k => {
    const o = ATTR_OPTIONS[k];
    return [k, z.string().optional().describe(`${o.label}${isMulti(k) ? ' (여러 개는 쉼표로 구분)' : ''}. 선택지: ${o.values.join(', ')}`)];
  }),
  ['notes', z.string().optional().describe('선택지에 없는 세부 내용 (300자 이내)')],
  // 실측(cm)과 기준 옷 표시 (src/lib/measures.ts, 이슈 #152). 숫자가 아니면 저장하지 않는다
  ...MEASURE_KEYS.map(k => [k, z.string().optional().describe(`실측 cm 숫자. ${MEASURE_HELP[k]}`)]),
  ['fit_ref', z.string().optional().describe("잘 맞는 기준 옷이면 '1', 아니면 빈 문자열")],
]);
const attrsSchema = z.object(attrsShape).describe('옷 속성. 선택지에 없는 값은 저장하지 않고 notes에 적는다.');

/** 목록용 요약 (빈 값은 뺀다) */
function brief(it: Item) {
  const a = it.attrs;
  return Object.fromEntries(Object.entries({
    id: it.id, seg: it.seg, subtype: a.subtype, name: it.name, color: colorOf(it), season: a.season, tpo: a.tpo, mood: a.mood,
    material: a.material, fit: a.fit, length: a.length, hidden: it.hidden || undefined,
  }).filter(([, v]) => v !== undefined && v !== ''));
}

async function allItems(): Promise<Item[]> {
  const { data, error } = await (await db()).from('clothes').select('*').order('id');
  if (error) throw new Error('옷 목록을 불러오지 못했습니다: ' + error.message);
  return data as Item[];
}

async function getOne(id: number): Promise<Item> {
  const { data, error } = await (await db()).from('clothes').select('*').eq('id', id).maybeSingle();
  if (error) throw new Error('옷 정보를 불러오지 못했습니다: ' + error.message);
  if (!data) throw new Error(`id ${id} 옷이 없습니다.`);
  return data as Item;
}

export function buildServer() {
  const server = new McpServer({ name: 'maison-eun-wardrobe', version: '1.0.0' }, {
    instructions: [
      'Maison Eun 개인 옷장 서비스다. 옷은 중분류(seg)·소분류(subtype)·속성(attrs)으로 정리되어 있다.',
      '옷을 등록하거나 속성을 고칠 때는 먼저 get_wardrobe_schema로 선택지를 확인하고, 선택지 안의 값만 쓴다.',
      '코디를 추천할 때는 search_items로 후보를 고르고, 필요하면 get_item으로 사진을 확인한 뒤 save_look으로 저장한다. resting이 붙은 옷은 주인이 지금 입지 않아 수거함에 둔 옷이라 주인이 고르지 않으면 쓰지 않는다.',
      '살까 말까 고민하는 옷은 찜해 둔다(hold_item). 찜한 옷과 지난번 맞지 않았던 옷은 list_hold로, 주인의 체형 · 치수와 기준 옷의 실측은 get_fit_profile로 본다.',
      '대화에서 판정을 내리거나 판매자 답 · 실측을 알게 되면 update_hold로 남긴다. 받아 보니 맞지 않은 옷은 record_misfit으로 까닭을 남긴다. 이 기록은 앱의 다음 구매 상담 근거가 된다.',
    ].join('\n'),
  });

  server.registerTool('get_wardrobe_schema', {
    title: '옷장 분류·속성 선택지',
    description: '중분류(seg)와 소분류(subtype), 속성(attrs)별 선택지를 돌려준다. 등록·수정 전에 확인한다.',
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, safe(async () => text({
    segs: CATS.map(([seg, label, floor]) => ({ seg, label, floor, subtypes: SUBTYPES[seg] })),
    attrs: Object.fromEntries(OPTION_KEYS.map(k => [k, { label: ATTR_OPTIONS[k].label, multi: isMulti(k), values: ATTR_OPTIONS[k].values }])),
    notes: '선택지에 없는 세부 내용은 attrs.notes에 적는다. 계절 여러 개는 쉼표로 넣으면 저장 형식(봄·가을)으로 바뀐다.',
  })));

  server.registerTool('search_items', {
    title: '옷장 검색',
    description: '옷장의 옷을 조건으로 찾는다. 조건을 비우면 전체 목록을 요약해서 돌려준다.',
    inputSchema: {
      query: z.string().optional().describe('상품명·옵션·쇼핑몰·속성에 들어 있는 글자'),
      seg: z.enum(SEGS).optional().describe(`중분류. ${SEG_HELP}`),
      subtype: z.string().optional().describe('소분류 (예: 블라우스, 스커트)'),
      color: z.string().optional().describe('색상 (예: 블랙, 아이보리)'),
      season: z.string().optional().describe('계절: 봄, 여름, 가을, 겨울'),
      tpo: z.string().optional().describe('용도 (예: 데일리, 출근/오피스)'),
      mood: z.string().optional().describe('분위기 (예: 로맨틱, 미니멀)'),
      include_hidden: z.boolean().optional().describe('목록에서 지운 옷도 포함할지 (기본 false)'),
      limit: z.number().int().min(1).max(500).optional().describe('최대 개수 (기본 300)'),
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, safe(async (q) => {
    const words = (q.query || '').toLowerCase().split(/\s+/).filter(Boolean);
    const found = (await allItems()).filter(it => {
      const a = it.attrs;
      if (!q.include_hidden && it.hidden) return false;
      if (q.seg && it.seg !== q.seg) return false;
      if (q.subtype && a.subtype !== q.subtype) return false;
      if (q.color && !colorOf(it).includes(q.color)) return false;
      if (q.season && !inSeason(a, q.season)) return false;
      if (q.tpo && !(a.tpo || '').includes(q.tpo)) return false;
      if (q.mood && !(a.mood || '').includes(q.mood)) return false;
      if (words.length) {
        const hay = [it.name, it.option, it.shop, ...Object.values(a)].join(' ').toLowerCase();
        if (!words.every(w => hay.includes(w))) return false;
      }
      return true;
    });
    const limit = q.limit ?? 300;
    // resting: 수거함에 둔 옷의 까닭 (지금 입지 않는 옷, 이슈 #180)
    const resting = await restingReasons();
    return text({ total: found.length, items: found.slice(0, limit).map(it => ({ ...brief(it), ...(resting.has(it.id) ? { resting: resting.get(it.id) } : {}) })), truncated: found.length > limit || undefined });
  }));

  server.registerTool('get_item', {
    title: '옷 상세',
    description: '옷 하나의 전체 정보와 상품 사진을 돌려준다.',
    inputSchema: { id: z.number().int().describe('옷 id') },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, safe(async ({ id }) => {
    const it = await getOne(id);
    const info = {
      id: it.id, seg: it.seg, seg_label: cat(it.seg)?.[1], floor: floorOf(it), name: it.name, option: it.option, shop: it.shop,
      bought_at: it.bought_at, source: it.source, source_url: it.source_url || undefined, attrs: it.attrs, hidden: it.hidden,
    };
    const result = text(info);
    if (it.image) {
      const { data } = await (await db()).files.download(it.image);
      if (data && data.size <= MAX_IMAGE) {
        result.content.push({ type: 'image', data: Buffer.from(await data.arrayBuffer()).toString('base64'), mimeType: data.type || 'image/png' });
      }
    }
    return result;
  }));

  server.registerTool('list_looks', {
    title: '저장한 코디',
    description: '룩북에 저장한 코디를 최신순으로 돌려준다. 코디마다 옷 id와 이름이 들어 있다.',
    inputSchema: { limit: z.number().int().min(1).max(100).optional().describe('최대 개수 (기본 30)') },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, safe(async ({ limit }) => {
    const { data, error } = await (await db()).from('outfits').select('id,title,item_ids,reason,mood,created_at')
      .order('created_at', { ascending: false }).limit(limit ?? 30);
    if (error) throw new Error('코디를 불러오지 못했습니다: ' + error.message);
    const looks = data as { id: string; title: string; item_ids: number[]; reason: string; mood: string; created_at: string }[];
    const ids = [...new Set(looks.flatMap(l => l.item_ids))];
    const names = new Map<number, string>();
    if (ids.length) {
      const { data: rows } = await (await db()).from('clothes').select('id,name').in('id', ids);
      for (const r of (rows ?? []) as { id: number; name: string }[]) names.set(r.id, r.name);
      if (ids.some(isCandidateId)) for (const it of await heldByIds(ids)) names.set(it.id, it.name);
    }
    return text(looks.map(l => ({ ...l, items: l.item_ids.map(id => ({ id, name: names.get(id) ?? '(없는 옷)' })) })));
  }));

  server.registerTool('read_product_link', {
    title: '상품 링크 읽기',
    description: '쇼핑몰 상품 링크에서 상품명·설명·대표 사진을 읽어 온다. 옷을 분석하거나 살까 말까 판단할 때 쓴다.',
    inputSchema: { url: z.string().describe('https 상품 주소') },
    annotations: { readOnlyHint: true, openWorldHint: true },
  }, safe(async ({ url }) => {
    const page = await readProductLink(url);
    const result = text({ url: page.url, title: page.title, description: page.description, image_url: page.image_url });
    const img = page.image && 'inlineData' in page.image ? page.image.inlineData : null;
    if (img && img.data.length * 0.75 <= MAX_IMAGE) result.content.push({ type: 'image', data: img.data, mimeType: img.mimeType });
    return result;
  }));

  server.registerTool('register_item', {
    title: '옷 등록',
    description: '새 옷을 옷장에 등록한다. 상품 사진은 image_url로 받거나, 없으면 source_url 상품 페이지의 대표 사진을 쓴다. 사진은 상품컷 대기열에 들어가고, PC의 자동 등록이 규칙대로 상품컷을 만들면, 주인이 앱의 컨시어지에서 확인한 뒤 진열장에 표시된다. 넣은 attrs는 자동 등록의 분석 값보다 우선하고, 비워 둔 속성은 자동 등록이 채운다.',
    inputSchema: {
      name: z.string().min(1).max(200).describe('상품명'),
      seg: z.enum(SEGS).describe(`중분류. ${SEG_HELP}`),
      subtype: z.string().optional().describe('소분류. get_wardrobe_schema의 subtypes 중 하나'),
      option: z.string().max(200).optional().describe('구매 옵션 (색·사이즈)'),
      shop: z.string().max(100).optional().describe('쇼핑몰 이름'),
      source_url: z.string().optional().describe('상품 페이지 주소 (https)'),
      image_url: z.string().optional().describe('상품 사진 주소 (https, PNG·JPG·WebP)'),
      attrs: attrsSchema.optional(),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  }, safe(async (p) => {
    const sourceUrl = /^https:\/\//.test(p.source_url || '') ? p.source_url!.slice(0, 1000) : '';
    let imageUrl = p.image_url;
    if (!imageUrl && sourceUrl) imageUrl = (await readProductLink(sourceUrl)).image_url;
    if (!imageUrl) return fail('상품 사진이 필요합니다. image_url이나 대표 사진이 있는 source_url을 넣어 주세요.');
    const { buf, type } = await fetchProductImage(imageUrl);
    const r = await addToInbox({
      image: { buf, type }, source: 'link', seg: p.seg, subtype: p.subtype, name: p.name, option: p.option, shop: p.shop,
      source_url: sourceUrl, attrs: p.attrs ?? {},
    });
    return text({ ok: true, id: r.id, status: '상품컷 대기', dropped: r.dropped.length ? r.dropped : undefined });
  }));

  server.registerTool('update_item', {
    title: '옷 정보 수정',
    description: '옷의 이름·분류·옵션·속성을 고친다. attrs는 넣은 키만 바뀌고, 빈 문자열을 넣으면 그 속성을 지운다.',
    inputSchema: {
      id: z.number().int().describe('옷 id'),
      name: z.string().min(1).max(200).optional(),
      seg: z.enum(SEGS).optional().describe(`중분류. ${SEG_HELP}`),
      subtype: z.string().optional().describe('소분류. 빈 문자열이면 지운다'),
      option: z.string().max(200).optional(),
      shop: z.string().max(100).optional(),
      attrs: attrsSchema.optional(),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, safe(async (p) => {
    const it = await getOne(p.id);
    const seg = p.seg ?? it.seg, name = p.name?.trim() || it.name;
    const merged: Record<string, string> = { ...(it.attrs as Record<string, string>) };
    if (p.subtype !== undefined) merged.subtype = p.subtype;
    const { attrs, dropped } = cleanAttrs(p.attrs ?? {}, { seg, name, attrs: merged as Attrs });
    Object.assign(merged, attrs);
    merged.subtype = validSubtype(seg, merged.subtype || '');
    const { error } = await (await db()).from('clothes').update({
      name, seg, option: p.option?.trim() ?? it.option, shop: p.shop?.trim() ?? it.shop,
      attrs: Object.fromEntries(Object.entries(merged).filter(([, v]) => v)), updated_at: new Date().toISOString(),
    }).eq('id', p.id);
    if (error) throw new Error('옷 정보를 저장하지 못했습니다: ' + error.message);
    return text({ ok: true, id: p.id, dropped: dropped.length ? dropped : undefined });
  }));

  server.registerTool('save_look', {
    title: '코디 저장',
    description: '옷 조합을 룩북에 코디로 저장한다.',
    inputSchema: {
      title: z.string().min(1).max(80).describe('코디 이름'),
      item_ids: z.array(z.number().int()).min(1).max(12).describe('코디에 들어가는 옷 id'),
      reason: z.string().max(500).optional().describe('이렇게 고른 이유'),
      mood: z.string().max(40).optional().describe('분위기 (예: 로맨틱)'),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  }, safe(async (p) => {
    const ids = [...new Set(p.item_ids)];
    const { data: rows, error: readError } = await (await db()).from('clothes').select('id').in('id', ids).eq('hidden', false);
    if (readError) throw new Error('옷을 확인하지 못했습니다: ' + readError.message);
    const found = new Set((rows as { id: number }[]).map(r => r.id));
    const missing = ids.filter(id => !found.has(id));
    if (missing.length) return fail(`옷장에 없는 id가 있습니다: ${missing.join(', ')}`);
    const { data, error } = await (await db()).from('outfits')
      .insert({ title: p.title.trim(), item_ids: ids, reason: (p.reason || '').trim(), mood: (p.mood || '').trim(), mode: 'look' }).select('id').single();
    if (error) throw new Error('코디를 저장하지 못했습니다: ' + error.message);
    return text({ ok: true, id: data.id });
  }));

  // ── 구매 고민 (이슈 #161): 찜한 옷 · 판정 · 맞지 않은 옷 기록 · 체형 ──────
  // 이 서버의 접근 토큰은 주인에게만 발급되므로 쓰기 도구도 주인 권한이다 (구경용 비밀번호로는 연결할 수 없다)

  server.registerTool('list_hold', {
    title: '찜한 옷과 맞지 않았던 옷',
    description: '찜한 옷(살까 고민하는, 아직 사지 않은 옷)과 진행 · 메모 · 판정, 받아 보니 맞지 않았던 옷의 기록을 돌려준다. hold_id는 다른 찜 도구에 넘기는 번호다.',
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, safe(async () => {
    const [held, misfits] = await Promise.all([listHeld(), listMisfits()]);
    return text({
      hold: held.map(it => ({
        hold_id: jobOfCandidate(it.id), name: it.name, seg: it.seg, subtype: it.attrs.subtype || undefined, stage: it.hold.stage,
        notes: it.hold.notes || undefined, refs: it.hold.refs.length ? it.hold.refs : undefined, source_url: it.hold.source_url || undefined,
        verdict: it.hold.verdict ? { verdict: it.hold.verdict.verdict, headline: it.hold.verdict.headline } : undefined, judging: it.hold.judging ? true : undefined,
      })),
      misfits: misfits.map(m => ({ name: m.name, kind: m.subtype || m.seg, reasons: m.reasons, note: m.note || undefined, returned: m.returned, at: m.at.slice(0, 10) })),
    });
  }));

  server.registerTool('get_fit_profile', {
    title: '체형 · 기준 옷 실측',
    description: '주인의 체형(키 · 상의 사이즈 · 허리 inch · 신발 · 옷 종류별 치수 cm)과, 잘 맞는 기준 옷으로 표시한 옷의 실측(cm)을 돌려준다. 판매자 실측과 견줄 때 쓴다.',
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, safe(async () => {
    const body = await fitProfile();
    const refs = (await allItems()).filter(it => !it.hidden && it.attrs.fit_ref === '1').map(it => ({
      id: it.id, name: it.name, seg: it.seg, subtype: it.attrs.subtype || undefined,
      measures: Object.fromEntries(MEASURE_KEYS.map(k => [k, Number(it.attrs[k])]).filter(([, v]) => v)),
    }));
    return text({ body, body_fields: BODY_FIELDS, fit_refs: refs });
  }));

  server.registerTool('hold_item', {
    title: '찜하기',
    description: '살까 고민하는 옷을 찜해 둔다. 상품 사진은 image_url로 받거나, 없으면 source_url 상품 페이지의 대표 사진을 쓴다. PC 작업자가 상품컷을 만든 뒤 찜한 옷에 담기므로 바로 보이지 않을 수 있다.',
    inputSchema: {
      name: z.string().min(1).max(100).describe('상품 이름'),
      source_url: z.string().optional().describe('상품 페이지 주소 (https)'),
      image_url: z.string().optional().describe('상품 사진 주소 (https, PNG·JPG·WebP)'),
      stage: z.enum(STAGES).optional().describe(`진행. ${STAGE_HELP}`),
      notes: z.string().max(HOLD_NOTE_MAX).optional().describe('대화에서 알게 된 것 (실측 · 판매자 답 · 판정 근거)'),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
  }, safe(async (p) => {
    const sourceUrl = /^https:\/\//.test(p.source_url || '') ? p.source_url!.slice(0, 1000) : '';
    let imageUrl = p.image_url;
    if (!imageUrl && sourceUrl) imageUrl = (await readProductLink(sourceUrl)).image_url;
    if (!imageUrl) return fail('상품 사진이 필요합니다. image_url이나 대표 사진이 있는 source_url을 넣어 주세요.');
    const image = await fetchProductImage(imageUrl);
    const id = await holdFromPhoto({ name: p.name, image, source_url: sourceUrl, stage: p.stage, notes: p.notes });
    return text({ ok: true, hold_id: id, status: '상품컷을 만든 뒤 찜한 옷에 담깁니다' });
  }));

  server.registerTool('update_hold', {
    title: '찜한 옷 기록 고치기',
    description: '찜한 옷의 진행 · 메모 · 참고 링크를 고치고, 대화에서 낸 판정을 남긴다. 넣은 칸만 바뀐다. append_notes는 지금 메모 뒤에 한 줄로 덧붙인다.',
    inputSchema: {
      hold_id: z.number().int().describe('list_hold의 hold_id'),
      stage: z.enum(STAGES).optional().describe(`진행. ${STAGE_HELP}`),
      notes: z.string().max(HOLD_NOTE_MAX).optional().describe('메모 전체를 바꾼다'),
      append_notes: z.string().max(300).optional().describe('메모 뒤에 덧붙일 한 줄 (예: 판매자 실측 총장 53cm)'),
      refs: z.array(z.string()).max(MAX_REFS).optional().describe('참고 링크 전체 (같은 옷으로 보이는 다른 글, https)'),
      verdict: z.enum(['buy', 'think', 'skip']).optional().describe('대화에서 낸 판정: buy=사도 좋다, think=한 번 더 생각, skip=넘긴다'),
      headline: z.string().max(60).optional().describe('판정 한 줄 (verdict와 함께)'),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  }, safe(async (p) => {
    const it = (await listHeld()).find(x => jobOfCandidate(x.id) === p.hold_id);
    if (!it) return fail(`hold_id ${p.hold_id} 옷이 찜한 옷에 없습니다. list_hold로 확인해 주세요.`);
    const notes = p.append_notes ? [p.notes ?? it.hold.notes, p.append_notes.trim()].filter(Boolean).join('\n') : p.notes;
    await updateHeld(p.hold_id, { stage: p.stage, notes, refs: p.refs });
    if (p.verdict) await setHeldVerdict(p.hold_id, 0, { verdict: p.verdict, headline: (p.headline || '').trim() });
    return text({ ok: true, hold_id: p.hold_id });
  }));

  server.registerTool('rejudge_hold', {
    title: '찜한 옷 판정 다시 맡기기',
    description: '찜한 옷을 앱의 컨시어지 구매 상담(103 프라이빗 상담실)에 다시 맡긴다. 지금 상품컷과 메모 · 참고 링크로 PC 작업자가 옷장과 견줘 판정한다.',
    inputSchema: { hold_id: z.number().int().describe('list_hold의 hold_id') },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  }, safe(async ({ hold_id }) => text({ ok: true, job_id: await rejudgeHeld(hold_id), status: '컨시어지에서 판정을 준비합니다' })));

  server.registerTool('record_misfit', {
    title: '맞지 않은 옷 기록',
    description: '받아 보니 맞지 않은 옷의 까닭을 남긴다. 옷장 옷이면 clothes_id, 찜한 옷이면 hold_id 중 하나를 넣는다. returned가 true면 옷장 옷은 진열에서 내리고(복원 가능), 찜한 옷은 찜에서 뺀다. false면 옷장 옷은 그대로, 찜한 옷은 옷장에 들인다.',
    inputSchema: {
      clothes_id: z.number().int().optional().describe('옷장 옷 id'),
      hold_id: z.number().int().optional().describe('찜한 옷의 hold_id'),
      reasons: z.array(z.enum(REASONS)).max(REASONS.length).describe(`맞지 않은 점: ${MISFIT_REASONS.join(', ')}`),
      note: z.string().max(MISFIT_NOTE_MAX).optional().describe('자세히 (예: 퍼가 빈약하고 밑단이 골반 아래로 내려온다)'),
      returned: z.boolean().describe('반품했는지'),
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
  }, safe(async (p) => {
    if ((p.clothes_id == null) === (p.hold_id == null)) return fail('clothes_id와 hold_id 중 하나만 넣어 주세요.');
    const report = { reasons: p.reasons, note: p.note ?? '', returned: p.returned };
    if (p.clothes_id != null) { const m = await misfitFromClothes(p.clothes_id, report); return text({ ok: true, record: m.id }); }
    const r = await misfitFromHeld(p.hold_id!, report);
    return text({ ok: true, record: r.misfit.id, clothes_id: r.clothesId });
  }));

  return server;
}
