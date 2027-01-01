import { archiveMessage } from '@/lib/archive-error';
import 'server-only';
// 찜한 옷: 살까 말까 고민하는 옷을 임시로 두는 곳 (이슈 #136).
// 구매 상담이 만든 후보 옷 상품컷을 account_state의 'holding'에 담아 두고, 옷장의 찜한 옷 칸에서 Styling room에 담아
// 착용컷 · 코디 추천을 맡길 수 있게 한다. 「샀어요」를 누르면 상품컷을 옷장 경로로 복사해 진열 옷으로 만든다.
// 옷 id는 후보 옷과 같은 -(10억 + 요청 번호)라 옷장 옷과 겹치지 않는다(candidate.ts).
// 이슈 #160: 새 옷 맡기기의 상품컷도 찜한 옷에 둘 수 있고, 옷마다 진행(고민 중 · 판매자 답 기다림 · 주문함) · 메모 · 참고 링크를
// 쌓아 같은 옷으로 판정을 다시 맡길 수 있다.
import { supabaseEnabled } from '@/lib/supabase/admin';
import { ownedDb, readState, writeState } from '@/lib/supabase/owned';
import { CANDIDATE_PREFIX, candidateItem, candidateItemId, cleanRefs, HOLD_NOTE_MAX, isCandidateId, isHoldStage, swapCandidate, type Candidate, type HeldItem, type HoldInfo, type HoldStage } from '@/lib/candidate';
import { imgUrl } from '@/lib/img-url';
import { CATS, type Item, type Seg } from '@/lib/wardrobe';
import { BUY_PHOTO_MAX } from '@/lib/ref-photos';
import { MEMO_MAX } from '@/lib/say-limits';
import { appendLog, createJob, getJob, refPhotoInput, setJobResult, withLog, type JobPhoto, type PressingResult } from '@/lib/ai-jobs';
import { readAll, swapInMessages } from '@/lib/consults';
import { dropStaged } from '@/lib/inbox';
import { shrinkOriginal } from '@/lib/cut';

const isSeg = (s: string) => CATS.some(c => c[0] === s);

/** 찜할 수 있는 옷 수. 고민은 임시로 하는 것이라 넘치면 먼저 정리하게 한다 */
export const HOLD_MAX = 12;
const KEY = 'holding';

/** 예전 값에는 stage 이후 칸이 없다 (없으면 고민 중 · 빈 메모로 본다) */
export type Held = Candidate & { job_id: number; source_url: string; added_at: string } & Partial<Omit<HoldInfo, 'source_url'>>;

export class HoldError extends Error {}

async function read(): Promise<Held[]> {
  if (!supabaseEnabled()) return [];
  const list = (await readState<{ items: Held[] }>(KEY)).items ?? [];
  return list.filter(h => Number.isInteger(h.job_id) && h.image?.startsWith(CANDIDATE_PREFIX) && isSeg(h.seg));
}

async function write(items: Held[]) {
  const { error } = await writeState(KEY, { items });
  if (error) throw new HoldError(archiveMessage('save', '찜한 옷', error));
}

const infoOf = (h: Held): HoldInfo => ({
  stage: isHoldStage(h.stage) ? h.stage : 'thinking', notes: h.notes ?? '', refs: cleanRefs(h.refs), source_url: h.source_url ?? '',
  ...(h.verdict ? { verdict: h.verdict } : {}), ...(h.judging ? { judging: h.judging } : {}),
});

/**
 * 찜해 둔 옷을 옷장 옷 모양으로 (화면 · 작업자가 옷장 옷처럼 쓴다). 진행 · 메모 같은 기록은 hold에 붙인다.
 * 다시 맡긴 판정이 실패했거나 지워졌으면 「판정 중」 표시를 뺀다
 */
