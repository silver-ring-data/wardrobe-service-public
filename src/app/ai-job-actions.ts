'use server';
// 컨시어지 서버 액션. 작업을 넣고 상태·결과를 읽는다. 처리는 PC 작업자가 한다.
import { archiveMessage } from '@/lib/archive-error';
import { dataRole, getRole, isOwner, isTouring } from '@/lib/auth-server';
import { demo } from '@/lib/demo';
import { supabaseEnabled } from '@/lib/supabase/admin';
import { getItems, getMisfits, imgUrl } from '@/lib/data';
import { saveChatPhotos, acceptAttempt, applyPressing, attachLookImage, createJob, createRepair, deleteJob, formPhotos, readRefPhotos, refPhotoInput, REF_PHOTO_MAX, cleanAnswers, type CheckAnswer, type CompareResult, editPressing, getAiState, getJob, getModelFace, getModelLibrary, jobImage, JobError, listJobs, listJobSummaries, repressJob, resolveConflict, retryJob, retryWithFix, setAiEnabled, setJobResult, setModelFace, thumbPath, VERSUS_MAX, type VersusResult, type VersusShot, type AiJob, type PressEdit, type Appeal, type JobSummary, type LookImageResult, type PurchaseResult } from '@/lib/ai-jobs';
import { savedTwin } from '@/lib/saved-looks';
import { ownedDb } from '@/lib/supabase/owned';
import { FACE_STYLES, isBackground, isBangs, isBody, isExpression, isHair, isSide, isLookModel, isShotTime, isPose } from '@/lib/look-options';
import { listInbox } from '@/lib/inbox';
import { BUY_PHOTO_MAX } from '@/lib/ref-photos';
import { fetchProductImage, LinkError, readProductLink } from '@/lib/ai/product-link';
import { cleanRefs, isCandidateId, MAX_CANDIDATES } from '@/lib/candidate';
import { buyHeld, heldByIds, heldPhoto, HoldError, holdFromJob, releaseHeld } from '@/lib/holding';
import type { Item } from '@/lib/wardrobe';
import { cleanExtras, isFill, type Extra, type Fill } from '@/lib/example-items';
import { paletteOf } from '@/lib/palettes';
import { homeRegion, settleCard, type CardState } from '@/lib/customer-card';
import { dayWeather, diaryWeather, type DiaryWeather } from '@/lib/weather';
import { dayPlans, monthPlans, type DayPlans, type MonthPlans } from '@/lib/calendar';
import { checkupScope, checkupSeason, checkupSummary, computeInsights, isCheckupFocus, type CheckupFocus } from '@/lib/insights';
import { cleanCritiqueAsk, type CritiqueAsk } from '@/lib/critique-ask';
import { MEMO_MAX, SAY_MAX } from '@/lib/say-limits';
import { listLooks } from '@/app/actions';
import { archiveConsult, createGroup, deleteConsult, deleteGroup, moveToGroup, readShelf, renameGroup, type Shelf } from '@/lib/consult-shelf';
import { addMessages, ConsultStoreMissing, ensureConsult, listConsults, setConsultStylist, type ConsultView, type NewMessage } from '@/lib/consults';

type Result = { ok: true } | { ok: false; error: string };
const GUEST = '구경 모드에서는 쓸 수 없어요.';
const failure = (e: unknown): { ok: false; error: string } => {
  if (e instanceof JobError) return { ok: false, error: e.message };
  console.error('[ai-jobs]', e);
  return { ok: false, error: '일을 마치지 못했어요. 잠시 뒤에 다시 부탁드려요.' };
};

/**
 * 상담 번호 (input.consult). 한 상담에서 이어 맡긴 의뢰를 묶는 값으로, 그 상담의 첫 의뢰 번호다.
 * 화면(src/components/site/consult-jobs.ts)만 읽고 PC 작업자는 쓰지 않는다. 첫 의뢰는 두지 않는다
 */
const consultOf = (v: unknown): { consult?: number } => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? { consult: n } : {};
};

export type AiStatus = { enabled: boolean; worker_seen_at: string | null; inbox: number; owner: boolean };
/** src: 작업 사진(첫 장)의 주소, srcs: 비교 후보처럼 사진이 여러 장이면 순서대로 모든 주소 */
export type JobView = AiJob & { src?: string; srcs?: string[] };

/** AI 연결 상태 · PC 마지막 확인 시각 · 상품컷 대기 수. Supabase가 없으면 null */
export async function getAiStatus(): Promise<AiStatus | null> {
  const role = await dataRole();
  if (!role) return null;
  // 시연용의 상담은 모두 끝난 일이라 작업실의 상태를 읽지 않는다
  if (role === 'guest') return { enabled: true, worker_seen_at: null, inbox: 0, owner: false };
  const [state, inbox] = await Promise.all([getAiState(), listInbox()]);
  return { ...state, inbox: inbox.length, owner: role === 'owner' };
}

export async function setAiConnection(enabled: boolean): Promise<Result> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  try { await setAiEnabled(enabled); return { ok: true }; } catch (e) { return failure(e); }
}

/** 상단바 알림: AI 연결 상태와 최근 작업 요약. 주인만 본다 (구경 모드·로그인 전에는 null) */
export type BellData = { status: AiStatus; jobs: JobSummary[] };

export async function getConciergeBell(): Promise<BellData | null> {
  if (!(await isOwner())) return null;
  if (!supabaseEnabled()) {
    if (process.env.NODE_ENV !== 'development') return null;
    // 로컬 모드 개발 서버: 컨시어지 예시 요청으로 알림 배치를 확인한다
    const demo = await import('@/data/demo-jobs');
    const { items } = await getItems();
    const src = new Map(items.map(it => [it.id, it.src ?? null]));
    return { status: demo.demoStatus(), jobs: demo.demoJobs().filter(j => j.kind !== 'question').map(j => summaryOf(j, src)) };
  }
  const [status, jobs] = await Promise.all([getAiStatus(), listJobSummaries()]);
  return status ? { status, jobs } : null;
}

// 예시 요청(전체 작업)을 알림용 요약으로 줄인다. 사진은 운영과 같은 규칙(thumbPath)으로 고르고, 예시는 입력 사진을 src에 둔다
function summaryOf(j: JobView, clothes: Map<number, string | null>): JobSummary {
  const s = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v) : null);
  const first = (v: unknown) => (Array.isArray(v) ? s(v[0]) : null);
  const p = thumbPath({ kind: j.kind, status: j.status, try0: j.status === 'failed' ? s((j.result as { attempts?: { image?: string }[] } | null)?.attempts?.[0]?.image) : null, image: j.src ?? j.image, shot: s(j.result?.image), in_image: s(j.input.image), in_image0: first(j.input.images),
    clothes_id: s(j.input.clothes_id), base0: first(j.input.base_ids), item0: first(j.input.item_ids) });
  const thumb = !p ? null : typeof p === 'object' ? clothes.get(p.clothes) ?? null : imgUrl(p);
  return { id: j.id, kind: j.kind, status: j.status, error: j.error, created_at: j.created_at, updated_at: j.updated_at, title: s(j.input.title), request: s(j.input.request), name: s(j.input.name), parent_id: s(j.input.parent_id), applied: j.result && 'applied' in j.result ? String(j.result.applied) : null, try0: j.status === 'failed' ? s((j.result as { attempts?: { image?: string }[] } | null)?.attempts?.[0]?.image) : null, thumb };
}

