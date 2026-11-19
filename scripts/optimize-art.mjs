// 매장 그림(public/interiors/)을 배포용 크기로 줄인다.
// 그림은 Vercel에서 파일 그대로 전송되고, CSS 배경 그림은 Next가 줄여 주지 않으므로 넣기 전에 직접 압축한다.
//
//   npm run art:optimize -- public/interiors/salon-wall-tile-v1.webp [더 많은 파일]
//   npm run art:optimize -- --lossless public/interiors/concierge-bag-sketch.webp   (선화·마스크)
//   npm run art:optimize -- --check                                                 (전체 용량 점검만)
//
// 기본은 손실 WebP 품질 85(투명 영역은 손실 없이)로 바꾼다. 더 작아질 때만 덮어쓴다.
// 기준을 넘는 파일은 끝에 경고한다: 한 장 300KB, 반복 타일(-tile) 100KB.
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const DIR = 'public/interiors';
const LIMIT = 300 * 1024, TILE_LIMIT = 100 * 1024;
const args = process.argv.slice(2);
const lossless = args.includes('--lossless');
const checkOnly = args.includes('--check');
const files = args.filter(a => !a.startsWith('--'));

sharp.cache(false);
const kb = n => (n / 1024).toFixed(1) + 'KB';
const limitOf = f => (/-tile/.test(path.basename(f)) ? TILE_LIMIT : LIMIT);

if (!checkOnly) {
  if (!files.length) { console.error('줄일 파일을 적어 주세요. 예: npm run art:optimize -- public/interiors/파일.webp'); process.exit(1); }
  for (const f of files) {
    const before = statSync(f).size;
    const opts = lossless ? { lossless: true, effort: 6 } : { quality: 85, alphaQuality: 100, effort: 6 };
    // 원본을 메모리로 읽어 처리한다(개발 서버가 파일을 열고 있어도 덮어쓸 수 있게)
    const out = await sharp(readFileSync(f)).webp(opts).toBuffer();
    if (out.length < before) { writeFileSync(f.replace(/\.(png|jpe?g)$/i, '.webp'), out); console.log(`${f}  ${kb(before)} → ${kb(out.length)}`); }
    else console.log(`${f}  ${kb(before)} (이미 더 작아 그대로 둠)`);
  }
}

// 점검: 기준을 넘는 그림
const over = readdirSync(DIR).filter(n => /\.(webp|png|jpe?g)$/i.test(n))
  .map(n => ({ f: path.join(DIR, n), size: statSync(path.join(DIR, n)).size }))
  .filter(x => x.size > limitOf(x.f));
if (over.length) {
  console.log('\n기준을 넘는 그림 (한 장 300KB, 타일 100KB):');
  for (const x of over) console.log(`  ${x.f}  ${kb(x.size)}`);
} else console.log('\n모든 그림이 기준 안에 있습니다.');
