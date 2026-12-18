import { archiveMessage } from '@/lib/archive-error';
import 'server-only';
// 컨시어지 상담과 그 대화 (docs/adr/0017). 의뢰(ai_jobs)는 input.consult로 상담을 가리킨다.
// 표가 아직 없으면(마이그레이션 20261127000000_consults 전) 읽기는 빈 목록, 쓰기는 ConsultStoreMissing을 던진다.
import { ownedDb } from '@/lib/supabase/owned';
import { swapCandidate } from '@/lib/candidate';

export type ConsultRow = { id: number; title: string; stylist: unknown; created_at: string; updated_at: string };
export type ConsultMessageRow = { id: number; consult_id: number; by: 'me' | 'stylist' | 'card'; text: string; data: Record<string, unknown>; job_id: number | null; created_at: string };
/** 상담 하나와 그 말 (오래된 순) */
export type ConsultView = ConsultRow & { messages: ConsultMessageRow[] };
/** 저장할 말 한 줄 (화면이 보낸 값, 서버가 다듬는다) */
export type NewMessage = { by: 'me' | 'stylist' | 'card'; text: string; data?: Record<string, unknown> };

export class ConsultStoreMissing extends Error {}
const MAX_TEXT = 2000;
const MAX_DATA = 20_000;
/** 표가 없을 때의 오류 (relation does not exist) */
const missing = (e: { code?: string; message?: string } | null) => !!e && (e.code === '42P01' || /does not exist|schema cache/i.test(e.message ?? ''));

/** Supabase(PostgREST)가 한 번에 돌려주는 최대 행 수. 넘으면 뒷부분이 말없이 잘린다 */
const PAGE = 1000;
/**
 * 잘리지 않게 PAGE 행씩 나눠 끝까지 읽는다. query는 같은 조건 · 정렬로 범위만 바꿔 다시 만든다.
 * (상담 말이 1000행을 넘자 최근 말이 빠져, 맡긴 직후 브라우저에 붙여 둔 말이 지워지지 않고 대화가 두 번 보였다)
 */
export async function readAll<T>(query: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>): Promise<{ data: T[]; error: { message: string; code?: string } | null }> {
  const all: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await query(from, from + PAGE - 1);
    if (error) return { data: all, error };
    const rows = (data ?? []) as T[];
    all.push(...rows);
    if (rows.length < PAGE) return { data: all, error: null };
  }
}

/** 최근 상담과 그 말. 표가 없으면 빈 목록 */
export async function listConsults(limit = 60): Promise<ConsultView[]> {
  const db = await ownedDb();
  const { data, error } = await db.from('consults').select('*').order('updated_at', { ascending: false }).limit(limit);
  if (error) { if (missing(error)) return []; throw new Error(archiveMessage('read', '상담', error)); }
  const rows = (data ?? []) as ConsultRow[];
  if (!rows.length) return [];
  const { data: msgs, error: e2 } = await readAll<ConsultMessageRow>((from, to) => db.messages('*', rows.map(r => r.id)).order('id').range(from, to));
  if (e2) throw new Error(archiveMessage('read', '상담', e2));
  const by = new Map<number, ConsultMessageRow[]>();
  for (const m of msgs) by.set(m.consult_id, [...(by.get(m.consult_id) ?? []), m]);
  return rows.map(r => ({ ...r, messages: by.get(r.id) ?? [] }));
}

/** 새 상담을 만든다 */
export async function createConsult(): Promise<number> {
  const { data, error } = await (await ownedDb()).from('consults').insert({}).select('id').single();
  if (error) { if (missing(error)) throw new ConsultStoreMissing(); throw new Error(archiveMessage('save', '새 상담', error)); }
  return data.id as number;
}

/** 있는 상담이면 그 번호, 없으면 새 상담 번호 */
export async function ensureConsult(id?: number): Promise<number> {
  if (id && Number.isInteger(id) && id > 0) {
    const { data, error } = await (await ownedDb()).from('consults').select('id').eq('id', id).maybeSingle();
    if (error && missing(error)) throw new ConsultStoreMissing();
    if (data) { await touchConsult(id); return id; }
  }
  return createConsult();
}