/** 최근 작업 (최신순). 입력 사진은 고정 주소로 바꿔 준다. 시연용에는 예시 이야기의 의뢰만 */
export async function listAiJobs(): Promise<JobView[]> {
  const role = await dataRole();
  if (!role) return [];
  return (role === 'guest' ? demo().jobs : await listJobs()).map(j => ({
    ...j, src: j.image ? imgUrl(j.image) : undefined,
    ...(Array.isArray(j.input.images) ? { srcs: (j.input.images as unknown[]).filter((x): x is string => typeof x === 'string').map(imgUrl) } : {}),
  }));
}

/** 살까 말까 요청: 사진 또는 쇼핑몰 링크(대표 사진을 받아 둔다) + 메모 */
export async function requestPurchase(form: FormData): Promise<Result & { id?: number }> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  const str = (k: string) => String(form.get(k) || '').trim();
  const file = form.get('image');
  let imageUrl = str('image_url'), sourceUrl = str('source_url'), name = str('name');
  try {
    let image: { buf: Blob | Buffer; type: string } | undefined;
    // 링크만 넣었으면 상품 페이지에서 대표 사진과 상품명을 읽어 온다
    if (!(file instanceof File && file.size) && !imageUrl && sourceUrl) {
      try {
        const page = await readProductLink(sourceUrl);
        imageUrl = page.image_url || ''; sourceUrl = page.url; name ||= page.title.slice(0, 100);
      } catch (e) { return { ok: false, error: e instanceof LinkError ? e.message : '링크를 읽지 못했어요.' }; }
    }
    if (file instanceof File && file.size) image = { buf: file, type: file.type };
    else if (imageUrl) {
      try { image = await fetchProductImage(imageUrl); } catch { return { ok: false, error: '링크의 상품 사진을 가져오지 못했어요. 사진을 직접 올려 주세요.' }; }
    } else return { ok: false, error: '사진이나 링크를 넣어 주세요.' };
    // 후보 칸의 가격·특이사항은 살까 말까 한 건에서는 메모 앞에 붙인다 (purchase 입력 형태는 그대로 둔다)
    const note = str('note').slice(0, 100), memo = str('memo');
    const id = await createJob('purchase', {
      ...consultOf(form.get('consult')), name: name.slice(0, 100), memo: (note && memo ? `가격·특이사항: ${note} / ${memo}` : note ? `가격·특이사항: ${note}` : memo).slice(0, MEMO_MAX),
      source_url: /^https:\/\//.test(sourceUrl) ? sourceUrl.slice(0, 1000) : '', ...refsOf(form), ...(await refPhotoInput(formPhotos(form, BUY_PHOTO_MAX), BUY_PHOTO_MAX)),
    }, image);
    return { ok: true, id };
  } catch (e) { return failure(e); }
}

/**
 * 심층 분석: 같은 사진으로 살까 말까를 다시 맡긴다. 앞 판정은 그대로 남고 새 판정이 아래에 온다.
 * focus는 더 깊이 볼 점, text는 다른 의견, not_dup은 겹치지 않는다고 한 내 옷, answers는 구매 전 확인할 것의 답이다. 앞 판정과 함께 input.appeal로 작업자에게 넘긴다.
 * 비교 결과면 고른 후보(option) 하나를 살까 말까로 맡긴다. photos(photo_1 …)는 함께 볼 참고 사진
 */
export async function appealPurchase(jobId: number, ask: { focus?: string[]; text: string; not_dup: number[]; answers: CheckAnswer[]; option?: number }, consult?: number, photos?: FormData): Promise<Result & { id?: number }> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  const said = String(ask?.text ?? '').trim().slice(0, SAY_MAX), answers = cleanAnswers(ask?.answers);
  const focus = (Array.isArray(ask?.focus) ? ask.focus : []).map(x => String(x).trim().slice(0, 30)).filter(Boolean).slice(0, 6);
  try {
    const job = await getJob(Number(jobId));
    const i = job.input, at = job.kind === 'compare' ? Number(ask.option ?? (job.result as CompareResult | null)?.pick) : undefined;
    const opt = at == null ? undefined : (job.result as CompareResult | null)?.options?.[at];
    const cand = at == null ? undefined : (i.candidates as { name?: string; source_url?: string; note?: string }[] | undefined)?.[at];
    const p = job.kind === 'purchase' ? job.result as PurchaseResult | null : null;
    const r = p ?? (opt ? { name: opt.name, verdict: opt.verdict, headline: opt.name, reason: opt.why, duplicates: opt.duplicates } : null);
    if (job.status !== 'done' || !r?.verdict || !job.image) return { ok: false, error: '이 구매 상담은 다시 봐 드리기 어려워요.' };
    const dups = new Set((r.duplicates ?? []).map(d => d.id));
    const not_dup = [...new Set((Array.isArray(ask.not_dup) ? ask.not_dup : []).map(Number))].filter(id => dups.has(id));
    const added = formPhotos(photos instanceof FormData ? photos : undefined);
    if (!focus.length && !said && !not_dup.length && !answers.length && !added.length) return { ok: false, error: '더 깊이 볼 점을 하나만 골라 주세요.' };
    const blob = await jobImage(job.id, at);
    const prev = i.appeal as Appeal | undefined;
    const appeal: Appeal = {
      of: job.id, verdict: r.verdict, headline: r.headline, reason: r.reason, text: said, not_dup, focus, ...(answers.length ? { answers } : {}),
      ...(prev ? { earlier: [...(prev.earlier ?? []), { text: prev.text, not_dup: prev.not_dup, ...(prev.answers ? { answers: prev.answers } : {}) }].slice(-3) } : {}),
    };
    // 새로 올린 사진을 먼저 담고, 남는 자리에 앞서 올린 참고 사진을 잇는다 (저장 순서는 앞서 올린 것부터)
    const before = (await readRefPhotos(i.photos, i.photo_of, at)).slice(0, Math.max(0, BUY_PHOTO_MAX - added.length));
    const memo = [cand?.note ? `가격·특이사항: ${cand.note}` : '', String(i.memo ?? '')].filter(Boolean).join(' / ');
    const id = await createJob('purchase', {
      ...consultOf(consult ?? i.consult), name: String((cand ? cand.name : i.name) || r.name || '').slice(0, 100), memo, source_url: String((cand ? cand.source_url : i.source_url) ?? ''),
      ...(Array.isArray(i.refs) ? { refs: i.refs } : {}), ...(await refPhotoInput([...before, ...added], BUY_PHOTO_MAX)), ...(i.held_from ? { held_from: i.held_from } : {}), appeal,
    }, { buf: blob, type: blob.type || 'image/webp' });
    return { ok: true, id };
  } catch (e) { return failure(e); }
}