export async function listHeld(): Promise<HeldItem[]> {
  const list = await read();
  const judging = list.map(h => h.judging).filter((n): n is number => Number.isInteger(n));
  const alive = new Set<number>();
  if (judging.length) {
    const { data } = await (await ownedDb()).from('ai_jobs').select('id,status').in('id', judging);
    for (const j of data ?? []) if (j.status === 'pending' || j.status === 'running') alive.add(j.id as number);
  }
  return list.map(h => {
    const info = infoOf(h);
    if (info.judging && !alive.has(info.judging)) delete info.judging;
    return { ...candidateItem(h, h.job_id, imgUrl(h.image)), created_at: h.added_at, hold: info };
  });
}

/** 찜한 옷의 진행 · 메모 · 참고 링크를 고친다 */
export async function updateHeld(jobId: number, patch: { stage?: HoldStage; notes?: string; refs?: unknown }) {
  const list = await read();
  const h = list.find(x => x.job_id === jobId);
  if (!h) throw new HoldError('찜한 옷에 없는 옷입니다.');
  if (patch.stage !== undefined) {
    if (!isHoldStage(patch.stage)) throw new HoldError('이미 다음 단계로 넘어간 옷이에요. 화면을 새로 고쳐 주세요.');
    h.stage = patch.stage;
  }
  if (patch.notes !== undefined) h.notes = String(patch.notes).trim().slice(0, HOLD_NOTE_MAX);
  if (patch.refs !== undefined) h.refs = cleanRefs(patch.refs);
  await write(list);
}

/**
 * 새 옷 맡기기(pressing)의 확인 대기 상품컷을 찜해 둔다: 아직 사지 않은 옷을 먼저 맡긴 경우다.
 * 상품컷은 후보 경로로 옮기고, 대기 중이던 옷(진열 전)은 숨기고, 맡김 결과에는 held를 남긴다.
 * 결과는 applied: true로 두어 「확인 대기」에서 빠진다
 */
export async function holdFromPressing(jobId: number): Promise<void> {
  const job = await getJob(jobId);
  const r = job.result as PressingResult | null;
  if (job.kind !== 'pressing' || job.input.mode === 'repair' || job.status !== 'done' || !r || r.applied !== false) {
    throw new HoldError('찜한 옷에는 진열 전 확인을 기다리는 새 옷만 둘 수 있어요.');
  }
  if (!isSeg(r.seg)) throw new HoldError('분류가 정해지지 않아 찜할 수 없어요.');
  const list = await read();
  if (list.some(h => h.job_id === jobId)) return;
  if (list.length >= HOLD_MAX) throw new HoldError(`찜한 옷은 ${HOLD_MAX}벌까지 둘 수 있어요. 먼저 정리해 주세요.`);
  // 이미 쓴 경로에 덮어쓰지 않는다 (/img 캐시). 후보 경로로 새로 복사한다
  const path = (await ownedDb()).path(CANDIDATE_PREFIX, `held-${jobId}-${Date.now()}.webp`);
  const cp = await (await ownedDb()).files.copy(r.image, path);
  if (cp.error) throw new HoldError(archiveMessage('save', '찜한 옷의 상품컷', cp.error));
  const { data: it } = await (await ownedDb()).from('clothes').select('source_url').eq('id', r.clothes_id).maybeSingle();
  const attrs = Object.fromEntries(Object.entries(r.attrs ?? {}).filter(([k, v]) => v && k !== 'notes').map(([k, v]) => [k, String(v)]));
  try {
    await write([{
      name: r.name || '찜한 옷', seg: r.seg as Seg, subtype: r.subtype ?? '', image: path, bounds: (r.bounds ?? null) as Item['bounds'], attrs,
      job_id: jobId, source_url: (it?.source_url as string | null) ?? '', added_at: new Date().toISOString(), stage: 'thinking',
    }, ...list]);
  } catch (e) { await (await ownedDb()).files.remove([path]); throw e; }
  // 진열 전이던 옷은 숨긴다(맡김 취소와 같다). 결과는 찜한 옷으로 옮긴 상품컷을 가리키고, 예전 확인 대기 상품컷은 지운다
  const { error } = await (await ownedDb()).from('clothes').update({ hidden: true }).eq('id', r.clothes_id).eq('prepared', false);
  if (error) console.error('[holding] 대기 중인 옷을 숨기지 못했습니다:', error.message);
  await setJobResult(jobId, { ...r, image: path, applied: true, held: true });
  await dropStaged(r.image);
  await appendLog(jobId, 'held');
}

