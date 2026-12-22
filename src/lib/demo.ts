import 'server-only';
// 시연용 계정이 보는 것: 관리자가 공개한(in_demo) 옷 · 룩북 · 상담 (docs/adr/0023).
// 행을 그대로 보내지 않고 여기서 고른 칸만 새로 담아 보낸다. 표나 결과에 칸이 더 생겨도 이 파일에 적기 전까지는 나가지 않는다.
// 구매처 · 구매일 · 메모 · 치수 · 상품 링크 · 원본 사진 · 고객 카드는 담지 않는다. 공개하는 일은 src/app/demo-actions.ts에서 한다.
import { adminAccount } from '@/lib/auth-server';
import { adminClient, BUCKET } from '@/lib/supabase/admin';
import { imgUrl } from '@/lib/img-url';
import { cleanExtras, type Extra } from '@/lib/example-items';
import { cleanFits } from '@/lib/fits';
import type { AiJob } from '@/lib/ai-jobs';
import { isShared } from '@/lib/supabase/owned';
import { readAll, type ConsultMessageRow, type ConsultView } from '@/lib/consults';
import { colorOf, type Attrs, type Item } from '@/lib/wardrobe';

type Obj = Record<string, unknown>;
const pick = (o: unknown, keys: readonly string[]): Obj => Object.fromEntries(keys.filter(k => (o as Obj | null)?.[k] !== undefined).map(k => [k, (o as Obj)[k]]));
const list = (v: unknown): Obj[] => (Array.isArray(v) ? v.filter(x => x && typeof x === 'object') as Obj[] : []);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

const ATTRS: (keyof Attrs)[] = ['subtype', 'color', 'point', 'season', 'tpo', 'mood', 'formality', 'pattern', 'material', 'length', 'fit', 'sleeve', 'neckline', 'category_detail', 'heel_height', 'sheerness', 'detail',
  'set_pieces', 'waist_rise', 'heel_shape', 'toe_shape', 'boot_height', 'bag_size', 'bag_strap', 'belt_width', 'wear_height', 'metal_color', 'motif', 'drop_length', 'pairing'];

/** 관리자가 공개한 행만 읽는다. 관리자 계정이 없으면 빈 목록 */
async function shown(table: 'clothes' | 'outfits' | 'consults', columns: string): Promise<Obj[]> {
  const admin = await adminAccount();
  if (!admin) return [];
  let q = adminClient().from(table).select(columns).eq('owner', admin.id).eq('in_demo', true);
  if (table === 'clothes') q = q.eq('prepared', true).eq('hidden', false);
  const { data, error } = await q.order(table === 'clothes' ? 'id' : table === 'outfits' ? 'created_at' : 'updated_at', { ascending: table === 'clothes' });
  if (error) throw new Error(`시연용에 공개한 것을 읽지 못했습니다: ${error.message}`);
  return data as unknown as Obj[];
}

export async function demoItems(): Promise<Item[]> {
  const rows = await shown('clothes', 'id,seg,name,option,image,bounds,fit,attrs') as unknown as Item[];
  return rows.filter(r => r.image).map(r => ({
    // 색은 구매 옵션에서 읽기도 하므로, 옵션 대신 찾은 색만 보낸다
    id: r.id, seg: r.seg, name: r.name, image: r.image, bounds: r.bounds, fit: r.fit, attrs: { ...pick(r.attrs, ATTRS), color: colorOf(r) } as Attrs, src: imgUrl(r.image!),
    option: '', shop: '', bought_at: null, source: 'shown', source_url: null, thumb_url: null, original: null, prepared: true, hidden: false,
  }));
}

export type DemoLook = { id: string; title: string; item_ids: number[]; reason: string; created_at: string; image: string | null; src?: string; extras?: Extra[] };
export async function demoLooks(): Promise<DemoLook[]> {
  const [rows, items] = await Promise.all([shown('outfits', 'id,title,item_ids,reason,created_at,image,extras'), demoItems()]);
  const visible = new Set(items.map(it => it.id));
  return rows.map(r => {
    const image = (r.image as string | null) ?? null, extras = cleanExtras(r.extras);
    return {
      id: r.id as string, title: r.title as string, reason: r.reason as string, created_at: r.created_at as string, image, ...(image ? { src: imgUrl(image) } : {}),
      item_ids: ((r.item_ids ?? []) as number[]).filter(id => visible.has(id)), ...(extras.length ? { extras } : {}),
    };
  });
}

