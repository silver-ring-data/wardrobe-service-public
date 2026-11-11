'use client';
import { useActionState } from 'react';
import { useSearchParams } from 'next/navigation';
import { login } from './actions';

export function LoginForm() {
  const next = useSearchParams().get('next') || '/';
  const [error, action, pending] = useActionState(login, null);
  return (
    <form action={action} className="login-form">
      <input type="hidden" name="next" value={next} />
      <label className="field">비밀번호<input name="password" type="password" autoComplete="current-password" required autoFocus /></label>
      <button className="button primary" disabled={pending}>{pending ? '여는 중…' : '들어가기'}</button>
      <p className="login-error" role="alert">{error}</p>
    </form>
  );
}
