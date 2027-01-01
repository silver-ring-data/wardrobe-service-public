import { archiveMessage } from '@/lib/archive-error';
import 'server-only';
// 컨시어지(요청)와 AI 연결 상태. 앱이 작업을 넣고, PC 작업자(scripts/auto-register)가 가져가 결과를 채운다.
import { applyStaged, dropStaged, fitToCategory, inboxItem, isSeg, setOwnerValues, stagedFrom, type Staged } from '@/lib/inbox';
import { cleanAttrs } from '@/lib/clean-attrs';
import { cleanConflict, type AttrConflict } from '@/lib/attr-conflict';
import sharp from 'sharp';
import { supabaseEnabled } from '@/lib/supabase/admin';
import { ownedDb, readState, writeState } from '@/lib/supabase/owned';
import { imgUrl } from '@/lib/img-url';
import { FACE_STYLES, type FaceStyle } from '@/lib/look-options';
import { checkLook, dropSentences, headOf, moodMix, needsInner, whyBroken, type LookCheck, type Piece } from '@/lib/ai/outfit-rules';
import { CANDIDATE_PREFIX, isCandidateId, type Candidate, type CandidateLook } from '@/lib/candidate';
import { normalizeCut, shrinkOriginal } from '@/lib/cut';
import { keepMarks, markedIds } from '@/lib/item-marks';
import { heldImages } from '@/lib/holding';
import { consultStylist, ConsultStoreMissing, ensureConsult } from '@/lib/consults';
import { defaultStylist } from '@/lib/customer-card';
import { CATS, role, validSubtype, type Item, type Seg } from '@/lib/wardrobe';
import { cleanExtras, type Extra, type Fill } from '@/lib/example-items';
import { cleanFits, type Fit } from '@/lib/fits';
import { BUY_PHOTO_MAX, photoOf } from '@/lib/ref-photos';
import { MEMO_MAX, SAY_MAX } from '@/lib/say-limits';
import { chosenPhotos, unusedPhotos } from '@/lib/job-photos';
import { cleanCritiquePicks, type CritiqueAsk, type CritiquePick } from '@/lib/critique-ask';

// pressing: 100 프레싱 룸의 새 옷 맡기기(상품컷 만들기). input = { clothes_id, name, image(대기열 원본 경로) }
//   옷 수선은 같은 pressing에 mode: 'repair'(진열된 옷의 상품컷 다시 만들기, input에 고칠 점 memo와 지금 상품컷 current·분류를 담는다)
//   결과는 확인 대기(applied: false)로 끝나고, 주인이 「진열에 걸기」를 누르면 진열하고 applied: true가 된다. applied가 없는 예전 결과는 진열 완료다
export type JobKind = 'purchase' | 'outfit' | 'look_image' | 'model_samples' | 'compare' | 'question' | 'pressing';
export type JobStatus = 'pending' | 'running' | 'done' | 'failed';
export type AiJob = {
  id: number; kind: JobKind; status: JobStatus; input: Record<string, unknown>; image: string | null;
  result: Record<string, unknown> | null; error: string; created_at: string; updated_at: string;
};
export type AiState = { enabled: boolean; worker_seen_at: string | null };

export class JobError extends Error {}

/**
 * 요청의 기록 (input.log). 접수 · 시작 · 도착 · 실패 · 다시 맡김 같은 일이 생길 때마다 하나씩 쌓아,
 * 컨시어지 쪽지 칸에 안내 메시지로 보인다. 글은 화면이 일(ev)과 작업 종류로 정하고, note에는 고칠 점 같은 덧붙일 말만 둔다
 */
export type JobEvent = 'received' | 'start' | 'done' | 'failed' | 'retry' | 'continue' | 'accept' | 'applied' | 'held';
/** ver: 시작할 때 작업자가 알린 프롬프트 버전(커밋). rules: 끝낼 때 결과 검사에서 어긋난 코디 규칙 (이슈 #242) */
export type JobLog = { at: string; ev: JobEvent; note?: string; ver?: string; rules?: string[] };
const LOG_MAX = 40;
/** input에 기록 하나를 더한 새 input */
export const withLog = (input: Record<string, unknown>, ev: JobEvent, note?: string, more: Pick<JobLog, 'ver' | 'rules'> = {}): Record<string, unknown> => {
  const log = Array.isArray(input.log) ? (input.log as JobLog[]) : [];
  return { ...input, log: [...log, { at: new Date().toISOString(), ev, ...(note?.trim() ? { note: note.trim().slice(0, 300) } : {}), ...more }].slice(-LOG_MAX) };
};
/** 저장된 요청에 기록 하나를 더한다. 기록은 안내용이라 저장하지 못해도 하던 일을 멈추지 않는다 */
export async function appendLog(id: number, ev: JobEvent, note?: string, more?: Pick<JobLog, 'ver' | 'rules'>) {
  const { data } = await (await db()).from('ai_jobs').select('input').eq('id', id).maybeSingle();
  if (!data) return;
  await (await db()).from('ai_jobs').update({ input: withLog((data.input ?? {}) as Record<string, unknown>, ev, note, more) }).eq('id', id);
}
const JOB_IMAGE_PREFIX = 'products/jobs/';
const IMAGE_TYPE = /^image\/(png|jpeg|webp)$/;

async function db() {
  if (!supabaseEnabled()) throw new JobError('아카이브에 연결되지 않아 의뢰를 맡길 수 없어요. 대화는 이 자리에서만 이어져요.');
  return ownedDb();
}

// ── AI 연결 상태 ─────────────────────────────────────
export async function getAiState(): Promise<AiState> {
  const v = await readState<AiState>('ai');
  return { enabled: v.enabled !== false, worker_seen_at: v.worker_seen_at ?? null };
}

async function patchAiState(patch: Partial<AiState>) {
  const next = { ...(await getAiState()), ...patch };
  const { error } = await writeState('ai', next);
  if (error) throw new JobError(archiveMessage('save', '작업실 OPEN · CLOSED', error));
  return next;
}
export const setAiEnabled = (enabled: boolean) => patchAiState({ enabled });
/** PC 작업자가 확인할 때마다 시각을 남긴다 */
export const touchWorker = () => patchAiState({ worker_seen_at: new Date().toISOString() });

// ── 작업 ─────────────────────────────────────────────
/** of: 구매 상담에서 이 사진이 속한 후보 번호 (0부터, 전체에 붙인 사진은 비워 둔다. src/lib/ref-photos.ts) */
export type JobPhoto = { buf: Blob | Buffer; type: string; of?: number };

/** 올린 사진을 줄여 작업 사진 자리에 두고 경로를 돌려준다 (원본은 저장하기 전에 줄인다, src/lib/cut.ts의 shrinkOriginal) */
async function saveJobPhoto(client: Awaited<ReturnType<typeof db>>, p: JobPhoto, name: string): Promise<string> {
  if (!IMAGE_TYPE.test(p.type)) throw new JobError('PNG · JPG · WebP 사진만 올릴 수 있어요.');
  let small: Awaited<ReturnType<typeof shrinkOriginal>>;
  try { small = await shrinkOriginal(p.buf); } catch { throw new JobError('사진을 읽지 못했어요. 다른 사진으로 넣어 주세요.'); }
  const path = client.path(JOB_IMAGE_PREFIX, name);
  const up = await client.files.upload(path, small.buf, { contentType: small.type });
  if (up.error) throw new JobError(archiveMessage('save', '사진', up.error));
  return path;
}

/** 말 · 고칠 점에 함께 올릴 수 있는 사진 수. 구매 상담은 후보마다 더할 수 있어 BUY_PHOTO_MAX까지 받는다 */
export const REF_PHOTO_MAX = 4;
/** 화면이 photo_1 …로 넘긴 참고 사진. 어느 후보의 사진인지는 photo_of_1 …에 온다 */
export const formPhotos = (form?: FormData, max = REF_PHOTO_MAX): JobPhoto[] => !form ? [] : Array.from({ length: max }, (_, i) => i + 1).flatMap(n => {
  const f = form.get(`photo_${n}`), of = form.get(`photo_of_${n}`);
  return f instanceof File && f.size > 0 ? [{ buf: f, type: f.type, ...(typeof of === 'string' && /^\d$/.test(of) ? { of: Number(of) } : {}) }] : [];
});
/** 참고 사진을 저장하고 input에 더할 칸을 돌려준다. 하나라도 저장하지 못하면 알리고 맡기지 않는다 (올린 사진이 말없이 빠지지 않게) */
export async function refPhotoInput(photos: JobPhoto[], max = REF_PHOTO_MAX): Promise<{ photos?: string[]; photo_of?: number[] }> {
  if (!photos.length) return {};
  const kept = photos.slice(0, max);
  const client = await db(), at = Date.now(), paths: string[] = [];
  for (const [i, p] of kept.entries()) paths.push(await saveJobPhoto(client, p, `${at}-p${i + 1}.webp`));
  return { photos: paths, ...(kept.some(p => p.of != null) ? { photo_of: kept.map(p => p.of ?? -1) } : {}) };
}

/** 대화에 올린 사진을 저장하고 경로를 돌려준다. 상담을 지울 때 함께 지운다 (consult-shelf.ts의 deleteConsult) */
export async function saveChatPhotos(photos: JobPhoto[]): Promise<string[]> {
  const client = await db(), at = Date.now(), paths: string[] = [];
  for (const [i, p] of photos.entries()) paths.push(await saveJobPhoto(client, p, `${at}-chat${i + 1}.webp`));
  return paths;
}
/** 대화 첨부의 주소가 대화용으로 저장한 사진이면 그 경로 (의뢰의 사진 · 상품컷은 빼고) */
export const chatPhotoPath = (src: unknown) => {
  const path = typeof src === 'string' && src.startsWith('/img/') ? decodeURIComponent(src.slice(5)) : '';
  return path.startsWith(JOB_IMAGE_PREFIX) && /-chat\d+\.webp$/.test(path) ? path : null;
};

/** 다시 맡기며 고칠 점에 붙인 사진 (input.fix_photos). 이번에 붙인 것이 앞에 온다 */
const fixPhotosOf = (job: Pick<AiJob, 'input'>): string[] => (Array.isArray(job.input.fix_photos) ? job.input.fix_photos as unknown[] : []).map(String).filter(p => p.startsWith(JOB_IMAGE_PREFIX));
/**
 * 고칠 점에 붙인 사진을 저장하고 input에 둘 칸과 지울 사진을 돌려준다. 하나라도 저장하지 못하면 다시 맡기지 않는다.
 * keepOld: 앞서 적은 고칠 점도 함께 따르는 일(상품컷)은 그때 붙인 사진도 이어 둔다. fix_photos_new는 이번에 붙인 장수다
 */
