import 'server-only';
import sharp from 'sharp';
import type { Item } from '@/lib/wardrobe';

/** 상품컷 저장 크기 (긴 변) */
export const CUT_SIZE = 1200;

/** 원본 사진(옷 맡기기·살까 말까) 저장 크기 (긴 변). 작업자가 분석·상품컷을 만들기에 충분한 크기 */
export const ORIGINAL_SIZE = 2048;

/**
 * 원본 사진을 저장하기 전에 줄인다: 휴대폰 사진 방향(EXIF)을 바로잡고, 긴 변 2048px 이하 WebP로.
 * 원본은 개인 사진이라 CDN에 두지 않고 볼 때마다 Storage에서 받으므로(src/app/img), 크기가 곧 전송량이다.
 * 쇼핑몰 링크로 받은 사진은 수 MB인 경우가 있다.
 */
export async function shrinkOriginal(buf: Blob | Buffer): Promise<{ buf: Buffer; type: 'image/webp' }> {
  const input = buf instanceof Blob ? Buffer.from(await buf.arrayBuffer()) : buf;
  const out = await sharp(input).rotate().resize(ORIGINAL_SIZE, ORIGINAL_SIZE, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 85 }).toBuffer();
  return { buf: out, type: 'image/webp' };
}

/**
 * 상품컷을 진열 규격(긴 변 1200px, 투명 WebP)으로 줄인다.
 * 상품이 차지하는 영역(bounds)은 투명하지 않은 픽셀 범위로 계산한다.
 */
export async function normalizeCut(buf: Buffer): Promise<{ webp: Buffer; bounds: Item['bounds'] }> {
  const resized = await sharp(buf).ensureAlpha().resize(CUT_SIZE, CUT_SIZE, { fit: 'inside', withoutEnlargement: true }).png().toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = resized.info;
  const r = (v: number) => Math.round(v * 10_000) / 10_000;
  let bounds: Item['bounds'] = null;
  try {
    const t = (await sharp(resized.data).trim({ threshold: 10 }).toBuffer({ resolveWithObject: true })).info;
    const left = -(t.trimOffsetLeft ?? 0), top = -(t.trimOffsetTop ?? 0);
    bounds = { x: r(left / W), y: r(top / H), w: r(t.width / W), h: r(t.height / H), aspect: r(W / H) };
  } catch { /* 잘라낼 여백이 없으면 진열장이 이미지 전체를 쓴다 */ }
  const webp = await sharp(resized.data).webp({ quality: 90, alphaQuality: 100 }).toBuffer();
  return { webp, bounds };
}
