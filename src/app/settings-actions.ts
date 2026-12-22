'use server';
// 내 정보·테마·스타일링 룸 메모 표시·컨시어지 접수·준비 표시를 profile 테이블 한 행(data jsonb)에 저장해 기기끼리 맞춘다.
import { archiveMessage } from '@/lib/archive-error';
import { supabaseEnabled } from '@/lib/supabase/admin';
import { ownedDb } from '@/lib/supabase/owned';
import { getRole } from '@/lib/auth-server';
import { demo } from '@/lib/demo';
import type { Role } from '@/lib/auth';
import { cardOf, today, type CardProfile } from '@/lib/card-profile';

export type Settings = { profile?: Record<string, unknown>; theme?: string; notes?: boolean; desk?: 'brief' | 'full' };
/** sync: DB에 저장 가능 (주인 + Supabase 모드) */
export type LoadedSettings = { role: Role; sync: boolean; data: Settings };

async function readRow() {
  const { data } = await (await ownedDb()).from('profile').select('id,data').limit(1).maybeSingle();
  return data as { id: string; data: Settings } | null;
}

export async function loadSettings(): Promise<LoadedSettings | null> {
  const role = await getRole();
  if (!role) return null;
  if (!supabaseEnabled()) return { role, sync: false, data: {} };
  const d = (await readRow())?.data ?? {};
  // 구경용은 사이즈 같은 개인 정보는 빼고 화면 설정만
  return role === 'owner' ? { role, sync: true, data: d } : { role, sync: false, data: { theme: d.theme, notes: d.notes, desk: d.desk } };
}

export async function saveSettings(patch: Settings): Promise<{ ok: boolean; error?: string }> {
  if (!supabaseEnabled()) return { ok: false };
  if ((await getRole()) !== 'owner') return { ok: false, error: '구경 모드에서는 바꿀 수 없어요.' };
  const keys = ['profile', 'theme', 'notes', 'desk'] as const;
  const clean = Object.fromEntries(keys.filter(k => k in patch).map(k => [k, patch[k]]));
  const db = await ownedDb(), row = await readRow();
  // 내 정보는 칸끼리 합친다: 내 정보 화면에 없는 칸(고객 카드의 요즘 관심 · 상담 메모)을 지우지 않는다
  if (clean.profile) clean.profile = { ...(row?.data?.profile ?? {}), ...(clean.profile as Record<string, unknown>) };
  const data = { ...(row?.data ?? {}), ...clean }, updated_at = new Date().toISOString();
  const { error } = row
    ? await db.from('profile').update({ data, updated_at }).eq('id', row.id)
    : await db.from('profile').insert({ data, updated_at });
  return error ? { ok: false, error: archiveMessage('save', '화면 설정', error) } : { ok: true };
}

/** 고객 카드 읽기. 시연용은 예시 이야기의 카드를 본다. sync: 이 카드를 DB에 고칠 수 있다 */
export async function loadCard(): Promise<{ sync: boolean; card: CardProfile } | null> {
  const role = await getRole();
  if (role === 'guest') return { sync: false, card: demo().card };
  if (!role || !supabaseEnabled()) return null;
  return { sync: true, card: cardOf((await readRow())?.data?.profile) };
}

/** 고객 카드 고치기 (주인만). 카드 칸만 내 정보에 합쳐 적고, 요즘 관심이 바뀌면 적은 날을 오늘로 둔다 */
export async function saveCard(next: CardProfile): Promise<{ ok: boolean; card?: CardProfile; error?: string }> {
  if (!supabaseEnabled()) return { ok: false };
  if ((await getRole()) !== 'owner') return { ok: false, error: '구경 모드에서는 바꿀 수 없어요.' };
  const db = await ownedDb(), row = await readRow();
  const profile = { ...(row?.data?.profile ?? {}) };
  const card = cardOf(next as unknown as Record<string, unknown>);
  if (card.interest.join('\n') !== cardOf(profile).interest.join('\n')) card.interest_at = card.interest.length ? today() : '';
  Object.assign(profile, card);
  const data = { ...(row?.data ?? {}), profile }, updated_at = new Date().toISOString();
  const { error } = row
    ? await db.from('profile').update({ data, updated_at }).eq('id', row.id)
    : await db.from('profile').insert({ data, updated_at });
  return error ? { ok: false, error: archiveMessage('save', '고객 카드', error) } : { ok: true, card };
}
