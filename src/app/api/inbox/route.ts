import { NextResponse } from 'next/server';
import { addToInbox, listInbox } from '@/lib/inbox';
import { inboxAuthorized, inboxFailure, unauthorized } from '@/lib/inbox-auth';

// 상품컷 대기열 (자동 등록 스크립트 전용, INBOX_TOKEN으로 확인한다)
// GET: 대기 중인 옷 목록 · POST: PC 감시 폴더에 들어온 사진을 대기열에 넣는다

export async function GET(req: Request) {
  if (!inboxAuthorized(req)) return unauthorized();
  try {
    const items = await listInbox();
    return NextResponse.json({ items: items.map(it => ({ id: it.id, seg: it.seg, name: it.name, option: it.option, shop: it.shop, source: it.source, source_url: it.source_url, attrs: it.attrs })) });
  } catch (e) { return inboxFailure(e); }
}

export async function POST(req: Request) {
  if (!inboxAuthorized(req)) return unauthorized();
  try {
    const form = await req.formData();
    const file = form.get('image');
    if (!(file instanceof File) || !file.size) return NextResponse.json({ error: '사진이 필요합니다.' }, { status: 400 });
    const str = (k: string) => String(form.get(k) || '');
    const r = await addToInbox({
      image: { buf: file, type: file.type }, source: str('source_url') ? 'link' : 'photo',
      name: str('name'), source_url: str('source_url'), memo: str('memo'),
    });
    return NextResponse.json({ ok: true, id: r.id });
  } catch (e) { return inboxFailure(e); }
}
