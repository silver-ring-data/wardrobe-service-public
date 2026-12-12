'use server';
import { redirect } from 'next/navigation';
import { checkPassword } from '@/lib/auth-server';
import { clearFailures, LOCK_MINUTES, LOCKED_MESSAGE, lockedMinutes, recordFailure } from '@/lib/login-guard';
import { checkAuthorize, CODE_TTL } from '@/lib/mcp/oauth';
import { mcpEnabled, sign } from '@/lib/mcp/token';

const FIELDS = ['client_id', 'redirect_uri', 'response_type', 'code_challenge', 'code_challenge_method', 'state'] as const;

/** 관리자 계정인지 확인하고 인가 코드를 붙여 ChatGPT로 돌려보낸다 */
export async function approve(_: string | null, form: FormData): Promise<string | null> {
  const p = Object.fromEntries(FIELDS.map(k => [k, String(form.get(k) ?? '') || undefined]));
  const { error } = await checkAuthorize(p);
  if (error) return error;
  if (!mcpEnabled()) return 'MCP 연결이 설정되지 않았습니다.';
  const locked = await lockedMinutes();
  if (locked) return LOCKED_MESSAGE(locked);
  if ((await checkPassword(String(form.get('email') || '').trim(), String(form.get('password') || '')))?.kind !== 'admin') return (await recordFailure()) ? LOCKED_MESSAGE(LOCK_MINUTES) : '관리자 계정의 이메일이나 비밀번호가 맞지 않습니다.';
  await clearFailures();

  const code = await sign('code', { c: p.client_id, r: p.redirect_uri, ch: p.code_challenge }, CODE_TTL);
  const back = new URL(p.redirect_uri!);
  back.searchParams.set('code', code);
  if (p.state) back.searchParams.set('state', p.state);
  redirect(back.toString());
}
