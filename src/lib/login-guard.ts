import 'server-only';
// 비밀번호 시도 제한. 로그인 화면과 ChatGPT 연결 허용(OAuth)이 같은 비밀번호라 같은 횟수로 센다.
// IP별로 15분 안에 5번 틀리면 15분 동안 잠근다. IP는 해시로만 저장한다.
// 기록을 읽거나 쓰지 못하면(테이블이 없거나 DB 장애) 로그인을 막지 않고 로그만 남긴다.
import { createHash } from 'node:crypto';
import { headers } from 'next/headers';
import { adminClient, supabaseEnabled } from '@/lib/supabase/admin';

const MAX_FAILS = 5;
const WINDOW_MS = 15 * 60_000;
const LOCK_MS = 15 * 60_000;
/** 틀렸을 때 응답을 늦춰 자동 대입을 느리게 한다 */
const FAIL_DELAY_MS = 500;

export const LOCKED_MESSAGE = (min: number) => `비밀번호를 너무 여러 번 틀렸어요. ${min}분 뒤에 다시 시도해 주세요.`;

type Row = { key: string; fails: number; window_start: string; locked_until: string | null };

async function clientKey() {
  const h = await headers();
  const ip = (h.get('x-forwarded-for')?.split(',')[0] || h.get('x-real-ip') || 'unknown').trim();
  return createHash('sha256').update('maison-login:' + ip).digest('hex');
}

async function read(key: string): Promise<Row | null> {
  const { data, error } = await adminClient().from('login_attempts').select('*').eq('key', key).maybeSingle();
  if (error) throw error;
  return data as Row | null;
}

/** 잠겨 있으면 남은 분, 아니면 0 */
export async function lockedMinutes(): Promise<number> {
  if (!supabaseEnabled()) return 0;
  try {
    const row = await read(await clientKey());
    const left = row?.locked_until ? new Date(row.locked_until).getTime() - Date.now() : 0;
    return left > 0 ? Math.ceil(left / 60_000) : 0;
  } catch (e) { console.error('[login-guard]', e); return 0; }
}

/** 실패를 기록한다. 이번 실패로 잠기면 true */
export async function recordFailure(): Promise<boolean> {
  await new Promise(r => setTimeout(r, FAIL_DELAY_MS));
  if (!supabaseEnabled()) return false;
  try {
    const key = await clientKey(), now = Date.now(), row = await read(key);
    const fresh = !row || now - new Date(row.window_start).getTime() > WINDOW_MS;
    const fails = fresh ? 1 : row!.fails + 1;
    const locked = fails >= MAX_FAILS;
    const { error } = await adminClient().from('login_attempts').upsert({
      key, fails: locked ? 0 : fails,
      window_start: fresh || locked ? new Date(now).toISOString() : row!.window_start,
      locked_until: locked ? new Date(now + LOCK_MS).toISOString() : null,
      updated_at: new Date(now).toISOString(),
    });
    if (error) throw error;
    return locked;
  } catch (e) { console.error('[login-guard]', e); return false; }
}

/** 맞혔으면 기록을 지운다 */
export async function clearFailures() {
  if (!supabaseEnabled()) return;
  try { await adminClient().from('login_attempts').delete().eq('key', await clientKey()); } catch (e) { console.error('[login-guard]', e); }
}

export const LOCK_MINUTES = LOCK_MS / 60_000;
