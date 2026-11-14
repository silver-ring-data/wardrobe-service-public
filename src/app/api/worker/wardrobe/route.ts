import { NextResponse } from 'next/server';
import { inboxAuthorized, inboxFailure, unauthorized } from '@/lib/inbox-auth';
import { wardrobeBriefs } from '@/lib/worker-wardrobe';

// PC 작업자용 옷장 요약 (살까 말까·코디 추천 판단에 쓴다)
export async function GET(req: Request) {
  if (!inboxAuthorized(req)) return unauthorized();
  try {
    return NextResponse.json({ items: await wardrobeBriefs() });
  } catch (e) { return inboxFailure(e); }
}
