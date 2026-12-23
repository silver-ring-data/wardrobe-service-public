import { NextResponse, type NextRequest } from 'next/server';
import { lockEnabled } from '@/lib/auth';
import { sessionClient } from '@/lib/supabase/session';
import { isTourPath, TOUR_HEADER } from '@/lib/tour';
import { isPhone, PHONE_TRY } from '@/lib/phone';

// 로그인했는지만 본다. 무엇을 볼 수 있는지는 페이지 · 서버 액션 · route가 각자 다시 확인한다 (src/lib/auth-server.ts).
export async function proxy(req: NextRequest) {
  // 핸드폰은 입구와 매장 안내(둘 다 PC 화면)를 건너뛰고 컨시어지에서 시작한다 (docs/screens/phone.md)
  const { pathname, searchParams } = req.nextUrl;
  if (PHONE_TRY && searchParams.has('phone')) {
    const url = new URL(req.url), on = searchParams.get('phone') === '1';
    url.searchParams.delete('phone');
    const back = NextResponse.redirect(url);
    back.cookies.set(PHONE_TRY, on ? '1' : '0', { path: '/', sameSite: 'lax' });
    return back;
  }
  const phone = isPhone(req.headers.get('user-agent')) || (!!PHONE_TRY && req.cookies.get(PHONE_TRY)?.value === '1');
  if (req.method === 'GET' && (pathname === '/' || isTourPath(pathname)) && phone) return NextResponse.redirect(new URL('/ai', req.url));
  // 매장 안내에서 온 요청(화면 · 서버 액션)은 보기만 하는 계정으로 다룬다 (auth-server.ts의 getAccount)
  if (isTourPath(req.nextUrl.pathname)) req.headers.set(TOUR_HEADER, '1');
  if (!lockEnabled()) return NextResponse.next({ request: req });
  let res = NextResponse.next({ request: req });
  const session = sessionClient({
    getAll: () => req.cookies.getAll(),
    // 만료된 토큰을 새로 받으면 이번 요청과 브라우저 쿠키에 함께 적는다
    setAll: (list, headers) => {
      for (const c of list) req.cookies.set(c.name, c.value);
      res = NextResponse.next({ request: req });
      for (const c of list) res.cookies.set(c.name, c.value, c.options);
      for (const [k, v] of Object.entries(headers ?? {})) res.headers.set(k, v);
    },
  });
  const { data } = await session.auth.getClaims();
  if (data?.claims.sub) return res;
  const url = new URL('/login', req.url);
  url.searchParams.set('next', req.nextUrl.pathname);
  return NextResponse.redirect(url);
}

// 로그인 화면·정적 파일·매장 배경은 잠그지 않음.
// MCP(/mcp)와 OAuth(/oauth, /.well-known), 상품컷 대기열(/api/inbox)·PC 작업자(/api/worker)는 쿠키 대신 각자 토큰·비밀번호로 확인한다.
export const config = {
  matcher: ['/((?!login|mcp|oauth/|api/inbox|api/worker|\\.well-known/|_next/static|_next/image|favicon.ico|manifest.webmanifest|app-icon/|interiors/).*)'],
};
