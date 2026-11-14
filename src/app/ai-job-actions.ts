'use server';
// AI 작업함 서버 액션. 작업을 넣고 상태·결과를 읽는다. 처리는 PC 작업자가 한다.
import { getRole, isOwner } from '@/lib/auth-server';
import { supabaseEnabled } from '@/lib/supabase/admin';
import { imgUrl } from '@/lib/data';
import { createJob, deleteJob, getAiState, JobError, listJobs, retryJob, setAiEnabled, type AiJob } from '@/lib/ai-jobs';
import { listInbox } from '@/lib/inbox';
import { fetchProductImage } from '@/lib/ai/product-link';

type Result = { ok: true } | { ok: false; error: string };
const GUEST = '구경 모드에서는 쓸 수 없어요.';
const failure = (e: unknown): { ok: false; error: string } => {
  if (e instanceof JobError) return { ok: false, error: e.message };
  console.error('[ai-jobs]', e);
  return { ok: false, error: '처리하지 못했어요.' };
};

export type AiStatus = { enabled: boolean; worker_seen_at: string | null; inbox: number; owner: boolean };
export type JobView = AiJob & { src?: string };

/** AI 연결 상태 · PC 마지막 확인 시각 · 상품컷 대기 수. Supabase가 없으면 null */
export async function getAiStatus(): Promise<AiStatus | null> {
  const role = await getRole();
  if (!role || !supabaseEnabled()) return null;
  const [state, inbox] = await Promise.all([getAiState(), listInbox()]);
  return { ...state, inbox: inbox.length, owner: role === 'owner' };
}

export async function setAiConnection(enabled: boolean): Promise<Result> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  try { await setAiEnabled(enabled); return { ok: true }; } catch (e) { return failure(e); }
}

/** 최근 작업 (최신순). 입력 사진은 고정 주소로 바꿔 준다 */
export async function listAiJobs(): Promise<JobView[]> {
  if (!(await isOwner()) || !supabaseEnabled()) return [];
  return (await listJobs()).map(j => ({ ...j, src: j.image ? imgUrl(j.image) : undefined }));
}

/** 살까 말까 요청: 사진 또는 쇼핑몰 링크(대표 사진을 받아 둔다) + 메모 */
export async function requestPurchase(form: FormData): Promise<Result & { id?: number }> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  const str = (k: string) => String(form.get(k) || '').trim();
  const file = form.get('image'), imageUrl = str('image_url'), sourceUrl = str('source_url');
  try {
    let image: { buf: Blob | Buffer; type: string } | undefined;
    if (file instanceof File && file.size) image = { buf: file, type: file.type };
    else if (imageUrl) {
      try { image = await fetchProductImage(imageUrl); } catch { return { ok: false, error: '링크의 상품 사진을 가져오지 못했어요. 사진으로 넣어 주세요.' }; }
    } else return { ok: false, error: '사진이나 링크를 넣어 주세요.' };
    const id = await createJob('purchase', {
      name: str('name').slice(0, 100), memo: str('memo').slice(0, 300),
      source_url: /^https:\/\//.test(sourceUrl) ? sourceUrl.slice(0, 1000) : '',
    }, image);
    return { ok: true, id };
  } catch (e) { return failure(e); }
}

/** 코디 추천 요청: 원하는 것(글) + 기준 옷(Styling room에 담은 옷, 없어도 된다) */
export async function requestOutfit(request: string, baseIds: number[]): Promise<Result & { id?: number }> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  const text = request.trim().slice(0, 300);
  const base_ids = [...new Set(baseIds.map(Number).filter(n => Number.isInteger(n) && n > 0))].slice(0, 6);
  if (!text && !base_ids.length) return { ok: false, error: '원하는 코디를 적거나 기준 옷을 담아 주세요.' };
  try { return { ok: true, id: await createJob('outfit', { request: text, base_ids }) }; } catch (e) { return failure(e); }
}

export async function retryAiJob(id: number): Promise<Result> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  try { await retryJob(id); return { ok: true }; } catch (e) { return failure(e); }
}

export async function deleteAiJob(id: number): Promise<Result> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  try { await deleteJob(id); return { ok: true }; } catch (e) { return failure(e); }
}
