import 'server-only';
// 컨시어지(요청)와 AI 연결 상태. 앱이 작업을 넣고, PC 작업자(scripts/auto-register)가 가져가 결과를 채운다.
import sharp from 'sharp';
import { adminClient, BUCKET, supabaseEnabled } from '@/lib/supabase/admin';
import { FACE_STYLES, type FaceStyle } from '@/lib/look-options';
import { compatible } from '@/lib/ai/rules';
import type { Item } from '@/lib/wardrobe';

export type JobKind = 'purchase' | 'outfit' | 'look_image' | 'model_samples';
export type JobStatus = 'pending' | 'running' | 'done' | 'failed';
export type AiJob = {
  id: number; kind: JobKind; status: JobStatus; input: Record<string, unknown>; image: string | null;
  result: Record<string, unknown> | null; error: string; created_at: string; updated_at: string;
};
export type AiState = { enabled: boolean; worker_seen_at: string | null };

export class JobError extends Error {}
const JOB_IMAGE_PREFIX = 'products/jobs/';
const IMAGE_TYPE = /^image\/(png|jpeg|webp)$/;

function db() {
  if (!supabaseEnabled()) throw new JobError('Supabase가 설정되지 않아 컨시어지를 사용할 수 없습니다.');
  return adminClient();
}

// ── AI 연결 상태 ─────────────────────────────────────
export async function getAiState(): Promise<AiState> {
  const { data } = await db().from('app_state').select('value').eq('key', 'ai').maybeSingle();
  const v = (data?.value ?? {}) as Partial<AiState>;
  return { enabled: v.enabled !== false, worker_seen_at: v.worker_seen_at ?? null };
}

async function patchAiState(patch: Partial<AiState>) {
  const next = { ...(await getAiState()), ...patch };
  const { error } = await db().from('app_state').upsert({ key: 'ai', value: next, updated_at: new Date().toISOString() });
  if (error) throw new JobError('AI 연결 상태를 저장하지 못했습니다: ' + error.message);
  return next;
}
export const setAiEnabled = (enabled: boolean) => patchAiState({ enabled });
/** PC 작업자가 확인할 때마다 시각을 남긴다 */
export const touchWorker = () => patchAiState({ worker_seen_at: new Date().toISOString() });

// ── 작업 ─────────────────────────────────────────────
export async function createJob(kind: JobKind, input: Record<string, unknown>, image?: { buf: Blob | Buffer; type: string }): Promise<number> {
  const client = db();
  let path: string | null = null;
  if (image) {
    if (!IMAGE_TYPE.test(image.type)) throw new JobError('PNG·JPG·WebP 사진만 올릴 수 있습니다.');
    path = `${JOB_IMAGE_PREFIX}${Date.now()}.${image.type.split('/')[1].replace('jpeg', 'jpg')}`;
    const up = await client.storage.from(BUCKET).upload(path, image.buf, { contentType: image.type });
    if (up.error) throw new JobError('사진을 올리지 못했습니다: ' + up.error.message);
  }
  const { data, error } = await client.from('ai_jobs').insert({ kind, input, image: path }).select('id').single();
  if (error) throw new JobError('작업을 저장하지 못했습니다: ' + error.message);
  return data.id;
}

export async function listJobs(limit = 30): Promise<AiJob[]> {
  const { data, error } = await db().from('ai_jobs').select('*').order('id', { ascending: false }).limit(limit);
  if (error) throw new JobError('작업 목록을 불러오지 못했습니다: ' + error.message);
  return data as AiJob[];
}

export async function pendingJobs(): Promise<AiJob[]> {
  const { data, error } = await db().from('ai_jobs').select('*').eq('status', 'pending').order('id');
  if (error) throw new JobError('대기 중인 작업을 불러오지 못했습니다: ' + error.message);
  return data as AiJob[];
}

export async function getJob(id: number): Promise<AiJob> {
  const { data, error } = await db().from('ai_jobs').select('*').eq('id', id).maybeSingle();
  if (error || !data) throw new JobError(`작업 ${id}을 찾지 못했습니다.`);
  return data as AiJob;
}

export async function jobImage(id: number): Promise<Blob> {
  const job = await getJob(id);
  if (!job.image) throw new JobError('이 작업에는 사진이 없습니다.');
  const { data, error } = await db().storage.from(BUCKET).download(job.image);
  if (error || !data) throw new JobError('사진을 받지 못했습니다.');
  return data;
}

/** 대기 → 처리 중. 이미 다른 곳에서 가져갔으면 false */
export async function startJob(id: number): Promise<boolean> {
  const { data, error } = await db().from('ai_jobs').update({ status: 'running', updated_at: new Date().toISOString() })
    .eq('id', id).eq('status', 'pending').select('id');
  if (error) throw new JobError('작업 상태를 바꾸지 못했습니다: ' + error.message);
  return !!data?.length;
}

