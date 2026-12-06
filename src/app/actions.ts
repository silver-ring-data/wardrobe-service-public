'use server';
// 옷장 데이터 변경. Supabase가 없으면 { ok:false, local:true } 를 돌려주고 화면이 브라우저에 저장한다.
import { archiveMessage } from '@/lib/archive-error';
import { cleanExtras, type Extra } from '@/lib/example-items';
import { isCandidateId } from '@/lib/candidate';
import { adminClient, BUCKET, supabaseEnabled } from '@/lib/supabase/admin';
import { isAuthed, isOwner } from '@/lib/auth-server';
import { CATS, validSubtype, type Attrs, type Seg } from '@/lib/wardrobe';
import { addToInbox, InboxError } from '@/lib/inbox';
import { imgUrl } from '@/lib/data';
import { fetchProductImage } from '@/lib/ai/product-link';

type Result = { ok: true } | { ok: false; local?: boolean; error?: string };
const isSeg = (s: string): s is Seg => CATS.some(c => c[0] === s);

export async function updateItem(id: number, patch: { name: string; seg: string; option: string; shop?: string; bought_at?: string | null; attrs: Attrs }): Promise<Result> {
  if (!supabaseEnabled()) return { ok: false, local: true };
  if (!(await isOwner())) return { ok: false, error: '구경 모드에서는 바꿀 수 없어요.' };
  if (!patch.name.trim() || !isSeg(patch.seg)) return { ok: false, error: '이름과 중분류를 확인해 주세요.' };
  const attrs = Object.fromEntries(Object.entries({ ...patch.attrs, subtype: validSubtype(patch.seg, patch.attrs.subtype || '') }).filter(([, v]) => v));
  // bought_at은 빈 문자열이 기본값인 not null 텍스트 열이다. 구매일을 비운 수정(직접 등록한 옷 등)은 null이 아니라 ''로 저장한다
  const { error } = await adminClient().from('clothes')
    .update({ name: patch.name.trim(), seg: patch.seg, option: patch.option.trim(), shop: patch.shop, bought_at: patch.bought_at || '', attrs, updated_at: new Date().toISOString() })
    .eq('id', id);
  return error ? { ok: false, error: archiveMessage('save', '옷 정보', error) } : { ok: true };
}

export async function setHidden(ids: number[], hidden: boolean): Promise<Result> {
  if (!supabaseEnabled()) return { ok: false, local: true };
  if (!(await isOwner())) return { ok: false, error: '구경 모드에서는 바꿀 수 없어요.' };
  const { error } = await adminClient().from('clothes').update({ hidden, updated_at: new Date().toISOString() }).in('id', ids);
  return error ? { ok: false, error: archiveMessage('save', '옷 정보', error) } : { ok: true };
}

/**
 * 앱 등록 창: 사진(또는 링크의 상품 사진)을 상품컷 대기열에 넣는다.
 * PC의 자동 등록이 규칙대로 상품컷을 만들고 분류·속성을 채우면, 주인이 컨시어지에서 확인한 뒤 진열장에 표시한다.
 */
/** consult: 컨시어지 상담에서 맡기면 그 상담 번호. job: 만든 프레싱 룸 맡김 작업 번호 */
export async function registerItem(form: FormData): Promise<Result & { id?: number; path?: string; job?: number }> {
  if (!supabaseEnabled()) return { ok: false, local: true };
  if (!(await isOwner())) return { ok: false, error: '구경 모드에서는 바꿀 수 없어요.' };
  const str = (k: string) => String(form.get(k) || '').trim();
  const file = form.get('image'), imageUrl = str('image_url');
  let image: { buf: Blob | Buffer; type: string }, source: 'photo' | 'link' = 'photo';
  if (file instanceof File && file.size) image = { buf: file, type: file.type };
  else if (imageUrl) {
    source = 'link';
    try { image = await fetchProductImage(imageUrl); } catch { return { ok: false, error: '링크의 상품 사진을 가져오지 못했어요. 사진으로 등록해 주세요.' }; }
  } else return { ok: false, error: '사진이나 링크를 넣어 주세요.' };
  // 자세한 정보(속성)는 글자 값만 받는다. 허용하지 않는 값은 addToInbox가 걸러 낸다
  let attrs: Record<string, string> = {};
  try {
    const raw: unknown = JSON.parse(str('attrs') || '{}');
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) attrs = Object.fromEntries(Object.entries(raw).filter(([, v]) => typeof v === 'string').map(([k, v]) => [k, (v as string).slice(0, 200)]));
  } catch { return { ok: false, error: '자세한 정보를 읽지 못했어요. 다시 시도해 주세요.' }; }
  // 함께 맡긴 참고 사진 (사이즈표 · 다른 각도). 첫 사진이 상품이고 나머지는 작업자가 분석에 함께 본다
  const photos = [1, 2, 3, 4].map(i => form.get(`photo_${i}`)).filter((f): f is File => f instanceof File && f.size > 0).map(f => ({ buf: f as Blob, type: f.type }));
  try {
    const r = await addToInbox({
      image, source, photos, seg: str('seg'), subtype: str('subtype'), name: str('name'), option: str('option'),
      source_url: str('source_url'), memo: str('memo'), attrs, shop: str('shop'), bought_at: str('bought_at'),
      consult: Number(str('consult')) || undefined,
    });
    return { ok: true, id: r.id, path: r.path, job: r.job };
  } catch (e) {
    return { ok: false, error: e instanceof InboxError ? e.message : '등록하지 못했어요.' };
  }
}

