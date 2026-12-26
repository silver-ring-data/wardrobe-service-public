import { archiveMessage } from '@/lib/archive-error';
import 'server-only';
// 컨시어지 상담 보관 · 그룹 · 삭제 (이슈 #155).
// 표시는 account_state의 'concierge_shelf'에 { archived: 상담 번호[], groups: { id, name, ids: 상담 번호[] }[] }로 둔다 (DB 칸을 늘리지 않는다).
// 그룹은 주인이 만드는 폴더다. 상담 하나는 그룹 하나에만 든다. groups가 없는 예전 값은 그룹이 없는 것으로 읽는다.
// 예전의 결과 보관(kept)은 2026-12-06에 지웠다. 저장된 값에 남아 있어도 읽지 않고, 다음에 저장할 때 빠진다.
// 상담 삭제는 그 상담의 대화와 의뢰를 지운다. 진열한 옷 · 룩북에 실은 착용컷 · 찜한 옷은 남는다(deleteJob이 지우지 않는다).
// 아직 끝나지 않은 의뢰(맡김 · 준비 중 · 진열 전 확인 대기)가 있으면 지우지 않는다: 새 옷 맡김을 지우면 대기 중인 옷이 숨겨지기 때문이다.
import { supabaseEnabled } from '@/lib/supabase/admin';
import { ownedDb, readState, writeState } from '@/lib/supabase/owned';
import { readAll } from '@/lib/consults';
import { awaitingReview, chatPhotoPath, deleteJob, JobError, type AiJob } from '@/lib/ai-jobs';

const KEY = 'concierge_shelf';
export type ConsultGroup = { id: string; name: string; ids: number[] };
export type Shelf = { archived: number[]; groups: ConsultGroup[] };
const EMPTY: Shelf = { archived: [], groups: [] };
/** 그룹 이름 길이와 그룹 수의 한도 */
export const GROUP_NAME_MAX = 20, GROUP_MAX = 30;

const ids = (v: unknown) => [...new Set((Array.isArray(v) ? v : []).map(Number).filter(n => Number.isInteger(n) && n > 0))];

export async function readShelf(): Promise<Shelf> {
  if (!supabaseEnabled()) return EMPTY;
  const v = await readState<{ archived: unknown; groups: unknown }>(KEY);
  return { archived: ids(v.archived), groups: groupsOf(v.groups) };
}

/** 저장된 그룹 목록을 읽는다: 모양이 맞지 않는 항목은 버리고, 한 상담이 여러 그룹에 있으면 앞의 그룹만 남긴다 */
function groupsOf(v: unknown): ConsultGroup[] {
  const seen = new Set<number>();
  return (Array.isArray(v) ? v : []).flatMap(g => {
    const { id, name, ids: list } = (g ?? {}) as Record<string, unknown>;
    if (typeof id !== 'string' || !id || typeof name !== 'string') return [];
    const mine = ids(list).filter(n => !seen.has(n));
    mine.forEach(n => seen.add(n));
    return [{ id, name: name.slice(0, GROUP_NAME_MAX), ids: mine }];
  }).slice(0, GROUP_MAX);
}

/** 그룹 이름을 다듬는다. 비었거나 너무 길면 JobError */
function cleanName(name: unknown): string {
  const n = String(name ?? '').replace(/\s+/g, ' ').trim();
  if (!n) throw new JobError('그룹 이름을 적어 주세요.');
  if (n.length > GROUP_NAME_MAX) throw new JobError(`그룹 이름은 ${GROUP_NAME_MAX}자까지 적을 수 있어요.`);
  return n;
}

async function write(s: Shelf) {
  const { error } = await writeState(KEY, s);
  if (error) throw new JobError(archiveMessage('save', '보관 표시', error));
}

const toggle = (list: number[], id: number, on: boolean) => (on ? [...new Set([id, ...list])] : list.filter(x => x !== id));

/** 상담을 보관함으로 옮기거나 목록으로 되돌린다 */
export async function archiveConsult(id: number, on: boolean) {
  const s = await readShelf();
  await write({ ...s, archived: toggle(s.archived, id, on) });
}

