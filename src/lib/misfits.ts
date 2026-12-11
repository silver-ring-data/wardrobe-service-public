import { archiveMessage } from '@/lib/archive-error';
import 'server-only';
// 안 입는 옷의 기록: 수거함(이슈 #180)과 받아 보니 맞지 않은 옷(이슈 #160). app_state의 'misfits'에 { items: Misfit[] }로 둔다.
// 옷장 옷에서 남기면 그 옷의 상품컷을 가리키고, 반품했으면 진열에서 숨긴다(지우지 않는다). 가지고 있으면 수거함에 들어간다.
// 찜한 옷에서 남기면 상품컷을 기록용 경로로 복사한 뒤 찜한 옷에서 빼고, 가지고 있기로 했으면 옷장에 들인다(수거함에 들어간다).
// 수거함의 옷을 폐기하면 옷을 목록에서 숨기고 기록은 남긴다(안 입게 된 이유 통계).
// 기록은 PC 작업자의 스타일 정보(/api/worker/wardrobe의 style.misfits)로 넘어가 다음 구매 상담의 근거가 된다.
import { adminClient, BUCKET, supabaseEnabled } from '@/lib/supabase/admin';
import { imgUrl } from '@/lib/img-url';
import { binOf, cleanBin, cleanReasons, inBin, MISFIT_NOTE_MAX, stateOf, type Misfit, type MisfitView } from '@/lib/misfit-options';
import { buyHeld, HoldError, listHeld, releaseHeld } from '@/lib/holding';

const KEY = 'misfits';
/** 오래된 기록부터 넘친다 */
const MAX = 60;
/** 찜한 옷에서 복사해 둔 사진만 기록과 함께 지운다 (옷장 옷의 상품컷은 옷의 것이다) */
const OWN_PREFIX = 'products/user/misfit-';

export class MisfitError extends Error {}

const db = () => adminClient();

async function read(): Promise<Misfit[]> {
  if (!supabaseEnabled()) return [];
  const { data } = await db().from('app_state').select('value').eq('key', KEY).maybeSingle();
  const list = ((data?.value ?? {}) as { items?: Misfit[] }).items ?? [];
  return list.filter(m => m && typeof m.id === 'string' && typeof m.name === 'string');
}

async function write(items: Misfit[]) {
  const { error } = await db().from('app_state').upsert({ key: KEY, value: { items: items.slice(0, MAX) }, updated_at: new Date().toISOString() });
  if (error) throw new MisfitError(archiveMessage('save', '기록', error));
}

export async function listMisfits(): Promise<MisfitView[]> {
  return (await read()).map(m => ({ ...m, src: m.image ? imgUrl(m.image) : undefined }));
}

/** 수거함에 있는 옷장 옷: 옷 번호 → 까닭 한 줄 (예: 「사이즈 · 손상」). 코디 · 착샷에서 빼고 구매 판단에서는 따로 짚는다 */
export async function restingReasons(): Promise<Map<number, string>> {
  return new Map((await read()).filter(inBin).map(m => [m.clothes_id!, binOf(m).join(' · ')]));
}

/** 작업자에게 넘길 요약: 최근 기록 몇 건의 종류 · 까닭 · 메모 */
export async function misfitBriefs(limit = 8) {
  return (await read()).slice(0, limit).map(m => ({
    name: m.name, kind: m.subtype || m.seg, reasons: m.reasons, ...(m.note ? { note: m.note } : {}), returned: m.returned,
  }));
}

/** bin이 없으면 받아 보니 맞지 않은 옷이라 사이즈로 적는다 */
type Report = { reasons: unknown; note: unknown; returned: boolean; bin?: unknown };
const cleanReport = (r: Report) => {
  const reasons = cleanReasons(r.reasons), note = String(r.note ?? '').trim().slice(0, MISFIT_NOTE_MAX);
  const bin = r.bin === undefined ? ['사이즈' as const] : cleanBin(r.bin);
  if (r.bin !== undefined && !bin.length) throw new MisfitError('수거함에 넣는 이유를 하나 이상 골라 주세요.');
  if (r.bin === undefined && !reasons.length && !note) throw new MisfitError('맞지 않았던 점을 하나 이상 골라 주시거나 적어 주세요.');
  return { reasons, note, returned: !!r.returned, bin };
};
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/**
 * 옷장 옷이 맞지 않았거나(from buy) 수거함에 넣었다(from closet): 기록을 남기고, 반품했으면 진열에서 숨긴다.
 * 이미 수거함에 있는 옷은 다시 넣지 않는다
 */
