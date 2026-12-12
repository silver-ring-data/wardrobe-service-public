// 로그인한 사람의 세션으로 여는 Supabase 연결. 키는 공개용(publishable)이고, 쿠키는 서버만 읽는다.
import { createServerClient, type CookieMethodsServer } from '@supabase/ssr';

function env() {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error('SUPABASE_URL과 SUPABASE_PUBLISHABLE_KEY가 설정되지 않아 로그인을 쓸 수 없습니다.');
  return { url, key };
}

export function sessionClient(cookies: CookieMethodsServer) {
  const { url, key } = env();
  return createServerClient(url, key, {
    cookies,
    cookieOptions: { name: 'maison-session', httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 60 },
  });
}