/**
 * 참고 링크 (input.refs, 이슈 #160): 같은 옷으로 보이는 다른 판매 글 · 후기. 판정의 근거(실측 · 소재)로만 쓰고 후보로 세지 않는다.
 * 화면은 refs에 JSON 배열로 넘긴다
 */
const refsOf = (form: FormData): { refs?: string[] } => {
  let raw: unknown = [];
  try { raw = JSON.parse(String(form.get('refs') || '[]')); } catch { /* 형식이 틀리면 없는 것으로 본다 */ }
  const refs = cleanRefs(raw);
  return refs.length ? { refs } : {};
};

/**
 * 후보 하나의 사진: 올린 사진, 「옷장에 담기」로 가져온 사진 주소(src), 또는 쇼핑몰 링크의 대표 사진과 상품명.
 * src가 있으면 상품 페이지를 다시 읽지 않는다 (링크 읽기를 막는 쇼핑몰)
 */
async function candidatePhoto(file: FormDataEntryValue | null, link: string, n: number, src = '', name = '') {
  const given = { name: name.slice(0, 100), source_url: /^https:\/\//.test(link) ? link.slice(0, 1000) : '' };
  if (file instanceof File && file.size) return { image: { buf: file as Blob, type: file.type }, ...given };
  if (/^https:\/\//.test(src)) {
    try { return { image: await fetchProductImage(src), ...given }; }
    catch { throw new JobError(`후보 ${n}의 상품 사진을 가져오지 못했어요. 사진을 직접 올려 주세요.`); }
  }
  if (!/^https:\/\//.test(link)) throw new JobError(`후보 ${n}의 사진이나 링크를 넣어 주세요.`);
  let page;
  try { page = await readProductLink(link); } catch (e) { throw new JobError(`후보 ${n}: ${e instanceof LinkError ? e.message : '링크를 읽지 못했어요.'}`); }
  if (!page.image_url) throw new JobError(`후보 ${n}의 상품 사진을 찾지 못했어요. 사진을 직접 올려 주세요.`);
  try { return { image: await fetchProductImage(page.image_url), name: page.title.slice(0, 100), source_url: page.url.slice(0, 1000) }; }
  catch { throw new JobError(`후보 ${n}의 상품 사진을 가져오지 못했어요. 사진을 직접 올려 주세요.`); }
}

/** 상품 비교 요청: 후보 2~MAX_CANDIDATES개(각각 사진 또는 쇼핑몰 링크, 선택으로 가격·특이사항 note) + 메모. 사진은 후보 순서대로 input.images에 둔다 */
export async function requestCompare(form: FormData): Promise<Result & { id?: number }> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  try {
    const picked: (Awaited<ReturnType<typeof candidatePhoto>> & { note: string })[] = [];
    for (let i = 0; i < MAX_CANDIDATES; i++) {
      const file = form.get(`image_${i}`), link = String(form.get(`link_${i}`) || '').trim(), held = Number(form.get(`held_${i}`));
      // 찜해 둔 옷을 후보로 넣으면 그 상품컷으로 본다 (이슈: 구매 상담에 찜한 옷 넣기)
      if (Number.isInteger(held) && held > 0) {
        try { picked.push({ ...(await heldPhoto(held)), note: String(form.get(`note_${i}`) || '').trim().slice(0, 100) }); }
        catch (e) { return { ok: false, error: e instanceof HoldError ? e.message : `후보 ${i + 1}의 찜한 옷을 읽지 못했어요.` }; }
        continue;
      }
      if (!(file instanceof File && file.size) && !link) continue;
      picked.push({ ...(await candidatePhoto(file, link, i + 1, String(form.get(`src_${i}`) || '').trim(), String(form.get(`name_${i}`) || '').trim())), note: String(form.get(`note_${i}`) || '').trim().slice(0, 100) });
    }
    if (picked.length < 2) return { ok: false, error: '후보를 두 개 이상 넣어 주세요.' };
    const id = await createJob('compare', {
      ...consultOf(form.get('consult')), memo: String(form.get('memo') || '').trim().slice(0, MEMO_MAX),
      candidates: picked.map(p => ({ name: p.name, source_url: p.source_url, ...(p.note ? { note: p.note } : {}) })), ...refsOf(form), ...(await refPhotoInput(formPhotos(form, BUY_PHOTO_MAX), BUY_PHOTO_MAX)),
    }, picked.map(p => p.image));
    return { ok: true, id };
  } catch (e) { return failure(e); }
}

/**
 * 묻는 말에 붙인 것을 작업 입력으로 바꾼다. 링크는 상품 사진을 받아 올린 사진 뒤에 두고, 받지 못하면 그렇다고 글(attached)에 적어 담당이 짐작하지 않게 한다
 */
async function attachedInput(form?: FormData): Promise<{ photos?: string[]; attached?: string }> {
  if (!(form instanceof FormData)) return {};
  const photos = formPhotos(form), lines = [String(form.get('attached') || '').trim()];
  if (photos.length) lines.unshift(`올린 사진 ${photos.length}장`);
  let links: { url?: unknown; src?: unknown; name?: unknown }[] = [];
  try { const raw: unknown = JSON.parse(String(form.get('links') || '[]')); if (Array.isArray(raw)) links = raw.filter(l => l && typeof l === 'object').slice(0, 5); } catch { /* 형식이 틀리면 없는 것으로 본다 */ }
  for (const [i, l] of links.entries()) {
    const url = String(l.url ?? ''), name = String(l.name ?? '').slice(0, 100);
    const got = photos.length < REF_PHOTO_MAX ? await candidatePhoto(null, url, i + 1, String(l.src ?? ''), name).catch(() => null) : null;
    if (got) photos.push(got.image);
    lines.push(`상품 링크 「${got?.name || name}」 ${url.slice(0, 300)} (${got ? `첨부 사진 ${photos.length}번째` : '상품 사진은 받지 못했다'})`);
  }
  const attached = lines.filter(Boolean).join('\n').slice(0, 1500);
  return { ...(await refPhotoInput(photos)), ...(attached ? { attached } : {}) };
}

/**
 * 담당 스타일리스트에게 묻기. parentId가 있으면 받은 제안에 이어 묻고(원래 요청에 붙는다),
 * 없으면 상담(consult)에 바로 묻는다 (docs/adr/0017). 작업자가 앞의 대화와 함께 답한다.
 * mode가 코디(item_ids)면 내 코디 평가다: 그 코디와 고른 물음(ask)을 함께 넘기고 답은 잘된 점 · 개선할 점 · 그 외와 권한 옷(picks)으로 온다.
 * form은 말에 붙인 사진(photo_1 … photo_4)과 상품 링크(links, [{ url, src, name }]의 JSON), 옷장 옷 · 코디를 적은 글(attached)이다. 사진과 링크의 상품 사진은 input.photos에 담는다.
 * mode가 { checkup }이면 옷장 점검이다: 점검 목적(계절 · 쓰임 · 전체)과 옷장 기록 요약(src/lib/insights.ts)을 함께 넘기고 답은 잘 입은 옷 · 쉬는 옷 · 비어 있는 자리로 온다
 */
export async function askConcierge(parentId: number | null, question: string, consult?: number, mode?: { item_ids: number[]; extras?: Extra[]; ask?: CritiqueAsk } | { checkup: CheckupFocus }, form?: FormData): Promise<Result & { id?: number }> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  const text = question.trim().slice(0, MEMO_MAX);
  if (!text) return { ok: false, error: '질문을 적어 주세요.' };
  try {
    if (parentId == null) {
      if (!consultOf(consult).consult) return { ok: false, error: '상담을 찾지 못했어요.' };
      if (mode && 'checkup' in mode) {
        // 계절로 보면 season, 쓰임으로 보면 use를 넘긴다. now_season은 쓰임 · 전체 점검에서도 지금 계절을 함께 보도록 늘 넘긴다
        const { season, use } = checkupScope(isCheckupFocus(mode.checkup) ? mode.checkup : 'now');
        // 수거함에 둔 옷은 쉬는 옷으로 권하지 않도록 함께 넘긴다
        const [{ items }, looks, misfits] = await Promise.all([getItems(), listLooks(), getMisfits()]);
        const summary = checkupSummary(computeInsights(items, (looks ?? []).map(l => l.item_ids ?? []), misfits), season, misfits);
        return { ok: true, id: await createJob('question', { ...consultOf(consult), question: text, mode: 'checkup', season, ...(use ? { use } : {}), now_season: checkupSeason('now'), summary }) };
      }
      const extras = cleanExtras(mode?.extras);
      const worn = mode ? await wardrobeOrHeldIds(mode.item_ids, 10) : [], ask = cleanCritiqueAsk(mode?.ask, worn);
      const look = mode ? { mode: 'critique', item_ids: worn, ...(extras.length ? { extras } : {}), ...(ask ? { ask } : {}) } : {};
      return { ok: true, id: await createJob('question', { ...consultOf(consult), question: text, ...look, ...(await attachedInput(form)) }) };
    }
    const parent = await getJob(parentId);
    if (parent.status !== 'done' || !['purchase', 'outfit', 'look_image', 'compare', 'pressing'].includes(parent.kind)) return { ok: false, error: '결과를 받으신 뒤에 이어서 물어보실 수 있어요.' };
    return { ok: true, id: await createJob('question', { parent_id: parentId, question: text, ...consultOf(consult), ...(await attachedInput(form)) }) };
  } catch (e) { return failure(e); }
}

