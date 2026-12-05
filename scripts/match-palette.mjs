// 캐릭터 그림의 색을 기준 팔레트에 맞춘다.
// 같은 캐릭터라도 그림을 따로 생성하면 털 밝기 · 옷 그늘 · 조끼 갈색이 조금씩 달라져, 자세를 바꿔 끼울 때 색이 깜빡여 보인다.
// 기준 그림(기본 자세)에서 부위별 대표 색을 뽑아 팔레트(design/palette/<이름>.json)로 두고, 다른 그림은 부위별로 그 색에 맞춘다.
//
//   npm run art:palette -- --measure rabbit public/interiors/consult-stylist-rabbit-0-v4.webp   (팔레트 만들기)
//   npm run art:palette -- rabbit public/interiors/파일-v1.webp [더 많은 파일]                   (맞추기: 같은 자리에 덮어쓴다)
//
// 부위는 색조 · 채도 · 밝기로 나눈다(경계는 부드럽게 섞는다). 투명도는 바꾸지 않는다. 저장은 손실 WebP 품질 85.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

sharp.cache(false);
const args = process.argv.slice(2);
const measure = args[0] === '--measure';
const [name, ...files] = measure ? args.slice(1) : args;
if (!name || !files.length) { console.error('예: npm run art:palette -- rabbit public/interiors/파일.webp'); process.exit(1); }
const paletteFile = path.join('design', 'palette', `${name}.json`);

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const near = (x, c, w) => clamp(1 - Math.abs(x - c) / w, 0, 1);
const up = (x, a, w) => clamp((x - a) / w, 0, 1);
const down = (x, a, w) => clamp((a - x) / w, 0, 1);

/** 부위: 이름 → 픽셀(색조 h ∈ [-0.5, 0.5), 채도 s, 밝기 v)의 가중치 */
const BANDS = {
  fur: (h, s, v) => up(v, 0.62, 0.1) * down(s, 0.25, 0.1),
  shade: (h, s, v) => near(h, 0.06, 0.08) * up(v, 0.55, 0.1) * down(v, 0.92, 0.08) * up(s, 0.08, 0.04) * down(s, 0.45, 0.08),
  brown: (h, s, v) => near(h, 0.075, 0.04) * up(s, 0.3, 0.1) * down(v, 0.75, 0.1),
  red: (h, s, v) => near(h, 0, 0.06) * up(s, 0.32, 0.1) * down(v, 0.8, 0.1),
  pink: (h, s, v) => near(h, -0.02, 0.05) * up(s, 0.12, 0.05) * down(s, 0.42, 0.08) * up(v, 0.72, 0.08),
  gold: (h, s, v) => near(h, 0.12, 0.035) * up(s, 0.45, 0.1) * up(v, 0.55, 0.1),
};

function hsv(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d > 1e-6) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h /= 6; if (h >= 0.5) h -= 1; if (h < -0.5) h += 1;
  return [h, mx > 0 ? d / mx : 0, mx];
}

async function load(f) {
  const { data, info } = await sharp(readFileSync(f)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, info };
}

/** 부위별 가중 평균 색 */
function means({ data }) {
  const sum = Object.fromEntries(Object.keys(BANDS).map(k => [k, [0, 0, 0, 0]]));
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 230) continue;
    const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255, [h, s, v] = hsv(r, g, b);
    for (const [k, f] of Object.entries(BANDS)) { const w = f(h, s, v); if (w > 0) { const a = sum[k]; a[0] += w * data[i]; a[1] += w * data[i + 1]; a[2] += w * data[i + 2]; a[3] += w; } }
  }
  return Object.fromEntries(Object.entries(sum).filter(([, a]) => a[3] > 50).map(([k, a]) => [k, [a[0] / a[3], a[1] / a[3], a[2] / a[3]]]));
}

if (measure) {
  const ref = means(await load(files[0]));
  mkdirSync(path.dirname(paletteFile), { recursive: true });
  const out = { from: path.basename(files[0]), bands: Object.fromEntries(Object.entries(ref).map(([k, c]) => [k, c.map(x => Math.round(x))])) };
  writeFileSync(paletteFile, JSON.stringify(out, null, 2) + '\n');
  console.log(`${paletteFile}`, out.bands);
  process.exit(0);
}

const palette = JSON.parse(readFileSync(paletteFile, 'utf8')).bands;
for (const f of files) {
  const img = await load(f);
  // 부위가 겹치는 곳이 있어 두 번 맞춘다
  for (let round = 0; round < 2; round++) {
    const cur = means(img);
    const gain = Object.fromEntries(Object.entries(cur).filter(([k]) => palette[k]).map(([k, c]) => [k, palette[k].map((t, j) => t / Math.max(c[j], 1))]));
    const { data } = img;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 0) continue;
      const [h, s, v] = hsv(data[i] / 255, data[i + 1] / 255, data[i + 2] / 255);
      const m = [1, 1, 1];
      for (const [k, g] of Object.entries(gain)) { const w = BANDS[k](h, s, v); if (w > 0) for (let j = 0; j < 3; j++) m[j] *= 1 + w * (g[j] - 1); }
      for (let j = 0; j < 3; j++) data[i + j] = clamp(Math.round(data[i + j] * m[j]), 0, 255);
    }
  }
  const out = await sharp(img.data, { raw: img.info }).webp({ quality: 85, alphaQuality: 100, effort: 6 }).toBuffer();
  writeFileSync(f, out);
  const after = means(img);
  console.log(path.basename(f), Object.fromEntries(Object.entries(after).map(([k, c]) => [k, c.map(x => Math.round(x)).join(',') + (palette[k] ? ` (기준 ${palette[k].join(',')})` : '')])));
}
