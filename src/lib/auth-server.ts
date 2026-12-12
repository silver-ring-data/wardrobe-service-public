import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { createClient } from '@supabase/supabase-js';
import { lockEnabled, roleOf, type AccountKind } from './auth';
import { adminClient } from './supabase/admin';
import { sessionClient } from './supabase/session';

export type Account = { id: string; kind: AccountKind };

/** 요청에 실린 쿠키로 여는 세션. 화면을 그리는 중에는 쿠키를 쓸 수 없어 넘어간다(갱신은 proxy가 한다) */
export async function requestSession() {
  const jar = await cookies();
  return sessionClient({
    getAll: () => jar.getAll(),
    setAll: list => { try { for (const c of list) jar.set(c.name, c.value, c.options); } catch { /* 화면을 그리는 중 */ } },
  });
}

/** 로그인은 했어도 accounts에 없는 사람은 계정이 없는 것으로 본다 */
export async function accountOf(id: string): Promise<Account | null> {
  const { data, error } = await adminClient().from('accounts').select('id,kind').eq('id', id).maybeSingle();
  if (error) { console.error('[accounts]', error); return null; }
  return data as Account | null;
}

/** 지금 로그인한 계정. 토큰 서명을 확인한 뒤 계정 종류를 읽는다. 로컬 모드에서는 null이다 */
export const getAccount = cache(async (): Promise<Account | null> => {
  if (!lockEnabled()) return null;
  const { data } = await (await requestSession()).auth.getClaims();
  const id = data?.claims.sub;
  return id ? accountOf(id) : null;
});

/** 이메일 · 비밀번호만 확인한다. 이 기기에 로그인을 남기지 않는다 (ChatGPT 연결 허용) */
export async function checkPassword(email: string, password: string): Promise<Account | null> {
  const client = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.user) return null;
  const account = await accountOf(data.user.id);
  await client.auth.signOut({ scope: 'local' });
  return account;
}

export const getRole = async () => (lockEnabled() ? roleOf((await getAccount())?.kind ?? null) : 'owner');
/** 읽기: 볼 권한이 있는 계정 */
export const isAuthed = async () => (await getRole()) != null;
/** 쓰기: 고칠 권한이 있는 계정 (proxy만 믿지 않고 서버 액션마다 확인) */
export const isOwner = async () => (await getRole()) === 'owner';
