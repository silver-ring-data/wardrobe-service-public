import 'server-only';
// PC 작업자(scripts/auto-register)의 토큰 확인. 토큰마다 주인 계정이 있고, 작업자는 그 계정의 의뢰와 옷만 본다 (docs/adr/0023).
import { createHash, timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { InboxError } from '@/lib/inbox';
import { JobError } from '@/lib/ai-jobs';
import { accountOf, adminAccount, type Account } from '@/lib/auth-server';
import { roleOf } from '@/lib/auth';
import { adminClient, supabaseEnabled } from '@/lib/supabase/admin';
import { runAs } from '@/lib/supabase/owned';

const digest = (s: string) => createHash('sha256').update(s).digest();
const MIN_LENGTH = 32;

/**
 * 토큰의 주인 계정. 관리자의 작업자는 환경 변수 INBOX_TOKEN으로, 다른 계정의 작업자는 worker_keys에 적어 둔 해시로 찾는다.
 * 짧은 토큰, 모르는 토큰, 고칠 권한이 없는 계정의 토큰은 null
 */
async function workerAccount(req: Request): Promise<Account | null> {
  const header = req.headers.get('authorization') || '';
  const given = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (given.length < MIN_LENGTH || !supabaseEnabled()) return null;
  const admin = process.env.INBOX_TOKEN || '';
  if (admin.length >= MIN_LENGTH && timingSafeEqual(digest(given), digest(admin))) return adminAccount();
  const { data, error } = await adminClient().from('worker_keys').select('owner').eq('token_hash', digest(given).toString('hex')).maybeSingle();
  if (error) { console.error('[worker_keys]', error); return null; }
  const account = data ? await accountOf(data.owner as string) : null;
  return account && roleOf(account.kind) === 'owner' ? account : null;
}

/** 작업자 전용 API. 토큰을 확인하고 그 주인의 계정으로 처리한다 */
export const asWorker = <Args extends unknown[]>(handler: (req: Request, ...args: Args) => Promise<Response>) =>
  async (req: Request, ...args: Args): Promise<Response> => {
    const account = await workerAccount(req);
    if (!account) return NextResponse.json({ error: '인증되지 않았습니다.' }, { status: 401 });
    return runAs(account, () => handler(req, ...args));
  };

/** 대기열·작업 오류는 메시지를 그대로, 그 밖의 오류는 로그만 남기고 일반 메시지로 돌려준다 */
export function inboxFailure(e: unknown) {
  if (e instanceof InboxError || e instanceof JobError) return NextResponse.json({ error: e.message }, { status: 400 });
  console.error('[inbox]', e);
  return NextResponse.json({ error: '처리 중 문제가 발생했습니다.' }, { status: 500 });
}