async function fixPhotoInput(job: Pick<AiJob, 'input'>, photos: JobPhoto[], keepOld: boolean): Promise<{ add: { fix_photos?: string[]; fix_photos_new?: number }; drop: string[] }> {
  const old = fixPhotosOf(job), now = (await refPhotoInput(photos)).photos ?? [];
  const all = [...now, ...(keepOld ? old : [])].slice(0, REF_PHOTO_MAX);
  return { add: all.length ? { fix_photos: all, fix_photos_new: now.length } : {}, drop: old.filter(p => !all.includes(p)) };
}

/** 앞 의뢰에 올린 참고 사진을 다시 맡길 수 있게 읽는다. 경로를 같이 쓰면 앞 의뢰를 지울 때 사라지므로 새로 저장한다 */
/** cand: 비교 결과에서 한 후보만 이어 보면 그 후보 번호. 다른 후보의 사진은 빼고, 남은 옷이 하나이므로 0번으로 적는다 */
export async function readRefPhotos(raw: unknown, ofs?: unknown, cand = 0): Promise<JobPhoto[]> {
  const client = await db(), out: JobPhoto[] = [];
  for (const [i, x] of (Array.isArray(raw) ? raw : []).slice(0, BUY_PHOTO_MAX).entries()) {
    const p = String(x), of = photoOf(ofs, i);
    if (!p.startsWith(JOB_IMAGE_PREFIX) || (of >= 0 && of !== cand)) continue;
    const { data } = await client.files.download(p);
    if (data) out.push({ buf: data, type: data.type || 'image/webp', ...(of >= 0 ? { of: 0 } : {}) });
  }
  return out;
}

/** 작업을 넣는다. 사진이 여러 장이면(비교 후보) 첫 장을 image에, 전부를 input.images에 순서대로 둔다 */
export async function createJob(kind: JobKind, input: Record<string, unknown>, image?: JobPhoto | JobPhoto[]): Promise<number> {
  const client = await db();
  input = await withConsult(kind, input);
  const photos = image ? (Array.isArray(image) ? image : [image]) : [];
  const paths: string[] = [];
  for (const [i, p] of photos.entries()) paths.push(await saveJobPhoto(client, p, `${Date.now()}-${i}.webp`));
  const { data, error } = await client.from('ai_jobs')
    .insert({ kind, input: withLog(paths.length > 1 ? { ...input, images: paths } : input, 'received'), image: paths[0] ?? null }).select('id').single();
  if (error) throw new JobError(archiveMessage('save', '의뢰', error));
  return data.id;
}

/**
 * 모든 의뢰는 상담에 속한다 (docs/adr/0017): input.consult가 있는 상담이면 그대로, 없으면 새 상담을 만든다.
 * 이어 묻기는 원래 의뢰(parent_id)가 있으면 그 상담에 들어간다. 얼굴 샘플은 상담에 넣지 않는다.
 * 담당 스타일리스트(그 상담의 담당, 없으면 내 정보의 기본 담당)를 input.stylist로 실어 작업자의 말투 · 기준이 되게 한다.
 * 상담 표가 아직 없으면(마이그레이션 전) 상담 없이 넣는다
 */
async function withConsult(kind: JobKind, input: Record<string, unknown>): Promise<Record<string, unknown>> {
  if (kind === 'model_samples') return input;
  let consult: number | undefined;
  try {
    let asked = Number(input.consult) || undefined;
    if (kind === 'question' && input.parent_id) {
      const { data } = await (await db()).from('ai_jobs').select('input').eq('id', Number(input.parent_id)).maybeSingle();
      asked = Number((data?.input as Record<string, unknown> | undefined)?.consult) || asked;
    }
    consult = await ensureConsult(asked);
  } catch (e) {
    if (!(e instanceof ConsultStoreMissing)) throw e;
  }
  const stylist = (consult ? await consultStylist(consult).catch(() => null) : null) ?? await defaultStylist().catch(() => null);
  return { ...input, ...(consult ? { consult } : {}), ...(stylist ? { stylist } : {}) };
}

/** 이어서 묻기의 질문들 (오래된 순) */
export async function listQuestions(parentId: number): Promise<AiJob[]> {
  const { data, error } = await (await db()).from('ai_jobs').select('*').eq('kind', 'question').eq('input->>parent_id', String(parentId)).order('id');
  if (error) throw new JobError(archiveMessage('read', '이어 물은 말', error));
  return data as AiJob[];
}

export async function listJobs(limit = 60): Promise<AiJob[]> {
  const { data, error } = await (await db()).from('ai_jobs').select('*').order('id', { ascending: false }).limit(limit);
  if (error) throw new JobError(archiveMessage('read', '맡기신 의뢰', error));
  return data as AiJob[];
}

/**
 * 알림용 작업 요약. 무거운 input·result 대신 제목과 사진에 쓸 값만 읽는다 (상단바가 1분마다 부르므로 전송량을 줄인다).
 * thumb: 그 요청의 사진 주소 (컨시어지 photoOf와 같은 규칙, 아래 thumbPath)
 */
export type JobSummary = {
  id: number; kind: JobKind; status: JobStatus; error: string; created_at: string; updated_at: string;
  title: string | null; request: string | null; name: string | null; parent_id: string | null; thumb: string | null;
  /** 프레싱 결과의 applied ('false'면 확인 대기) */
  applied: string | null;
  /** 검수 불통과로 끝난 요청의 첫 시도 사진 (있으면 「확인 필요」) */
  try0: string | null;
};
/** 사진을 고르는 데 쓰는 값 (요약을 만들 때만 쓴다) */
export type ThumbSource = {
  kind: JobKind; status: JobStatus; image: string | null; shot: string | null; try0?: string | null; in_image: string | null; in_image0: string | null;
  clothes_id: string | null; base0: string | null; item0: string | null;
};

/**
 * 요청 한 건의 사진: 완료된 착용컷·옷 등록은 결과 사진, 옷 등록은 맡긴 원본, 살까 말까는 후보 사진, 그 밖은 기준 옷의 사진.
 * 옷 사진이 필요하면 { clothes: id }를 돌려주고, 부르는 쪽이 옷장에서 찾는다
 */
export function thumbPath(t: ThumbSource): string | { clothes: number } | null {
  const done = t.status === 'done';
  if (t.status === 'failed' && t.try0) return t.try0;
  if (done && (t.kind === 'look_image' || t.kind === 'pressing') && t.shot) return t.shot;
  if (t.image) return t.image;
  if (t.kind === 'pressing') return t.in_image ?? (t.clothes_id ? { clothes: Number(t.clothes_id) } : null);
  if (t.kind === 'compare') return t.in_image0;
  const id = Number(t.base0 ?? t.item0);
  return id ? { clothes: id } : null;
}

export async function listJobSummaries(limit = 40): Promise<JobSummary[]> {
  const { data, error } = await (await db()).from('ai_jobs')
    .select('id,kind,status,error,created_at,updated_at,image,title:input->>title,request:input->>request,name:input->>name,parent_id:input->>parent_id,applied:result->>applied,try0:result->attempts->0->>image,'
      + 'shot:result->>image,in_image:input->>image,in_image0:input->images->>0,clothes_id:input->>clothes_id,base0:input->base_ids->>0,item0:input->item_ids->>0')
    // 이어 묻기(question)의 답장은 상담 안에서 보이므로 알림에 넣지 않는다
    .neq('kind', 'question').order('id', { ascending: false }).limit(limit);
  if (error) throw new JobError(archiveMessage('read', '맡기신 의뢰', error));
  const rows = data as unknown as (Omit<JobSummary, 'thumb'> & ThumbSource)[];
  // 옷 사진이 필요한 요청의 옷만 한 번에 찾는다
  const picks = rows.map(r => thumbPath(r));
  const ids = [...new Set(picks.flatMap(p => p && typeof p === 'object' ? [p.clothes] : []))];
  const clothes = new Map<number, string | null>();
  if (ids.length) {
    const { data: cs } = await (await db()).from('clothes').select('id,image,thumb_url').in('id', ids);
    for (const c of (cs ?? []) as { id: number; image: string | null; thumb_url: string | null }[]) clothes.set(c.id, c.image ? imgUrl(c.image) : c.thumb_url);
    // 찜한 옷은 옷장 표에 없어 따로 찾는다 (holding.ts가 이 파일을 쓰므로 부를 때 불러온다)
    if (ids.some(isCandidateId)) for (const it of await (await import('@/lib/holding')).heldByIds(ids)) clothes.set(it.id, it.src ?? null);
  }
  return rows.map((r, i) => {
    const p = picks[i];
    const thumb = !p ? null : typeof p === 'object' ? clothes.get(p.clothes) ?? null : imgUrl(p);
    return { id: r.id, kind: r.kind, status: r.status, error: r.error, created_at: r.created_at, updated_at: r.updated_at, title: r.title, request: r.request, name: r.name, parent_id: r.parent_id, applied: r.applied ?? null, try0: r.try0 ?? null, thumb };
  });
}

export async function pendingJobs(): Promise<AiJob[]> {
  const { data, error } = await (await db()).from('ai_jobs').select('*').eq('status', 'pending').order('id');
  if (error) throw new JobError(archiveMessage('read', '기다리는 의뢰', error));
  return data as AiJob[];
}

export async function getJob(id: number): Promise<AiJob> {
  const { data, error } = await (await db()).from('ai_jobs').select('*').eq('id', id).maybeSingle();
  if (error || !data) throw new JobError('이 의뢰를 찾지 못했어요. 화면을 새로 고쳐 주세요.');
  return data as AiJob;
}

/** at: 비교 의뢰의 몇 번째 후보 사진인지 (없으면 첫 사진) */
export async function jobImage(id: number, at?: number): Promise<Blob> {
  const job = await getJob(id);
  const path = at == null ? job.image : (job.input.images as string[] | undefined)?.[at];
  if (!path) throw new JobError('이 의뢰에는 사진이 없어요.');
  const { data, error } = await (await db()).files.download(path);
  if (error || !data) throw new JobError('아카이브에서 사진을 꺼내 오지 못했어요. 잠시 뒤에 다시 부탁드려요.');
  return data;
}

/** 대기 → 처리 중. 이미 다른 곳에서 가져갔으면 false. ver: 작업자의 프롬프트 버전 */
export async function startJob(id: number, ver = ''): Promise<boolean> {
  const { data, error } = await (await db()).from('ai_jobs').update({ status: 'running', updated_at: new Date().toISOString() })
    .eq('id', id).eq('status', 'pending').select('id');
  if (error) throw new JobError(archiveMessage('save', '의뢰 결과', error));
  if (data?.length) await appendLog(id, 'start', undefined, /^[0-9a-f]{7,12}\+?$/.test(ver) ? { ver } : {});
  return !!data?.length;
}

/** ev: 기록에 남길 일 (보통 도착, 주인이 사진을 골라 끝내면 accept). rules: 결과 검사에서 어긋난 코디 규칙 */
export async function finishJob(id: number, result: Record<string, unknown>, ev: JobEvent = 'done', rules: string[] = []) {
  const { error } = await (await db()).from('ai_jobs').update({ status: 'done', result, error: '', updated_at: new Date().toISOString() }).eq('id', id);
  if (error) throw new JobError(archiveMessage('save', '의뢰 결과', error));
  await appendLog(id, ev, undefined, rules.length ? { rules: rules.slice(0, 12) } : {});
}