/**
 * 찜한 옷의 판정을 다시 맡긴다: 지금 상품컷과 찜한 옷에 쌓은 메모 · 참고 링크로 구매 상담(purchase)을 넣는다.
 * 처음 의뢰의 상담에 붙이고, 결과가 오면 setHeldVerdict가 찜한 옷에 판정을 남긴다. 새 요청 번호를 돌려준다
 */
/** consult: 지금 상담에 붙이고 싶을 때 (없으면 처음 의뢰의 상담) */
/** memo: 이번에 더한 말(구매 목적 등). 찜한 옷 메모 앞에 붙인다 */
/** photos: 상담에서 함께 올린 참고 사진 */
export async function rejudgeHeld(jobId: number, consultHint?: number, memo?: string, photos: JobPhoto[] = []): Promise<number> {
  const list = await read();
  const h = list.find(x => x.job_id === jobId);
  if (!h) throw new HoldError('찜한 옷에 없는 옷입니다.');
  const { data: blob, error } = await (await ownedDb()).files.download(h.image);
  if (error || !blob) throw new HoldError('아카이브에서 찜한 옷의 상품컷을 꺼내 오지 못했어요. 잠시 뒤에 다시 부탁드려요.');
  const { data: from } = await (await ownedDb()).from('ai_jobs').select('input').eq('id', jobId).maybeSingle();
  const consult = consultHint || Number((from?.input as Record<string, unknown> | undefined)?.consult) || undefined;
  const refs = cleanRefs(h.refs);
  const id = await createJob('purchase', {
    ...(consult ? { consult } : {}), name: h.name.slice(0, 100), title: `${h.name} 다시 상담`,
    memo: [memo?.trim(), h.notes].filter(Boolean).join(' / ').slice(0, MEMO_MAX), source_url: /^https:\/\//.test(h.source_url) ? h.source_url.slice(0, 1000) : '',
    ...(refs.length ? { refs } : {}), ...(await refPhotoInput(photos, BUY_PHOTO_MAX)), held_from: jobId,
  }, { buf: blob, type: blob.type || 'image/webp' });
  h.judging = id;
  await write(list);
  return id;
}

/**
 * 상담 없이 사진(상품 링크의 대표 사진 등)으로 바로 찜해 둔다 (ChatGPT의 hold_item, 이슈 #161).
 * 구매 상담 결과의 찜 준비와 같이 「찜 준비」(purchase, input.mode = 'hold') 요청을 넣고, 작업자가 상품컷을 만들면 서버가 담는다.
 * 상담 목록에 빈 상담이 생기지 않도록 상담 없이 넣는다. 새 요청 번호(= 찜한 옷의 요청 번호)를 돌려준다
 */
export async function holdFromPhoto(p: { name: string; image: { buf: Blob | Buffer; type: string }; source_url?: string; memo?: string; stage?: HoldStage; notes?: string }): Promise<number> {
  if ((await read()).length >= HOLD_MAX) throw new HoldError(`찜한 옷은 ${HOLD_MAX}벌까지 둘 수 있어요. 먼저 정리해 주세요.`);
  if (!/^image\/(png|jpeg|webp)$/.test(p.image.type)) throw new HoldError('PNG · JPG · WebP 사진만 올릴 수 있어요.');
  const small = await shrinkOriginal(p.image.buf);
  const path = (await ownedDb()).path('products/jobs/', `${Date.now()}-hold.webp`);
  const up = await (await ownedDb()).files.upload(path, small.buf, { contentType: small.type });
  if (up.error) throw new HoldError(archiveMessage('save', '사진', up.error));
  const source = /^https:\/\//.test(p.source_url ?? '') ? p.source_url!.slice(0, 1000) : '';
  const { data, error } = await (await ownedDb()).from('ai_jobs').insert({
    kind: 'purchase', image: path,
    input: withLog({
      mode: 'hold', name: p.name.slice(0, 100), source_url: source, ...(p.memo ? { memo: p.memo.slice(0, MEMO_MAX) } : {}),
      ...(p.stage && isHoldStage(p.stage) ? { hold_stage: p.stage } : {}), ...(p.notes ? { hold_notes: p.notes.slice(0, HOLD_NOTE_MAX) } : {}),
    }, 'received'),
  }).select('id').single();
  if (error) { await (await ownedDb()).files.remove([path]); throw new HoldError(archiveMessage('save', '찜 준비 의뢰', error)); }
  return data.id as number;
}

