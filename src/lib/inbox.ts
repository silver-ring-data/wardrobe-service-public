import { archiveMessage } from '@/lib/archive-error';
import 'server-only';
// 상품컷 대기열. 새 옷은 어디서 들어오든(앱 등록 창·ChatGPT·PC 감시 폴더) 원본만 올려 대기열에 넣고,
// PC의 자동 등록 스크립트가 규칙대로 상품컷을 만들면 stageInbox로 저장만 하고(확인 대기), 주인이 컨시어지에서 확인하면 applyStaged로 진열한다.
import { supabaseEnabled } from '@/lib/supabase/admin';
import { ownedDb } from '@/lib/supabase/owned';
import { createJob } from '@/lib/ai-jobs';
import { cleanAttrs } from '@/lib/clean-attrs';
import { normalizeCut, shrinkOriginal } from '@/lib/cut';
import { CATS, isPendingCut, validSubtype, type Item, type Seg } from '@/lib/wardrobe';
import { STYLING_LABELS, stylingFields } from '@/lib/styling-fields';
import { MEMO_MAX } from '@/lib/say-limits';

export const INBOX_PREFIX = 'products/inbox/';
/** 이름 없이 맡긴 옷의 임시 이름 */
const PENDING_NAME = '상품컷 대기 중인 옷';
const IMAGE_TYPE = /^image\/(png|jpeg|webp)$/;
const MAX_ORIGINAL = 8 * 1024 * 1024;

export class InboxError extends Error {}
export const isSeg = (s: string): s is Seg => CATS.some(c => c[0] === s);
export const isPending = isPendingCut;

async function db() {
  if (!supabaseEnabled()) throw new InboxError('아카이브에 연결되지 않아 새 옷을 받을 수 없어요.');
  return ownedDb();
}

export type NewPiece = {
  image: { buf: Buffer | Blob; type: string };
  /** 함께 맡긴 참고 사진 (사이즈표 · 다른 각도, 최대 4장). 맡김 작업의 input.photos에 경로로 둔다 */
  photos?: { buf: Buffer | Blob; type: string }[];
  source: 'photo' | 'link';
  seg?: string;
  subtype?: string;
  name?: string;
  option?: string;
  shop?: string;
  source_url?: string;
  attrs?: Record<string, string | undefined>;
  /** 구매일 YYYY-MM-DD. 형식이 다르면 비워 둔다 */
  bought_at?: string;
  /** 등록하는 사람이 남긴 메모. 자동 등록 스크립트가 분석할 때 참고한다 */
  memo?: string;
  /** 컨시어지 상담 번호. 상담에서 맡겼으면 프레싱 룸 맡김 작업의 input.consult에 둔다 */
  consult?: number;
};