/** 관리자의 책꽂이 권 · 표지 · 날마다의 룩. 공개한 룩만 남기고, 남는 룩이 없는 권은 이름도 보내지 않는다 */
export async function demoShelf(): Promise<{ showcase: unknown; volumes: unknown; days: unknown }> {
  const admin = await adminAccount();
  if (!admin) return { showcase: [], volumes: [], days: {} };
  const [{ data }, looks] = await Promise.all([adminClient().from('account_state').select('key,value').eq('owner', admin.id).in('key', ['showcase', 'volumes', 'look_days']), demoLooks()]);
  const visible = new Set(looks.map(l => l.id)), of = (key: string) => ((data ?? []).find(r => r.key === key)?.value ?? {}) as Obj;
  return {
    showcase: strings(of('showcase').ids).filter(id => visible.has(id)),
    volumes: list(of('volumes').volumes).map(v => ({ ...pick(v, ['id', 'title']), look_ids: strings(v.look_ids).filter(id => visible.has(id)) })).filter(v => v.look_ids.length),
    // 고른 이유와 고른 일정은 주인이 자기 일정을 보고 정한 것이라 보내지 않는다
    days: Object.fromEntries(Object.entries((of('look_days').days ?? {}) as Record<string, Obj>).filter(([, d]) => visible.has(d?.look as string)).map(([date, d]) => [date, pick(d, ['look'])])),
  };
}

// ── 상담 ─────────────────────────────────────────────
const INPUT = ['mode', 'title', 'name', 'request', 'question', 'memo', 'item_ids', 'base_ids', 'fill', 'model', 'body', 'hair', 'bangs', 'side', 'expression', 'background', 'background_note', 'time', 'pose', 'season', 'use', 'parent_id', 'held_from', 'stylist', 'images'] as const;
const inputOf = (i: Obj, consult: number): Obj => ({
  ...pick(i, INPUT), consult,
  ...(i.extras ? { extras: cleanExtras(i.extras) } : {}),
  ...(i.candidates ? { candidates: list(i.candidates).map(c => pick(c, ['name'])) } : {}),
  ...(i.appeal ? { appeal: pick(i.appeal, ['of', 'verdict', 'headline', 'reason', 'text', 'not_dup']) } : {}),
  // 착용컷 비교에 맡긴 착용컷 (사진은 images)
  ...(i.shots ? { shots: list(i.shots).map(s => ({ ...pick(s, ['title', 'item_ids', 'job', 'look_id']), ...(s.extras ? { extras: cleanExtras(s.extras) } : {}) })) } : {}),
  log: list(i.log).map(l => pick(l, ['at', 'ev'])),
});
const looksOf = (v: unknown) => list(v).map(l => ({ ...pick(l, ['title', 'reason', 'item_ids', 'best']), ...(l.extras ? { extras: cleanExtras(l.extras) } : {}), ...(l.fits ? { fits: cleanFits(l.fits) } : {}) }));
const dupsOf = (v: unknown) => list(v).map(d => pick(d, ['id', 'level', 'why']));
const candidateOf = (v: unknown) => (v ? { candidate: { ...pick(v, ['name', 'seg', 'subtype', 'image', 'bounds']), attrs: pick((v as Obj).attrs, ATTRS) } } : {});
/** 종류마다 화면에 쓰는 결과 칸만 담는다. 여기 없는 종류의 의뢰는 보이지 않는다 */
const RESULT: Partial<Record<AiJob['kind'], (r: Obj) => Obj>> = {
  outfit: r => ({ looks: looksOf(r.looks) }),
  look_image: r => ({ ...pick(r, ['image', 'comment', 'item_ids', 'look_id']), ...(r.extras ? { extras: cleanExtras(r.extras) } : {}) }),
  purchase: r => ({ ...pick(r, ['name', 'seg', 'subtype', 'option', 'verdict', 'headline', 'reason', 'pair_ids', 'checks']), ...(r.attrs ? { attrs: pick(r.attrs, ATTRS) } : {}), duplicates: dupsOf(r.duplicates), ...candidateOf(r.candidate), ...(r.looks ? { looks: looksOf(r.looks) } : {}) }),
  compare: r => ({ ...pick(r, ['pick', 'headline', 'reason', 'checks']), options: list(r.options).map(o => ({ ...pick(o, ['name', 'seg', 'subtype', 'verdict', 'why']), duplicates: dupsOf(o.duplicates) })), ...candidateOf(r.candidate), ...(r.looks ? { looks: looksOf(r.looks) } : {}) }),
  question: r => ({
    ...pick(r, ['answer', 'points', 'item_ids']), ...(r.review ? { review: pick(r.review, ['good', 'improve', 'etc']) } : {}),
    ...(r.shots ? { shots: { ...pick(r.shots, ['pick', 'notes']), ...(Array.isArray((r.shots as Obj).fits) ? { fits: ((r.shots as Obj).fits as unknown[]).map(f => cleanFits(f)) } : {}) } } : {}),
    ...(r.checkup ? { checkup: { worn: [], idle: [], ...pick(r.checkup, ['worn', 'idle']), gaps: list((r.checkup as Obj).gaps).map(g => pick(g, ['want', 'why'])) } } : {}),
  }),
  pressing: r => ({ ...pick(r, ['clothes_id', 'seg', 'subtype', 'name', 'image', 'applied', 'mode', 'held', 'owner_keys']), attrs: pick(r.attrs, ATTRS) }),
};

