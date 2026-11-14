import 'server-only';
// 상품컷 대기열. 새 옷은 어디서 들어오든(앱 등록 창·ChatGPT·PC 감시 폴더) 원본만 올려 대기열에 넣고,
// PC의 자동 등록 스크립트가 규칙대로 상품컷을 만들어 completeInbox로 바꿔 넣는다.
import sharp from 'sharp';
import { adminClient, BUCKET, supabaseEnabled } from '@/lib/supabase/admin';
import { cleanAttrs } from '@/lib/clean-attrs';
import { CATS, validSubtype, type Item, type Seg } from '@/lib/wardrobe';

export const INBOX_PREFIX = 'products/inbox/';
const IMAGE_TYPE = /^image\/(png|jpeg|webp)$/;
const MAX_ORIGINAL = 8 * 1024 * 1024;
/** 진열용 상품컷의 긴 변 (Storage에는 압축본만 둔다) */
const CUT_SIZE = 1200;

export class InboxError extends Error {}
export const isSeg = (s: string): s is Seg => CATS.some(c => c[0] === s);
export const isPending = (it: Pick<Item, 'prepared' | 'image'>) => !it.prepared && !!it.image?.startsWith(INBOX_PREFIX);

function db() {
  if (!supabaseEnabled()) throw new InboxError('Supabase가 설정되지 않아 대기열을 사용할 수 없습니다.');
  return adminClient();
}

export type NewPiece = {
  image: { buf: Buffer | Blob; type: string };
  source: 'photo' | 'link';
  seg?: string;
  subtype?: string;
  name?: string;
  option?: string;
  shop?: string;
  source_url?: string;
  attrs?: Record<string, string | undefined>;
  /** 등록하는 사람이 남긴 메모. 자동 등록 스크립트가 분석할 때 참고한다 */
  memo?: string;
};

/** 원본을 올리고 대기 상태(prepared=false)로 옷을 추가한다. 분류를 모르면 상의로 두고 자동 등록이 고친다 */
export async function addToInbox(p: NewPiece): Promise<{ id: number; path: string; dropped: string[] }> {
  if (!IMAGE_TYPE.test(p.image.type)) throw new InboxError('PNG·JPG·WebP 사진만 올릴 수 있습니다.');
  const size = p.image.buf instanceof Blob ? p.image.buf.size : p.image.buf.length;
  if (size > MAX_ORIGINAL) throw new InboxError('사진은 8MB 이하만 올릴 수 있습니다.');
  const seg: Seg = p.seg && isSeg(p.seg) ? p.seg : 'top';
  const name = (p.name || '').trim().slice(0, 200) || '상품컷 대기 중인 옷';
  const { attrs, dropped } = cleanAttrs(p.attrs ?? {}, { seg, name, attrs: { subtype: p.subtype } });
  const subtype = validSubtype(seg, p.subtype || '');
  const memo = (p.memo || '').trim().slice(0, 300);
  if (memo) attrs.notes = memo;

  const client = db();
  const path = `${INBOX_PREFIX}${Date.now()}.${p.image.type.split('/')[1].replace('jpeg', 'jpg')}`;
  const up = await client.storage.from(BUCKET).upload(path, p.image.buf, { contentType: p.image.type });
  if (up.error) throw new InboxError('사진을 올리지 못했습니다: ' + up.error.message);
  const sourceUrl = /^https:\/\//.test(p.source_url || '') ? p.source_url!.slice(0, 1000) : '';
  const { data, error } = await client.from('clothes').insert({
    seg, name, option: (p.option || '').trim().slice(0, 200), shop: (p.shop || '').trim().slice(0, 100), source: p.source, source_url: sourceUrl,
    prepared: false, image: path, attrs: Object.fromEntries(Object.entries({ ...attrs, subtype }).filter(([, v]) => v)),
  }).select('id').single();
  if (error) throw new InboxError('옷을 저장하지 못했습니다: ' + error.message);
  return { id: data.id, path, dropped };
}