/** 원본을 올리고 대기 상태(prepared=false)로 옷을 추가한다. 분류를 모르면 상의로 두고 자동 등록이 고친다 */
/** id: 옷 번호, job: 프레싱 룸 맡김 작업 번호 */
export async function addToInbox(p: NewPiece): Promise<{ id: number; path: string; dropped: string[]; job: number }> {
  if (!IMAGE_TYPE.test(p.image.type)) throw new InboxError('PNG · JPG · WebP 사진만 올릴 수 있어요.');
  const size = p.image.buf instanceof Blob ? p.image.buf.size : p.image.buf.length;
  if (size > MAX_ORIGINAL) throw new InboxError('사진은 8MB 이하만 올릴 수 있어요.');
  const seg: Seg = p.seg && isSeg(p.seg) ? p.seg : 'top';
  const name = (p.name || '').trim().slice(0, 200) || PENDING_NAME;
  const { attrs, dropped } = cleanAttrs(p.attrs ?? {}, { seg, name, attrs: { subtype: p.subtype } });
  const subtype = validSubtype(seg, p.subtype || '');
  const memo = (p.memo || '').trim().slice(0, MEMO_MAX);
  if (memo) attrs.notes = memo;

  const client = await db();
  // 원본은 저장하기 전에 줄인다 (전송량). 읽을 수 없는 사진이면 여기서 알린다
  let small: Awaited<ReturnType<typeof shrinkOriginal>>;
  try { small = await shrinkOriginal(p.image.buf); } catch { throw new InboxError('사진을 읽지 못했어요. 다른 사진으로 넣어 주세요.'); }
  // 참고 사진도 옷을 추가하기 전에 읽어 본다. 읽지 못한 사진을 말없이 빼지 않고 알린다
  const refs: Awaited<ReturnType<typeof shrinkOriginal>>[] = [];
  for (const [i, ph] of (p.photos ?? []).slice(0, 4).entries()) {
    if (!IMAGE_TYPE.test(ph.type)) throw new InboxError('PNG · JPG · WebP 사진만 올릴 수 있어요.');
    try { refs.push(await shrinkOriginal(ph.buf)); } catch { throw new InboxError(`함께 올리신 사진 가운데 ${i + 1}번째를 읽지 못했어요. 그 사진을 빼거나 다른 사진으로 넣어 주세요.`); }
  }
  const path = client.path(INBOX_PREFIX, `${Date.now()}.webp`);
  const up = await client.files.upload(path, small.buf, { contentType: small.type });
  if (up.error) throw new InboxError(archiveMessage('save', '사진', up.error));
  const sourceUrl = /^https:\/\//.test(p.source_url || '') ? p.source_url!.slice(0, 1000) : '';
  const { data, error } = await client.from('clothes').insert({
    seg, name, option: (p.option || '').trim().slice(0, 200), shop: (p.shop || '').trim().slice(0, 100), source: p.source, source_url: sourceUrl,
    bought_at: /^\d{4}-\d{2}-\d{2}$/.test(p.bought_at || '') ? p.bought_at : '',
    prepared: false, image: path, attrs: Object.fromEntries(Object.entries({ ...attrs, subtype }).filter(([, v]) => v)),
  }).select('id').single();
  if (error) throw new InboxError(archiveMessage('save', '옷 정보', error));
  // 컨시어지 100 프레싱 룸에 맡김 작업을 만든다. 진행·실패는 컨시어지에서 보인다
  // 등록 메모는 작업에도 담아 컨시어지의 요청 조건에 보인다 (작업자는 옷의 메모를 읽는다)
  const consult = Number.isInteger(p.consult) && p.consult! > 0 ? { consult: p.consult } : {};
  // 참고 사진은 작업 사진 자리(products/jobs/)에 둔다. 하나라도 저장하지 못하면 맡기지 않고 알린다
  const photos: string[] = [];
  for (const [i, s] of refs.entries()) {
    const at = client.path('products/jobs/', `${Date.now()}-p${i + 1}.webp`);
    const saved = await client.files.upload(at, s.buf, { contentType: s.type });
    if (saved.error) {
      if (photos.length) await client.files.remove(photos);
      await client.from('clothes').update({ hidden: true }).eq('id', data.id);
      throw new InboxError(archiveMessage('save', '함께 올리신 사진', saved.error));
    }
    photos.push(at);
  }
  let job: number;
  try { job = await createJob('pressing', { ...consult, clothes_id: data.id, name, image: path, ...(memo ? { memo } : {}), ...(photos.length ? { photos } : {}) }); }
  catch {
    // 작업 없이 남은 옷은 누구도 처리하지 않으므로 숨겨 둔다
    await client.from('clothes').update({ hidden: true }).eq('id', data.id);
    throw new InboxError('옷은 받았지만 프레싱 룸에 맡기지 못했어요. 잠시 뒤에 다시 넣어 주세요.');
  }
  return { id: data.id, path, dropped, job };
}

/** 상품컷을 기다리는 옷 (오래된 순) */
export async function listInbox(): Promise<Item[]> {
  const { data, error } = await (await db()).from('clothes').select('*')
    .eq('prepared', false).eq('hidden', false).like('image', `${INBOX_PREFIX}%`).order('id');
  if (error) throw new InboxError(archiveMessage('read', '들어올 옷', error));
  return data as Item[];
}

