import 'server-only';
import { cookies } from 'next/headers';
import { COOKIE, roleOf } from './auth';

export const getRole = async () => roleOf((await cookies()).get(COOKIE)?.value);
/** 읽기: 로그인했으면 누구나 */
export const isAuthed = async () => (await getRole()) != null;
/** 쓰기: 주인만 (proxy만 믿지 않고 서버 액션마다 확인) */
export const isOwner = async () => (await getRole()) === 'owner';