/** 끝난 작업의 결과만 고친다 (도착 시각은 그대로) */
export async function setJobResult(id: number, result: Record<string, unknown>) {
  const { error } = await (await db()).from('ai_jobs').update({ result }).eq('id', id);
  if (error) throw new JobError(archiveMessage('save', '의뢰 결과', error));
}

/** 실패로 끝낸다. 검수 불통과면 시도한 사진과 의견(result.attempts)을 함께 남긴다 */
export async function failJob(id: number, message: string, result?: ReviewFailedResult, rules: string[] = [], conflict: AttrConflict[] = []) {
  // 수선 요청과 옷 정보가 부딪혀 멈춘 경우: 부딪힌 항목을 input.conflict에 남겨 「옷 정보도 고치고 다시 맡기기」가 읽는다
  const input = conflict.length ? { input: { ...(await getJob(id)).input, conflict } } : {};
  const { error } = await (await db()).from('ai_jobs').update({ status: 'failed', error: message.slice(0, 500), ...(result ? { result } : {}), ...input, updated_at: new Date().toISOString() }).eq('id', id);
  if (error) throw new JobError(archiveMessage('save', '의뢰 결과', error));
  // 검수 불통과면 마지막 사진의 검수 의견을, 아니면 실패 까닭을 남긴다
  await appendLog(id, 'failed', result?.attempts.at(-1)?.problems.join(' / ') || message, rules.length ? { rules: rules.slice(0, 12) } : {});
}

// ── 검수 불통과: 시도한 사진을 주인이 보고 고르거나, 고칠 점을 다듬어 다시 만든다 ──
/** 검수에서 떨어진 시도 한 번. 상품컷 시도는 영역(bounds)도 담는다 */
export type Attempt = { image: string; bounds?: unknown; problems: string[] };
/**
 * 검수 불통과로 끝난 작업의 결과(status: failed). 착용컷은 스타일리스트 한마디(comment),
 * 새 옷 상품컷은 고를 때 쓸 분석 값(analysis)을 함께 담는다
 */
export type ReviewFailedResult = { attempts: Attempt[]; comment?: string; title?: string; analysis?: { seg: string; subtype?: string; name: string; option?: string; attrs?: Record<string, string> } };
const ATTEMPT_PREFIXES = ['products/looks/', 'products/user/'];

/** 작업자가 보낸 시도 목록을 정리한다 (경로·의견만, 최대 3개) */
export function cleanAttempts(raw: unknown): ReviewFailedResult | undefined {
  const r = raw as Partial<ReviewFailedResult> | null;
  const attempts = (Array.isArray(r?.attempts) ? r!.attempts : []).slice(0, 3)
    .map(a => ({ image: String(a?.image ?? ''), ...(a?.bounds ? { bounds: a.bounds } : {}), problems: (Array.isArray(a?.problems) ? a.problems : []).slice(0, 6).map(p => str(p, 200)).filter(Boolean) }))
    .filter(a => ATTEMPT_PREFIXES.some(p => a.image.startsWith(p)));
  if (!attempts.length) return undefined;
  const an = r?.analysis;
  return {
    attempts, ...(r?.comment ? { comment: str(r.comment, 200) } : {}), ...(r?.title ? { title: str(r.title, 30) } : {}),
    ...(an?.seg && an?.name ? { analysis: { seg: str(an.seg, 20), subtype: str(an.subtype, 40), name: str(an.name, 200), option: str(an.option, 200), attrs: Object.fromEntries(Object.entries(an.attrs ?? {}).map(([k, v]) => [str(k, 40), str(v, 200)])) } } : {}),
  };
}

const attemptsOf = (job: Pick<AiJob, 'status' | 'result'>) =>
  job.status === 'failed' ? ((job.result as ReviewFailedResult | null)?.attempts ?? []) : [];

/**
 * 착용컷 「이 사진으로 이어서」의 기준 사진(input.base, products/looks/). 작업자가 참고 사진으로 쓰고,
 * 결과가 나오거나(완성·사진 고르기) 다른 기준으로 바꾸거나 요청을 지우면 지운다
 */
const baseOf = (job: Pick<AiJob, 'input'>) => {
  const b = job.input.base;
  return typeof b === 'string' && b.startsWith('products/looks/') ? b : null;
};
export async function dropBase(job: Pick<AiJob, 'input'>, keep?: string) {
  const base = baseOf(job);
  if (base && base !== keep && !pastImages(job).has(base)) await (await db()).files.remove([base]);
}

/**
 * 지난 결과의 사진을 지운다. 옷장의 옷 · 갤러리의 코디 · 찜한 옷 · 착용컷 비교에서 쓰고 있는 사진과 keep은 남긴다.
 * 쓰는 곳을 읽지 못하면 아무것도 지우지 않는다 (지운 사진은 되돌릴 수 없다)
 */
async function dropUnused(paths: string[], keep: string[] = []) {
  const rest = unusedPhotos(paths, keep);
  if (!rest.length) return;
  try {
    const d = await db();
    const read = async <T>(q: PromiseLike<{ data: unknown; error: { message: string } | null }>) => {
      const { data, error } = await q;
      if (error) throw new Error(error.message);
      return (data ?? []) as T[];
    };
    const [worn, originals, looks, versus, held] = await Promise.all([
      read<{ image: string }>(d.from('clothes').select('image').in('image', rest)),
      read<{ original: string }>(d.from('clothes').select('original').in('original', rest)),
      read<{ image: string }>(d.from('outfits').select('image').in('image', rest)),
      read<{ input: { images?: string[] } }>(d.from('ai_jobs').select('input').eq('kind', 'question').eq('input->>mode', 'shots')),
      heldImages(),
    ]);
    const files = unusedPhotos(rest, [...worn.map(r => r.image), ...originals.map(r => r.original), ...looks.map(r => r.image), ...versus.flatMap(r => r.input.images ?? []), ...held]);
    if (files.length) await d.files.remove(files);
  } catch (e) { console.error('[ai-jobs] 사진을 쓰는 곳을 확인하지 못해 지난 사진을 지우지 않았습니다.', e instanceof Error ? e.message : e); }
}

/** 시도한 사진 파일을 지운다 (keep은 남긴다) */
async function dropAttempts(job: Pick<AiJob, 'status' | 'result' | 'input'>, keep?: string) {
  const past = pastImages(job);
  const files = attemptsOf(job).map(a => a.image).filter(p => p !== keep && !past.has(p) && ATTEMPT_PREFIXES.some(x => p.startsWith(x)));
  if (files.length) await (await db()).files.remove(files);
}

// ── 다시 맡기기 전의 결과 (input.past) ────────────────
/**
 * 다시 맡기면 같은 작업의 결과를 비우고 다시 대기로 돌린다. 상담에서 지난 결과 말풍선이 사라지지 않도록
 * 그때의 결과를 여기에 남긴다. at은 그 결과가 도착한 때, again은 다시 맡긴 때, failed는 검수 불통과였는지.
 * how가 use면 다시 맡긴 것이 아니라 검수 불통과 사진 중 하나를 그대로 쓰기로 고른 것이다(again은 고른 때).
 * error가 있으면 결과 없이 실패한 것이다(result는 빈 값, fix는 다시 맡기며 적은 메모).
 * 사진은 이 목록에 있는 동안 지우지 않고, 목록에서 밀려나거나 작업을 지울 때 지운다
 */
export type PastRound = { at: string; again: string; failed: boolean; result: Record<string, unknown>; how: 'continue' | 'fresh' | 'use'; fix: string; error?: string };
const PAST_MAX = 4;
const pastRounds = (job: Pick<AiJob, 'input'>): PastRound[] => (Array.isArray(job.input.past) ? job.input.past as PastRound[] : []);
/** 지난 결과 하나에 든 사진 경로 */
const roundImages = (r: PastRound): string[] => {
  const res = r.result as { image?: unknown; attempts?: { image?: unknown }[] };
  return [res.image, ...(res.attempts ?? []).map(a => a.image)].filter((p): p is string => typeof p === 'string' && ATTEMPT_PREFIXES.some(x => p.startsWith(x)));
};
const pastImages = (job: Pick<AiJob, 'input'>) => new Set(pastRounds(job).flatMap(roundImages));

/** 지금 결과를 지난 결과에 더한 목록과, 목록에서 밀려나 지울 사진 (지금 결과가 없으면 그대로) */
function keepRound(job: AiJob, how: PastRound['how'], fix: string): { past: PastRound[]; gone: string[] } {
  const now: PastRound[] = job.result ? [{ at: job.updated_at, again: new Date().toISOString(), failed: job.status === 'failed', result: job.result, how, fix }]
    : job.status === 'failed' && job.error ? [{ at: job.updated_at, again: new Date().toISOString(), failed: true, result: {}, how, fix, error: job.error }] : [];
  const all = [...pastRounds(job), ...now];
  const past = all.slice(-PAST_MAX);
  const kept = new Set(past.flatMap(roundImages));
  return { past, gone: all.slice(0, -PAST_MAX).flatMap(roundImages).filter(p => !kept.has(p)) };
}

/** 작업자가 만든 상품컷 시도를 상품컷 규격으로 정리해 저장한다 (검수 불통과 때 주인이 볼 수 있게) */
export async function saveAttemptCut(id: number, buf: Buffer): Promise<{ path: string; bounds: Item['bounds'] }> {
  const job = await getJob(id);
  if (job.kind !== 'pressing' || job.status !== 'running') throw new JobError('이미 손질이 끝난 의뢰예요. 화면을 새로 고쳐 주세요.');
  const { webp, bounds } = await normalizeCut(buf);
  const path = (await db()).path('products/user/', `${Number(job.input.clothes_id)}-${Date.now()}-try.webp`);
  const up = await (await db()).files.upload(path, webp, { contentType: 'image/webp' });
  if (up.error) throw new JobError(archiveMessage('save', '상품컷', up.error));
  return { path, bounds };
}

/**
 * 이 사진 쓰기: 검수에서 떨어진 시도 중 하나를 주인이 골라 통과시킨다.
 * 착용컷은 완성된 착용컷이 되고(룩북에 저장할 수 있다), 상품컷은 확인 대기가 된다(이름·분류·속성을 확인하고 진열에 건다)
 */