async function pendingOne(id: number): Promise<Item> {
  const { data, error } = await (await db()).from('clothes').select('*').eq('id', id).maybeSingle();
  if (error) throw new InboxError(archiveMessage('read', '옷 정보', error));
  if (!data || !isPending(data as Item)) throw new InboxError(`id ${id}는 이미 상품컷이 준비된 옷이에요. 화면을 새로 고쳐 주세요.`);
  return data as Item;
}

/** 대기 중인 옷의 원본 사진 */
export async function inboxOriginal(id: number): Promise<Blob> {
  const it = await pendingOne(id);
  const { data, error } = await (await db()).files.download(it.image!);
  if (error || !data) throw new InboxError('아카이브에서 원본 사진을 꺼내 오지 못했어요. 잠시 뒤에 다시 부탁드려요.');
  return data;
}

export type Completion = { cut: Buffer; seg: string; subtype?: string; name: string; option?: string; attrs: Record<string, string | undefined> };
/** 만들어 저장해 둔 상품컷과 분류. 주인이 확인하면 옷에 반영한다 (프레싱 룸 작업의 결과에 담긴다) */
export type Staged = {
  image: string; bounds: unknown; seg: Seg; subtype: string; name: string; option: string; attrs: Record<string, string>;
  /** 주인이 등록할 때 넣은 값이 그대로 남은 칸(속성 키, name, option, 소분류까지 고른 분류는 category). 나머지는 분석이 채운 값이다. 없으면 예전 결과다 */
  owner_keys?: string[];
};

/**
 * 만든 상품컷을 새 경로에 저장하고 분류를 정리해 돌려준다. 옷은 아직 바꾸지 않는다(확인 대기).
 * 상품이 차지하는 영역(bounds)은 투명하지 않은 픽셀 범위로 계산한다.
 */
export async function stageInbox(id: number, c: Completion): Promise<{ staged: Staged; dropped: string[] }> {
  const it = await pendingOne(id);
  if (!isSeg(c.seg)) throw new InboxError('중분류를 다시 골라 주세요.');
  const name = c.name.trim().slice(0, 200);
  if (!name) throw new InboxError('상품명을 적어 주세요.');

  const { webp, bounds } = await normalizeCut(c.cut);
  const path = (await db()).path('products/user/', `${id}-${Date.now()}.webp`);
  const up = await (await db()).files.upload(path, webp, { contentType: 'image/webp' });
  if (up.error) throw new InboxError(archiveMessage('save', '상품컷', up.error));
  return stagedFrom(it, path, bounds, c);
}

/** 그 분류에 없는 모양 칸(스타킹의 핏 등)을 뺀다. 빈 값은 지우기만 하고, 값이 있던 칸만 dropped로 알린다 */
export function fitToCategory(attrs: Record<string, string>, seg: Seg, subtype: string, dropped: string[]) {
  const shown = new Set<string>(stylingFields({ seg, attrs: { subtype } } as Item).map(([key]) => key));
  for (const key of Object.keys(attrs)) if (key in STYLING_LABELS && !shown.has(key)) { if (attrs[key]) dropped.push(key); delete attrs[key]; }
}

/**
 * 확인 대기 중에 주인이 고친 값을 옷에 주인 값으로 남긴다. 다시 손질해도 분석이 이 값을 덮어쓰지 않는다 (stagedFrom).
 * seg·subtype은 주인이 분류를 바꿨을 때만, attrs는 값이 있는 칸만 넣는다
 */
export async function setOwnerValues(id: number, p: { name?: string; seg?: Seg; subtype?: string; option?: string; attrs: Record<string, string> }) {
  const it = await pendingOne(id);
  const attrs = { ...it.attrs, ...p.attrs, ...(p.seg ? { subtype: p.subtype ?? '' } : {}) };
  const { error } = await (await db()).from('clothes').update({
    ...(p.name ? { name: p.name } : {}), ...(p.seg ? { seg: p.seg } : {}), ...(p.option !== undefined ? { option: p.option } : {}), attrs,
  }).eq('id', id);
  if (error) throw new InboxError(archiveMessage('save', '고친 정보', error));
}

