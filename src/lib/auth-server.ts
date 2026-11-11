import 'server-only';
import { cookies } from 'next/headers';
import { COOKIE, isValidToken } from './auth';

/** 서버 액션 안에서 다시 확인 (proxy만 믿지 않기) */
export async function isAuthed() {
  return isValidToken((await cookies()).get(COOKIE)?.value);
}
