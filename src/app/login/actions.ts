'use server';
import { redirect } from 'next/navigation';
import { lockEnabled, roleOf } from '@/lib/auth';
import { accountOf, requestSession } from '@/lib/auth-server';
import { clearFailures, LOCK_MINUTES, LOCKED_MESSAGE, lockedMinutes, recordFailure } from '@/lib/login-guard';

export async function login(_: string | null, form: FormData): Promise<string | null> {
  const next = String(form.get('next') || '/');
  if (lockEnabled()) {
    const locked = await lockedMinutes();
    if (locked) return LOCKED_MESSAGE(locked);
    const session = await requestSession();
    const { data, error } = await session.auth.signInWithPassword({ email: String(form.get('email') || '').trim(), password: String(form.get('password') || '') });
    if (error && error.code !== 'invalid_credentials') {
      console.error('[login]', error);
      return '로그인을 확인하지 못했어요. 잠시 뒤에 다시 시도해 주세요.';
    }
    // 이메일이 없는 것인지 비밀번호가 틀린 것인지는 알려 주지 않는다
    if (error) return (await recordFailure()) ? LOCKED_MESSAGE(LOCK_MINUTES) : '이메일이나 비밀번호가 맞지 않아요.';
    await clearFailures();
    if (!roleOf((await accountOf(data.user.id))?.kind ?? null)) {
      await session.auth.signOut({ scope: 'local' });
      return '아직 입장하실 수 없는 계정이에요.';
    }
  }
  redirect(next.startsWith('/') && !next.startsWith('//') && !next.includes('\\') ? next : '/');
}

export async function logout() {
  if (!lockEnabled()) redirect('/');
  await (await requestSession()).auth.signOut({ scope: 'local' });
  redirect('/login');
}