/** 찜한 옷의 상품컷 · 이름 · 상품 링크 (구매 상담 비교에 찜한 옷을 후보로 넣을 때) */
export async function heldPhoto(jobId: number): Promise<{ image: { buf: Blob; type: string }; name: string; source_url: string }> {
  const h = (await read()).find(x => x.job_id === jobId);
  if (!h) throw new HoldError('찜한 옷에 없는 옷입니다.');
  const { data, error } = await (await ownedDb()).files.download(h.image);
  if (error || !data) throw new HoldError('아카이브에서 찜한 옷의 상품컷을 꺼내 오지 못했어요. 잠시 뒤에 다시 부탁드려요.');
  return { image: { buf: data, type: data.type || 'image/webp' }, name: h.name, source_url: h.source_url ?? '' };
}

/** 다시 맡긴 판정의 결과를 찜한 옷에 남긴다 (작업자 결과 받기에서 부른다). 찜한 옷에서 이미 뺐으면 하지 않는다 */
export async function setHeldVerdict(heldJob: number, judgeJob: number, r: { verdict: 'buy' | 'think' | 'skip'; headline: string }) {
  const list = await read();
  const h = list.find(x => x.job_id === heldJob);
  if (!h) return;
  h.verdict = { job: judgeJob, verdict: r.verdict, headline: r.headline };
  if (h.judging === judgeJob) delete h.judging;
  await write(list);
}

/** 보관 중인 후보 상품컷 경로 (요청을 지워도 이 사진은 남긴다) */
export async function heldImages(): Promise<Set<string>> {
  return new Set((await read()).map(h => h.image));
}

/** 작업 요청에 담긴 찜한 옷 id만 골라 그 옷을 돌려준다 */
export async function heldByIds(ids: number[]): Promise<Item[]> {
  const want = new Set(ids.filter(isCandidateId));
  if (!want.size) return [];
  return (await listHeld()).filter(it => want.has(it.id));
}

/**
 * 구매 상담 결과의 후보 옷을 찜해 둔다. option은 비교 상담의 후보 번호(없으면 고른 후보).
 * 후보 상품컷이 이미 있으면 바로 담고, 없으면(비교에서 고르지 않은 후보 · 예전 상담) 그 사진으로 상품컷을 만드는
 * 「찜 준비」 요청(purchase, input.mode = 'hold')을 맡긴다. 작업자가 상품컷을 만들면 서버가 이어서 찜한 옷에 담는다.
 * 돌려주는 값: 'held'(바로 담음) · 'converting'(상품컷을 만드는 중)
 */
