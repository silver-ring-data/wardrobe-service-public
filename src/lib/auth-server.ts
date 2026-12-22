import 'server-only';
import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { connection } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { lockEnabled, PREVIEW_COOKIE, roleOf, type AccountKind, type Role } from './auth';
import { TOUR_HEADER } from '@/lib/tour';
import { adminClient } from './supabase/admin';
import { sessionClient } from './supabase/session';

export type Account = { id: string; kind: AccountKind };

/** 요청에 실린 쿠키로 여는 세션. 화면을 그리는 중에는 쿠키를 쓸 수 없어 넘어간다(갱신은 proxy가 한다) */
export async function requestSession() {
  // 세션은 요청마다 다르고 만료 시각을 지금 시각과 견주므로, 미리 그려 두는 단계에서는 열지 않는다
  await connection();
  const jar = await cookies();
  return sessionClient({
    getAll: () => jar.getAll(),
    setAll: list => { try { for (const c of list) jar.set(c.name, c.value, c.options); } catch { /* 화면을 그리는 중 */ } },
  });
}

// 한 요청에서 여러 번 묻게 되므로 찾은 계정을 잠깐 기억한다. 계정을 지우거나 종류를 바꾸면 늦어도 이 시간 뒤에 반영된다
const KEEP_MS = 30_000;
const known = new Map<string, { account: Account; until: number }>();

async function findAccount(column: 'id' | 'kind', value: string): Promise<Account | null> {
  const key = `${column}:${value}`, hit = known.get(key);
  if (hit && hit.until > Date.now()) return hit.account;
  known.delete(key);
  const { data, error } = await adminClient().from('accounts').select('id,kind').eq(column, value).maybeSingle();
  if (error) { console.error('[accounts]', error); return null; }
  if (data) known.set(key, { account: data as Account, until: Date.now() + KEEP_MS });
  return data as Account | null;
}

/** 로그인은 했어도 accounts에 없는 사람은 계정이 없는 것으로 본다 */
export const accountOf = (id: string) => findAccount('id', id);
/** 관리자 계정 (한 사람, accounts_one_admin). 관리자의 PC 작업자와 ChatGPT 연결이 이 계정으로 일한다 */
export const adminAccount = () => findAccount('kind', 'admin');

// 관리자가 시연용으로 보는 동안의 계정. 자기 데이터가 없는 시연용 계정과 같아, 실제 시연용과 같은 길로 읽고 아무것도 고치지 못한다
const PREVIEW: Account = { id: '00000000-0000-0000-0000-000000000000', kind: 'demo' };

/** 매장 안내(/tour)에서 온 요청인가 */
export const isTouring = async () => (await headers()).get(TOUR_HEADER) === '1';

/** 지금 로그인한 계정. 토큰 서명을 확인한 뒤 계정 종류를 읽는다. 로컬 모드에서는 null이다 */
export const getAccount = cache(async (): Promise<Account | null> => {
  if (!lockEnabled()) return null;
  const { data } = await (await requestSession()).auth.getClaims();
  const id = data?.claims.sub;
  const account = id ? await accountOf(id) : null;
  if (!account) return null;
  // 매장 안내(/tour)에서는 누구든 보기만 한다: 예시로 눌러 본 일이 실제 옷장에 적히지 않는다
  if (await isTouring()) return PREVIEW;
  return account.kind === 'admin' && (await cookies()).get(PREVIEW_COOKIE)?.value === '1' ? PREVIEW : account;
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

export const getRole = async (): Promise<Role | null> => {
  if (lockEnabled()) return roleOf((await getAccount())?.kind ?? null);
  // 로컬 모드에서도 「시연용으로 보기」로 시연용 화면을 확인할 수 있다
  return (await cookies()).get(PREVIEW_COOKIE)?.value === '1' && !(await isTouring()) ? 'guest' : 'owner';
};
/** 저장된 데이터를 읽을 때의 권한. 로컬 모드에는 읽을 데이터가 없어 null이고, 시연용은 코드의 예시를 보므로 그대로 guest다 */
export const dataRole = async () => { const role = await getRole(); return role === 'guest' || lockEnabled() ? role : null; };
/** 관리자만 하는 일 (시연용 공개). 시연용으로 보는 동안과 로컬 모드에서는 아니다 */
export const isAdmin = async () => (await getAccount())?.kind === 'admin';
/** 읽기: 볼 권한이 있는 계정 */
export const isAuthed = async () => (await getRole()) != null;
/** 쓰기: 고칠 권한이 있는 계정 (proxy만 믿지 않고 서버 액션마다 확인) */
export const isOwner = async () => (await getRole()) === 'owner';
