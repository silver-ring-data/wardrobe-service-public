import { NextResponse, type NextRequest } from 'next/server';
import { COOKIE, roleOf } from '@/lib/auth';

export async function proxy(req: NextRequest) {
  if (await roleOf(req.cookies.get(COOKIE)?.value)) return NextResponse.next();
  const url = new URL('/login', req.url);
  url.searchParams.set('next', req.nextUrl.pathname);
  return NextResponse.redirect(url);
}

// 로그인 화면·정적 파일·매장 배경은 잠그지 않음
export const config = {
  matcher: ['/((?!login|_next/static|_next/image|favicon.ico|interiors/).*)'],
};