/**
 * 착용컷 비교: 이미 찍은 착용컷 2~3장을 견준다 (새로 찍지 않는다). 상담에서 받은 착용컷은 job, 갤러리 코디는 look_id로 고른다.
 * 새 종류를 만들지 않고 question에 input.mode = 'shots'를 얹는다. 사진은 원래 착용컷의 것을 가리키기만 하므로 의뢰를 지워도 사진은 남는다
 */
export async function requestShotVersus(p: { shots: { job?: number; look_id?: string }[]; note?: string; consult?: number }): Promise<Result & { id?: number }> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  try {
    const db = await ownedDb(), images: string[] = [], shots: VersusShot[] = [];
    for (const s of (Array.isArray(p.shots) ? p.shots : []).slice(0, VERSUS_MAX)) {
      let image: string | null | undefined, shot: VersusShot | undefined;
      if (s.job) {
        const j = await getJob(Number(s.job)), r = j.result as LookImageResult | null, i = j.input as { title?: string; item_ids?: number[]; extras?: unknown };
        if (j.kind === 'look_image' && j.status === 'done') { image = r?.image; shot = { title: r?.title || i.title || '코디', item_ids: r?.item_ids?.length ? r.item_ids : i.item_ids ?? [], extras: cleanExtras(r?.extras ?? i.extras), job: j.id, ...(r?.look_id ? { look_id: r.look_id } : {}) }; }
      } else if (s.look_id && /^[0-9a-f-]{36}$/.test(s.look_id)) {
        const { data } = await db.from('outfits').select('*').eq('id', s.look_id).maybeSingle();
        if (data) { image = data.image; shot = { title: data.title || '갤러리 코디', item_ids: data.item_ids ?? [], extras: cleanExtras(data.extras), look_id: data.id }; }
      }
      if (!image || !shot) return { ok: false, error: '고르신 착용컷 가운데 찾지 못한 것이 있어요. 다시 골라 주세요.' };
      if (images.includes(image)) continue;
      if (!shot.extras?.length) delete shot.extras;
      images.push(image); shots.push(shot);
    }
    if (shots.length < 2) return { ok: false, error: '서로 다른 착용컷을 두 장 이상 골라 주세요.' };
    return { ok: true, id: await createJob('question', { ...consultOf(p.consult), mode: 'shots', images, shots, question: String(p.note ?? '').trim().slice(0, SAY_MAX) }) };
  } catch (e) { return failure(e); }
}

/** 착용컷 비교에 이의 제기: 같은 착용컷들을 주인의 까닭과 함께 다시 견준다. 앞 비교는 그대로 남고 새 비교가 아래에 온다 */
export async function appealVersus(jobId: number, text: string, consult?: number): Promise<Result & { id?: number }> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  const said = text.trim().slice(0, SAY_MAX);
  if (!said) return { ok: false, error: '다르게 생각하신 이유를 적어 주세요.' };
  try {
    const job = await getJob(Number(jobId)), i = job.input, r = job.result as VersusResult | null;
    const shots = (i.shots ?? []) as VersusShot[];
    if (job.kind !== 'question' || i.mode !== 'shots' || job.status !== 'done' || !r?.shots || !shots[r.shots.pick]) return { ok: false, error: '이 비교는 다시 봐 드리기 어려워요.' };
    const prev = i.appeal as Appeal | undefined, title = shots[r.shots.pick].title;
    const appeal: Appeal = {
      of: job.id, verdict: '', headline: title, reason: r.answer, text: said, not_dup: [],
      ...(prev ? { earlier: [...(prev.earlier ?? []), { text: prev.text, not_dup: [] }].slice(-3) } : {}),
    };
    return { ok: true, id: await createJob('question', { ...consultOf(consult ?? i.consult), mode: 'shots', images: i.images, shots, question: String(i.question ?? ''), appeal }) };
  } catch (e) { return failure(e); }
}

/**
 * 요청에 담을 옷 id만 남긴다. 옷장에는 음수 id 옷(처음 사진으로 가져온 옷)도 있으므로 부호로 거르지 않는다.
 * 후보 옷 id(isCandidateId)는 찜한 옷에 실제로 있는 옷만 받는다. 실제로 있는 옷인지는 작업자 API가 다시 확인한다.
 */
const wardrobeOrHeldIds = async (ids: unknown[], max: number) => {
  const held = new Set((await heldByIds(ids.map(Number))).map(it => it.id));
  return [...new Set(ids.map(Number).filter(n => Number.isInteger(n) && n !== 0 && (!isCandidateId(n) || held.has(n))))].slice(0, max);
};

