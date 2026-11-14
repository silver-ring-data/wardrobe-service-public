'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { COOKIE, lockEnabled, roleOf, tokenFor } from '@/lib/auth';
import { clearFailures, LOCK_MINUTES, LOCKED_MESSAGE, lockedMinutes, recordFailure } from '@/lib/login-guard';

export async function login(_: string | null, form: FormData): Promise<string | null> {
  const password = String(form.get('password') || '');
  const next = String(form.get('next') || '/');
  if (lockEnabled()) {
    const locked = await lockedMinutes();
    if (locked) return LOCKED_MESSAGE(locked);
  }
  const token = await tokenFor(password);
  if (!(await roleOf(token))) return (await recordFailure()) ? LOCKED_MESSAGE(LOCK_MINUTES) : '비밀번호가 맞지 않아요.';
  await clearFailures();
  (await cookies()).set(COOKIE, token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 60 });
  redirect(next.startsWith('/') && !next.startsWith('//') ? next : '/');
}

export async function logout() {
  (await cookies()).delete(COOKIE);
  redirect(lockEnabled() ? '/login' : '/');
}