export async function acceptAttempt(id: number, index: number) {
  const job = await getJob(id);
  const r = job.result as ReviewFailedResult | null;
  const att = attemptsOf(job)[index];
  if (!r || !att) throw new JobError('고를 수 있는 사진이 없어요.');
  if (job.kind !== 'look_image' && job.kind !== 'pressing') throw new JobError('사진을 고를 수 있는 의뢰가 아니에요.');
  // 확인 필요 결과는 지난 결과로 남긴다. 상담에서 확인 필요 말풍선은 그 자리에 두고, 고른 사진은 그 아래 새 결과로 온다
  const { past, gone } = keepRound(job, 'use', '');
  const kept = { ...job, input: { ...job.input, past } };
  const { error } = await (await db()).from('ai_jobs').update({ input: kept.input }).eq('id', id);
  if (error) throw new JobError(archiveMessage('save', '의뢰 결과', error));
  if (job.kind === 'look_image') {
    await finishJob(id, { image: att.image, ...(r.comment ? { comment: r.comment } : {}), ...(r.title ? { title: r.title } : {}) }, 'accept');
    await dropBase(kept, att.image);
  } else {
    const clothesId = Number(job.input.clothes_id);
    if (isRepair(job)) {
      const { data: it, error } = await (await db()).from('clothes').select('seg,name,image').eq('id', clothesId).maybeSingle();
      if (error || !it) throw new JobError('수선할 옷을 찾지 못했어요. 화면을 새로 고쳐 주세요.');
      await finishJob(id, { clothes_id: clothesId, mode: 'repair', image: att.image, bounds: att.bounds, seg: it.seg, name: it.name, before: repairBase(job, it.image), applied: false }, 'accept');
    } else {
      if (!r.analysis) throw new JobError('분류 정보가 없어 이 사진을 쓸 수 없어요. 다시 맡겨 주세요.');
      const { staged } = stagedFrom(await inboxItem(clothesId), att.image, att.bounds, { ...r.analysis, attrs: r.analysis.attrs ?? {} });
      await finishJob(id, { ...staged, clothes_id: clothesId, applied: false }, 'accept');
    }
    // 진열은 하지 않고 확인 대기로 둔다. 주인이 이름·분류·속성을 보고(고치고) 「진열에 걸기」를 누른다
  }
  // 시도한 사진은 지난 결과에 남아 있는 동안 지우지 않는다. 목록에서 밀려난 사진만 지운다
  await dropAttempts(kept, att.image);
  await dropUnused(gone);
}

/**
 * 착용컷 다시 만들기: 주인이 다듬은 고칠 점(줄마다 하나)을 남기고 다시 대기로 돌린다.
 * baseIndex가 있으면 그 시도 사진을 기준(input.base)으로 남겨, 작업자가 그 사진에서 고칠 점만 반영한다(「이 사진으로 이어서」).
 * photos는 고칠 점에 붙인 사진이다(input.fix_photos, 지난번에 붙인 사진은 지운다).
 * 없으면 처음부터 새로 만든다. 검수를 통과한 착용컷도 갤러리에 싣기 전(확인 대기)이면 같은 방법으로 다시 맡긴다(baseIndex는 그 착용컷)
 */
export async function retryWithFix(id: number, fix: string, baseIndex?: number, photos: JobPhoto[] = []) {
  const job = await getJob(id);
  const shot = job.status === 'done' ? job.result as LookImageResult | null : null;
  if (job.kind !== 'look_image' || !(job.status === 'failed' || (shot?.image && !shot.look_id))) throw new JobError('다시 만들 수 있는 착용컷이 아니에요. 갤러리에 실은 착용컷은 갤러리에서 다시 만들어 주세요.');
  const base = baseIndex == null ? undefined : shot ? shot.image : attemptsOf(job)[baseIndex]?.image;
  if (baseIndex != null && !base) throw new JobError('기준으로 삼을 사진이 없어요.');
  // 지금 결과는 지난 결과로 남기고 사진도 그대로 둔다 (상담에서 앞 말풍선이 사라지지 않게)
  const { past, gone } = keepRound(job, base ? 'continue' : 'fresh', fix.trim().slice(0, SAY_MAX));
  const { base: _old, fix_photos: _p, fix_photos_new: _n, ...rest } = job.input; // eslint-disable-line @typescript-eslint/no-unused-vars
  const shown = await fixPhotoInput(job, photos, false);
  // 처음부터 다시 찍어도 배경 · 장소는 지난 착용컷을 따른다(input.scene, 이슈 #289). 지난 사진은 past에 남아 있는 동안 지우지 않는다
  const scene = base ? undefined : shot?.image ?? attemptsOf(job).at(-1)?.image;
  const input = withLog({ ...rest, ...shown.add, past, fix: fix.trim().slice(0, SAY_MAX), ...(base ? { base } : {}), ...(scene ? { scene } : {}) }, base ? 'continue' : 'retry', fix);
  const { error } = await (await db()).from('ai_jobs').update({ status: 'pending', error: '', result: null, input, updated_at: new Date().toISOString() }).eq('id', id);
  if (error) throw new JobError(archiveMessage('save', '다시 맡긴 의뢰', error));
  // 목록에서 밀려난 사진과, 지난 결과에 없는 예전 기준 사진을 지운다
  if (shown.drop.length) await (await db()).files.remove(shown.drop);
  await dropUnused(gone);
  await dropBase({ input: { ...job.input, past } }, base);
}

/**
 * 수선을 다시 맡길 때 맡긴 옷 정보(seg · subtype · name · option · attrs)를 옷장의 지금 값으로 바꾼다 (이슈 #288).
 * 맡긴 뒤 옷장에서 고친 정보가 다시 만들기 · 검수에 쓰이게 한다. 부딪힌 항목 기록(conflict)도 지운다. 수선이 아니면 input 그대로
 */
async function freshRepairInput(job: Pick<AiJob, 'kind' | 'input'>): Promise<AiJob['input']> {
  if (!isRepair(job)) return job.input;
  const { conflict: _c, ...rest } = job.input; // eslint-disable-line @typescript-eslint/no-unused-vars
  const { data: it } = await (await db()).from('clothes').select('seg,name,option,attrs').eq('id', Number(job.input.clothes_id)).maybeSingle();
  if (!it) return rest;
  const attrs = (it.attrs ?? {}) as Record<string, string>;
  return { ...rest, seg: it.seg, name: it.name, option: it.option ?? '', subtype: attrs.subtype ?? '', attrs };
}

/**
 * 수선 요청이 옷 정보와 부딪혀 멈춘 작업: 옷 정보를 요청한 값으로 고치고 다시 맡긴다.
 * 옷 정보는 부딪힌 항목만 바꾼다(지금 값이 그 사이 바뀌었으면 그 항목은 그대로 둔다)
 */
export async function resolveConflict(id: number) {
  const job = await getJob(id);
  if (!isRepair(job) || job.status !== 'failed') throw new JobError('옷 정보를 함께 고칠 수 있는 수선이 아니에요.');
  const clothesId = Number(job.input.clothes_id);
  const { data: it, error } = await (await db()).from('clothes').select('attrs').eq('id', clothesId).maybeSingle();
  if (error || !it) throw new JobError('수선할 옷을 찾지 못했어요. 화면을 새로 고쳐 주세요.');
  const attrs = { ...((it.attrs ?? {}) as Record<string, string>) };
  const conflict = cleanConflict(job.input.conflict, attrs);
  if (!conflict.length) throw new JobError('고칠 옷 정보가 없어요. 「다시 맡기기」를 눌러 주세요.');
  for (const c of conflict) attrs[c.key] = c.asked;
  const up = await (await db()).from('clothes').update({ attrs, updated_at: new Date().toISOString() }).eq('id', clothesId);
  if (up.error) throw new JobError(archiveMessage('save', '옷 정보', up.error));
  await retryJob(id);
}

/** 다시 맡기며 적은 메모를 더할 칸: 작업자가 가장 우선해서 읽는 글이다. 없는 종류(얼굴 샘플)는 메모를 받지 않는다 */
const MEMO_KEY: Partial<Record<JobKind, 'memo' | 'request' | 'question'>> = { purchase: 'memo', compare: 'memo', look_image: 'memo', outfit: 'request', question: 'question' };
/**
 * 실패하거나 멈춘 작업을 다시 대기로 돌린다. note는 다시 맡기며 적은 메모다.
 * 새 옷 맡기기 · 수선의 메모는 고칠 점(input.feedback)으로, 그 밖에는 처음 메모 · 요청 글 뒤에 더한다.
 * 실패한 까닭 · 검수 불통과 결과는 지난 결과(input.past)로 남긴다
 */
export async function retryJob(id: number, note = '') {
  const job = await getJob(id);
  const memo = note.trim().slice(0, SAY_MAX);
  if (job.kind === 'pressing' && job.status === 'failed' && memo) return repressJob(id, memo);
  const key = MEMO_KEY[job.kind];
  const { past, gone } = job.kind === 'question' ? { past: [], gone: [] } : keepRound(job, 'fresh', memo);
  const was = key ? String(job.input[key] ?? '').trim() : '';
  const input = withLog({ ...(await freshRepairInput(job)), ...(past.length ? { past } : {}), ...(key && memo ? { [key]: [was, memo].filter(Boolean).join(' / ').slice(-MEMO_MAX) } : {}) }, 'retry', memo);
  const { error } = await (await db()).from('ai_jobs').update({ status: 'pending', error: '', result: null, input, updated_at: new Date().toISOString() })
    .eq('id', id).in('status', ['failed', 'running']);
  if (error) throw new JobError(archiveMessage('save', '다시 맡긴 의뢰', error));
  await dropUnused(gone);
}

/** 작업과 그 사진(입력 사진·후보 상품컷), 이어서 물은 질문을 함께 지운다.
 * 아직 진열되지 않은 맡김(pressing)을 지우면 그 옷도 숨긴다 (맡김 취소. 지우지 않고 숨기는 것은 옷장의 숨기기와 같다) */