const MESSAGE = ['points', 'rows', 'step', 'sentAt', 'fromJob', 'intent', 'menu', 'picks', 'stages'] as const;
/** 확인 전표의 「일정」은 관리자의 달력에서 온 글이라 이름 대신 수만 보낸다 */
const rowsOf = (v: unknown) => (Array.isArray(v) ? v : []).filter(Array.isArray).map(([k, t]) => [k, k === '일정' ? `달력 일정 ${String(t).split(' / ').length}개` : t]);
const messageOf = (m: ConsultMessageRow): ConsultMessageRow => ({
  id: m.id, consult_id: m.consult_id, by: m.by, text: m.text, job_id: m.job_id, created_at: m.created_at,
  // 첨부의 주소(상품 링크 · 쇼핑몰 사진)는 빼고 종류와 이름만 남긴다. 올린 사진은 의뢰의 사진으로 다시 채워진다
  data: { ...pick(m.data, MESSAGE), ...(m.data?.rows ? { rows: rowsOf(m.data.rows) } : {}), ...(m.data?.attach ? { attach: list(m.data.attach).map(a => ({ ...pick(a, ['kind', 'label', 'ids', 'id', 'pic']), ...(a.extras ? { extras: cleanExtras(a.extras) } : {}) })) } : {}) },
});

/** 공개한 상담의 대화와 끝난 의뢰. 치수가 적히는 고객 카드 말은 뺀다 */
export async function demoConsults(): Promise<{ consults: ConsultView[]; jobs: AiJob[] }> {
  const rows = await shown('consults', 'id,title,stylist,created_at,updated_at');
  const admin = await adminAccount();
  if (!rows.length || !admin) return { consults: [], jobs: [] };
  const ids = rows.map(r => r.id as number), client = adminClient();
  const jobs = () => client.from('ai_jobs').select('id,kind,status,input,image,result,created_at,updated_at').eq('owner', admin.id).eq('status', 'done');
  // 상담 번호가 없는 예전 의뢰는 첫 의뢰의 번호가 상담 번호다
  const [msgs, linked, first] = await Promise.all([
    readAll<ConsultMessageRow>((from, to) => client.from('consult_messages').select('*').in('consult_id', ids).in('by', ['me', 'stylist']).order('id').range(from, to)),
    jobs().in('input->>consult', ids.map(String)), jobs().in('id', ids).is('input->>consult', null),
  ]);
  const error = msgs.error ?? linked.error ?? first.error;
  if (error) throw new Error(`시연용에 공개한 상담을 읽지 못했습니다: ${error.message}`);
  const found = [...(linked.data ?? []), ...(first.data ?? [])] as AiJob[];
  return {
    consults: rows.map(r => ({ ...(r as unknown as ConsultView), messages: msgs.data.filter(m => m.consult_id === r.id).map(messageOf) })),
    jobs: found.filter(j => RESULT[j.kind] && j.result && j.input.mode !== 'hold').sort((a, b) => b.id - a.id).map(j => ({
      id: j.id, kind: j.kind, status: 'done', input: inputOf(j.input, Number(j.input.consult) || j.id), image: j.image, result: RESULT[j.kind]!(j.result!), error: '', created_at: j.created_at, updated_at: j.updated_at,
    })),
  };
}

// ── 사진 ─────────────────────────────────────────────
// 화면 하나가 사진을 수십 장 부르므로 공개한 사진의 목록을 잠깐 기억한다. 공개를 거두면 늦어도 이 시간 뒤에는 나가지 않는다
const KEEP_MS = 30_000;
let photos: { paths: Promise<Set<string>>; until: number } | null = null;
async function shownPaths(): Promise<Set<string>> {
  const [items, looks, { jobs }] = await Promise.all([demoItems(), demoLooks(), demoConsults()]);
  return new Set([
    ...items.map(it => it.image), ...looks.map(l => l.image),
    ...jobs.flatMap(j => [j.image, ...strings(j.input.images), j.result?.image, (j.result?.candidate as Obj | undefined)?.image]),
  ].filter((p): p is string => typeof p === 'string' && p.startsWith('products/')));
}
/** 공개한 옷 · 룩 · 상담에 나오는 사진만 내려받는다 */
export async function demoPhoto(path: string): Promise<Blob | null> {
  // 샘플 옷은 누구의 것도 아니어서 모든 계정이 본다 (매장 안내)
  if (isShared(path)) return (await adminClient().storage.from(BUCKET).download(path)).data;
  if (!photos || photos.until < Date.now()) {
    const paths = shownPaths();
    photos = { paths, until: Date.now() + KEEP_MS };
    paths.catch(() => { photos = null; });
  }
  if (!(await photos.paths).has(path)) return null;
  return (await adminClient().storage.from(BUCKET).download(path)).data;
}
