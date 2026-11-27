import { NextResponse } from 'next/server';
import { inboxAuthorized, inboxFailure, unauthorized } from '@/lib/inbox-auth';
import { fitProfile, styleProfile, wardrobeBriefs } from '@/lib/worker-wardrobe';
import { misfitBriefs } from '@/lib/misfits';

// PC 작업자용 옷장 요약과 내 스타일 정보 (살까 말까·코디 추천 판단에 쓴다).
// style.misfits는 받아 보니 맞지 않았던 옷의 최근 기록이다 (src/lib/misfits.ts, 이슈 #160).
// body는 구매 판단에만 쓰는 체형 · 치수다 (src/lib/measures.ts, 이슈 #152)
export async function GET(req: Request) {
  if (!inboxAuthorized(req)) return unauthorized();
  try {
    const [items, style, misfits, body] = await Promise.all([wardrobeBriefs(), styleProfile(), misfitBriefs(), fitProfile()]);
    return NextResponse.json({ items, style: misfits.length ? { ...style, misfits } : style, body });
  } catch (e) { return inboxFailure(e); }
}
