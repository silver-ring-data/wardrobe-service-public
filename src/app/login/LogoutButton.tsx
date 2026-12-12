'use client';
import { useTransition } from 'react';
import { endPreview } from '@/components/site/preview';
import { logout } from './actions';

/** 로그아웃한 뒤 화면을 새로 연다. 앞 사람의 설정 · 화면이 이 탭에 남지 않는다 */
export function LogoutButton() {
  const [pending, start] = useTransition();
  return <button type="button" className="button" disabled={pending} onClick={() => start(async () => { await logout(); endPreview(); window.location.replace('/login'); })}>로그아웃</button>;
}