/** 상품컷을 기다리는 옷 (오래된 순) */
export async function listInbox(): Promise<Item[]> {
  const { data, error } = await db().from('clothes').select('*')
    .eq('prepared', false).eq('hidden', false).like('image', `${INBOX_PREFIX}%`).order('id');
  if (error) throw new InboxError('대기열을 불러오지 못했습니다: ' + error.message);
  return data as Item[];
}

async function pendingOne(id: number): Promise<Item> {
  const { data, error } = await db().from('clothes').select('*').eq('id', id).maybeSingle();
  if (error) throw new InboxError('옷 정보를 불러오지 못했습니다: ' + error.message);
  if (!data || !isPending(data as Item)) throw new InboxError(`id ${id}는 상품컷 대기 중인 옷이 아닙니다.`);
  return data as Item;
}

/** 대기 중인 옷의 원본 사진 */
export async function inboxOriginal(id: number): Promise<Blob> {
  const it = await pendingOne(id);
  const { data, error } = await db().storage.from(BUCKET).download(it.image!);
  if (error || !data) throw new InboxError('원본 사진을 받지 못했습니다.');
  return data;
}

export type Completion = { cut: Buffer; seg: string; subtype?: string; name: string; option?: string; attrs: Record<string, string | undefined> };

/**
 * 만든 상품컷을 저장하고 진열 상태로 바꾼다. 원본은 original로 남긴다.
 * 상품이 차지하는 영역(bounds)은 투명하지 않은 픽셀 범위로 계산한다.
 */
export async function completeInbox(id: number, c: Completion): Promise<{ id: number; dropped: string[] }> {
  const it = await pendingOne(id);
  if (!isSeg(c.seg)) throw new InboxError('중분류가 올바르지 않습니다.');
  const name = c.name.trim().slice(0, 200);
  if (!name) throw new InboxError('상품명이 필요합니다.');

  const resized = await sharp(c.cut).ensureAlpha().resize(CUT_SIZE, CUT_SIZE, { fit: 'inside', withoutEnlargement: true }).png().toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = resized.info;
  const r = (v: number) => Math.round(v * 10_000) / 10_000;
  let bounds: Item['bounds'] = null;
  try {
    const t = (await sharp(resized.data).trim({ threshold: 10 }).toBuffer({ resolveWithObject: true })).info;
    const left = -(t.trimOffsetLeft ?? 0), top = -(t.trimOffsetTop ?? 0);
    bounds = { x: r(left / W), y: r(top / H), w: r(t.width / W), h: r(t.height / H), aspect: r(W / H) };
  } catch { /* 잘라낼 여백이 없으면 진열장이 이미지 전체를 쓴다 */ }
  const webp = await sharp(resized.data).webp({ quality: 90, alphaQuality: 100 }).toBuffer();

  const client = db();
  const path = `products/user/${id}-${Date.now()}.webp`;
  const up = await client.storage.from(BUCKET).upload(path, webp, { contentType: 'image/webp' });
  if (up.error) throw new InboxError('상품컷을 올리지 못했습니다: ' + up.error.message);

  const seg = c.seg as Seg;
  const { attrs, dropped } = cleanAttrs(c.attrs, { seg, name, attrs: { subtype: c.subtype } });
  const subtype = validSubtype(seg, c.subtype || '');
  const { error } = await client.from('clothes').update({
    seg, name, option: (c.option ?? it.option).trim().slice(0, 200), image: path, original: it.image, prepared: true, bounds,
    attrs: Object.fromEntries(Object.entries({ ...attrs, subtype }).filter(([, v]) => v)), updated_at: new Date().toISOString(),
  }).eq('id', id);
  if (error) throw new InboxError('옷 정보를 저장하지 못했습니다: ' + error.message);
  return { id, dropped };
}
