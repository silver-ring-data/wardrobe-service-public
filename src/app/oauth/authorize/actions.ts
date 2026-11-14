'use server';
import { redirect } from 'next/navigation';
import { roleOf, tokenFor } from '@/lib/auth';
import { clearFailures, LOCK_MINUTES, LOCKED_MESSAGE, lockedMinutes, recordFailure } from '@/lib/login-guard';
import { checkAuthorize, CODE_TTL } from '@/lib/mcp/oauth';
import { sign } from '@/lib/mcp/token';

const FIELDS = ['client_id', 'redirect_uri', 'response_type', 'code_challenge', 'code_challenge_method', 'state'] as const;

/** 주인 비밀번호를 확인하고 인가 코드를 붙여 ChatGPT로 돌려보낸다 */
export async function approve(_: string | null, form: FormData): Promise<string | null> {
  const p = Object.fromEntries(FIELDS.map(k => [k, String(form.get(k) ?? '') || undefined]));
  const { error } = await checkAuthorize(p);
  if (error) return error;
  const password = String(form.get('password') || '');
  if (!process.env.APP_PASSWORD) return '주인 비밀번호가 설정되지 않았습니다.';
  const locked = await lockedMinutes();
  if (locked) return LOCKED_MESSAGE(locked);
  if ((await roleOf(await tokenFor(password))) !== 'owner') return (await recordFailure()) ? LOCKED_MESSAGE(LOCK_MINUTES) : '주인 비밀번호가 맞지 않습니다.';
  await clearFailures();

  const code = await sign('code', { c: p.client_id, r: p.redirect_uri, ch: p.code_challenge }, CODE_TTL);
  const back = new URL(p.redirect_uri!);
  back.searchParams.set('code', code);
  if (p.state) back.searchParams.set('state', p.state);
  redirect(back.toString());
}