export async function deleteJob(id: number) {
  const job = await getJob(id);
  const staged = awaitingReview(job) ? (job.result as PressingResult).image : null;
  // 새 옷의 맡김 취소는 옷을 숨긴다. 수선 취소는 옷을 그대로 둔다
  if (job.kind === 'pressing' && !isRepair(job) && (job.status !== 'done' || staged)) {
    const clothesId = Number(job.input.clothes_id);
    if (Number.isInteger(clothesId)) {
      const { error } = await (await db()).from('clothes').update({ hidden: true }).eq('id', clothesId).eq('prepared', false);
      if (error) throw new JobError(archiveMessage('remove', '맡긴 옷', error));
    }
  }
  // 비교 후보 사진(images), 새 옷 맡기기 · 구매 상담 · 묻기에 붙인 사진(photos), 고칠 점에 붙인 사진(fix_photos)
  const images = ['images', 'photos', 'fix_photos'].flatMap(k => Array.isArray(job.input[k]) ? (job.input[k] as unknown[]).map(String) : []);
  // 찜한 옷으로 옮긴 새 옷 맡김(result.held)은 결과의 image가 후보 경로의 상품컷이다
  const res = job.result as { candidate?: { image?: unknown }; held?: boolean; image?: unknown } | null;
  const cut = res?.held ? res.image : res?.candidate?.image;
  // 찜해 둔 후보 상품컷은 요청을 지워도 남긴다 (찜한 옷에서 뺄 때 지운다, holding.ts)
  const held = await heldImages();
  const files = [...new Set([job.image, ...images, typeof cut === 'string' ? cut : null])]
    .filter((p): p is string => !!p && !held.has(p) && (p.startsWith(JOB_IMAGE_PREFIX) || p.startsWith(CANDIDATE_PREFIX)));
  if (files.length) await (await db()).files.remove(files);
  if (staged) await dropStaged(staged);
  const previous = feedbackOf(job)?.previous?.image;
  if (previous && previous !== staged) await dropStaged(previous);
  await dropAttempts(job);
  await dropBase(job);
  // 고른 결과 사진은 지난 결과에도 들어 있다. 진열 · 갤러리에서 쓰므로 남긴다
  await dropUnused([...pastImages(job)], chosenPhotos(job.result, staged));
  if (job.kind !== 'question') {
    // 이어 물은 말에 붙인 사진도 함께 지운다
    const asked = (await listQuestions(id)).flatMap(q => (Array.isArray(q.input.photos) ? q.input.photos as unknown[] : []).map(String)).filter(p => p.startsWith(JOB_IMAGE_PREFIX));
    if (asked.length) await (await db()).files.remove(asked);
    const { error } = await (await db()).from('ai_jobs').delete().eq('kind', 'question').eq('input->>parent_id', String(id));
    if (error) throw new JobError(archiveMessage('remove', '의뢰 기록', error));
  }
  const { error } = await (await db()).from('ai_jobs').delete().eq('id', id);
  if (error) throw new JobError(archiveMessage('remove', '의뢰 기록', error));
}

// ── 결과 검증 ────────────────────────────────────────
const str = (v: unknown, n: number) => String(v ?? '').trim().slice(0, n);
type Verdict = 'buy' | 'think' | 'skip';
const verdictOf = (v: unknown): Verdict => (['buy', 'think', 'skip'].includes(String(v)) ? v as Verdict : 'think');
type Duplicate = { id: number; level: 'same' | 'similar'; why: string };
const cleanDuplicates = (raw: unknown, ids: Set<number>): Duplicate[] => (Array.isArray(raw) ? raw : []).map(d => d as Record<string, unknown>)
  .filter(d => ids.has(Number(d.id))).slice(0, 10)
  .map(d => ({ id: Number(d.id), level: d.level === 'same' ? 'same' as const : 'similar' as const, why: str(d.why, 120) }));

/** 판정 · 착용컷 비교에 대한 주인의 이의 (purchase · question의 input.appeal). 비교는 headline이 권한 착용컷의 이름, reason이 그 까닭이다. of는 앞 판정의 작업, earlier는 그 전에 한 이의 */
export type Appeal = { of: number; verdict: string; headline: string; reason: string; text: string; not_dup: number[]; /** 심층 분석에서 더 깊이 볼 점 (다른 의견만 있으면 빈 목록. 없으면 예전 의뢰) */ focus?: string[]; answers?: CheckAnswer[]; earlier?: { text: string; not_dup: number[]; answers?: CheckAnswer[] }[] };
/** 심층 분석에서 구매 전 확인할 것(q)에 주인이 적은 답(a) */
export type CheckAnswer = { q: string; a: string };
export const cleanAnswers = (raw: unknown): CheckAnswer[] => (Array.isArray(raw) ? raw : []).map(x => ({ q: str((x as CheckAnswer | null)?.q, 120), a: str((x as CheckAnswer | null)?.a, SAY_MAX) })).filter(x => x.q && x.a).slice(0, 4);
/**
 * 살까 말까 결과. candidate·looks는 후보 옷 상품컷과 후보 옷을 넣은 코디다.
 * candidate는 예전 상담과 찜 준비의 결과에만 있다(2026-12-19부터 구매 상담은 상품컷을 만들지 않는다).
 * 예전 결과에는 pair_ids(같이 입을 옷 목록)만 있다.
 */
export type PurchaseResult = {
  name: string; seg: string; subtype: string;
  verdict: Verdict; headline: string; reason: string;
  duplicates: Duplicate[];
  pair_ids: number[];
  /** 상담에서 파악한 구매 옵션 · 속성. 찜하거나 살 때 옷 추가의 옷 정보를 채운다 (예전 결과에는 없다) */
  option?: string;
  attrs?: Record<string, string>;
  candidate?: Candidate;
  looks?: CandidateLook[];
  /** 구매 전 확인할 것: 판매자에게 그대로 물을 수 있는 문장 (이슈 #152, 예전 결과에는 없다) */
  checks?: string[];
};

/** 구매 전 확인할 것을 4개까지, 한 줄 120자까지 */
const cleanChecks = (raw: unknown): { checks?: string[] } => {
  const checks = (Array.isArray(raw) ? raw : []).map(v => str(v, 120)).filter(Boolean).slice(0, 4);
  return checks.length ? { checks } : {};
};

/** 작업자가 보낸 속성에서 글자 값만 남긴다 */
const textAttrs = (raw: unknown): Record<string, string> => Object.fromEntries(Object.entries((raw ?? {}) as Record<string, unknown>)
  .filter(([k, v]) => /^[a-z_]{2,20}$/.test(k) && typeof v === 'string' && v.trim()).slice(0, 30)
  .map(([k, v]) => [k, str(v, 80)]));

/** 작업자가 만든 후보 옷 상품컷 정보를 확인한다. 형식이 맞지 않으면 버린다 (화면은 코디 보드 대신 원본 사진을 보여 준다) */
export function cleanCandidate(raw: unknown): Candidate | undefined {
  const o = (raw ?? null) as Record<string, unknown> | null;
  if (!o || typeof o.image !== 'string' || !o.image.startsWith(CANDIDATE_PREFIX) || o.image.includes('..')) return undefined;
  if (!CATS.some(c => c[0] === o.seg)) return undefined;
  const b = o.bounds as Record<string, unknown> | null;
  const n = (v: unknown, max = 1) => typeof v === 'number' && v >= 0 && v <= max;
  const bounds = b && n(b.x) && n(b.y) && n(b.w) && n(b.h) && n(b.aspect, 20)
    ? { x: b.x as number, y: b.y as number, w: b.w as number, h: b.h as number, aspect: b.aspect as number } : null;
  const attrs = textAttrs(o.attrs);
  return { name: str(o.name, 100) || '후보 옷', seg: o.seg as Seg, subtype: str(o.subtype, 20), image: o.image, bounds, attrs };
}

const pieceOf = (it: Item): Piece => {
  const head = role(it) === 'acc' ? headOf(it.name, String(it.attrs.subtype ?? '')) : undefined;
  return { id: it.id, role: role(it), season: it.attrs.season, ...(needsInner(it.name, it.attrs.notes) ? { inner: true } : {}), ...(head ? { head } : {}) };
};
/** 검사에서 어긋난 것을 기록에 남길 글자로 (「season:62」 「missing:신발」) */
const brokenOf = (c: LookCheck) => [...c.dropped.map(d => `${d.rule}:${d.id}`), ...c.missing.map(m => `missing:${m}`)];

/**
 * 후보 옷을 넣은 코디에서 진열 중인 내 옷 id만 남긴다. 코디 규칙(outfit-rules.ts)에 어긋난 옷은 빼고, 빼고 나서 한 벌이 되지 않는 코디와
 * 되풀이되는 조합은 버린다. 후보 옷 상품컷이 없으면 분류(seg)만으로 본다. 어긋난 규칙은 broken에 더한다
 */
export function cleanCandidateLooks(raw: unknown, owned: Item[], candidate: Candidate | undefined, seg: string, broken: string[] = []): CandidateLook[] {
  const byId = new Map(owned.filter(it => it.prepared).map(it => [it.id, it]));
  const at = candidate?.seg ?? CATS.find(c => c[0] === seg)?.[0];
  const worn = at ? [{ id: 0, role: role({ seg: at }), season: candidate?.attrs.season }] : [];
  const seen = new Set<string>();
  const looks: CandidateLook[] = [];
  for (const l of Array.isArray(raw) ? raw : []) {
    const o = (l ?? {}) as Record<string, unknown>;
    const picked = [...new Set((Array.isArray(o.item_ids) ? o.item_ids : []).map(Number))].filter(id => byId.has(id)).slice(0, 7);
    const check = checkLook(picked.map(id => pieceOf(byId.get(id)!)), { worn });
    broken.push(...brokenOf(check));
    // 후보의 분류를 모르면 무엇이 빠졌는지 알 수 없어 구성은 보지 않는다
    if (at && check.missing.length) continue;
    const item_ids = check.ids;
    const key = [...item_ids].sort((a, b) => a - b).join(',');
    if (!item_ids.length || seen.has(key)) continue;
    seen.add(key);
    looks.push({ title: str(o.title, 40) || '추천 코디', reason: check.dropped.length ? '' : keepMarks(str(o.reason, 400), new Set(byId.keys())), item_ids });
  }
  return looks.slice(0, 3);
}

/** PC 작업자가 보낸 살까 말까 결과에서 형식과 옷 id를 확인한다 (없는 옷 id는 버린다) */
export function cleanPurchase(raw: unknown, owned: Item[], broken: string[] = []): PurchaseResult {
  const o = (raw ?? {}) as Record<string, unknown>;
  const ids = new Set(owned.map(it => it.id));
  const candidate = cleanCandidate(o.candidate);
  const looks = cleanCandidateLooks(o.looks, owned, candidate, str(o.seg, 20), broken);
  const pair_ids = [...new Set([...(Array.isArray(o.pair_ids) ? o.pair_ids : []).map(Number), ...looks.flatMap(l => l.item_ids)])]
    .filter(id => ids.has(id)).slice(0, 12);
  return {
    name: str(o.name, 100), seg: str(o.seg, 20), subtype: str(o.subtype, 20),
    verdict: verdictOf(o.verdict), headline: str(o.headline, 60), reason: str(o.reason, 600),
    duplicates: cleanDuplicates(o.duplicates, ids), pair_ids,
    ...(o.option ? { option: str(o.option, 100) } : {}), ...(o.attrs ? { attrs: textAttrs(o.attrs) } : {}),
    ...(candidate ? { candidate } : {}), ...(looks.length ? { looks } : {}), ...cleanChecks(o.checks),
  };
}

/** 상품 비교 결과: 후보마다 판정과 이유, 고른 후보(pick, 0부터)의 상품컷과 그 옷을 넣은 코디 */
export type CompareOption = { name: string; seg: string; subtype: string; verdict: Verdict; why: string; duplicates: Duplicate[] };
export type CompareResult = { pick: number; headline: string; reason: string; options: CompareOption[]; candidate?: Candidate; looks?: CandidateLook[]; checks?: string[] };