export async function finishJob(id: number, result: Record<string, unknown>) {
  const { error } = await db().from('ai_jobs').update({ status: 'done', result, error: '', updated_at: new Date().toISOString() }).eq('id', id);
  if (error) throw new JobError('결과를 저장하지 못했습니다: ' + error.message);
}

/** 끝난 작업의 결과만 고친다 (도착 시각은 그대로) */
export async function setJobResult(id: number, result: Record<string, unknown>) {
  const { error } = await db().from('ai_jobs').update({ result }).eq('id', id);
  if (error) throw new JobError('결과를 저장하지 못했습니다: ' + error.message);
}

export async function failJob(id: number, message: string) {
  const { error } = await db().from('ai_jobs').update({ status: 'failed', error: message.slice(0, 500), updated_at: new Date().toISOString() }).eq('id', id);
  if (error) throw new JobError('실패 상태를 저장하지 못했습니다: ' + error.message);
}

/** 실패하거나 멈춘 작업을 다시 대기로 돌린다 */
export async function retryJob(id: number) {
  const { error } = await db().from('ai_jobs').update({ status: 'pending', error: '', result: null, updated_at: new Date().toISOString() })
    .eq('id', id).in('status', ['failed', 'running']);
  if (error) throw new JobError('다시 시도하지 못했습니다: ' + error.message);
}

export async function deleteJob(id: number) {
  const job = await getJob(id);
  if (job.image) await db().storage.from(BUCKET).remove([job.image]);
  const { error } = await db().from('ai_jobs').delete().eq('id', id);
  if (error) throw new JobError('작업을 지우지 못했습니다: ' + error.message);
}

// ── 결과 검증 ────────────────────────────────────────
export type PurchaseResult = {
  name: string; seg: string; subtype: string;
  verdict: 'buy' | 'think' | 'skip'; headline: string; reason: string;
  duplicates: { id: number; level: 'same' | 'similar'; why: string }[];
  pair_ids: number[];
};

/** PC 작업자가 보낸 살까 말까 결과에서 형식과 옷 id를 확인한다 (없는 옷 id는 버린다) */
export function cleanPurchase(raw: unknown, owned: Pick<Item, 'id'>[]): PurchaseResult {
  const o = (raw ?? {}) as Record<string, unknown>;
  const ids = new Set(owned.map(it => it.id));
  const str = (v: unknown, n: number) => String(v ?? '').trim().slice(0, n);
  const verdict = ['buy', 'think', 'skip'].includes(String(o.verdict)) ? o.verdict as PurchaseResult['verdict'] : 'think';
  const duplicates = (Array.isArray(o.duplicates) ? o.duplicates : []).map(d => d as Record<string, unknown>)
    .filter(d => ids.has(Number(d.id))).slice(0, 8)
    .map(d => ({ id: Number(d.id), level: d.level === 'same' ? 'same' as const : 'similar' as const, why: str(d.why, 120) }));
  const pair_ids = [...new Set((Array.isArray(o.pair_ids) ? o.pair_ids : []).map(Number).filter(id => ids.has(id)))].slice(0, 12);
  return {
    name: str(o.name, 100), seg: str(o.seg, 20), subtype: str(o.subtype, 20),
    verdict, headline: str(o.headline, 60), reason: str(o.reason, 600), duplicates, pair_ids,
  };
}

export type OutfitLook = { title: string; reason: string; item_ids: number[] };
export type OutfitResult = { looks: OutfitLook[] };

/**
 * 코디 추천 결과에서 진열 중인 옷 id만 남긴다. 기준 옷은 모든 코디에 넣고, 같은 조합은 하나만 둔다.
 * 기준 옷과 한여름·한겨울이 부딪히는 옷은 뺀다 (간절기 옷은 유연하게 둔다).
 */
export function cleanOutfit(raw: unknown, owned: Item[], baseIds: number[]): OutfitResult {
  const byId = new Map(owned.filter(it => it.prepared).map(it => [it.id, it]));
  const ids = new Set(byId.keys());
  const base = baseIds.filter(id => ids.has(id));
  const fits = (id: number) => base.every(b => compatible(byId.get(b)!, byId.get(id)!));
  const str = (v: unknown, n: number) => String(v ?? '').trim().slice(0, n);
  const seen = new Set<string>();
  const looks: OutfitLook[] = [];
  for (const l of (Array.isArray((raw as { looks?: unknown })?.looks) ? (raw as { looks: unknown[] }).looks : [])) {
    const o = (l ?? {}) as Record<string, unknown>;
    const picked = (Array.isArray(o.item_ids) ? o.item_ids : []).map(Number).filter(id => ids.has(id) && fits(id));
    const item_ids = [...new Set([...base, ...picked])].slice(0, 8);
    const key = [...item_ids].sort((a, b) => a - b).join(',');
    if (item_ids.length < 2 || seen.has(key)) continue;
    seen.add(key);
    looks.push({ title: str(o.title, 40) || '추천 코디', reason: str(o.reason, 400), item_ids });
  }
  return { looks: looks.slice(0, 3) };
}