/** 코디 추천 요청: 원하는 것(글) + 기준 옷(Styling room에 담은 옷, 없어도 된다) */
/** 그날 날씨 미리 보기 (확인 전표의 한 줄). place가 비면 내 정보의 기본 지역. 찾지 못하면 null */
export async function previewWeather(date: string, place: string): Promise<{ text: string; place: string } | null> {
  const touring = await isTouring();
  if (!(touring ? await getRole() : await isOwner())) return null;
  const at = place.trim() || (supabaseEnabled() && !touring ? await homeRegion().catch(() => '서울') : '서울');
  const w = await dayWeather(date, at);
  return w ? { text: w.text, place: w.place } : null;
}

/** 입을 날의 달력 일정. 보기라서 시연용도 부르지만, 시연용 달력의 일정만 받는다 (src/lib/calendar.ts) */
export async function previewPlans(date: string): Promise<DayPlans> {
  return (await getRole()) ? dayPlans(String(date)) : { state: 'off' };
}

/** 벽 달력에서 고른 날의 날씨. 일정의 지역에서 찾고, 없거나 찾지 못하면 사는 곳(시연용은 서울)에서 찾는다 */
export async function previewDiaryWeather(date: string, region: string): Promise<DiaryWeather | null> {
  const role = await getRole();
  if (!role) return null;
  const found = region.trim() ? await diaryWeather(String(date), String(region)) : null;
  if (found) return found;
  return diaryWeather(String(date), role === 'owner' && supabaseEnabled() ? await homeRegion().catch(() => '서울') || '서울' : '서울');
}

/** 한 달(YYYY-MM)의 달력 일정. 갤러리의 벽 달력이 부른다 */
export async function previewMonth(month: string): Promise<MonthPlans> {
  return (await getRole()) ? monthPlans(String(month)) : { state: 'off' };
}

/**
 * fill: 꼭 넣을 옷(base_ids) 밖의 자리를 무엇으로 채울지 (src/lib/example-items.ts, 기본 옷장에서).
 * when.palette: 고른 색 조합의 key (src/lib/palettes.ts). 목록에 없는 값은 버린다
 * when: 입을 날짜 · 장소와 그날 날씨 한 줄(previewWeather), 고른 달력 일정(previewPlans). 작업자가 기온 · 비와 일정의 자리에 맞춰 고른다
 */
export async function requestOutfit(request: string, baseIds: number[], consult?: number, fill: Fill = 'wardrobe', when: { date?: string; place?: string; weather?: string; plans?: string[]; palette?: string } = {}): Promise<Result & { id?: number }> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  const text = request.trim().slice(0, MEMO_MAX);
  const base_ids = await wardrobeOrHeldIds(baseIds, 10);
  if (!text && !base_ids.length && fill === 'wardrobe') return { ok: false, error: '원하는 코디를 적거나 기준 옷을 담아 주세요.' };
  const f = isFill(fill) && fill !== 'none' ? fill : 'wardrobe';
  const palette = paletteOf(when.palette)?.key;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(when.date ?? '') ? when.date : undefined;
  const place = (when.place ?? '').trim().slice(0, 40), weather = (when.weather ?? '').trim().slice(0, 120);
  const plans = (Array.isArray(when.plans) ? when.plans : []).map(p => String(p).replace(/\s+/g, ' ').trim().slice(0, 140)).filter(Boolean).slice(0, 5);
  try {
    return { ok: true, id: await createJob('outfit', { ...consultOf(consult), request: text, base_ids, ...(f !== 'wardrobe' ? { fill: f } : {}), ...(date ? { date } : {}), ...(place ? { place } : {}), ...(weather ? { weather } : {}), ...(plans.length ? { plans } : {}), ...(palette ? { palette } : {}) }) };
  } catch (e) { return failure(e); }
}

/** 배경을 이어 쓸 지난 착용컷의 사진 경로. 그 착용컷과 배경 조건이 다르거나 사진이 없으면 undefined */
async function sceneOf(jobId: number, background: string, note: string): Promise<string | undefined> {
  try {
    const job = await getJob(jobId);
    const image = job.kind === 'look_image' && job.status === 'done' ? (job.result as LookImageResult | null)?.image : undefined;
    const i = job.input as { background?: string; background_note?: string };
    return image && (i.background || 'studio') === background && (i.background_note ?? '') === note ? image : undefined;
  } catch { return undefined; }
}

/** 착용컷 요청: 룩북 코디(look_id)나 코디 추천 결과의 옷 + 모델 + 헤어 */
/** 착용컷 요청. 얼굴 있는 AI 모델은 face(얼굴 보관함의 경로)로 이번 착용컷에 쓸 얼굴을 고르고, 없으면 기본 얼굴을 쓴다 */
/** fill · extras: 나머지 자리를 채울 방식과 예시 옷 (고른 옷으로만이면 옷이 두 벌 이상이어야 한다) */
export async function requestLookImage(p: { look_id?: string; title: string; item_ids: number[]; model: string; body?: string; hair: string; bangs?: string; side?: string; face?: string; expression?: string; background?: string; background_note?: string; time?: string; memo?: string; consult?: number; fill?: Fill; extras?: Extra[]; pose?: string; scene_job?: number }): Promise<Result & { id?: number }> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  if (!isLookModel(p.model)) return { ok: false, error: '고를 수 없는 모델이에요.' };
  if (!isHair(p.hair)) return { ok: false, error: '고를 수 없는 헤어예요.' };
  // 앞머리: 자동이면 담지 않는다
  const bangs = p.bangs && isBangs(p.bangs) && p.bangs !== 'auto' ? p.bangs : '';
  const side = p.side && isSide(p.side) && p.side !== 'auto' ? p.side : '';
  // 표정: 얼굴이 보이는 가상 모델에만 담고, 자동이면 담지 않는다
  const expression = p.model === 'face' && p.expression && isExpression(p.expression) && p.expression !== 'auto' ? p.expression : '';
  // 체형: 내 체형이 기본이라 표준 체형만 담는다. 마네킹은 늘 표준 체형이라 담지 않는다
  const body = p.body && isBody(p.body) && p.body === 'standard' && p.model !== 'mannequin' ? p.body : '';
  const background = p.background && isBackground(p.background) ? p.background : 'studio';
  const background_note = background === 'custom' ? (p.background_note ?? '').trim().slice(0, 80) : '';
  if (background === 'custom' && !background_note) return { ok: false, error: '원하는 배경을 적어 주세요.' };
  const time = p.time && isShotTime(p.time) && p.time !== 'auto' ? p.time : '';
  // 포즈: 기본(서기)이면 담지 않는다
  const pose = p.pose && isPose(p.pose) && p.pose !== 'stand' ? p.pose : '';
  const memo = (p.memo ?? '').trim().slice(0, SAY_MAX);
  const item_ids = await wardrobeOrHeldIds(p.item_ids, 10);
  const extras = cleanExtras(p.extras);
  const fill = isFill(p.fill) ? p.fill : 'none';
  if (fill === 'none' && item_ids.length + extras.length < 2) return { ok: false, error: '고르신 옷만으로 찍으려면 두 벌 이상 필요해요. 나머지는 옷장에 있는 옷이나 예시 옷으로 맞춰 드릴 수도 있어요.' };
  try {
    let face: { image: string; style: string } | null = null;
    if (p.model === 'face') {
      face = p.face ? (await getModelLibrary()).find(f => f.image === p.face) ?? null : await getModelFace();
      if (!face) return { ok: false, error: p.face ? '얼굴 보관함에 없는 얼굴이에요.' : '먼저 설정의 매장 모델에서 얼굴을 골라 주세요.' };
    }
    // 스튜디오 밖 배경은 맡긴 날의 계절과 사는 곳의 그날 날씨를 담아, 작업자가 배경을 맞춘다 (이슈 #294). 날씨를 못 찾으면 계절만
    const date = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
    const weather = background === 'studio' ? null : await dayWeather(date, await homeRegion().catch(() => '서울')).catch(() => null);
    // 옷만 바꿔 다시 찍기: 배경 조건이 같으면 그 착용컷의 배경 · 장소를 그대로 쓰게 한다(input.scene, 이슈 #289)
    const scene = p.scene_job ? await sceneOf(p.scene_job, background, background_note) : undefined;
    const id = await createJob('look_image', {
      ...(scene ? { scene } : {}),
      ...consultOf(p.consult), title: p.title.slice(0, 40), item_ids, model: p.model, ...(body ? { body } : {}), hair: p.hair, ...(bangs ? { bangs } : {}), ...(side ? { side } : {}), ...(expression ? { expression } : {}), background,
      ...(background !== 'studio' ? { date, ...(weather ? { weather: weather.text } : {}) } : {}),
      ...(extras.length ? { extras } : {}), ...(fill !== 'none' ? { fill } : {}), ...(background_note ? { background_note } : {}), ...(time ? { time } : {}), ...(pose ? { pose } : {}), ...(memo ? { memo } : {}), ...(face ? { face } : {}),
      ...(p.look_id && /^[0-9a-f-]{36}$/.test(p.look_id) ? { look_id: p.look_id } : {}),
    });
    return { ok: true, id };
  } catch (e) { return failure(e); }
}