/** 상담이 움직인 시각을 남긴다 (목록 순서) */
export async function touchConsult(id: number) {
  await (await ownedDb()).from('consults').update({ updated_at: new Date().toISOString() }).eq('id', id);
}

/** 말을 더한다. jobId가 있으면 그 의뢰와 함께 맡긴 말로 묶는다. 마지막 말의 번호를 돌려준다 */
export async function addMessages(consultId: number, msgs: NewMessage[], jobId?: number): Promise<number> {
  const rows = msgs.slice(0, 40).map(m => {
    const data = m.data ?? {};
    return {
      by: (['me', 'stylist', 'card'] as const).includes(m.by) ? m.by : 'me',
      text: String(m.text ?? '').slice(0, MAX_TEXT), data: JSON.stringify(data).length > MAX_DATA ? {} : data, job_id: jobId ?? null,
    };
  });
  if (!rows.length) return 0;
  const { data, error } = await (await ownedDb()).addMessages(consultId, rows);
  if (error) { if (missing(error)) throw new ConsultStoreMissing(); throw new Error(archiveMessage('save', '대화', error)); }
  await touchConsult(consultId);
  return Math.max(...(data ?? []).map(r => r.id as number));
}

/** 지난 대화에 붙은 찜한 옷(첨부 · 전표 사진)을 산 옷의 번호로 바꾼다. since: 찜한 때 (그 전의 말에는 나오지 않는다) */
export async function swapInMessages(jobId: number, next: number, since: string) {
  const db = await ownedDb();
  const { data: rows, error } = await db.from('consults').select('id').gte('updated_at', since);
  if (error) throw new Error(error.message);
  const ids = ((rows ?? []) as { id: number }[]).map(r => r.id);
  if (!ids.length) return;
  const { data: msgs, error: e2 } = await readAll<Pick<ConsultMessageRow, 'id' | 'consult_id' | 'data'>>((from, to) => db.messages('id,consult_id,data', ids).gte('created_at', since).order('id').range(from, to));
  if (e2) throw new Error(e2.message);
  for (const m of msgs) {
    const data = swapCandidate(m.data, jobId, next);
    const e = data && (await db.updateMessage(m.consult_id, m.id, data)).error;
    if (e) throw new Error(e.message);
  }
}

/** 이 상담의 담당 스타일리스트를 바꾼다 (null이면 내 정보의 기본 담당) */
export async function setConsultStylist(id: number, stylist: unknown) {
  const { error } = await (await ownedDb()).from('consults').update({ stylist: stylist ?? null }).eq('id', id);
  if (error) { if (missing(error)) throw new ConsultStoreMissing(); throw new Error(archiveMessage('save', '바꾼 담당', error)); }
}

/** 상담에서 바꾼 담당 (없으면 null) */
export async function consultStylist(id: number): Promise<unknown> {
  const { data } = await (await ownedDb()).from('consults').select('stylist').eq('id', id).maybeSingle();
  return (data as { stylist?: unknown } | null)?.stylist ?? null;
}

/** 이어 묻기 문맥 (작업자용): 상담의 최근 말과, 그 상담에서 이 질문 전에 맡긴 의뢰 · 앞선 질문 */
export async function consultContext(id: number, beforeJob: number) {
  const db = await ownedDb();
  const [{ data: msgs }, { data: jobs }] = await Promise.all([
    db.messages('by,text', [id]).order('id', { ascending: false }).limit(30),
    db.from('ai_jobs').select('id,kind,status,input,result').eq('input->>consult', String(id)).lt('id', beforeJob).order('id', { ascending: false }).limit(12),
  ]);
  type J = { id: number; kind: string; status: string; input: Record<string, unknown>; result: Record<string, unknown> | null };
  return { messages: ((msgs ?? []) as { by: string; text: string }[]).reverse(), jobs: ((jobs ?? []) as J[]).reverse() };
}
