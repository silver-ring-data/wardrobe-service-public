// 만든 샘플 옷 상품컷을 진열 규격으로 줄이고, 앱이 읽는 목록(src/data/sample-clothes.json)을 쓴다 (이슈 #281).
//   npx tsx --conditions=react-server scripts/starter-cuts/prepare.ts --from <만든 폴더>
// 사진은 public/local-assets/samples/(git 제외)에 둔다. 운영에서는 같은 파일이 Storage의 products/samples/에 있다.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { cleanAttrs } from '../../src/lib/clean-attrs';
import { normalizeCut } from '../../src/lib/cut';
import { STARTER_ITEMS } from './items';

async function main() {
  const i = process.argv.indexOf('--from');
  if (i < 0 || !process.argv[i + 1]) throw new Error('만든 상품컷 폴더를 --from으로 지정해 주세요.');
  const from = path.resolve(process.argv[i + 1]), to = path.resolve('public/local-assets/samples');
  mkdirSync(to, { recursive: true });
  const rows = [];
  let bytes = 0;
  for (const { key, seg, subtype, name, attrs } of STARTER_ITEMS) {
    const { webp, bounds } = await normalizeCut(readFileSync(path.join(from, `${key}.png`)));
    const clean = cleanAttrs(attrs, { seg, name, attrs: { subtype } });
    if (clean.dropped.length) throw new Error(`${key}: 선택지에 없는 값입니다 (${clean.dropped.join(', ')})`);
    writeFileSync(path.join(to, `${key}.webp`), webp);
    bytes += webp.length;
    rows.push({ key, seg, name, attrs: { ...clean.attrs, subtype }, bounds });
  }
  writeFileSync('src/data/sample-clothes.json', `[\n${rows.map(r => '  ' + JSON.stringify(r)).join(',\n')}\n]\n`);
  console.log(`${rows.length}벌 · ${Math.round(bytes / 1024)}KB`);
}
void main();
