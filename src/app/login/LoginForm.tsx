'use client';
import { useActionState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { claimBrowser } from '@/components/wardrobe/storage';
import { login } from './actions';

export function LoginForm() {
  const next = useSearchParams().get('next') || '/';
  const [result, action, pending] = useActionState(login, null);
  const to = result && 'to' in result ? result.to : null;
  useEffect(() => {
    if (!result || !('to' in result)) return;
    claimBrowser(result.account);
    window.location.replace(result.to);
  }, [result]);
  return (
    <form action={action} className="login-form">
      <input type="hidden" name="next" value={next} />
      <label className="field">이메일<input name="email" type="email" autoComplete="username" required autoFocus /></label>
      <label className="field">비밀번호<input name="password" type="password" autoComplete="current-password" required /></label>
      <button className="button primary" disabled={pending || !!to}>{pending || to ? '여는 중…' : '들어가기'}</button>
      <p className="login-error" role="alert">{result && 'error' in result ? result.error : null}</p>
    </form>
  );
}
