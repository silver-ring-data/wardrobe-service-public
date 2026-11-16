'use server';
// 링크 읽기: 쇼핑몰 링크에서 상품명과 대표 사진 주소를 가져온다. 앱 안에서는 AI를 부르지 않는다.
// 사진 분석·상품컷 생성은 PC 자동 등록(scripts/auto-register)이, 자유로운 코디 대화는 ChatGPT(MCP)가 맡는다.
import { isOwner } from '@/lib/auth-server';
import { LinkError, readProductLink } from '@/lib/ai/product-link';
import type { AiResult, LinkInfo } from '@/lib/ai/types';

const GUEST = '구경 모드에서는 쓸 수 없어요.';
const fail = (e: unknown): { ok: false; error: string } => {
  if (e instanceof LinkError) return { ok: false, error: e.message };
  console.error('[style]', e);
  return { ok: false, error: '처리 중 문제가 생겼어요.' };
};
/** 쇼핑몰 링크에서 상품명과 대표 사진 주소를 읽는다 (분석 없음) */
export async function readLink(url: string): Promise<AiResult<{ info: LinkInfo }>> {
  if (!(await isOwner())) return { ok: false, error: GUEST };
  try {
    const page = await readProductLink(url);
    return { ok: true, info: { name: page.title.slice(0, 100), image_url: page.image_url, source_url: page.url } };
  } catch (e) { return fail(e); }
}
