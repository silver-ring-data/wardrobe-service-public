'use server';
// 옷장 데이터 변경. Supabase가 없으면 { ok:false, local:true } 를 돌려주고 화면이 브라우저에 저장한다.
import { adminClient, BUCKET, supabaseEnabled } from '@/lib/supabase/admin';
import { isAuthed, isOwner } from '@/lib/auth-server';
import { CATS, type Attrs, type Seg } from '@/lib/wardrobe';

type Result = { ok: true } | { ok: false; local?: boolean; error?: string };
const isSeg = (s: string): s is Seg => CATS.some(c => c[0] === s);

export async function updateItem(id: number, patch: { name: string; seg: string; option: string; attrs: Attrs }): Promise<Result> {
  if (!supabaseEnabled()) return { ok: false, local: true };
  if (!(await isOwner())) return { ok: false, error: '구경 모드에서는 바꿀 수 없어요.' };
  if (!patch.name.trim() || !isSeg(patch.seg)) return { ok: false, error: '이름과 중분류를 확인해 주세요.' };
  const attrs = Object.fromEntries(Object.entries(patch.attrs).filter(([, v]) => v));
  const { error } = await adminClient().from('clothes')
    .update({ name: patch.name.trim(), seg: patch.seg, option: patch.option.trim(), attrs, updated_at: new Date().toISOString() })
    .eq('id', id);
  return error ? { ok: false, error: error.message } : { ok: true };
}

export async function setHidden(ids: number[], hidden: boolean): Promise<Result> {
  if (!supabaseEnabled()) return { ok: false, local: true };
  if (!(await isOwner())) return { ok: false, error: '구경 모드에서는 바꿀 수 없어요.' };
  const { error } = await adminClient().from('clothes').update({ hidden, updated_at: new Date().toISOString() }).in('id', ids);
  return error ? { ok: false, error: error.message } : { ok: true };
}

/** 직접 등록: 사진을 Storage(products/user/)에 올리고 clothes에 추가 */
export async function registerItem(form: FormData): Promise<Result & { id?: number; path?: string }> {
  if (!supabaseEnabled()) return { ok: false, local: true };
  if (!(await isOwner())) return { ok: false, error: '구경 모드에서는 바꿀 수 없어요.' };
  const file = form.get('image');
  const name = String(form.get('name') || '').trim(), seg = String(form.get('seg') || ''), option = String(form.get('option') || '').trim();
  if (!(file instanceof File) || !file.size) return { ok: false, error: '사진을 골라 주세요.' };
  if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 5 * 1024 * 1024) return { ok: false, error: '5MB 이하 PNG·JPG·WebP만 올릴 수 있어요.' };
  if (!name || !isSeg(seg)) return { ok: false, error: '이름과 카테고리를 확인해 주세요.' };
  const db = adminClient();
  const ext = file.type.split('/')[1].replace('jpeg', 'jpg');
  const path = `products/user/${Date.now()}.${ext}`;
  const up = await db.storage.from(BUCKET).upload(path, file, { contentType: file.type });
  if (up.error) return { ok: false, error: up.error.message };
  const { data, error } = await db.from('clothes')
    .insert({ seg, name, option, source: 'photo', prepared: true, image: path, attrs: {} })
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