/** image: 착샷 Storage 경로, src: 화면에서 쓸 주소, extras: 예시 옷(옷장에 없는 옷, src/lib/example-items.ts) */
export type Look = { id: string; title: string; item_ids: number[]; reason: string; created_at: string; image?: string | null; src?: string; extras?: Extra[] | null };

export async function listLooks(): Promise<Look[] | null> {
  if (!supabaseEnabled() || !(await isAuthed())) return null;
  // 칸을 이름으로 고르지 않는다: 예시 옷 칸(extras, 마이그레이션 20261127010000)이 없는 DB에서도 그대로 읽힌다
  const { data } = await adminClient().from('outfits').select('*').order('created_at', { ascending: false });
  return ((data as Look[]) ?? []).map(l => ({ ...l, src: l.image ? imgUrl(l.image) : undefined }));
}

export async function saveLook(look: { title: string; item_ids: number[]; reason: string; mood: string; extras?: Extra[] }): Promise<Result & { id?: string }> {
  if (!supabaseEnabled()) return { ok: false, local: true };
  if (!(await isOwner())) return { ok: false, error: '구경 모드에서는 바꿀 수 없어요.' };
  // Hold의 옷(아직 사지 않은 옷)은 옷장에 없어 룩북에서 보이지 않는다
  if (look.item_ids.some(isCandidateId)) return { ok: false, error: '아직 사지 않은 옷이 들어 있어 룩북에 담을 수 없어요. Hold에서 「샀어요」를 누르신 뒤 담아 주세요.' };
  // 예시 옷이 있을 때만 extras 칸을 쓴다 (룩북에 「예시 옷 포함」 딱지가 붙는다)
  const extras = cleanExtras(look.extras);
  const { data, error } = await adminClient().from('outfits')
    .insert({ title: look.title, item_ids: look.item_ids, reason: look.reason, mood: look.mood, mode: 'look', ...(extras.length ? { extras } : {}) }).select('id').single();
  return error ? { ok: false, error: archiveMessage('save', '룩', error) } : { ok: true, id: data.id };
}

/** 룩(착샷 코디) 이름 고치기. 룩북의 인덱스·표지·쪽 제목에 그대로 쓰인다 (60자까지) */
export async function renameLook(id: string, title: string): Promise<Result> {
  if (!supabaseEnabled()) return { ok: false, local: true };
  if (!(await isOwner())) return { ok: false, error: '구경 모드에서는 바꿀 수 없어요.' };
  const t = title.trim().slice(0, 60);
  if (!t) return { ok: false, error: '이름을 입력해 주세요.' };
  const { error } = await adminClient().from('outfits').update({ title: t }).eq('id', id);
  return error ? { ok: false, error: archiveMessage('save', '룩 이름', error) } : { ok: true };
}