/** 착용컷 수정에서 지난 착용컷의 의뢰로부터 이어 쓰는 값 (촬영 조건 · 옷 · 메모) */
const SHOT_KEEP = ['title', 'item_ids', 'extras', 'fill', 'model', 'body', 'hair', 'bangs', 'side', 'face', 'expression', 'background', 'background_note', 'time', 'pose', 'date', 'weather', 'memo'] as const;

/**
 * 착용컷 수정 (상담 첫 메뉴의 「착용컷 수정」): 고른 착용컷을 기준(input.base)으로 고칠 점(input.fix)만 반영하는 새 착용컷 의뢰를 넣는다.
 * job: 상담에서 받은 착용컷 의뢰, look_id: 갤러리 코디. 촬영 조건 · 옷은 그 착용컷의 의뢰에서 이어 쓴다(갤러리 코디는 그 착용컷을 만든 의뢰를 찾고, 없으면 기본 조건).
 * 기준 사진은 복사해 쓴다: 의뢰를 지우거나 다시 맡길 때 기준 사진을 지우므로(dropBase) 원래 착용컷 · 갤러리 사진이 지워지지 않게 한다.
 * 갤러리 코디이거나 이미 갤러리에 실린 착용컷이면 look_id를 남겨, 새 착용컷을 저장할 때 그 코디의 착용컷을 바꾼다
 */
export async function requestShotFix(p: { job?: number; look_id?: string; fix: string; consult?: number }, photos?: FormData): Promise<Result & { id?: number }> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  const fix = String(p.fix ?? '').trim().slice(0, SAY_MAX);
  if (!fix) return { ok: false, error: '고칠 점을 적어 주세요.' };
  try {
    const db = await ownedDb();
    let image: string | undefined, lookId: string | undefined, src: AiJob | undefined;
    let look: { title?: string; item_ids?: number[]; extras?: unknown } | undefined;
    if (p.job) {
      const j = await getJob(p.job);
      const r = j.result as LookImageResult | null;
      if (j.kind !== 'look_image' || j.status !== 'done' || !r?.image) return { ok: false, error: '고칠 수 있는 착용컷이 아니에요.' };
      src = j; image = r.image; lookId = r.look_id ?? (typeof j.input.look_id === 'string' ? j.input.look_id : undefined);
    } else if (p.look_id && /^[0-9a-f-]{36}$/.test(p.look_id)) {
      const { data } = await db.from('outfits').select('id,title,item_ids,extras,image').eq('id', p.look_id).maybeSingle();
      if (!data?.image) return { ok: false, error: '착용컷이 있는 코디를 골라 주세요.' };
      image = data.image; lookId = data.id; look = data;
      src = (await listJobs(80)).find(j => j.kind === 'look_image' && ((j.result as LookImageResult | null)?.look_id === data.id || j.input.look_id === data.id));
    } else return { ok: false, error: '고칠 착용컷을 골라 주세요.' };
    if (!image) return { ok: false, error: '고칠 착용컷을 골라 주세요.' };
    const base = db.path('products/looks/', `fix-${Date.now()}.webp`);
    const cp = await db.files.copy(image, base);
    if (cp.error) return { ok: false, error: '기준으로 삼을 착용컷 사진을 찾지 못했어요.' };
    const kept = src ? Object.fromEntries(SHOT_KEEP.filter(k => src.input[k] != null && src.input[k] !== '').map(k => [k, src.input[k]])) : {};
    // 작업자가 지어 준 이름이 있으면 고친 착용컷도 그 이름을 이어 쓴다
    const named = (src?.result as LookImageResult | null)?.title;
    let shot: Record<string, unknown> = named ? { ...kept, title: named } : kept;
    if (!src) {
      const face = await getModelFace();
      const extras = cleanExtras(look?.extras);
      shot = { title: look?.title || '갤러리 코디', item_ids: look?.item_ids ?? [], ...(extras.length ? { extras } : {}), model: face ? 'face' : 'faceless', hair: 'auto', background: 'studio', ...(face ? { face } : {}) };
    }
    const shown = (await refPhotoInput(formPhotos(photos instanceof FormData ? photos : undefined))).photos;
    const id = await createJob('look_image', { ...shot, ...consultOf(p.consult), base, fix, ...(shown ? { fix_photos: shown, fix_photos_new: shown.length } : {}), ...(lookId ? { look_id: lookId } : {}) });
    return { ok: true, id };
  } catch (e) { return failure(e); }
}

/**
 * 완성된 착용컷을 룩북에 싣는다. 착용컷은 저절로 실리지 않고, 주인이 보고 이 버튼을 눌러야 실린다.
 * 룩북 코디에서 시작한 착용컷(input.look_id)이면 그 코디의 착용컷을 바꾸고, 아니면 새 코디(옷·착용컷·스타일리스트 한마디)로 싣는다.
 * 이미 실었으면 그 코디를 돌려준다.
 */
