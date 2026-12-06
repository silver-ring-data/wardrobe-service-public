'use server';
// Hold 이후 흐름의 서버 액션 (이슈 #160): 진행 · 메모 고치기, 판정 다시 맡기기, 새 옷 맡김을 Hold로, 맞지 않은 옷 기록.
// 모두 쓰기 액션이라 주인만 쓴다. 처리 함수는 src/lib/holding.ts · src/lib/misfits.ts.
import { isOwner } from '@/lib/auth-server';
import { adminClient } from '@/lib/supabase/admin';
import { imgUrl } from '@/lib/img-url';
import { HoldError, holdFromPressing, rejudgeHeld, updateHeld } from '@/lib/holding';
import { MisfitError, misfitFromClothes, misfitFromHeld, removeMisfit } from '@/lib/misfits';
import type { HoldStage } from '@/lib/candidate';
import type { Misfit } from '@/lib/misfit-options';
import type { Item } from '@/lib/wardrobe';

type Result = { ok: true } | { ok: false; error: string };
const GUEST = '구경 모드에서는 쓸 수 없어요.';
const fail = (e: unknown): { ok: false; error: string } => {
  if (e instanceof HoldError || e instanceof MisfitError) return { ok: false, error: e.message };
  console.error('[hold-actions]', e);
  return { ok: false, error: 'Hold 일을 마치지 못했어요. 잠시 뒤에 다시 부탁드려요.' };
};
const id = (v: unknown) => { const n = Number(v); if (!Number.isInteger(n) || n <= 0) throw new HoldError('이 의뢰를 찾지 못했어요. 화면을 새로 고쳐 주세요.'); return n; };

/** Hold 옷의 진행 · 메모 · 참고 링크를 고친다 (넘긴 칸만) */
export async function updateHeldItem(jobId: number, patch: { stage?: HoldStage; notes?: string; refs?: string[] }): Promise<Result> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  try { await updateHeld(id(jobId), patch); return { ok: true }; } catch (e) { return fail(e); }
}

/** Hold 옷의 판정을 다시 맡긴다. 새 요청 번호를 돌려준다 */
/** consult: 상담 화면에서 맡기면 지금 상담 번호 (없으면 처음 의뢰의 상담), memo: 상담에서 더한 구매 목적 등 */
export async function rejudgeHeldItem(jobId: number, consult?: number, memo?: string): Promise<Result & { id?: number }> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  try { return { ok: true, id: await rejudgeHeld(id(jobId), Number(consult) > 0 ? Number(consult) : undefined, typeof memo === 'string' ? memo : undefined) }; } catch (e) { return fail(e); }
}

/** 새 옷 맡기기의 확인 대기 상품컷을 Hold에 둔다 (아직 사지 않은 옷) */
export async function holdPressingJob(jobId: number): Promise<Result> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  try { await holdFromPressing(id(jobId)); return { ok: true }; } catch (e) { return fail(e); }
}

type Report = { reasons: string[]; note: string; returned: boolean };

/** 옷장 옷이 맞지 않았다. 반품했으면 진열에서 내린다 */
export async function reportMisfitItem(clothesId: number, report: Report): Promise<Result & { misfit?: Misfit }> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  try { return { ok: true, misfit: await misfitFromClothes(id(clothesId), report) }; } catch (e) { return fail(e); }
}

/** Hold 옷이 맞지 않았다. 반품했으면 Hold에서 빼고, 가지고 있으면 옷장에 들인다(새 옷을 돌려준다) */
export async function reportMisfitHeld(jobId: number, report: Report): Promise<Result & { misfit?: Misfit; item?: Item }> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  try {
    const { misfit, clothesId } = await misfitFromHeld(id(jobId), report);
    if (!clothesId) return { ok: true, misfit };
    const { data } = await adminClient().from('clothes').select('*').eq('id', clothesId).single();
    const it = data as Item;
    return { ok: true, misfit, item: { ...it, src: it.image ? imgUrl(it.image) : undefined } };
  } catch (e) { return fail(e); }
}

/** 맞지 않은 옷 기록을 지운다 (옷장 옷은 그대로 둔다) */
export async function removeMisfitRecord(recordId: string): Promise<Result> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  try { await removeMisfit(String(recordId)); return { ok: true }; } catch (e) { return fail(e); }
}
