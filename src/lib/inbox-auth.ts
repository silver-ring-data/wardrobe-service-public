import 'server-only';
// PC 작업자(scripts/auto-register) 전용 토큰 확인. INBOX_TOKEN이 없거나 짧으면 대기열·작업자 API를 열지 않는다.
import { createHash, timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { InboxError } from '@/lib/inbox';
import { JobError } from '@/lib/ai-jobs';

const digest = (s: string) => createHash('sha256').update(s).digest();

export function inboxAuthorized(req: Request) {
  const token = process.env.INBOX_TOKEN || '';
  if (token.length < 32) return false;
  const header = req.headers.get('authorization') || '';
  const given = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  return !!given && timingSafeEqual(digest(given), digest(token));
}

export const unauthorized = () => NextResponse.json({ error: '인증되지 않았습니다.' }, { status: 401 });

/** 대기열·작업 오류는 메시지를 그대로, 그 밖의 오류는 로그만 남기고 일반 메시지로 돌려준다 */
export function inboxFailure(e: unknown) {
  if (e instanceof InboxError || e instanceof JobError) return NextResponse.json({ error: e.message }, { status: 400 });
  console.error('[inbox]', e);
  return NextResponse.json({ error: '처리 중 문제가 발생했습니다.' }, { status: 500 });
}
