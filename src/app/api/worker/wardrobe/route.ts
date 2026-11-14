import { NextResponse } from 'next/server';
import { inboxAuthorized, inboxFailure, unauthorized } from '@/lib/inbox-auth';
import { styleProfile, wardrobeBriefs } from '@/lib/worker-wardrobe';

// PC 작업자용 옷장 요약과 내 스타일 정보 (살까 말까·코디 추천 판단에 쓴다)
export async function GET(req: Request) {
  if (!inboxAuthorized(req)) return unauthorized();
  try {
    const [items, style] = await Promise.all([wardrobeBriefs(), styleProfile()]);
    return NextResponse.json({ items, style });
  } catch (e) { return inboxFailure(e); }
}
