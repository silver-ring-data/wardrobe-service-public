// 샘플 옷 사진을 Storage의 공용 자리(products/samples/)에 올린다 (이슈 #281). prepare.ts를 돌린 뒤 쓴다.
//   npx tsx --env-file=<.env.local 경로> scripts/starter-cuts/upload.ts
// 이미 있는 파일은 덮어쓰지 않는다. 사진을 바꾸려면 key를 새로 정한다 (브라우저가 같은 주소를 30일 기억한다).
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';
import { SAMPLES, samplePath } from '../../src/lib/samples';

async function main() {
  const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
  if (!url || !key) throw new Error('SUPABASE_URL과 SUPABASE_SERVICE_ROLE_KEY가 필요합니다.');
  const bucket = createClient(url, key, { auth: { persistSession: false } }).storage.from(process.env.SUPABASE_BUCKET || 'wardrobe');
  const { data: before, error } = await bucket.list('products/samples', { limit: 1000 });
  if (error) throw error;
  const have = new Set(before.map(f => f.name));
  let sent = 0;
  for (const s of SAMPLES) {
    if (have.has(`${s.key}.webp`)) continue;
    const r = await bucket.upload(samplePath(s.key), readFileSync(`public/local-assets/samples/${s.key}.webp`), { contentType: 'image/webp', upsert: false });
    if (r.error) throw new Error(`${s.key}: ${r.error.message}`);
    sent++;
  }
  const { data: after } = await bucket.list('products/samples', { limit: 1000 });
  const missing = SAMPLES.filter(s => !after?.some(f => f.name === `${s.key}.webp`)).map(s => s.key);
  console.log(`올림 ${sent} · 이미 있음 ${have.size} · 지금 ${after?.length ?? 0}${missing.length ? ` · 빠짐 ${missing.join(', ')}` : ''}`);
}
void main();