export async function misfitFromClothes(clothesId: number, report: Report, from: 'buy' | 'closet' = 'buy'): Promise<Misfit> {
  const r = cleanReport(from === 'closet' ? { ...report, returned: false } : report);
  const list = await read();
  if (list.some(m => m.clothes_id === clothesId && stateOf(m) === 'bin')) throw new MisfitError('이미 수거함에 있는 옷이에요.');
  const { data: it, error } = await db().from('clothes').select('id,seg,name,image,attrs,source_url,prepared,hidden').eq('id', clothesId).maybeSingle();
  if (error || !it) throw new MisfitError('옷을 찾지 못했어요. 화면을 새로 고쳐 주세요.');
  const attrs = (it.attrs ?? {}) as Record<string, string>;
  const m: Misfit = {
    id: newId(), name: it.name, seg: it.seg, subtype: attrs.subtype ?? '', image: it.image ?? null, ...r, at: new Date().toISOString(),
    clothes_id: it.id, ...(it.source_url ? { source_url: it.source_url } : {}), from,
  };
  await write([m, ...list]);
  if (r.returned && !it.hidden) {
    const { error: e2 } = await db().from('clothes').update({ hidden: true, updated_at: new Date().toISOString() }).eq('id', clothesId);
    if (e2) throw new MisfitError((console.error('[archive] save 진열 내리기:', e2.message), '기록은 아카이브에 남겼지만 진열에서 내리지 못했어요. 잠시 뒤에 다시 부탁드려요.'));
  }
  return m;
}

/**
 * 찜한 옷의 옷이 맞지 않았다 (주문해서 받아 본 경우). 상품컷을 기록용으로 복사해 두고,
 * 반품했으면 찜한 옷에서 빼고, 가지고 있기로 했으면 옷장에 들인다. 가지고 있으면 새 옷 번호를 돌려준다
 */
export async function misfitFromHeld(jobId: number, report: Report): Promise<{ misfit: Misfit; clothesId?: number }> {
  const r = cleanReport(report);
  const h = (await listHeld()).find(x => -x.id - 1_000_000_000 === jobId);
  if (!h?.image) throw new MisfitError('찜한 옷에 없는 옷입니다.');
  const path = `${OWN_PREFIX}${jobId}-${Date.now()}.webp`;
  const cp = await db().storage.from(BUCKET).copy(h.image, path);
  if (cp.error) throw new MisfitError(archiveMessage('save', '기록의 상품컷', cp.error));
  let clothesId: number | undefined;
  try {
    if (r.returned) await releaseHeld(jobId);
    else clothesId = await buyHeld(jobId);
  } catch (e) {
    await db().storage.from(BUCKET).remove([path]);
    throw e instanceof HoldError ? new MisfitError(e.message) : e;
  }
  const m: Misfit = {
    id: newId(), name: h.name, seg: h.seg, subtype: String(h.attrs.subtype ?? ''), image: path, ...r, at: new Date().toISOString(),
    ...(clothesId ? { clothes_id: clothesId } : {}), ...(h.hold.source_url ? { source_url: h.hold.source_url } : {}), from: 'buy',
  };
  await write([m, ...(await read())]);
  return { misfit: m, clothesId };
}

/**
 * 수거함의 옷을 폐기한다: 폐기 때 고른 까닭으로 기록을 고치고 폐기한 때를 적은 뒤, 옷을 목록에서 숨긴다(목록의 숨긴 옷에서 복원할 수 있다).
 * 기록은 안 입게 된 이유 통계에 남는다
 */
export async function discardMisfit(id: string, report: { bin: unknown; reasons: unknown; note: unknown }): Promise<Misfit> {
  const list = await read();
  const m = list.find(x => x.id === id);
  if (!m || stateOf(m) !== 'bin' || m.clothes_id == null) throw new MisfitError('수거함에서 이 옷을 찾지 못했어요. 화면을 새로 고쳐 주세요.');
  const r = cleanReport({ ...report, returned: false });
  const next: Misfit = { ...m, bin: r.bin, reasons: r.reasons, note: r.note, discarded_at: new Date().toISOString() };
  await write(list.map(x => (x.id === id ? next : x)));
  const { error } = await db().from('clothes').update({ hidden: true, updated_at: new Date().toISOString() }).eq('id', m.clothes_id);
  if (error) throw new MisfitError((console.error('[archive] save 폐기:', error.message), '기록은 남겼지만 옷을 목록에서 빼지 못했어요. 잠시 뒤에 다시 부탁드려요.'));
  return next;
}

/** 기록을 지운다(수거함의 「다시 입기」도 이것이다). 찜한 옷에서 복사해 둔 사진도 함께 지운다 (옷장 옷은 그대로 둔다) */
export async function removeMisfit(id: string) {
  const list = await read();
  const m = list.find(x => x.id === id);
  if (!m) return;
  await write(list.filter(x => x.id !== id));
  if (m.image?.startsWith(OWN_PREFIX)) await db().storage.from(BUCKET).remove([m.image]);
}