export function cleanCompare(raw: unknown, owned: Item[], count: number, broken: string[] = []): CompareResult {
  const o = (raw ?? {}) as Record<string, unknown>;
  const ids = new Set(owned.map(it => it.id));
  const list = Array.isArray(o.options) ? o.options : [];
  if (list.length !== count) throw new JobError(`후보 ${count}개의 판단이 아직 다 오지 않았어요.`);
  const options = list.map(x => {
    const v = (x ?? {}) as Record<string, unknown>;
    return { name: str(v.name, 100) || '후보', seg: str(v.seg, 20), subtype: str(v.subtype, 20), verdict: verdictOf(v.verdict), why: str(v.why, 300), duplicates: cleanDuplicates(v.duplicates, ids) };
  });
  const pick = Number(o.pick);
  if (!Number.isInteger(pick) || pick < 0 || pick >= count) throw new JobError('고른 후보를 찾지 못했어요. 화면을 새로 고쳐 주세요.');
  const candidate = cleanCandidate(o.candidate);
  const looks = cleanCandidateLooks(o.looks, owned, candidate, options[pick].seg, broken);
  return { pick, headline: str(o.headline, 60), reason: str(o.reason, 600), options, ...(candidate ? { candidate } : {}), ...(looks.length ? { looks } : {}), ...cleanChecks(o.checks) };
}

/**
 * 이어서 묻기의 답. answer는 한두 문장 결론, points는 짧은 항목(예전 답에는 없다).
 * 글 속 `{{옷 id}}`는 화면이 옷 칩으로 바꾼다(item-marks.ts). item_ids는 답에서 추천한 내 옷이다 (Styling room에 바로 담을 수 있다)
 */
/**
 * suggest: 답에서 새로 사기를 권한 옷(옷장에 없는 옷, 최대 3, 이슈 #293). slot은 자리, name은 색 · 소재 · 모양을 담은 짧은 이름, why는 권한 까닭.
 * 상담 화면이 답 아래에 제안 카드로 보이고, 구매 상담 · 예시 옷으로 착용컷 · 코디 추천으로 잇는다
 */
export type Suggest = { slot: string; name: string; why: string };
export type QuestionResult = { answer: string; points?: string[]; item_ids: number[]; review?: CritiqueReview; picks?: CritiquePick[]; checkup?: CheckupReview; suggest?: Suggest[] };
/** 내 코디 평가(input.mode = 'critique')의 잘된 점 · 개선할 점 · 그 외. 이때 points는 없다. picks는 코디에 넣자고 권한 내 옷이다(src/lib/critique-ask.ts) */
export type CritiqueReview = { good: string[]; improve: string[]; etc: string[] };
/**
 * 옷장 점검(input.mode = 'checkup')의 잘 입으신 옷 · 쉬고 있는 옷 · 비어 있는 자리. 이때 points는 없다.
 * gaps의 want는 있으면 좋을 옷의 모습(종류 · 색 · 길이, 구매 상담의 첫 말이 된다), why는 입을 자리 × 계절과 같이 입을 내 옷
 */
export type CheckupReview = { worn: string[]; idle: string[]; gaps: { want: string; why: string }[] };

/** critique: 코디 평가면 평가한 옷과 주인이 고른 물음 (권한 옷을 거르는 데 쓴다) */
export function cleanQuestion(raw: unknown, owned: Item[], critique?: { worn: number[]; ask?: CritiqueAsk }): QuestionResult {
  const o = (raw ?? {}) as Record<string, unknown>;
  const ids = new Set(owned.filter(it => it.prepared).map(it => it.id));
  const answer = keepMarks(str(o.answer, 400), ids);
  if (!answer) throw new JobError('답을 적어 주세요.');
  const lines = (v: unknown, max: number) => (Array.isArray(v) ? v : []).map(p => keepMarks(str(p, 200), ids)).filter(Boolean).slice(0, max);
  const points = lines(o.points, 5);
  const rv = (o.review ?? null) as Record<string, unknown> | null;
  const review: CritiqueReview = { good: lines(rv?.good, 4), improve: lines(rv?.improve, 4), etc: lines(rv?.etc, 3) };
  const ck = (o.checkup ?? null) as Record<string, unknown> | null;
  const checkup: CheckupReview = {
    worn: lines(ck?.worn, 3), idle: lines(ck?.idle, 3),
    gaps: (Array.isArray(ck?.gaps) ? ck.gaps : []).map(g => (g ?? {}) as Record<string, unknown>)
      .map(g => ({ want: str(g.want, 40), why: keepMarks(str(g.why, 200), ids) })).filter(g => g.want).slice(0, 3),
  };
  const picks = critique ? cleanCritiquePicks(o.picks, owned.filter(it => ids.has(it.id)), critique.worn, critique.ask).map(p => ({ ...p, why: keepMarks(p.why, ids) })) : [];
  const said = [...review.good, ...review.improve, ...review.etc, ...checkup.worn, ...checkup.idle, ...checkup.gaps.map(g => g.why)];
  const item_ids = [...new Set([...(Array.isArray(o.item_ids) ? o.item_ids : []).map(Number), ...[answer, ...points, ...said].flatMap(markedIds)].filter(id => ids.has(id)))].slice(0, 8);
  const hasReview = review.good.length + review.improve.length + review.etc.length > 0;
  const hasCheckup = checkup.worn.length + checkup.idle.length + checkup.gaps.length > 0;
  const suggest = (Array.isArray(o.suggest) ? o.suggest : []).map(g => (g ?? {}) as Record<string, unknown>)
    .map(g => ({ slot: str(g.slot, 12) || '소품', name: str(g.name, 40), why: keepMarks(str(g.why, 160), ids) })).filter(g => g.name).slice(0, 3);
  return { answer, ...(points.length ? { points } : {}), item_ids, ...(hasReview ? { review } : {}), ...(picks.length ? { picks } : {}), ...(hasCheckup ? { checkup } : {}), ...(suggest.length ? { suggest } : {}) };
}

/** 한 번에 비교하는 착용컷 수 */
export const VERSUS_MAX = 3;
/** 착용컷 비교(question, input.mode = 'shots')에 맡긴 착용컷 하나. 사진은 같은 순서의 input.images에 둔다 */
export type VersusShot = { title: string; item_ids: number[]; extras?: Extra[]; job?: number; look_id?: string };
/** pick은 권하는 장(0부터), notes는 맡긴 순서대로 한 줄 평, fits는 같은 순서로 주인이 말한 조건마다 맞는지. answer는 권하는 장과 이유 */
export type VersusResult = { answer: string; item_ids: number[]; shots: { pick: number; notes: string[]; fits?: Fit[][] } };

/** 착용컷 비교의 답을 다듬는다. 장마다 평이 하나씩 있고 권하는 장이 그 안에 있어야 한다 */
export function cleanVersus(raw: unknown, owned: Item[], count: number): VersusResult {
  const o = (raw ?? {}) as Record<string, unknown>;
  const ids = new Set(owned.map(it => it.id));
  const answer = keepMarks(str(o.answer, 400), ids), pick = Number(o.pick) - 1;
  const notes = (Array.isArray(o.notes) ? o.notes : []).map(n => keepMarks(str(n, 200), ids));
  if (!answer || notes.length !== count || notes.some(n => !n) || !Number.isInteger(pick) || pick < 0 || pick >= count) throw new JobError('착용컷을 견준 답을 받지 못했어요. 다시 맡겨 주세요.');
  // 장수가 다르면 어느 착용컷의 것인지 알 수 없으므로 조건 확인만 뺀다
  const fits = Array.isArray(o.fits) && o.fits.length === count ? o.fits.map(f => cleanFits(f, s => keepMarks(s, ids))) : [];
  return { answer, item_ids: [], shots: { pick, notes, ...(fits.some(f => f.length) ? { fits } : {}) } };
}

/** extras: 예시 옷 (input.fill이 example · mixed일 때만) */
/** fits: 주인이 말한 조건마다 맞는지 (말한 조건이 없으면 없다). best: 여러 벌 가운데 가장 권하는 한 벌 */
export type OutfitLook = { title: string; reason: string; item_ids: number[]; extras?: Extra[]; fits?: Fit[]; best?: boolean };
export type OutfitResult = { looks: OutfitLook[] };

/** 코디 추천 검사에 쓰는 요청 쪽 조건 */
export type OutfitAsk = {
  base: number[]; fill?: Fill;
  /** 룩북 코디 상담(mode 'review')의 원래 코디 */
  original?: number[];
  /** 입을 달 (1~12) */
  month?: number;
};

/**
 * 코디 추천 결과에서 진열 중인 옷 id만 남긴다. 기준 옷은 모든 코디에 넣고, 같은 조합은 하나만 둔다.
 * 코디 규칙(outfit-rules.ts)에 어긋난 옷은 빼되 기준 옷은 빼지 않고, 빼고 나서 한 벌이 되지 않는 코디는 버린다.
 * 「옷장 옷 + 없는 옷도 추천」(mixed)인데 예시 옷이 한 벌도 없으면 코디는 남기되 retry로 한 번 다시 고르게 한다.
 * broken: 기록에 남길 어긋난 규칙. why: 다시 고르게 할 때 작업자에게 건네는 까닭
 */
export function cleanOutfit(raw: unknown, owned: Item[], ask: OutfitAsk): { result: OutfitResult; broken: string[]; why: string[]; retry?: boolean } {
  const fill = ask.fill ?? 'wardrobe', allowExtras = fill === 'example' || fill === 'mixed';
  const byId = new Map(owned.filter(it => it.prepared).map(it => [it.id, it]));
  const ids = new Set(byId.keys());
  const base = ask.base.filter(id => ids.has(id));
  const pieces = (list: number[]) => list.map(id => pieceOf(byId.get(id)!));
  const original = ask.original?.filter(id => ids.has(id));
  // 원래 코디에 없던 자리(신발을 담지 않은 룩 등)는 빠졌다고 보지 않는다
  const lacking = original ? checkLook(pieces(original), { keep: original }).missing : [];
  const keyOf = (item_ids: number[], extras: Extra[] = []) => [...item_ids].sort((a, b) => a - b).join(',') + '|' + extras.map(e => e.name).join(',');
  const seen = new Set<string>(original ? [keyOf(original)] : []);
  const looks: OutfitLook[] = [], broken: string[] = [], why: string[] = [];
  const given = Array.isArray((raw as { looks?: unknown })?.looks) ? (raw as { looks: unknown[] }).looks : [];
  const pick = Number((raw as { pick?: unknown })?.pick), chosen = Number.isInteger(pick) ? given[pick - 1] : undefined;
  let best: OutfitLook | undefined;
  for (const l of given) {
    const o = (l ?? {}) as Record<string, unknown>;
    const title = str(o.title, 40) || '추천 코디';
    const asked = [...new Set((Array.isArray(o.item_ids) ? o.item_ids : []).map(Number))];
    broken.push(...asked.filter(id => !ids.has(id)).map(id => `unusable:${id}`));
    // 예시 옷만 채우라고 했으면 기준 옷 밖의 내 옷은 넣지 않는다
    const picked = [...new Set([...base, ...(fill === 'example' ? [] : asked.filter(id => ids.has(id)))])].slice(0, 10);
    const extras = allowExtras ? cleanExtras(o.extras) : [];
    const full = checkLook(pieces(picked), { keep: base, original, extras, month: ask.month });
    const check = { ...full, missing: full.missing.filter(m => !lacking.includes(m)) };
    const bad = brokenOf(check);
    broken.push(...bad);
    if (bad.length) why.push(whyBroken(title, check));
    const key = keyOf(check.ids, extras);
    if (check.missing.length || check.ids.length + extras.length < 2 || seen.has(key)) continue;
    seen.add(key);
    const dropped = check.dropped.map(d => d.id), say = (s: string) => keepMarks(dropSentences(s, dropped), ids);
    const reason = say(str(o.reason, 400)), fits = cleanFits(o.fits, say);
    // 격식과 캐주얼이 섞인 코디는 빼지 않고 기록에만 남긴다 (몇 번째 코디인지, 이슈 #292)
    if (moodMix(check.ids.map(id => byId.get(id)!))) broken.push(`mood-mix:${looks.length + 1}`);
    looks.push({ title, reason, item_ids: check.ids, ...(extras.length ? { extras } : {}), ...(fits.length ? { fits } : {}) });
    if (l === chosen) best = looks.at(-1);
  }
  const kept = looks.slice(0, 3);
  // 권한 벌이 규칙 검사에서 빠졌으면 남은 첫 벌을 권한다. 예전 작업자의 답에는 pick이 없어 표시하지 않는다
  if (chosen && kept.length > 1) (best && kept.includes(best) ? best : kept[0]).best = true;
  if (fill === 'mixed' && kept.length && !kept.some(l => l.extras?.length)) {
    broken.push('no-extras');
    why.push('「옷장 옷 + 없는 옷도 추천」인데 예시 옷이 없음: 코디마다 예시 옷(extras)을 1~2벌 넣는다');
    return { result: { looks: kept }, broken, why, retry: true };
  }
  return { result: { looks: kept }, broken, why };
}

