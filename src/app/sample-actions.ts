'use server';
// 샘플 옷을 옷장에 건다 (이슈 #281). 상품컷이 이미 있으므로 프레싱 룸에 맡기지 않고 바로 진열한다.
import { archiveMessage } from '@/lib/archive-error';
import { isOwner } from '@/lib/auth-server';
import { SAMPLES, sampleFile, samplePath } from '@/lib/samples';
import { supabaseEnabled } from '@/lib/supabase/admin';
import { ownedDb } from '@/lib/supabase/owned';

/** added: 옷장에 건 샘플의 key. 일부만 걸렸어도 건 것은 남기고 ok로 돌려준다 */
export async function addSampleClothes(keys: string[]): Promise<{ ok: true; added: string[] } | { ok: false; local?: boolean; error?: string }> {
  if (!supabaseEnabled()) return { ok: false, local: true };
  if (!(await isOwner())) return { ok: false, error: '구경 모드에서는 바꿀 수 없어요.' };
  const picked = Array.isArray(keys) ? SAMPLES.filter(s => keys.includes(s.key)) : [];
  if (!picked.length) return { ok: false, error: '걸어 둘 샘플 옷을 골라 주세요.' };
  const db = await ownedDb();
  const at = Date.now();
  const results = await Promise.all(picked.map(async s => {
    const image = db.path('products/user/', sampleFile(s.key, at));
    const copied = await db.files.copy(samplePath(s.key), image);
    if (copied.error) return { key: s.key, error: copied.error };
    const { error } = await db.from('clothes').insert({
      seg: s.seg, name: s.name, option: '', shop: '', source: 'photo', source_url: '', bought_at: '',
      prepared: true, image, bounds: s.bounds, attrs: s.attrs,
    });
    if (error) await db.files.remove([image]);
    return { key: s.key, error };
  }));
  const added = results.filter(r => !r.error).map(r => r.key);
  const failed = results.find(r => r.error);
  if (!added.length) return { ok: false, error: archiveMessage('save', '샘플 옷', failed?.error) };
  if (failed) console.error('[samples] 일부 샘플 옷을 걸지 못했습니다:', results.filter(r => r.error).map(r => r.key).join(', '));
  return { ok: true, added };
}
