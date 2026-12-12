'use client';
import { useActionState } from 'react';
import { approve } from './actions';

export function ApproveForm({ params }: { params: Record<string, string> }) {
  const [error, action, pending] = useActionState(approve, null);
  return (
    <form action={action} className="login-form">
      {Object.entries(params).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <label className="field">이메일<input name="email" type="email" autoComplete="username" required autoFocus /></label>
      <label className="field">비밀번호<input name="password" type="password" autoComplete="current-password" required /></label>
      <button className="button primary" disabled={pending}>{pending ? '연결하는 중…' : '연결 허용'}</button>
      <p className="login-error" role="alert">{error}</p>
    </form>
  );
}