/**
 * 저장해 둔 상품컷과 분석 값으로 확인 대기 결과를 만든다 (분류·속성을 정리한다).
 * 등록할 때 주인이 넣은 속성(it.attrs)은 분석 값보다 우선한다. 분류(subtype)와 메모(notes)는 제외한다.
 * 분석이 notes에 남긴 말은 주인의 메모가 아니므로 버리고, 그 분류에 없는 모양 칸(스타킹의 핏 등)은 dropped로 뺀다.
 * 주인이 소분류까지 고른 옷은 그 분류를 그대로 쓴다 (미분류로 두면 분석이 정한다).
 */
export function stagedFrom(it: Pick<Item, 'seg' | 'name' | 'option' | 'attrs'>, image: string, bounds: unknown, c: Omit<Completion, 'cut'>): { staged: Staged; dropped: string[] } {
  if (!isSeg(c.seg)) throw new InboxError('중분류를 다시 골라 주세요.');
  const name = c.name.trim().slice(0, 200);
  if (!name) throw new InboxError('상품명을 적어 주세요.');
  const ownerSubtype = isSeg(it.seg) ? validSubtype(it.seg, it.attrs?.subtype || '') : '';
  const seg = ownerSubtype ? it.seg : c.seg as Seg;
  const owner = Object.fromEntries(Object.entries(it.attrs ?? {}).filter(([k, v]) => k !== 'subtype' && k !== 'notes' && typeof v === 'string' && v.trim()));
  const { notes: _analysisNote, ...analysis } = c.attrs; // eslint-disable-line @typescript-eslint/no-unused-vars
  const subtype = ownerSubtype || validSubtype(seg, c.subtype || '');
  const { attrs, dropped } = cleanAttrs({ ...analysis, ...owner }, { seg, name, attrs: { subtype } });
  fitToCategory(attrs, seg, subtype, dropped);
  const clean = Object.fromEntries(Object.entries({ ...attrs, subtype }).filter(([, v]) => v)) as Record<string, string>;
  const option = (c.option ?? it.option ?? '').trim().slice(0, 200);
  const ownerKeys = Object.keys(owner).filter(k => clean[k] === owner[k]);
  if (ownerSubtype) ownerKeys.push('category');
  if (it.name && it.name !== PENDING_NAME && it.name.trim() === name) ownerKeys.push('name');
  if (it.option?.trim() && it.option.trim() === option) ownerKeys.push('option');
  return { staged: { image, bounds, seg, subtype, name, option, attrs: clean, owner_keys: ownerKeys }, dropped };
}

/** 대기 중인 옷 (검수 불통과 사진을 고를 때 원래 옵션을 읽는다) */
export async function inboxItem(id: number): Promise<Item> { return pendingOne(id); }

/** 확인한 상품컷을 진열한다: 새 옷이면 대기열 원본을 original로 남기고 진열 상태로 바꾼다 */
export async function applyStaged(id: number, s: Staged) {
  const it = await pendingOne(id);
  const { error } = await (await db()).from('clothes').update({
    seg: s.seg, name: s.name, option: s.option, image: s.image, original: it.image, prepared: true, bounds: s.bounds,
    attrs: { ...s.attrs, ...(it.attrs?.notes ? { notes: it.attrs.notes } : {}) }, updated_at: new Date().toISOString(),
  }).eq('id', id);
  if (error) throw new InboxError(archiveMessage('save', '옷 정보', error));
}

/** 확인 전에 버린 상품컷 파일을 지운다 (진열에 걸지 않은 새 경로만) */
export async function dropStaged(path: string) {
  if (!path.startsWith('products/user/')) return;
  await (await db()).files.remove([path]);
}