export async function saveShotToLookbook(jobId: number): Promise<Result & { id?: string }> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  try {
    const job = await getJob(jobId);
    const r = job.result as LookImageResult | null;
    if (job.kind !== 'look_image' || job.status !== 'done' || !r?.image) return { ok: false, error: '저장할 착용컷이 없어요.' };
    if (r.look_id) return { ok: true, id: r.look_id };
    const input = job.input as { title?: string; item_ids?: number[]; look_id?: string };
    if (input.look_id) {
      const { data: look } = await (await ownedDb()).from('outfits').select('id').eq('id', input.look_id).maybeSingle();
      if (look) {
        await attachLookImage(look.id, r.image);
        await setJobResult(jobId, { ...r, look_id: look.id });
        return { ok: true, id: look.id };
      }
      // 그사이 코디를 지웠으면 새 코디로 싣는다
    }
    // 찜한 옷도 함께 싣는다. 사면 새 옷 번호로 바뀌고, 찜을 풀면 빠진다 (holding.ts의 swapInLooks)
    // 실제로 입힌 옷(작업자가 채웠으면 결과의 것)과 예시 옷을 싣는다. 예시 옷이 있으면 룩북에 「예시 옷 포함」 딱지가 붙는다
    const worn = r.item_ids?.length ? r.item_ids : (input.item_ids ?? []);
    const extras = cleanExtras(r.extras ?? (job.input as { extras?: unknown }).extras);
    // 착용컷 없이 보관해 둔 같은 코디가 있으면 새로 만들지 않고 그 코디에 붙인다 (src/lib/saved-looks.ts)
    const { data: saved } = await (await ownedDb()).from('outfits').select('*').is('image', null);
    const twin = savedTwin((saved as { id: string; item_ids: number[] | null; extras?: { name: string }[] | null }[] | null) ?? [], worn, extras);
    if (twin) {
      await attachLookImage(twin.id, r.image);
      await setJobResult(jobId, { ...r, look_id: twin.id });
      return { ok: true, id: twin.id };
    }
    const { data, error } = await (await ownedDb()).from('outfits')
      .insert({ title: (r.title || input.title || '착용컷 코디').slice(0, 60), item_ids: worn, reason: r.comment ?? '', mood: '', mode: 'look', ...(extras.length ? { extras } : {}) }).select('id').single();
    if (error) return { ok: false, error: archiveMessage('save', '갤러리의 착용컷', error) };
    await attachLookImage(data.id, r.image);
    await setJobResult(jobId, { ...r, look_id: data.id });
    return { ok: true, id: data.id };
  } catch (e) { return failure(e); }
}

/** 매장 모델 얼굴 샘플 요청 (스타일별 1장씩). styles를 주면 그 스타일만 만든다 */
export async function requestModelSamples(styles?: string[]): Promise<Result & { id?: number }> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  const keys = FACE_STYLES.map(f => f.key).filter(k => !styles?.length || styles.includes(k));
  if (!keys.length) return { ok: false, error: '고를 수 있는 스타일이 없어요.' };
  try { return { ok: true, id: await createJob('model_samples', { styles: keys }) }; } catch (e) { return failure(e); }
}

/** 샘플 중 하나를 매장 모델 얼굴로 정한다 */
export async function chooseModelFace(image: string, style: string): Promise<Result> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  try { await setModelFace({ image, style }); return { ok: true }; } catch (e) { return failure(e); }
}

export type FaceView = { image: string; style: string; src: string };
export type ModelFaceView = { current: FaceView | null; library: FaceView[] } | null;
/** 지금 매장 모델 얼굴과 얼굴 보관함 */
export async function getModelFaceView(): Promise<ModelFaceView> {
  if (!(await isOwner()) || !supabaseEnabled()) return null;
  const [face, library] = await Promise.all([getModelFace(), getModelLibrary()]);
  const view = (f: { image: string; style: string }) => ({ ...f, src: imgUrl(f.image) });
  return { current: face ? view(face) : null, library: library.map(view) };
}

/** note: 다시 맡기며 적은 메모 (작업자가 가장 우선한다) */
export async function retryAiJob(id: number, note = ''): Promise<Result> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  try { await retryJob(id, String(note || '')); return { ok: true }; } catch (e) { return failure(e); }
}

/** 수선 요청이 옷 정보와 부딪혀 멈춘 작업: 옷 정보를 요청한 값으로 고치고 다시 맡긴다 (이슈 #288) */
export async function resolveConflictJob(id: number): Promise<Result> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  try { await resolveConflict(id); return { ok: true }; } catch (e) { return failure(e); }
}

/** 옷 수선 맡기기: 새 사진(photo) 또는 상품 링크(link)와 고칠 점(memo). 둘 다 없으면 고칠 점만으로 지금 상품컷을 고친다 */
export async function requestRepair(form: FormData): Promise<Result & { id?: number }> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  try {
    const id = Number(form.get('clothes_id'));
    const file = form.get('photo');
    const link = String(form.get('link') || '').trim();
    let photo: { buf: Buffer; type: string } | undefined;
    if (file instanceof File && file.size) photo = { buf: Buffer.from(await file.arrayBuffer()), type: file.type };
    else if (link) {
      try { photo = await fetchProductImage(link); }
      catch (e) { return { ok: false, error: e instanceof LinkError ? e.message : '링크에서 사진을 받지 못했어요. 사진을 직접 올려 주세요.' }; }
    }
    return { ok: true, id: await createRepair(id, String(form.get('memo') || ''), photo, consultOf(form.get('consult'))) };
  } catch (e) { return failure(e); }
}

/** 검수 불통과: 시도한 사진 중 하나를 골라 쓴다 */
export async function acceptAttemptJob(id: number, index: number): Promise<Result> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  try { await acceptAttempt(id, Number(index)); return { ok: true }; } catch (e) { return failure(e); }
}

/** 검수 불통과 착용컷: 고칠 점을 다듬어 다시 만든다. baseIndex가 있으면 그 사진을 기준으로 이어서 고친다. photos는 고칠 점에 붙인 사진(photo_1 … photo_4) */
export async function retryWithFixJob(id: number, fix: string, baseIndex?: number, photos?: FormData): Promise<Result> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  try { await retryWithFix(id, String(fix || ''), baseIndex == null ? undefined : Number(baseIndex), formPhotos(photos instanceof FormData ? photos : undefined)); return { ok: true }; } catch (e) { return failure(e); }
}

/** 프레싱 룸: 확인한 상품컷을 진열에 건다 */
export async function applyPressingJob(id: number): Promise<Result> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  try { await applyPressing(id); return { ok: true }; } catch (e) { return failure(e); }
}

/** 프레싱 룸: 확인 대기 결과의 이름·분류·속성을 주인이 고친다 (진열에 걸기 전) */
export async function editPressingJob(id: number, e: PressEdit): Promise<Result> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  try { await editPressing(id, e); return { ok: true }; } catch (e) { return failure(e); }
}

/** 프레싱 룸: 만든 상품컷을 버리고 고칠 점을 남겨 다시 맡긴다. photos는 고칠 점에 붙인 사진(photo_1 … photo_4) */
export async function repressAiJob(id: number, memo: string, fresh = false, photos?: FormData): Promise<Result> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  try { await repressJob(id, String(memo || ''), !!fresh, formPhotos(photos instanceof FormData ? photos : undefined)); return { ok: true }; } catch (e) { return failure(e); }
}