export async function holdFromJob(jobId: number, option?: number): Promise<'held' | 'converting'> {
  const { data: job, error } = await (await ownedDb()).from('ai_jobs').select('id,kind,status,input,result,image').eq('id', jobId).maybeSingle();
  if (error || !job) throw new HoldError('이 의뢰를 찾지 못했어요. 화면을 새로 고쳐 주세요.');
  if (!['purchase', 'compare'].includes(job.kind) || job.status !== 'done') throw new HoldError('찜할 수 있는 결과가 아니에요.');
  const r = job.result as { candidate?: Candidate; name?: string; pick?: number; options?: { name?: string }[] } | null;
  const input = job.input as { name?: string; memo?: string; source_url?: string; candidates?: { name?: string; source_url?: string }[]; images?: string[] };
  const pick = r?.pick ?? 0;
  const at = job.kind === 'compare' ? (option ?? pick) : 0;
  const list = await read();
  if (at === pick && list.some(h => h.job_id === jobId)) return 'held';
  if (list.length >= HOLD_MAX) throw new HoldError(`찜한 옷은 ${HOLD_MAX}벌까지 둘 수 있어요. 먼저 정리해 주세요.`);
  const source = job.kind === 'compare' ? input.candidates?.[at]?.source_url : input.source_url;
  const c = r?.candidate;
  if (at === pick && c?.image?.startsWith(CANDIDATE_PREFIX)) {
    // ChatGPT에서 바로 찜해 둔 경우(찜 준비 입력의 hold_stage · hold_notes)는 진행과 메모를 함께 남긴다 (src/lib/mcp/tools.ts의 hold_item)
    const seed = job.input as { hold_stage?: unknown; hold_notes?: unknown };
    await write([{
      ...c, name: c.name || r?.name || '찜한 옷', job_id: jobId, source_url: source || '', added_at: new Date().toISOString(),
      ...(isHoldStage(seed.hold_stage) ? { stage: seed.hold_stage } : {}), ...(seed.hold_notes ? { notes: String(seed.hold_notes).slice(0, HOLD_NOTE_MAX) } : {}),
    }, ...list]);
    await appendLog(jobId, 'held');
    return 'held';
  }
  // 상품컷이 없는 후보: 이미 맡긴 찜 준비가 있으면 다시 맡기지 않는다
  const { data: dup } = await (await ownedDb()).from('ai_jobs').select('id').eq('kind', 'purchase').eq('input->>mode', 'hold')
    .eq('input->>from_job', String(jobId)).eq('input->>from_option', String(at)).neq('status', 'failed').limit(1);
  if (dup?.length) return 'converting';
  const photo = job.kind === 'compare' ? input.images?.[at] : job.image;
  if (!photo) throw new HoldError('후보 사진이 없어 상품컷을 만들 수 없어요.');
  // 원래 상담을 지워도 사진이 남도록 사진을 새 요청의 자리로 복사한다
  const path = (await ownedDb()).path('products/jobs/', `${Date.now()}-hold.webp`);
  const cp = await (await ownedDb()).files.copy(photo, path);
  if (cp.error) throw new HoldError(archiveMessage('save', '후보 사진', cp.error));
  const name = (job.kind === 'compare' ? input.candidates?.[at]?.name || r?.options?.[at]?.name : input.name || r?.name) || '찜한 옷';
  const { error: e2 } = await (await ownedDb()).from('ai_jobs').insert({
    kind: 'purchase', image: path,
    input: withLog({ mode: 'hold', name: name.slice(0, 100), source_url: source || '', from_job: jobId, from_option: at, ...(input.memo ? { memo: input.memo } : {}) }, 'received'),
  });
  if (e2) { await (await ownedDb()).files.remove([path]); throw new HoldError(archiveMessage('save', '찜 준비 의뢰', e2)); }
  return 'converting';
}

/** 갤러리 코디에 든 찜한 옷을 산 옷의 번호로 바꾸거나(next), 찜을 풀었으면 뺀다(null). 옷은 이미 옮겼으므로 실패해도 멈추지 않고 기록만 남긴다 */
async function swapInLooks(jobId: number, next: number | null) {
  const id = candidateItemId(jobId);
  const { data, error } = await (await ownedDb()).from('outfits').select('id,item_ids').contains('item_ids', [id]);
  if (error) return console.error('갤러리 코디의 찜한 옷을 찾지 못했습니다:', error.message);
  for (const l of (data ?? []) as { id: string; item_ids: number[] }[]) {
    const item_ids = [...new Set(l.item_ids.flatMap(x => (x !== id ? [x] : next === null ? [] : [next])))];
    const { error: e } = await (await ownedDb()).from('outfits').update({ item_ids }).eq('id', l.id);
    if (e) console.error('갤러리 코디의 찜한 옷을 바꾸지 못했습니다:', e.message);
  }
}

