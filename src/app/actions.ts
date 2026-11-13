'use server';
// 옷장 데이터 변경. Supabase가 없으면 { ok:false, local:true } 를 돌려주고 화면이 브라우저에 저장한다.
import { adminClient, BUCKET, supabaseEnabled } from '@/lib/supabase/admin';
import { isAuthed, isOwner } from '@/lib/auth-server';
import { CATS, validSubtype, type Attrs, type Seg } from '@/lib/wardrobe';
import { fetchProductImage } from '@/lib/ai/product-link';

type Result = { ok: true } | { ok: false; local?: boolean; error?: string };
const isSeg = (s: string): s is Seg => CATS.some(c => c[0] === s);

export async function updateItem(id: number, patch: { name: string; seg: string; option: string; shop?: string; bought_at?: string | null; attrs: Attrs }): Promise<Result> {
  if (!supabaseEnabled()) return { ok: false, local: true };
  if (!(await isOwner())) return { ok: false, error: '구경 모드에서는 바꿀 수 없어요.' };
  if (!patch.name.trim() || !isSeg(patch.seg)) return { ok: false, error: '이름과 중분류를 확인해 주세요.' };
  const attrs = Object.fromEntries(Object.entries({ ...patch.attrs, subtype: validSubtype(patch.seg, patch.attrs.subtype || '') }).filter(([, v]) => v));
  const { error } = await adminClient().from('clothes')
    .update({ name: patch.name.trim(), seg: patch.seg, option: patch.option.trim(), shop: patch.shop, bought_at: patch.bought_at, attrs, updated_at: new Date().toISOString() })
    .eq('id', id);
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function setHidden(ids: number[], hidden: boolean): Promise<Result> {
  if (!supabaseEnabled()) return { ok: false, local: true };
  if (!(await isOwner())) return { ok: false, error: '구경 모드에서는 바꿀 수 없어요.' };
  const { error } = await adminClient().from('clothes').update({ hidden, updated_at: new Date().toISOString() }).in('id', ids);
  return error ? { ok: false, error: error.message } : { ok: true };
}

/** 등록 폼의 AI 분석 속성(JSON). 정해진 키의 짧은 문자열만 받는다 */
const ANALYZED_KEYS = ['color', 'point', 'season', 'tpo', 'mood', 'material', 'pattern', 'length', 'fit', 'sleeve', 'neckline', 'sheerness', 'detail', 'notes'] as const;
function formAttrs(raw: FormDataEntryValue | null): Attrs {
  try {
    const obj = JSON.parse(String(raw || '{}')) as Record<string, unknown>;
    return Object.fromEntries(ANALYZED_KEYS.filter(k => typeof obj[k] === 'string').map(k => [k, (obj[k] as string).trim().slice(0, 300)]));
  } catch { return {}; }
}

/** 직접 등록: 사진(또는 링크에서 받은 상품 사진)을 Storage(products/user/)에 올리고 clothes에 추가 */
export async function registerItem(form: FormData): Promise<Result & { id?: number; path?: string }> {
  if (!supabaseEnabled()) return { ok: false, local: true };
  if (!(await isOwner())) return { ok: false, error: '구경 모드에서는 바꿀 수 없어요.' };
  const file = form.get('image'), imageUrl = String(form.get('image_url') || '').trim();
  const name = String(form.get('name') || '').trim(), seg = String(form.get('seg') || ''), option = String(form.get('option') || '').trim();
  const sourceUrl = String(form.get('source_url') || '').trim();
  if (!name || !isSeg(seg)) return { ok: false, error: '이름과 카테고리를 확인해 주세요.' };
  let body: Blob | Buffer, type: string, source: 'photo' | 'link' = 'photo';
  if (file instanceof File && file.size) {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 5 * 1024 * 1024) return { ok: false, error: '5MB 이하 PNG·JPG·WebP만 올릴 수 있어요.' };
    body = file; type = file.type;
  } else if (imageUrl) {
    source = 'link';
    try { ({ buf: body, type } = await fetchProductImage(imageUrl)); } catch { return { ok: false, error: '링크의 상품 사진을 가져오지 못했어요. 사진으로 등록해 주세요.' }; }
  } else return { ok: false, error: '사진이나 링크를 넣어 주세요.' };
  const db = adminClient();
  const ext = type.split('/')[1].replace('jpeg', 'jpg');
  const path = `products/user/${Date.now()}.${ext}`;
  const up = await db.storage.from(BUCKET).upload(path, body, { contentType: type });
  if (up.error) return { ok: false, error: up.error.message };
  const attrs = { ...formAttrs(form.get('attrs')), subtype: validSubtype(seg, String(form.get('subtype') || '')) };
  const { data, error } = await db.from('clothes')
    .insert({ seg, name, option, source, source_url: /^https:\/\//.test(sourceUrl) ? sourceUrl.slice(0, 1000) : '', prepared: true, image: path, attrs: Object.fromEntries(Object.entries(attrs).filter(([, v]) => v)) })
    .select('id').single();
  return error ? { ok: false, error: error.message } : { ok: true, id: data.id, path };
}

export type Look = { id: string; title: string; item_ids: number[]; reason: string; created_at: string };

export async function listLooks(): Promise<Look[] | null> {
  if (!supabaseEnabled() || !(await isAuthed())) return null;
  const { data } = await adminClient().from('outfits').select('id,title,item_ids,reason,created_at').order('created_at', { ascending: false });
  return (data as Look[]) ?? [];
}

export async function saveLook(look: { title: string; item_ids: number[]; reason: string; mood: string }): Promise<Result & { id?: string }> {
  if (!supabaseEnabled()) return { ok: false, local: true };
  if (!(await isOwner())) return { ok: false, error: '구경 모드에서는 바꿀 수 없어요.' };
  const { data, error } = await adminClient().from('outfits')
    .insert({ title: look.title, item_ids: look.item_ids, reason: look.reason, mood: look.mood, mode: 'look' }).select('id').single();
  return error ? { ok: false, error: error.message } : { ok: true, id: data.id };
}

export async function deleteLook(id: string): Promise<Result> {
  if (!supabaseEnabled()) return { ok: false, local: true };
  if (!(await isOwner())) return { ok: false, error: '구경 모드에서는 바꿀 수 없어요.' };
  const { error } = await adminClient().from('outfits').delete().eq('id', id);
  return error ? { ok: false, error: error.message } : { ok: true };
}
