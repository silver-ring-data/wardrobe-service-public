'use server';
// 시연용 공개: 관리자가 시연용 계정에 보일 옷 · 룩 · 상담을 고른다 (docs/adr/0023). 시연용이 읽는 쪽은 src/lib/demo.ts.
import { archiveMessage } from '@/lib/archive-error';
import { isAdmin } from '@/lib/auth-server';
import { supabaseEnabled } from '@/lib/supabase/admin';
import { ownedDb } from '@/lib/supabase/owned';

const TABLES = { items: 'clothes', looks: 'outfits', consults: 'consults' } as const;
export type ShowKind = keyof typeof TABLES;

export async function setShown(kind: ShowKind, ids: (number | string)[], on: boolean): Promise<{ ok: boolean; local?: boolean; error?: string }> {
  if (!supabaseEnabled()) return { ok: false, local: true };
  if (!(await isAdmin())) return { ok: false, error: '관리자만 고를 수 있어요.' };
  const table = Object.hasOwn(TABLES, kind) ? TABLES[kind] : null;
  const valid = (Array.isArray(ids) ? ids : []).filter(id => (kind === 'looks' ? typeof id === 'string' && /^[0-9a-f-]{36}$/.test(id) : Number.isInteger(id) && Number(id) > 0)).slice(0, 1000);
  if (!table || !valid.length) return { ok: false, error: '고를 수 없는 항목이에요. 화면을 새로 고쳐 주세요.' };
  const db = await ownedDb();
  // 주소가 너무 길어지지 않도록 나누어 고친다
  for (let i = 0; i < valid.length; i += 100) {
    const { error } = await db.from(table).update({ in_demo: on === true }).in('id', valid.slice(i, i + 100));
    if (error) return { ok: false, error: archiveMessage('save', '시연용 공개', error) };
  }
  return { ok: true };
}