// ── 착샷 · 매장 모델 ─────────────────────────────────
export type ModelFace = { image: string; style: FaceStyle } | null;
/** comment: 착샷을 만든 스타일리스트의 짧은 한마디 (예전 작업에는 없다) */
export type LookImageResult = { image: string; look_id?: string; comment?: string };
export type ModelSamplesResult = { samples: { style: FaceStyle; image: string }[] };

/** 지금 정해 둔 매장 모델 얼굴 (app_state key 'model') */
export async function getModelFace(): Promise<ModelFace> {
  const { data } = await db().from('app_state').select('value').eq('key', 'model').maybeSingle();
  const v = (data?.value ?? {}) as { image?: string; style?: string };
  return v.image?.startsWith('products/models/') && FACE_STYLES.some(f => f.key === v.style) ? { image: v.image, style: v.style as FaceStyle } : null;
}

export async function setModelFace(face: { image: string; style: string }) {
  if (!face.image.startsWith('products/models/') || !FACE_STYLES.some(f => f.key === face.style)) throw new JobError('고를 수 없는 얼굴입니다.');
  const { error } = await db().from('app_state').upsert({ key: 'model', value: face, updated_at: new Date().toISOString() });
  if (error) throw new JobError('매장 모델을 저장하지 못했습니다: ' + error.message);
}

/** PC 작업자가 만든 이미지를 WebP로 줄여 저장한다. 착샷은 긴 변 1600px, 얼굴 샘플은 1024px */
export async function saveJobImage(id: number, buf: Buffer, folder: 'looks' | 'models'): Promise<string> {
  await getJob(id);
  const webp = await sharp(buf).rotate().resize(folder === 'looks' ? 1600 : 1024, folder === 'looks' ? 1600 : 1024, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 88 }).toBuffer();
  const path = `products/${folder}/${id}-${Date.now()}.webp`;
  const up = await db().storage.from(BUCKET).upload(path, webp, { contentType: 'image/webp' });
  if (up.error) throw new JobError('이미지를 올리지 못했습니다: ' + up.error.message);
  return path;
}

export function cleanLookImage(raw: unknown, lookId?: string): LookImageResult {
  const image = String((raw as { image?: unknown })?.image ?? '');
  if (!image.startsWith('products/looks/')) throw new JobError('착샷 이미지 경로가 올바르지 않습니다.');
  const comment = String((raw as { comment?: unknown })?.comment ?? '').trim().slice(0, 200);
  return { image, ...(lookId ? { look_id: lookId } : {}), ...(comment ? { comment } : {}) };
}

export function cleanModelSamples(raw: unknown): ModelSamplesResult {
  const list = Array.isArray((raw as { samples?: unknown })?.samples) ? (raw as { samples: unknown[] }).samples : [];
  const samples = list.map(x => x as { style?: string; image?: string })
    .filter(x => FACE_STYLES.some(f => f.key === x.style) && String(x.image).startsWith('products/models/'))
    .map(x => ({ style: x.style as FaceStyle, image: String(x.image) }));
  if (!samples.length) throw new JobError('얼굴 샘플이 없습니다.');
  return { samples };
}

/** 얼굴 보관함 (app_state key 'model_library'). 샘플을 만들 때마다 쌓여, 요청을 지워도 다시 고를 수 있다 */
export async function getModelLibrary(): Promise<{ style: FaceStyle; image: string }[]> {
  const { data } = await db().from('app_state').select('value').eq('key', 'model_library').maybeSingle();
  const faces = ((data?.value ?? {}) as { faces?: { style: FaceStyle; image: string }[] }).faces ?? [];
  return faces.filter(f => f.image?.startsWith('products/models/') && FACE_STYLES.some(s => s.key === f.style));
}

export async function addToModelLibrary(samples: { style: FaceStyle; image: string }[]) {
  const faces = [...samples, ...(await getModelLibrary()).filter(f => !samples.some(s => s.image === f.image))].slice(0, 60);
  const { error } = await db().from('app_state').upsert({ key: 'model_library', value: { faces }, updated_at: new Date().toISOString() });
  if (error) throw new JobError('얼굴 보관함에 저장하지 못했습니다: ' + error.message);
}

/** 룩북 코디에 착샷을 붙인다 */
export async function attachLookImage(lookId: string, image: string) {
  const { error } = await db().from('outfits').update({ image }).eq('id', lookId);
  if (error) throw new JobError('룩북에 착샷을 붙이지 못했습니다: ' + error.message);
}
