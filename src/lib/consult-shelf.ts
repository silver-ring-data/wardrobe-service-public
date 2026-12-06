import { archiveMessage } from '@/lib/archive-error';
import 'server-only';
// 컨시어지 상담 보관 · 삭제와 결과물 보관 (이슈 #155).
// 보관 표시는 app_state의 'concierge_shelf'에 { archived: 상담 번호[], kept: 의뢰 번호[] }로 둔다 (DB 칸을 늘리지 않는다).
// 상담 삭제는 그 상담의 대화와 의뢰를 지운다. 진열한 옷 · 룩북에 실은 착샷 · Hold 옷은 남는다(deleteJob이 지우지 않는다).
// 아직 끝나지 않은 의뢰(맡김 · 준비 중 · 진열 전 확인 대기)가 있으면 지우지 않는다: 새 옷 맡김을 지우면 대기 중인 옷이 숨겨지기 때문이다.
import { adminClient, supabaseEnabled } from '@/lib/supabase/admin';
import { awaitingReview, deleteJob, JobError, type AiJob } from '@/lib/ai-jobs';

const KEY = 'concierge_shelf';
export type Shelf = { archived: number[]; kept: number[] };
const EMPTY: Shelf = { archived: [], kept: [] };

const ids = (v: unknown) => [...new Set((Array.isArray(v) ? v : []).map(Number).filter(n => Number.isInteger(n) && n > 0))];

export async function readShelf(): Promise<Shelf> {
  if (!supabaseEnabled()) return EMPTY;
  const { data } = await adminClient().from('app_state').select('value').eq('key', KEY).maybeSingle();
  const v = (data?.value ?? {}) as Partial<Shelf>;
  return { archived: ids(v.archived), kept: ids(v.kept) };
}

async function write(s: Shelf) {
  const { error } = await adminClient().from('app_state').upsert({ key: KEY, value: s, updated_at: new Date().toISOString() });
  if (error) throw new JobError(archiveMessage('save', '보관 표시', error));
}

const toggle = (list: number[], id: number, on: boolean) => (on ? [...new Set([id, ...list])] : list.filter(x => x !== id));

/** 상담을 보관함으로 옮기거나 목록으로 되돌린다 */
export async function archiveConsult(id: number, on: boolean) {
  const s = await readShelf();
  await write({ ...s, archived: toggle(s.archived, id, on) });
}

/** 결과(의뢰 하나)에 보관 표시를 하거나 뗀다 */
export async function keepResult(jobId: number, on: boolean) {
  const s = await readShelf();
  await write({ ...s, kept: toggle(s.kept, jobId, on) });
}

/** 이 상담에 든 의뢰: input.consult가 이 번호이거나, 상담 번호가 없는 예전 의뢰 중 첫 의뢰 번호가 이 번호인 것 */
async function consultJobs(id: number): Promise<AiJob[]> {
  const db = adminClient();
  const [{ data: a, error }, { data: b }] = await Promise.all([
    db.from('ai_jobs').select('*').eq('input->>consult', String(id)),
    db.from('ai_jobs').select('*').eq('id', id).is('input->>consult', null),
  ]);
  if (error) throw new JobError(archiveMessage('read', '이 상담의 의뢰', error));
  const all = [...(a ?? []), ...(b ?? [])] as AiJob[];
  return [...new Map(all.map(j => [j.id, j])).values()];
}

/**
 * 상담을 지운다: 대화(consult_messages)와 의뢰(ai_jobs)를 지우고 보관 표시도 뗀다.
 * 끝나지 않은 의뢰가 있으면 JobError로 까닭을 알린다
 */
export async function deleteConsult(id: number) {
  const jobs = await consultJobs(id);
  const open = jobs.filter(j => j.status === 'pending' || j.status === 'running' || awaitingReview(j));
  if (open.length) throw new JobError('아직 끝나지 않은 의뢰가 있어 지울 수 없어요. 준비가 끝나거나 진열 · 취소를 마친 뒤 지워 주세요.');
  // 이어 묻기(question)는 원래 의뢰를 지울 때 함께 지워지므로 나머지부터 지운다
  for (const j of jobs.sort((x, y) => (x.kind === 'question' ? 1 : 0) - (y.kind === 'question' ? 1 : 0))) {
    try { await deleteJob(j.id); } catch (e) { if (!(e instanceof JobError) || !/찾지 못/.test(e.message)) throw e; }
  }
  const { error } = await adminClient().from('consults').delete().eq('id', id);
  if (error) throw new JobError(archiveMessage('remove', '상담', error));
  const s = await readShelf();
  const gone = new Set(jobs.map(j => j.id));
  await write({ archived: s.archived.filter(x => x !== id), kept: s.kept.filter(x => !gone.has(x)) });
}
