import 'server-only';
import { AiError, type Part } from './gemini';

// 쇼핑몰 링크에서 상품명·설명·대표 이미지를 읽는다. 막히면 스크린샷으로 시도하게 안내한다.
const UA = 'Mozilla/5.0 (compatible; MaisonEunWardrobe/1.0)';

/** 내부망·로컬 주소로 요청이 나가지 않게 공개 https 주소만 허용한다 */
function publicUrl(raw: string) {
  let url: URL;
  try { url = new URL(raw.trim()); } catch { throw new AiError('링크 형식을 확인해 주세요.'); }
  const host = url.hostname.toLowerCase();
  const blocked = url.protocol !== 'https:' || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')
    || /^\d+\.\d+\.\d+\.\d+$/.test(host) || host.includes(':') || host.startsWith('[');
  if (blocked) throw new AiError('https로 시작하는 쇼핑몰 링크만 읽을 수 있어요.');
  return url;
}

const meta = (html: string, key: string) => {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]*>`, 'i');
  return re.exec(html)?.[0].match(/content=["']([^"']*)["']/i)?.[1]?.trim() || '';
};
const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

export type ProductPage = { url: string; title: string; description: string; image_url?: string; image?: Part };

export async function readProductLink(raw: string): Promise<ProductPage> {
  const url = publicUrl(raw);
  let html: string;
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html' }, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(String(res.status));
    html = (await res.text()).slice(0, 1_500_000);
  } catch {
    throw new AiError('링크를 열지 못했어요. 상품 화면 스크린샷으로 시도해 주세요.');
  }
  const title = decode(meta(html, 'og:title') || html.match(/<title>([^<]*)<\/title>/i)?.[1] || '');
  const description = decode(meta(html, 'og:description') || meta(html, 'description'));
  if (!title) throw new AiError('링크에서 상품 정보를 찾지 못했어요. 스크린샷으로 시도해 주세요.');
  const page: ProductPage = { url: url.toString(), title, description };
  const imageUrl = meta(html, 'og:image');
  if (imageUrl) {
    try {
      const img = publicUrl(new URL(decode(imageUrl), url).toString());
      const res = await fetch(img, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(10_000) });
      const type = res.headers.get('content-type')?.split(';')[0] || '';
      const buf = Buffer.from(await res.arrayBuffer());
      page.image_url = img.toString();
      if (res.ok && /^image\/(png|jpeg|webp)$/.test(type) && buf.length < 4 * 1024 * 1024) {
        page.image = { inlineData: { mimeType: type, data: buf.toString('base64') } };
      }
    } catch { /* 이미지 없이 글로만 분석한다 */ }
  }
  return page;
}

/** 상품 이미지 주소에서 사진을 받아 온다. 공개 https 주소, PNG·JPG·WebP, 5MB 이하만 받는다. */
export async function fetchProductImage(raw: string): Promise<{ type: string; buf: Buffer }> {
  const url = publicUrl(raw);
  let res: Response;
  try {
    res = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(10_000) });
  } catch {
    throw new AiError('상품 사진을 받아 오지 못했어요.');
  }
  const type = res.headers.get('content-type')?.split(';')[0] || '';
  if (!res.ok || !/^image\/(png|jpeg|webp)$/.test(type)) throw new AiError('상품 사진 형식을 읽지 못했어요.');
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > 5 * 1024 * 1024) throw new AiError('상품 사진이 너무 커요.');
  return { type, buf };
}