export async function deleteLook(id: string): Promise<Result> {
  if (!supabaseEnabled()) return { ok: false, local: true };
  if (!(await isOwner())) return { ok: false, error: '구경 모드에서는 바꿀 수 없어요.' };
  const { data: look } = await adminClient().from('outfits').select('image').eq('id', id).maybeSingle();
  const { error } = await adminClient().from('outfits').delete().eq('id', id);
  if (error) return { ok: false, error: archiveMessage('remove', '룩', error) };
  // 착샷 파일도 지운다. 컨시어지 착샷 요청이 같은 파일을 가리키면(결과 기록) 남긴다
  const image = (look as { image?: string | null } | null)?.image;
  if (image?.startsWith('products/looks/')) {
    const { count } = await adminClient().from('ai_jobs').select('id', { count: 'exact', head: true }).eq('result->>image', image);
    if (!count) await adminClient().storage.from(BUCKET).remove([image]);
  }
  return { ok: true };
}

/** 입구 쇼윈도에 거는 룩북 코디 (최대 2개, app_state key 'showcase'). 고른 게 모자라면 입구가 최근 착샷으로 채운다 */
export async function getShowcase(): Promise<string[]> {
  if (!supabaseEnabled() || !(await isAuthed())) return [];
  const { data } = await adminClient().from('app_state').select('value').eq('key', 'showcase').maybeSingle();
  const ids = (data?.value as { ids?: unknown } | null)?.ids;
  return Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string').slice(0, 2) : [];
}

/** 쇼윈도에 걸거나 내린다. 이미 두 개가 걸려 있으면 먼저 건 것을 내린다 */
export async function setShowcase(lookId: string, on: boolean): Promise<Result & { ids?: string[] }> {
  if (!supabaseEnabled()) return { ok: false, local: true };
  if (!(await isOwner())) return { ok: false, error: '구경 모드에서는 바꿀 수 없어요.' };
  if (!/^[0-9a-f-]{36}$/.test(lookId)) return { ok: false, error: '고를 수 없는 코디예요.' };
  const now = (await getShowcase()).filter(id => id !== lookId);
  const ids = on ? [...now, lookId].slice(-2) : now;
  const { error } = await adminClient().from('app_state').upsert({ key: 'showcase', value: { ids }, updated_at: new Date().toISOString() });
  return error ? { ok: false, error: archiveMessage('save', '쇼윈도', error) } : { ok: true, ids };
}

/** 살롱 책꽂이의 권: 주인이 착샷을 골라 엮은 묶음(계절, 분위기 등). 전체 착샷 권은 저장하지 않는다 */
export type Volume = { id: string; title: string; look_ids: string[] };
const VOLUME_MAX = 24;

// 저장된 값과 화면에서 받은 값을 같은 규칙으로 거른다. 지운 룩의 id는 화면이 읽을 때 걸러 낸다
function cleanVolumes(value: unknown): Volume[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap(v => {
    const o = (v ?? {}) as Partial<Volume>;
    if (typeof o.id !== 'string' || !/^[0-9a-z-]{1,40}$/.test(o.id) || typeof o.title !== 'string' || !o.title.trim() || !Array.isArray(o.look_ids)) return [];
    const ids = o.look_ids.filter((x): x is string => typeof x === 'string' && /^[0-9a-f-]{36}$/.test(x));
    return [{ id: o.id, title: o.title.trim().slice(0, 40), look_ids: [...new Set(ids)].slice(0, 200) }];
  }).slice(0, VOLUME_MAX);
}

/** 책꽂이의 권 목록 (app_state key 'volumes') */
export async function getVolumes(): Promise<Volume[]> {
  if (!supabaseEnabled() || !(await isAuthed())) return [];
  const { data } = await adminClient().from('app_state').select('value').eq('key', 'volumes').maybeSingle();
  return cleanVolumes((data?.value as { volumes?: unknown } | null)?.volumes);
}

/** 권 목록을 통째로 저장한다 (엮기·고치기·빼기) */
export async function setVolumes(volumes: Volume[]): Promise<Result & { volumes?: Volume[] }> {
  if (!supabaseEnabled()) return { ok: false, local: true };
  if (!(await isOwner())) return { ok: false, error: '구경 모드에서는 바꿀 수 없어요.' };
  const clean = cleanVolumes(volumes);
  const { error } = await adminClient().from('app_state').upsert({ key: 'volumes', value: { volumes: clean }, updated_at: new Date().toISOString() });
  return error ? { ok: false, error: archiveMessage('save', '룩북의 권', error) } : { ok: true, volumes: clean };
}