// ── 착용컷 · 매장 모델 ─────────────────────────────────
/**
 * 프레싱 룸 결과. 확인 대기 중에는 만들어 둔 상품컷과 분류(Staged)를 담고 applied: false.
 * 진열에 걸면 applied: true. applied가 없는 예전 결과는 진열된 옷(진열 완료)이다
 */
export type PressingResult = { clothes_id: number; seg: string; name: string; image: string; applied?: boolean; mode?: 'repair'; before?: string | null; held?: boolean } & Partial<Omit<Staged, 'seg' | 'name' | 'image'>>;
const isRepair = (job: Pick<AiJob, 'input'>) => job.input.mode === 'repair';
/** 프레싱 결과가 주인의 확인을 기다리는가 */
export const awaitingReview = (job: Pick<AiJob, 'kind' | 'status' | 'result'>) =>
  job.kind === 'pressing' && job.status === 'done' && (job.result as PressingResult | null)?.applied === false;

/** 작업자가 상품컷을 올리면 그 옷의 손질 중인 맡김 작업에 확인 대기로 담는다. 손질 중인 작업이 없으면 false */
export async function stagePressing(clothesId: number, staged: Staged): Promise<boolean> {
  const { data, error } = await (await db()).from('ai_jobs').select('id').eq('kind', 'pressing').eq('status', 'running')
    .eq('input->>clothes_id', String(clothesId)).order('id', { ascending: false }).limit(1);
  if (error) throw new JobError(archiveMessage('read', '맡기신 옷', error));
  const id = data?.[0]?.id as number | undefined;
  if (!id) return false;
  await setJobResult(id, { ...staged, clothes_id: clothesId, applied: false });
  // 다시 손질에서 참고로 쓴 지난 상품컷은 새 상품컷이 들어왔으니 지운다
  const job = await getJob(id);
  const old = feedbackOf(job)?.previous?.image;
  if (old && old !== staged.image && !pastImages(job).has(old)) await dropStaged(old);
  return true;
}

/**
 * 옷 수선을 맡긴다: 진열 중인 옷의 상품컷을 새 사진(있으면) 또는 지금 상품컷과 고칠 점으로 다시 만든다.
 * 같은 옷의 수선이 아직 끝나지 않았으면(맡김·손질 중·확인 대기) 받지 않는다
 */
/** extra: 입력에 함께 둘 값 (상담 번호 consult) */
export async function createRepair(clothesId: number, memo: string, photo?: JobPhoto, extra: { consult?: number } = {}): Promise<number> {
  const { data: it, error } = await (await db()).from('clothes').select('id,seg,name,option,image,attrs,prepared,hidden').eq('id', clothesId).maybeSingle();
  if (error) throw new JobError(archiveMessage('read', '옷 정보', error));
  if (!it || !it.prepared || it.hidden || !it.image) throw new JobError('진열 중인 옷만 수선할 수 있어요.');
  const note = memo.trim().slice(0, SAY_MAX);
  if (!note && !photo) throw new JobError('새 사진이나 고칠 점을 적어 주세요.');
  const { data: open } = await (await db()).from('ai_jobs').select('status,result').eq('kind', 'pressing')
    .eq('input->>clothes_id', String(clothesId)).eq('input->>mode', 'repair').in('status', ['pending', 'running', 'done']);
  if ((open ?? []).some(j => j.status !== 'done' || (j.result as PressingResult | null)?.applied === false)) {
    throw new JobError('이 옷은 이미 수선 중이에요. 컨시어지 100 프레싱 룸에서 확인해 주세요.');
  }
  const attrs = (it.attrs ?? {}) as Record<string, string>;
  return createJob('pressing', {
    ...extra, clothes_id: clothesId, mode: 'repair', name: it.name, title: `${it.name} 수선`, memo: note,
    current: it.image, seg: it.seg, subtype: attrs.subtype ?? '', option: it.option ?? '', attrs,
  }, photo);
}

/** 작업자가 만든 수선 상품컷을 새 경로에 저장하고 확인 대기로 담는다 */
/**
 * 수선 결과의 「원본」(result.before): 이번에 기준으로 삼은 사진. 지난 수선 상품컷에서 이어서 고쳤으면 그 사진,
 * 처음 맡겼거나 처음부터 다시면 지금 진열된 상품컷이다 (2026-12-16 주인 결정: 원본은 맡길 때의 기준 사진)
 */
const repairBase = (job: Pick<AiJob, 'input'>, current: string | null) => feedbackOf(job)?.previous?.image ?? current;

export async function stageRepair(id: number, buf: Buffer): Promise<{ path: string }> {
  const job = await getJob(id);
  if (job.kind !== 'pressing' || !isRepair(job) || job.status !== 'running') throw new JobError('이미 수선이 끝난 의뢰예요. 화면을 새로 고쳐 주세요.');
  const clothesId = Number(job.input.clothes_id);
  const { data: it, error } = await (await db()).from('clothes').select('id,seg,name,image').eq('id', clothesId).maybeSingle();
  if (error || !it) throw new JobError('수선할 옷을 찾지 못했어요. 화면을 새로 고쳐 주세요.');
  const { webp, bounds } = await normalizeCut(buf);
  const path = (await db()).path('products/user/', `${clothesId}-${Date.now()}.webp`);
  const up = await (await db()).files.upload(path, webp, { contentType: 'image/webp' });
  if (up.error) throw new JobError(archiveMessage('save', '상품컷', up.error));
  await setJobResult(id, { clothes_id: clothesId, mode: 'repair', image: path, bounds, seg: it.seg, name: it.name, before: repairBase(job, it.image), applied: false });
  // 다시 손질에서 참고로 쓴 지난 수선 상품컷은 이번 결과의 「원본」(before)으로 보이므로 지우지 않는다
  return { path };
}

/** 진열에 걸기: 확인 대기 결과를 옷에 반영한다 */
export async function applyPressing(id: number) {
  const job = await getJob(id);
  if (!awaitingReview(job)) throw new JobError('진열에 걸 상품컷이 없어요.');
  const r = job.result as PressingResult;
  // 참고 사진(사이즈표 · 다른 각도)과 고칠 점에 붙인 사진은 진열하면 더 쓰지 않으므로 지운다
  const photos = [...(Array.isArray(job.input.photos) ? (job.input.photos as unknown[]).map(String).filter(p => p.startsWith(JOB_IMAGE_PREFIX)) : []), ...fixPhotosOf(job)];
  if (photos.length) await (await db()).files.remove(photos);
  if (r.mode === 'repair') {
    // 수선: 상품컷만 새 경로로 바꿔 건다. 예전 상품컷은 지우지 않는다(결과의 before에 남는다)
    const { error } = await (await db()).from('clothes').update({ image: r.image, bounds: r.bounds, updated_at: new Date().toISOString() }).eq('id', r.clothes_id);
    if (error) throw new JobError(archiveMessage('save', '새 상품컷', error));
  } else {
    await applyStaged(r.clothes_id, { image: r.image, bounds: r.bounds, seg: r.seg as Staged['seg'], subtype: r.subtype ?? '', name: r.name, option: r.option ?? '', attrs: r.attrs ?? {} });
  }
  await setJobResult(id, { ...r, applied: true });
  await appendLog(id, 'applied');
}

/** 확인 화면에서 주인이 고친 값 (정보 수정 창과 같은 칸) */
export type PressEdit = { name: string; seg: string; subtype: string; option: string; attrs: Record<string, string> };

/**
 * 확인 대기 결과를 주인이 고친다. 바꾼 칸은 owner_keys에 더해 「직접」으로 보이고,
 * 옷에도 주인 값으로 남겨 다시 손질해도 유지한다. 비운 칸은 결과에서만 지운다
 */
export async function editPressing(id: number, e: PressEdit) {
  const job = await getJob(id);
  if (!awaitingReview(job) || isRepair(job)) throw new JobError('고칠 수 있는 결과가 없어요. 화면을 새로 고쳐 주세요.');
  const r = job.result as PressingResult;
  if (!isSeg(e.seg)) throw new JobError('분류를 확인해 주세요.');
  const name = e.name.trim().slice(0, 200);
  if (!name) throw new JobError('이름을 입력해 주세요.');
  const seg = e.seg, subtype = validSubtype(seg, e.subtype || ''), option = e.option.trim().slice(0, 200);
  const { attrs } = cleanAttrs(e.attrs, { seg, name, attrs: { subtype } });
  fitToCategory(attrs, seg, subtype, []);
  const clean = Object.fromEntries(Object.entries({ ...attrs, subtype }).filter(([, v]) => v)) as Record<string, string>;
  const before = r.attrs ?? {};
  const owned = new Set(r.owner_keys ?? []);
  for (const k of new Set([...Object.keys(clean), ...Object.keys(before)])) if (k !== 'subtype' && (clean[k] ?? '') !== (before[k] ?? '')) owned.add(k);
  if (name !== r.name) owned.add('name');
  if (option !== (r.option ?? '')) owned.add('option');
  const categoryChanged = seg !== r.seg || subtype !== (r.subtype ?? '');
  if (categoryChanged) owned.add('category');
  const ownerAttrs = Object.fromEntries(Object.entries(clean).filter(([k]) => k !== 'subtype' && owned.has(k)));
  await setOwnerValues(r.clothes_id, {
    ...(owned.has('name') ? { name } : {}), ...(owned.has('option') ? { option } : {}),
    ...(owned.has('category') ? { seg, subtype } : {}), attrs: ownerAttrs,
  });
  await setJobResult(id, { ...r, seg, subtype, name, option, attrs: clean, owner_keys: [...owned] });
}