/** 그룹 번호의 모양: 화면이 만들어 넘긴다(바로 목록에 보이도록). 예: g1a2b3c */
export const GROUP_ID = /^g[a-z0-9]{1,16}$/;

/** 새 그룹을 만든다. into가 있으면 그 상담을 바로 넣는다 */
export async function createGroup(id: string, name: unknown, into?: number) {
  if (!GROUP_ID.test(id)) throw new JobError('그룹 번호가 올바르지 않아요.');
  const s = await readShelf();
  if (s.groups.some(g => g.id === id)) return;
  if (s.groups.length >= GROUP_MAX) throw new JobError(`그룹은 ${GROUP_MAX}개까지 만들 수 있어요.`);
  const g: ConsultGroup = { id, name: cleanName(name), ids: into ? [into] : [] };
  const groups = into ? s.groups.map(x => ({ ...x, ids: x.ids.filter(n => n !== into) })) : s.groups;
  await write({ ...s, groups: [...groups, g] });
}

/** 그룹 이름을 바꾼다 */
export async function renameGroup(id: string, name: unknown) {
  const s = await readShelf();
  if (!s.groups.some(g => g.id === id)) throw new JobError('그룹을 찾지 못했어요.');
  const n = cleanName(name);
  await write({ ...s, groups: s.groups.map(g => (g.id === id ? { ...g, name: n } : g)) });
}

/** 그룹을 지운다. 안의 상담은 지우지 않고 그룹 밖 목록으로 돌아간다 */
export async function deleteGroup(id: string) {
  const s = await readShelf();
  await write({ ...s, groups: s.groups.filter(g => g.id !== id) });
}

/** 상담을 그룹에 넣는다(group이 null이면 그룹에서 뺀다). 다른 그룹에 있었으면 거기서 빠진다 */
export async function moveToGroup(consult: number, group: string | null) {
  const s = await readShelf();
  if (group && !s.groups.some(g => g.id === group)) throw new JobError('그룹을 찾지 못했어요.');
  await write({ ...s, groups: s.groups.map(g => ({ ...g, ids: g.id === group ? [consult, ...g.ids.filter(n => n !== consult)] : g.ids.filter(n => n !== consult) })) });
}

/** 이 상담에 든 의뢰: input.consult가 이 번호이거나, 상담 번호가 없는 예전 의뢰 중 첫 의뢰 번호가 이 번호인 것 */
async function consultJobs(id: number): Promise<AiJob[]> {
  const db = await ownedDb();
  const [{ data: a, error }, { data: b }] = await Promise.all([
    db.from('ai_jobs').select('*').eq('input->>consult', String(id)),
    db.from('ai_jobs').select('*').eq('id', id).is('input->>consult', null),
  ]);
  if (error) throw new JobError(archiveMessage('read', '이 상담의 의뢰', error));
  const all = [...(a ?? []), ...(b ?? [])] as AiJob[];
  return [...new Map(all.map(j => [j.id, j])).values()];
}

/**
 * 상담을 지운다: 대화(consult_messages)와 의뢰(ai_jobs)를 지우고 보관 · 그룹 표시도 뗀다.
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
  // 대화에 올린 사진은 의뢰가 아니라 대화에만 남아 있어 여기서 지운다
  const db = await ownedDb();
  const { data: msgs, error: e2 } = await readAll<{ data: { attach?: { src?: unknown }[] } | null }>((from, to) => db.messages('data', [id]).order('id').range(from, to));
  if (e2) throw new JobError(archiveMessage('remove', '상담', e2));
  const photos = [...new Set(msgs.flatMap(m => m.data?.attach ?? []).map(a => chatPhotoPath(a.src)).filter((p): p is string => !!p))];
  if (photos.length) await db.files.remove(photos);
  const { error } = await (await ownedDb()).from('consults').delete().eq('id', id);
  if (error) throw new JobError(archiveMessage('remove', '상담', error));
  const s = await readShelf();
  await write({ archived: s.archived.filter(x => x !== id), groups: s.groups.map(g => ({ ...g, ids: g.ids.filter(x => x !== id) })) });
}
