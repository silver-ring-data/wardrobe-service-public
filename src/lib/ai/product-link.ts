import 'server-only';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
/** 링크 읽기 실패. 메시지를 그대로 사용자에게 보여 준다 */
export class LinkError extends Error {}
type InlineImage = { inlineData: { mimeType: string; data: string } };

// 쇼핑몰 링크에서 상품명·설명·대표 이미지를 읽는다. 막히면 스크린샷으로 시도하게 안내한다.
const UA = 'Mozilla/5.0 (compatible; MaisonEunWardrobe/1.0)';

/** 내부망·로컬 주소로 요청이 나가지 않게 공개 https 주소만 허용한다 */
function publicUrl(raw: string) {
  let url: URL;
  try { url = new URL(raw.trim()); } catch { throw new LinkError('링크 형식을 확인해 주세요.'); }
  const host = url.hostname.toLowerCase();
  const blocked = url.protocol !== 'https:' || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')
    || /^\d+\.\d+\.\d+\.\d+$/.test(host) || host.includes(':') || host.startsWith('[');
  if (blocked) throw new LinkError('https로 시작하는 쇼핑몰 링크만 읽을 수 있어요.');
  return url;
}

/** 사설·루프백·링크 로컬 주소인지 본다 (IPv4, IPv6, IPv4 매핑 IPv6) */
function privateIp(ip: string) {
  const v4 = ip.startsWith('::ffff:') ? ip.slice(7) : ip;
  if (isIP(v4) === 4) {
    const [a, b] = v4.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a >= 224;
  }
  const v6 = ip.toLowerCase();
  return v6 === '::' || v6 === '::1' || /^f[cd]/.test(v6) || /^fe[89ab]/.test(v6);
}

/** 도메인이 가리키는 IP가 모두 공개 주소일 때만 통과시킨다 */
async function checkHost(url: URL) {
  let addrs: { address: string }[];
  try { addrs = await lookup(url.hostname, { all: true }); } catch { throw new LinkError('주소를 찾지 못했어요.'); }
  if (!addrs.length || addrs.some(a => privateIp(a.address))) throw new LinkError('공개 쇼핑몰 주소만 열 수 있어요.');
}

/** 리다이렉트를 직접 따라가며 단계마다 공개 https 주소인지 다시 검사한다. 최종 주소도 함께 돌려준다 */
async function safeFetch(start: URL, init: RequestInit, hops = 5): Promise<{ res: Response; url: URL }> {
  let url = start;
  for (let i = 0; i <= hops; i++) {
    await checkHost(url);
    const res = await fetch(url, { ...init, redirect: 'manual' });
    const next = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null;
    if (!next) return { res, url };
    url = publicUrl(new URL(next, url).toString());
  }
  throw new LinkError('링크가 너무 여러 번 다른 주소로 넘어가요.');
}

const meta = (html: string, key: string) => {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]*>`, 'i');
  return re.exec(html)?.[0].match(/content=["']([^"']*)["']/i)?.[1]?.trim() || '';
};
const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

export type ProductPage = { url: string; title: string; description: string; image_url?: string; image?: InlineImage };

export async function readProductLink(raw: string): Promise<ProductPage> {
  let url = publicUrl(raw);
  let html: string;
  try {
    const got = await safeFetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html' }, signal: AbortSignal.timeout(10_000) });
    const res = got.res;
    url = got.url;
    if (!res.ok) throw new Error(String(res.status));
    html = (await res.text()).slice(0, 1_500_000);
  } catch {
    throw new LinkError('링크를 열지 못했어요. 상품 화면 스크린샷으로 시도해 주세요.');
  }
  const title = decode(meta(html, 'og:title') || html.match(/<title>([^<]*)<\/title>/i)?.[1] || '');
  const description = decode(meta(html, 'og:description') || meta(html, 'description'));
  if (!title) throw new LinkError('링크에서 상품 정보를 찾지 못했어요. 스크린샷으로 시도해 주세요.');
  const page: ProductPage = { url: url.toString(), title, description };
  const imageUrl = meta(html, 'og:image');
  if (imageUrl) {
    try {
      const img = publicUrl(new URL(decode(imageUrl), url).toString());
      const { res, url: finalImg } = await safeFetch(img, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(10_000) });
      const type = res.headers.get('content-type')?.split(';')[0] || '';
      const buf = Buffer.from(await res.arrayBuffer());
      page.image_url = finalImg.toString();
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
    ({ res } = await safeFetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(10_000) }));
  } catch (e) {
    if (e instanceof LinkError) throw e;
    throw new LinkError('상품 사진을 받아 오지 못했어요.');
  }
  const type = res.headers.get('content-type')?.split(';')[0] || '';
  if (!res.ok || !/^image\/(png|jpeg|webp)$/.test(type)) throw new LinkError('상품 사진 형식을 읽지 못했어요.');
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > 5 * 1024 * 1024) throw new LinkError('상품 사진이 너무 커요.');
  return { type, buf };
}