/**
 * 지난 의뢰와 대화에 든 찜한 옷을 산 옷의 번호로 바꾼다. 바꾸지 않으면 그 상담의 코디에서 옷이 사라지고, 이어 맡길 때도 빠진다.
 * 의뢰의 움직인 시각은 그대로 둔다. 옷은 이미 옮겼으므로 실패해도 멈추지 않고 기록만 남긴다
 */
async function swapInHistory(h: Held, next: number) {
  try {
    const db = await ownedDb();
    type Row = { id: number; input: Record<string, unknown>; result: Record<string, unknown> | null };
    // 찜한 옷의 번호는 그 요청 뒤에 맡긴 의뢰에만 나온다
    const { data, error } = await readAll<Row>((from, to) => db.from('ai_jobs').select('id,input,result').gt('id', h.job_id).order('id').range(from, to));
    if (error) throw new Error(error.message);
    for (const j of data) {
      const input = swapCandidate(j.input, h.job_id, next), result = j.result && swapCandidate(j.result, h.job_id, next);
      if (!input && !result) continue;
      const { error: e } = await db.from('ai_jobs').update({ ...(input ? { input } : {}), ...(result ? { result } : {}) }).eq('id', j.id);
      if (e) throw new Error(e.message);
    }
    await swapInMessages(h.job_id, next, h.added_at);
  } catch (e) { console.error('지난 상담의 찜한 옷을 바꾸지 못했습니다:', e); }
}

/** 안 살래요: 찜한 옷에서 뺀다. 요청이 남아 있으면 상품컷은 요청과 함께 두고, 요청을 지웠으면 상품컷도 지운다 */
export async function releaseHeld(jobId: number) {
  const list = await read();
  const h = list.find(x => x.job_id === jobId);
  if (!h) return;
  await write(list.filter(x => x.job_id !== jobId));
  await swapInLooks(jobId, null);
  const { data: job } = await (await ownedDb()).from('ai_jobs').select('id').eq('id', jobId).maybeSingle();
  if (!job) await (await ownedDb()).files.remove([h.image]);
}

/** 샀어요: 상품컷을 옷장 경로로 복사해 진열 옷으로 만들고 찜한 옷에서 뺀다. 새 옷 id를 돌려준다 */
export async function buyHeld(jobId: number): Promise<number> {
  const list = await read();
  const h = list.find(x => x.job_id === jobId);
  if (!h) throw new HoldError('찜한 옷에 없는 옷입니다.');
  // 이미 쓴 경로에 덮어쓰지 않는다 (/img 캐시). 새 경로로 복사한다
  const path = (await ownedDb()).path('products/user/', `held-${jobId}-${Date.now()}.webp`);
  const cp = await (await ownedDb()).files.copy(h.image, path);
  if (cp.error) throw new HoldError(archiveMessage('save', '옷장의 상품컷', cp.error));
  const { data, error } = await (await ownedDb()).from('clothes').insert({
    seg: h.seg, name: h.name.slice(0, 200), option: '', shop: '', source: h.source_url ? 'link' : 'photo', source_url: h.source_url,
    bought_at: new Date().toISOString().slice(0, 10), prepared: true, image: path, bounds: h.bounds,
    attrs: Object.fromEntries(Object.entries({ ...h.attrs, subtype: h.subtype }).filter(([, v]) => v)),
  }).select('id').single();
  if (error) { await (await ownedDb()).files.remove([path]); throw new HoldError(archiveMessage('save', '새 옷', error)); }
  await write(list.filter(x => x.job_id !== jobId));
  await swapInLooks(jobId, data.id as number);
  await swapInHistory(h, data.id as number);
  const { data: job } = await (await ownedDb()).from('ai_jobs').select('id').eq('id', jobId).maybeSingle();
  if (!job) await (await ownedDb()).files.remove([h.image]);
  return data.id as number;
}
