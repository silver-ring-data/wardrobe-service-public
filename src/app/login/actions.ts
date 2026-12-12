'use server';
import { lockEnabled, roleOf } from '@/lib/auth';
import { accountOf, requestSession } from '@/lib/auth-server';
import { clearFailures, LOCK_MINUTES, LOCKED_MESSAGE, lockedMinutes, recordFailure } from '@/lib/login-guard';

/** 계정이 바뀌므로 화면 이동은 부르는 쪽이 새로 고침으로 한다. 앞 사람의 설정 · 화면이 브라우저에 남지 않게 하기 위해서다 */
export type LoginResult = { error: string } | { to: string; account: string } | null;

export async function login(_: LoginResult, form: FormData): Promise<LoginResult> {
  const next = String(form.get('next') || '/');
  let account = '';
  if (lockEnabled()) {
    const locked = await lockedMinutes();
    if (locked) return { error: LOCKED_MESSAGE(locked) };
    const session = await requestSession();
    const { data, error } = await session.auth.signInWithPassword({ email: String(form.get('email') || '').trim(), password: String(form.get('password') || '') });
    if (error && error.code !== 'invalid_credentials') {
      console.error('[login]', error);
      return { error: '로그인을 확인하지 못했어요. 잠시 뒤에 다시 시도해 주세요.' };
    }
    // 이메일이 없는 것인지 비밀번호가 틀린 것인지는 알려 주지 않는다
    if (error) return { error: (await recordFailure()) ? LOCKED_MESSAGE(LOCK_MINUTES) : '이메일이나 비밀번호가 맞지 않아요.' };
    await clearFailures();
    account = data.user.id;
    if (!roleOf((await accountOf(data.user.id))?.kind ?? null)) {
      await session.auth.signOut({ scope: 'local' });
      return { error: '아직 입장하실 수 없는 계정이에요.' };
    }
  }
  return { to: next.startsWith('/') && !next.startsWith('//') && !next.includes('\\') ? next : '/', account };
}

export async function logout() {
  if (lockEnabled()) await (await requestSession()).auth.signOut({ scope: 'local' });
}
