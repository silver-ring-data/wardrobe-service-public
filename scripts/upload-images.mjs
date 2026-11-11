// 상품컷을 WebP(긴 변 900px)로 바꿔 Supabase Storage에 올린다.
// 사용: node --env-file=.env.local scripts/upload-images.mjs <screens/assets 폴더>
//   --dry  변환만 해보고 올리지 않음
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { createClient } from '@supabase/supabase-js';

const [dir, ...flags] = process.argv.slice(2);
const dry = flags.includes('--dry');
if (!dir) { console.error('사용: node --env-file=.env.local scripts/upload-images.mjs <assets 폴더> [--dry]'); process.exit(1); }
const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key, SUPABASE_BUCKET: bucket = 'wardrobe' } = process.env;
if (!dry && (!url || !key)) { console.error('.env.local 에 SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY 를 넣어주세요.'); process.exit(1); }

const items = JSON.parse(readFileSync(new URL('../src/data/seed-items.json', import.meta.url)));
const webp = p => p.replace(/\.(png|jpe?g|webp)$/i, '.webp');
const db = dry ? null : createClient(url, key, { auth: { persistSession: false } });

let done = 0, missing = [], before = 0, after = 0;
for (const it of items.filter(x => x.image)) {
  const src = join(dir, it.image);
  if (!existsSync(src)) { missing.push(it.image); continue; }
  const raw = readFileSync(src);
  const out = await sharp(raw).resize({ width: 900, height: 900, fit: 'inside', withoutEnlargement: true }).webp({ quality: 86, alphaQuality: 90 }).toBuffer();
  before += raw.length; after += out.length;
  if (!dry) {
    const { error } = await db.storage.from(bucket).upload(webp(it.image), out, { contentType: 'image/webp', upsert: true });
    if (error) { console.error('실패', it.image, error.message); continue; }
  }
  done++;
  if (done % 20 === 0) console.log(`${done}개 처리…`);
}
console.log(`${dry ? '변환' : '업로드'} ${done}개 · ${(before / 1e6).toFixed(1)}MB → ${(after / 1e6).toFixed(1)}MB`);
if (missing.length) console.log(`파일 없음 ${missing.length}개:\n  ` + missing.join('\n  '));
