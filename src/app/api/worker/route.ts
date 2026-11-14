import { NextResponse } from 'next/server';
import { touchWorker } from '@/lib/ai-jobs';
import { inboxAuthorized, inboxFailure, unauthorized } from '@/lib/inbox-auth';

// PC 작업자 확인: 마지막 확인 시각을 남기고 AI 연결이 켜져 있는지 돌려준다
export async function GET(req: Request) {
  if (!inboxAuthorized(req)) return unauthorized();
  try {
    const state = await touchWorker();
    return NextResponse.json({ enabled: state.enabled });
  } catch (e) { return inboxFailure(e); }
}
