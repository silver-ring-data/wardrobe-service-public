'use client';
import { PREVIEW_COOKIE } from '@/lib/auth';

/** 시연용으로 보기를 켜거나 끈다. 앞 화면의 값이 남지 않게 화면을 새로 연다. 권한을 낮추는 일은 서버가 한다 (src/lib/auth-server.ts) */
export function setPreview(on: boolean) {
  if (on) document.cookie = `${PREVIEW_COOKIE}=1; path=/; SameSite=Lax; max-age=${60 * 60 * 4}`;
  else endPreview();
  window.location.assign(on ? '/' : '/settings/showing');
}
export const endPreview = () => { document.cookie = `${PREVIEW_COOKIE}=; path=/; SameSite=Lax; max-age=0`; };
export const previewing = () => document.cookie.split('; ').includes(`${PREVIEW_COOKIE}=1`);