/** 다시 손질: 만든 상품컷을 버리고, 고칠 점을 남겨 다시 맡긴다 */
/**
 * 다시 손질(새 옷 맡기기·수선)의 고칠 점과 지난 결과. 지난 결과가 있으면 작업자는 그 상품컷을 참고 사진으로 고칠 점만 반영한다.
 * previous: 확인 대기였던 상품컷, 없으면 검수에서 떨어진 마지막 시도와 그때의 분석
 * earlier: 그 전에 다시 손질하며 적은 고칠 점 (오래된 순). 분석이 앞의 고칠 점을 되돌리지 않도록 함께 넘긴다
 */
export type PressFeedback = { fix: string; earlier?: string[]; previous?: { image: string; seg: string; subtype: string; name: string; option: string; attrs: Record<string, string> } };
const feedbackOf = (job: Pick<AiJob, 'input'>) => (job.input.feedback ?? null) as PressFeedback | null;

/** fresh: 고칠 점은 남기되 지난 사진을 기준으로 삼지 않고 처음부터 다시 만든다 (「처음부터 다시」). photos: 고칠 점에 붙인 사진 */
export async function repressJob(id: number, memo: string, fresh = false, photos: JobPhoto[] = []) {
  const job = await getJob(id);
  if (job.kind !== 'pressing' || !(awaitingReview(job) || job.status === 'failed')) throw new JobError('지금은 다시 손질할 수 없어요. 화면을 새로 고쳐 주세요.');
  const r = job.result as PressingResult | null;
  const note = memo.trim().slice(0, SAY_MAX);
  // 처음 요청(새 옷의 등록 메모, 수선의 input.memo)은 그대로 두고, 고칠 점은 지난 결과와 함께 작업에 담는다 (고칠 점이 없으면 처음부터 다시)
  const failed = job.status === 'failed' ? job.result as ReviewFailedResult | null : null;
  const last = failed?.attempts.at(-1);
  // 지난 결과의 분류: 새 옷은 결과·분석에서, 수선은 맡길 때 담은 그 옷의 분류에서 가져온다
  // 수선은 맡긴 뒤 옷장에서 고친 옷 정보를 다시 읽어 쓴다
  const now = await freshRepairInput(job);
  const i = now as { seg?: string; subtype?: string; name?: string; option?: string; attrs?: Record<string, string> };
  const repairInfo = { seg: String(i.seg || r?.seg || ''), subtype: i.subtype ?? '', name: String(i.name || r?.name || ''), option: i.option ?? '', attrs: i.attrs ?? {} };
  const previous: PressFeedback['previous'] = !note || fresh ? undefined
    : r?.image && r.applied === false ? { image: r.image, ...(isRepair(job) ? repairInfo : { seg: r.seg, subtype: r.subtype ?? '', name: r.name, option: r.option ?? '', attrs: r.attrs ?? {} }) }
    : last && isRepair(job) ? { image: last.image, ...repairInfo }
    : last && failed?.analysis ? { image: last.image, seg: failed.analysis.seg, subtype: failed.analysis.subtype ?? '', name: failed.analysis.name, option: failed.analysis.option ?? '', attrs: failed.analysis.attrs ?? {} }
    : undefined;
  // 지금 결과는 지난 결과로 남기고 사진도 그대로 둔다 (상담에서 앞 말풍선이 사라지지 않게)
  const { past, gone } = keepRound(job, fresh ? 'fresh' : 'continue', note);
  const keep = new Set(past.flatMap(roundImages));
  const old = feedbackOf(job)?.previous?.image;
  const { feedback: _old, fix_photos: _p, fix_photos_new: _n, ...bare } = now; // eslint-disable-line @typescript-eslint/no-unused-vars
  const shown = await fixPhotoInput(job, photos, true);
  const rest = { ...bare, ...shown.add };
  const was = feedbackOf(job);
  const earlier = [...(was?.earlier ?? []), ...(was?.fix ? [was.fix] : [])].slice(-5);
  const input = withLog(note || earlier.length
    ? { ...rest, past, feedback: { fix: note, ...(earlier.length ? { earlier } : {}), ...(previous ? { previous } : {}) } satisfies PressFeedback }
    : { ...rest, past }, previous ? 'continue' : 'retry', note);
  const { error } = await (await db()).from('ai_jobs').update({ status: 'pending', error: '', result: null, input, updated_at: new Date().toISOString() }).eq('id', id);
  if (error) throw new JobError(archiveMessage('save', '다시 맡긴 의뢰', error));
  if (shown.drop.length) await (await db()).files.remove(shown.drop);
  await dropUnused([...gone, ...(old && !keep.has(old) && old.startsWith('products/user/') ? [old] : [])], previous ? [previous.image] : []);
}


export type ModelFace = { image: string; style: FaceStyle } | null;
/** comment: 착용컷을 만든 스타일리스트의 짧은 한마디 (예전 작업에는 없다) */
/** item_ids · extras: 작업자가 나머지 자리를 채웠을 때 실제로 입힌 내 옷과 예시 옷 (없으면 입력 그대로) */
/** title: 주인이 이름을 정하지 않은 착용컷(look-options의 UNNAMED_SHOTS)에 작업자가 지은 코디 이름 */
export type LookImageResult = { image: string; look_id?: string; comment?: string; title?: string; item_ids?: number[]; extras?: Extra[]; expression?: string };
export type ModelSamplesResult = { samples: { style: FaceStyle; image: string }[] };

/** 지금 정해 둔 매장 모델 얼굴 (account_state key 'model') */
export async function getModelFace(): Promise<ModelFace> {
  const v = await readState<{ image: string; style: string }>('model');
  return v.image?.startsWith('products/models/') && FACE_STYLES.some(f => f.key === v.style) ? { image: v.image, style: v.style as FaceStyle } : null;
}

export async function setModelFace(face: { image: string; style: string }) {
  if (!face.image.startsWith('products/models/') || !FACE_STYLES.some(f => f.key === face.style)) throw new JobError('고를 수 없는 얼굴입니다.');
  const { error } = await writeState('model', face);
  if (error) throw new JobError(archiveMessage('save', '매장 모델', error));
}

/** 후보 옷 상품컷을 진열 규격으로 저장하고 경로와 상품 영역을 돌려준다 */
export async function saveCandidateCut(id: number, buf: Buffer): Promise<{ path: string; bounds: Item['bounds'] }> {
  await getJob(id);
  const { webp, bounds } = await normalizeCut(buf);
  const path = (await db()).path(CANDIDATE_PREFIX, `${id}-${Date.now()}.webp`);
  const up = await (await db()).files.upload(path, webp, { contentType: 'image/webp' });
  if (up.error) throw new JobError(archiveMessage('save', '상품컷', up.error));
  return { path, bounds };
}

/** PC 작업자가 만든 이미지를 WebP로 줄여 저장한다. 착용컷은 긴 변 1600px, 얼굴 샘플은 1024px */
export async function saveJobImage(id: number, buf: Buffer, folder: 'looks' | 'models'): Promise<string> {
  await getJob(id);
  const webp = await sharp(buf).rotate().resize(folder === 'looks' ? 1600 : 1024, folder === 'looks' ? 1600 : 1024, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 88 }).toBuffer();
  const path = (await db()).path(`products/${folder}/`, `${id}-${Date.now()}.webp`);
  const up = await (await db()).files.upload(path, webp, { contentType: 'image/webp' });
  if (up.error) throw new JobError(archiveMessage('save', '사진', up.error));
  return path;
}

export function cleanLookImage(raw: unknown, lookId?: string): LookImageResult {
  const image = String((raw as { image?: unknown })?.image ?? '');
  if (!image.startsWith('products/looks/')) throw new JobError('착용컷 사진을 찾지 못했어요.');
  const comment = String((raw as { comment?: unknown })?.comment ?? '').trim().slice(0, 200);
  const title = String((raw as { title?: unknown })?.title ?? '').trim().slice(0, 30);
  // 작업자가 나머지 자리를 채웠으면(input.fill) 실제로 입힌 내 옷과 예시 옷을 남긴다
  const o = (raw ?? {}) as { item_ids?: unknown; extras?: unknown };
  const item_ids = Array.isArray(o.item_ids) ? [...new Set(o.item_ids.map(Number).filter(n => Number.isInteger(n) && n !== 0))].slice(0, 10) : [];
  const extras = cleanExtras(o.extras);
  return { image, ...(lookId ? { look_id: lookId } : {}), ...(comment ? { comment } : {}), ...(title ? { title } : {}), ...(item_ids.length ? { item_ids } : {}), ...(extras.length ? { extras } : {}) };
}

export function cleanModelSamples(raw: unknown): ModelSamplesResult {
  const list = Array.isArray((raw as { samples?: unknown })?.samples) ? (raw as { samples: unknown[] }).samples : [];
  const samples = list.map(x => x as { style?: string; image?: string })
    .filter(x => FACE_STYLES.some(f => f.key === x.style) && String(x.image).startsWith('products/models/'))
    .map(x => ({ style: x.style as FaceStyle, image: String(x.image) }));
  if (!samples.length) throw new JobError('얼굴 샘플이 없어요. 설정의 「매장 모델」에서 먼저 만들어 주세요.');
  return { samples };
}

/** 얼굴 보관함 (account_state key 'model_library'). 샘플을 만들 때마다 쌓여, 요청을 지워도 다시 고를 수 있다 */
export async function getModelLibrary(): Promise<{ style: FaceStyle; image: string }[]> {
  const faces = (await readState<{ faces: { style: FaceStyle; image: string }[] }>('model_library')).faces ?? [];
  return faces.filter(f => f.image?.startsWith('products/models/') && FACE_STYLES.some(s => s.key === f.style));
}

export async function addToModelLibrary(samples: { style: FaceStyle; image: string }[]) {
  const faces = [...samples, ...(await getModelLibrary()).filter(f => !samples.some(s => s.image === f.image))].slice(0, 60);
  const { error } = await writeState('model_library', { faces });
  if (error) throw new JobError(archiveMessage('save', '얼굴 샘플', error));
}

/** 룩북 코디에 착용컷을 붙인다 */
export async function attachLookImage(lookId: string, image: string) {
  const { error } = await (await db()).from('outfits').update({ image }).eq('id', lookId);
  if (error) throw new JobError(archiveMessage('save', '갤러리의 착용컷', error));
}
