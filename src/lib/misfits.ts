import { archiveMessage } from '@/lib/archive-error';
import 'server-only';
// 받아 보니 맞지 않은 옷의 기록 (이슈 #160). app_state의 'misfits'에 { items: Misfit[] }로 둔다.
// 옷장 옷에서 남기면 그 옷의 상품컷을 가리키고, 반품했으면 진열에서 숨긴다(지우지 않는다).
// 찜한 옷에서 남기면 상품컷을 기록용 경로로 복사한 뒤 찜한 옷에서 빼고, 가지고 있기로 했으면 옷장에 들인다.
// 기록은 PC 작업자의 스타일 정보(/api/worker/wardrobe의 style.misfits)로 넘어가 다음 구매 상담의 근거가 된다.
import { adminClient, BUCKET, supabaseEnabled } from '@/lib/supabase/admin';
import { imgUrl } from '@/lib/img-url';
import { cleanReasons, MISFIT_NOTE_MAX, type Misfit, type MisfitView } from '@/lib/misfit-options';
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

/** 작업자에게 넘길 요약: 최근 기록 몇 건의 종류 · 까닭 · 메모 */
export async function misfitBriefs(limit = 8) {
  return (await read()).slice(0, limit).map(m => ({
    name: m.name, kind: m.subtype || m.seg, reasons: m.reasons, ...(m.note ? { note: m.note } : {}), returned: m.returned,
  }));
}

type Report = { reasons: unknown; note: unknown; returned: boolean };
const cleanReport = (r: Report) => {
  const reasons = cleanReasons(r.reasons), note = String(r.note ?? '').trim().slice(0, MISFIT_NOTE_MAX);
  if (!reasons.length && !note) throw new MisfitError('맞지 않았던 점을 하나 이상 골라 주시거나 적어 주세요.');
  return { reasons, note, returned: !!r.returned };
};
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/** 옷장 옷이 맞지 않았다: 기록을 남기고, 반품했으면 진열에서 숨긴다 */
export async function misfitFromClothes(clothesId: number, report: Report): Promise<Misfit> {
  const r = cleanReport(report);
  const { data: it, error } = await db().from('clothes').select('id,seg,name,image,attrs,source_url,prepared,hidden').eq('id', clothesId).maybeSingle();
  if (error || !it) throw new MisfitError('옷을 찾지 못했어요. 화면을 새로 고쳐 주세요.');
  const attrs = (it.attrs ?? {}) as Record<string, string>;
  const m: Misfit = {
    id: newId(), name: it.name, seg: it.seg, subtype: attrs.subtype ?? '', image: it.image ?? null, ...r, at: new Date().toISOString(),
    clothes_id: it.id, ...(it.source_url ? { source_url: it.source_url } : {}),
  };
  await write([m, ...(await read())]);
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
    ...(clothesId ? { clothes_id: clothesId } : {}), ...(h.hold.source_url ? { source_url: h.hold.source_url } : {}),
  };
  await write([m, ...(await read())]);
  return { misfit: m, clothesId };
}

/** 기록을 지운다. 찜한 옷에서 복사해 둔 사진도 함께 지운다 (옷장 옷은 그대로 둔다) */
export async function removeMisfit(id: string) {
  const list = await read();
  const m = list.find(x => x.id === id);
  if (!m) return;
  await write(list.filter(x => x.id !== id));
  if (m.image?.startsWith(OWN_PREFIX)) await db().storage.from(BUCKET).remove([m.image]);
}
