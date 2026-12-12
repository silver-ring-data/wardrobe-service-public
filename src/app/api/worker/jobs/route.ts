import { NextResponse } from 'next/server';
import { pendingJobs } from '@/lib/ai-jobs';
import { asWorker, inboxFailure } from '@/lib/inbox-auth';

// 대기 중인 AI 작업 (오래된 순)
export const GET = asWorker(async () => {
  try {
    const jobs = await pendingJobs();
    return NextResponse.json({ jobs: jobs.map(j => ({ id: j.id, kind: j.kind, input: j.input, has_image: !!j.image })) });
  } catch (e) { return inboxFailure(e); }
});