export async function deleteAiJob(id: number): Promise<Result> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  try { await deleteJob(id); return { ok: true }; } catch (e) { return failure(e); }
}

// ── 찜한 옷: 살까 고민하는 옷 (src/lib/holding.ts) ──────────
const holdFailure = (e: unknown): Result => ({ ok: false, error: e instanceof HoldError ? e.message : '일을 마치지 못했어요. 잠시 뒤에 다시 부탁드려요.' });

/** 구매 상담 결과의 후보 옷을 찜해 둔다. 상품컷이 없으면 상품컷을 만든 뒤 담는다(converting) */
export async function holdCandidateJob(jobId: number, option?: number): Promise<Result & { converting?: boolean }> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  try { return { ok: true, converting: (await holdFromJob(Number(jobId), option == null ? undefined : Number(option))) === 'converting' }; }
  catch (e) { return holdFailure(e); }
}

/** 안 살래요: 찜한 옷에서 뺀다 */
export async function releaseHeldItem(jobId: number): Promise<Result> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  try { await releaseHeld(Number(jobId)); return { ok: true }; } catch (e) { return holdFailure(e); }
}

/** 샀어요: 옷장 진열 옷으로 옮긴다. 새 옷을 돌려준다 */
export async function buyHeldItem(jobId: number): Promise<Result & { item?: Item }> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  try {
    const id = await buyHeld(Number(jobId));
    const { data } = await (await ownedDb()).from('clothes').select('*').eq('id', id).single();
    const it = data as Item;
    return { ok: true, item: { ...it, src: it.image ? imgUrl(it.image) : undefined } };
  } catch (e) { return holdFailure(e); }
}

// ── 상담 (docs/adr/0017) ─────────────────────────────
const NOT_READY = '이 상담을 아카이브에 남길 준비가 아직 안 됐어요. 잠시 뒤에 다시 부탁드려요.';
const consultFailure = (e: unknown): { ok: false; error: string } => e instanceof ConsultStoreMissing ? { ok: false, error: NOT_READY } : failure(e);

/** 최근 상담과 대화. 시연용에는 예시 이야기의 상담만. Supabase가 없거나 표가 없으면 빈 목록 */
export async function listConsultViews(): Promise<ConsultView[]> {
  const role = await dataRole();
  if (!role) return [];
  try { return role === 'guest' ? demo().consults : await listConsults(); } catch (e) { console.error('[consults]', e); return []; }
}

/** 대화에 올린 사진(photo_1 … photo_4)을 저장하고 화면에서 쓸 주소를 같은 순서로 돌려준다 */
export async function saveConsultPhotos(form: FormData): Promise<{ ok: true; srcs: string[] } | { ok: false; error: string }> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  if (!supabaseEnabled()) return { ok: false, error: '아카이브에 연결되지 않아 사진을 남기지 못했어요.' };
  try { return { ok: true, srcs: (await saveChatPhotos(formPhotos(form))).map(imgUrl) }; } catch (e) { return failure(e); }
}

/**
 * 상담에 말을 더한다. consult가 없으면 새 상담을 만든다(맡기기 전에 상담 번호가 필요할 때 msgs 없이 부른다).
 * jobId는 이 말과 함께 맡긴 의뢰. 상담 번호와 마지막 말 번호를 돌려준다
 */
export async function saveConsultMessages(consult: number | null, msgs: NewMessage[], jobId?: number): Promise<Result & { consult?: number; last?: number }> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  if (!supabaseEnabled()) return { ok: false, error: '아카이브에 연결되지 않아 이 상담을 남기지 못했어요. 대화는 이 자리에서만 이어져요.' };
  try {
    const id = await ensureConsult(consult ?? undefined);
    const job = jobId && Number.isInteger(jobId) && jobId > 0 ? jobId : undefined;
    return { ok: true, consult: id, last: msgs.length ? await addMessages(id, msgs, job) : undefined };
  } catch (e) { return consultFailure(e); }
}

/** 보관한 상담 · 상담 그룹 (이슈 #155). 주인만, Supabase가 없으면 빈 값 */
export async function getConsultShelf(): Promise<Shelf> {
  if (!(await isOwner()) || !supabaseEnabled()) return { archived: [], groups: [] };
  try { return await readShelf(); } catch (e) { console.error('[consult-shelf]', e); return { archived: [], groups: [] }; }
}

/** 상담 그룹을 만든다(id는 화면이 만든 번호). into가 있으면 그 상담을 바로 넣는다 */
export async function createGroupAction(id: string, name: string, into?: number): Promise<Result> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  try { await createGroup(String(id), name, into ? Number(into) : undefined); return { ok: true }; } catch (e) { return failure(e); }
}

/** 상담 그룹의 이름을 바꾼다 */
export async function renameGroupAction(id: string, name: string): Promise<Result> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  try { await renameGroup(String(id), name); return { ok: true }; } catch (e) { return failure(e); }
}

/** 상담 그룹을 지운다 (안의 상담은 그룹 밖으로 돌아간다) */
export async function deleteGroupAction(id: string): Promise<Result> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  try { await deleteGroup(String(id)); return { ok: true }; } catch (e) { return failure(e); }
}

/** 상담을 그룹에 넣거나(group) 그룹에서 뺀다(null) */
export async function moveToGroupAction(consult: number, group: string | null): Promise<Result> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  try { await moveToGroup(Number(consult), group ? String(group) : null); return { ok: true }; } catch (e) { return failure(e); }
}

/** 상담을 보관함으로 옮기거나(on) 목록으로 되돌린다 */
export async function archiveConsultAction(consult: number, on: boolean): Promise<Result> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  try { await archiveConsult(Number(consult), !!on); return { ok: true }; } catch (e) { return failure(e); }
}

/** 상담을 지운다 (대화와 의뢰, 진열한 옷 · 룩북 착용컷은 남는다) */
export async function deleteConsultAction(consult: number): Promise<Result> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  try { await deleteConsult(Number(consult)); return { ok: true }; } catch (e) { return consultFailure(e); }
}

/** 고객 카드에 답한다: 적기(accept) · 적지 않기(decline) · 되돌리기(undo) */
export async function settleCardAction(jobId: number, act: 'accept' | 'decline' | 'undo'): Promise<Result> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  try {
    const job = await getJob(jobId);
    const card = (job.result as { card?: CardState } | null)?.card;
    if (!card) return { ok: false, error: '고객 카드를 찾지 못했어요.' };
    await setJobResult(jobId, { ...job.result, card: await settleCard(card, act) });
    return { ok: true };
  } catch (e) { return failure(e); }
}

/** 이 상담의 담당 스타일리스트를 바꾼다 */
export async function setConsultStylistAction(consult: number, stylist: unknown): Promise<Result> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  try { await setConsultStylist(consult, stylist); return { ok: true }; } catch (e) { return consultFailure(e); }
}
