// 색만 바꾸는 손질: 다시 그리지 않고 상품컷의 색을 CIE Lab에서 옮긴다 (모양은 그대로, 이미지 사용량 없음).
// 할 일의 나눔: Codex는 색만 바꾸면 되는 요청인지와 방향을 정하고 후보를 고른다. 세기와 원본 색 재기는 코드가 맡는다.
import path from 'node:path';
import sharp from 'sharp';

export type Lab = [number, number, number];
/** 옮길 양. dL 밝기, da 붉은빛(+) · 초록빛(-), db 노란빛(+) · 푸른빛(-), sat 색 진하기 비율(0이면 그대로) */
export type Shift = { dL: number; da: number; db: number; sat: number };
/** 사진 안의 자리 (가로 · 세로에 대한 0~1 비율) */
export type Box = { x: number; y: number; w: number; h: number };
/** 요청의 방향과 크기 (-2~2, 1이 보통). Codex가 정한다 */
export type Mood = { light: number; red: number; yellow: number; vivid: number };

const toLinear = (v: number) => { const s = v / 255; return s > 0.04045 ? ((s + 0.055) / 1.055) ** 2.4 : s / 12.92; };
const toByte = (v: number) => { const c = Math.max(0, Math.min(1, v)); return Math.round(255 * (c > 0.0031308 ? 1.055 * c ** (1 / 2.4) - 0.055 : 12.92 * c)); };
const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
const fInv = (t: number) => (t ** 3 > 0.008856 ? t ** 3 : (t - 16 / 116) / 7.787);

export function rgbToLab(R: number, G: number, B: number): Lab {
  const r = toLinear(R), g = toLinear(G), b = toLinear(B);
  const x = f((r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047), y = f(r * 0.2126 + g * 0.7152 + b * 0.0722), z = f((r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

export function labToRgb(L: number, a: number, b: number): [number, number, number] {
  const fy = (L + 16) / 116, x = fInv(fy + a / 500) * 0.95047, y = fInv(fy), z = fInv(fy - b / 200) * 1.08883;
  return [toByte(3.2406 * x - 1.5372 * y - 0.4986 * z), toByte(-0.9689 * x + 1.8758 * y + 0.0415 * z), toByte(0.0557 * x - 0.204 * y + 1.057 * z)];
}

/** 방향 1의 세기. 노란빛 1은 주인이 하이넥 상품컷에서 고른 값(밝기 3 · 노란빛 5)이다. 노란빛만 올리면 탁해 보여 밝기를 함께 올린다 */
export function shiftOf(m: Mood): Shift {
  const c = (v: number) => Math.max(-2, Math.min(2, v));
  const light = c(m.light), yellow = c(m.yellow);
  return { dL: light * 5 + (light === 0 && yellow > 0 ? yellow * 3 : 0), da: c(m.red) * 4, db: yellow * 5, sat: c(m.vivid) * 0.3 };
}

/**
 * 원본의 색(want)에 맞추는 양. 색감은 그대로 따르고 밝기는 절반까지만 따른다.
 * 원본의 밝기에는 촬영 조명과 그늘이 섞여 있어 그대로 맞추면 상품컷이 지나치게 어두워진다
 */
export const matchShift = (now: Lab, want: Lab): Shift => ({ dL: Math.max(-6, Math.min(6, (want[0] - now[0]) / 2)), da: want[1] - now[1], db: want[2] - now[2], sat: 0 });

/** 후보의 세기. 가장 약한 1번이 기준이다 (이보다 약하면 나란히 놓아도 달라진 것이 잘 보이지 않는다) */
export const STRENGTHS = [1, 1.5, 2.2];
export const scale = (s: Shift, k: number): Shift => ({ dL: s.dL * k, da: s.da * k, db: s.db * k, sat: s.sat * k });
export const isNothing = (s: Shift) => Math.hypot(s.dL, s.da, s.db) < 1 && Math.abs(s.sat) < 0.05;

const median = (v: number[]) => v.sort((p, q) => p - q)[v.length >> 1];
/** 투명하지 않은 부분의 대표 색(중앙값). box를 주면 그 자리만 잰다. 잴 곳이 거의 없으면 null */
export async function mainColor(file: string, box: Box = { x: 0, y: 0, w: 1, h: 1 }): Promise<Lab | null> {
  const { data, info } = await sharp(file).rotate().toColourspace('srgb').ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const at = (v: number, size: number) => Math.max(0, Math.min(size, Math.round(v * size)));
  const [x0, x1, y0, y1] = [at(box.x, info.width), at(box.x + box.w, info.width), at(box.y, info.height), at(box.y + box.h, info.height)];
  const c: number[][] = [[], [], []];
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = (y * info.width + x) * 4;
    if (data[i + 3] > 250) for (let k = 0; k < 3; k++) c[k].push(data[i + k]);
  }
  return c[0].length < 50 ? null : rgbToLab(median(c[0]), median(c[1]), median(c[2]));
}

/** 한 픽셀을 옮긴다. 그늘과 하이라이트는 덜 옮기고 어둡게 하는 양은 대표 밝기의 35%까지로 묶어, 주름의 깊이와 결을 남긴다 */
export function shiftPixel([L, a, b]: Lab, main: Lab, s: Shift): Lab {
  const shade = Math.min(1, L / Math.max(1, main[0])), room = Math.min(1, (100 - L) / Math.max(1, 100 - main[0]));
  const dL = s.dL > 0 ? s.dL * room : Math.max(s.dL, -0.35 * main[0]);
  return [L + dL * shade, a * (1 + s.sat) + s.da * shade, b * (1 + s.sat) + s.db * shade];
}

/** 상품컷의 색을 옮겨 PNG로 저장한다. 투명도와 크기는 바꾸지 않는다 */
export async function shiftCut(file: string, out: string, s: Shift, main: Lab) {
  const { data, info } = await sharp(file).toColourspace('srgb').ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    const c = labToRgb(...shiftPixel(rgbToLab(data[i], data[i + 1], data[i + 2]), main, s));
    data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2];
  }
  await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toFile(out);
}

/** 지금 상품컷과 후보를 한 줄로 늘어놓은 비교 사진. 맨 왼쪽이 지금 것이고, 순서대로 1번부터다 */
export async function strip(files: string[], out: string) {
  const W = 420, H = 480;
  const cells = await Promise.all(files.map(async (file, i) => [
    { input: await sharp(file).trim().resize(W - 20, H - 60, { fit: 'contain', background: '#ffffff00' }).flatten({ background: '#ffffff' }).png().toBuffer(), left: i * W + 10, top: 50 },
    { input: Buffer.from(`<svg width="${W}" height="50"><text x="${W / 2}" y="36" font-size="28" font-family="sans-serif" text-anchor="middle" fill="#222">${i || 'NOW'}</text></svg>`), left: i * W, top: 0 },
  ]));
  await sharp({ create: { width: W * files.length, height: H, channels: 3, background: '#ffffff' } }).composite(cells.flat()).png().toFile(out);
}

// ── Codex에 묻는 말 ───────────────────────────────────
export type Route = Mood & { way: 'tone' | 'match' | 'redraw'; original_box: Box; cut_box: Box; why: string };
const num = { type: 'number' };
const BOX = { type: 'object', additionalProperties: false, required: ['x', 'y', 'w', 'h'], properties: { x: num, y: num, w: num, h: num } };
export const ROUTE_SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['way', 'light', 'red', 'yellow', 'vivid', 'original_box', 'cut_box', 'why'],
  properties: { way: { type: 'string', enum: ['tone', 'match', 'redraw'] }, light: num, red: num, yellow: num, vivid: num, original_box: BOX, cut_box: BOX, why: { type: 'string' } },
};

/** hasOriginal: 첫 사진이 원본이다. 없으면 상품컷 한 장만 첨부한다 */
export const routePrompt = (fix: string, hasOriginal: boolean) => [
  hasOriginal ? '첫 사진은 옷의 원본 사진, 둘째 사진은 그것으로 만든 상품컷이다.' : '첨부 사진은 옷의 상품컷이다. 원본 사진은 없다.',
  `주인이 상품컷을 보고 고칠 점을 적었다: 「${fix}」`,
  '이 요청을 어떻게 처리할지 정한다.',
  '- tone: 상품 전체의 색감 · 밝기 · 진하기를 조금 옮기면 끝나는 요청. 코드가 상품의 모든 픽셀을 같은 방향으로 옮기며 모양은 바뀌지 않는다.',
  ...(hasOriginal ? ['- match: 방향을 말하지 않고 원본 · 실물 사진과 같은 색으로 맞춰 달라는 요청. 코드가 두 사진의 색을 재서 맞춘다.'] : []),
  '- redraw: 그 밖의 모든 요청. 이미지를 다시 만든다. 아래 중 하나라도 해당하면 redraw다.',
  '  - 모양 · 길이 · 핏 · 주름 · 소재 · 무늬 · 디테일 · 구도 · 테두리를 고치거나, 이름 · 분류 같은 정보를 고치는 말이 섞여 있다',
  '  - 옷의 일부만 바꾸거나, 전혀 다른 색(검정 → 흰색 등)이 되어야 한다',
  '  - 상품에 색이 뚜렷이 다른 부분(무늬 · 배색 · 금속 장식 · 큰 로고)이 있어 전체를 옮기면 그 부분의 색까지 달라진다. 같은 색 단추 · 작은 라벨은 괜찮다',
  '  - 무엇을 원하는지 분명하지 않다',
  'tone이면 방향을 -2~2로 적는다. 1이 보통이고 「살짝」 「조금」은 0.6, 「많이」 「훨씬」은 2다. 요청에 없는 방향은 0으로 둔다.',
  '- light: 밝게 + · 어둡게 -  / red: 붉은빛(핑크) + · 초록빛 -  / yellow: 노란빛(따뜻하게) + · 푸른빛(차갑게) -  / vivid: 색을 진하고 선명하게 + · 물 빠진 듯 -',
  'match면 original_box와 cut_box에 같은 부위의 자리를 적는다. 빛을 고르게 받아 밝고, 주름 · 그늘 · 반사 · 장식이 없고, 배경과 피부가 들어가지 않는 평평한 천이며, 가로 · 세로에 대한 0~1 비율이다(x · y는 왼쪽 위). 쓰지 않는 값은 모두 0이다.',
  'why는 한국어 한 문장이다. 파일을 만들거나 명령을 실행하지 말고 사진만 보고 답한다.',
].join('\n');

export const PICK_SCHEMA = { type: 'object', additionalProperties: false, required: ['pick', 'why'], properties: { pick: { type: 'integer' }, why: { type: 'string' } } };
export const pickPrompt = (fix: string, hasOriginal: boolean, count: number) => [
  `${hasOriginal ? '첫 사진은 옷의 원본, 둘째 사진은' : '첨부 사진은'} 지금 상품컷(맨 왼쪽 NOW)과 색만 옮긴 후보(1${count > 1 ? `~${count}` : ''}번)다.`,
  `주인의 요청: 「${fix}」`,
  count > 1 ? '1번이 가장 약하고 번호가 클수록 세다. NOW와 나란히 볼 때 요청이 눈에 보이는 후보 가운데 가장 약한 것을 고른다. 「많이」처럼 크게 바꾸라는 말이 있을 때만 더 센 것을 고른다.' : '요청에 맞으면 1을 고른다.',
  '옷감으로 보기에 부자연스럽거나(형광 · 얼룩 · 하얗게 날아간 곳) 요청과 다른 방향이면 고르지 않는다. 맞는 것이 없으면 pick은 0이다.',
  'why는 한국어 한 문장이다. 파일을 만들거나 명령을 실행하지 않는다.',
].join('\n');

/** 작업자가 건네는 도구. ask: 정해진 JSON 형식으로 Codex의 답을 받는다, onGray: 투명 배경을 회색 바탕에 얹은 사진 */
export type Tools = { ask: (prompt: string, images: string[], schema: object, name: string) => Promise<unknown>; onGray: (file: string) => Promise<string>; log: (line: string) => void };

/**
 * 고칠 점이 색감·밝기뿐이면 다시 그리지 않고 지금 상품컷(current)의 색만 옮겨 새 파일을 돌려준다 (docs/workflow.md의 「색만 바꾸기」).
 * 그 밖의 요청이거나 맞는 후보가 없거나 도중에 실패하면 빈 값을 돌려주고, 부른 쪽이 이미지를 다시 만든다.
 * original: 색을 견줄 원본 사진 (없으면 빈 값)
 */
export async function shiftTone(current: string, original: string, fix: string, work: string, { ask, onGray, log }: Tools): Promise<string> {
  try {
    if (!(await sharp(current).metadata()).hasAlpha) return '';
    const refs = original ? [original] : [];
    const route = await ask(routePrompt(fix, !!original), [...refs, await onGray(current)], ROUTE_SCHEMA, 'route') as Route;
    log(`  고칠 점 판단: ${route.way} (${route.why})`);
    if (route.way === 'redraw' || (route.way === 'match' && !original)) return '';
    const main = await mainColor(current);
    if (!main) return '';
    let shifts: Shift[];
    if (route.way === 'match') {
      const [want, now] = [await mainColor(original, route.original_box), await mainColor(current, route.cut_box)];
      if (!want || !now) return '';
      // 차이가 크면 자리를 잘못 짚었거나 다른 색으로 그려진 것이므로 다시 만든다
      if (Math.hypot(want[0] - now[0], want[1] - now[1], want[2] - now[2]) > 25) return '';
      shifts = [matchShift(now, want)];
    } else shifts = STRENGTHS.map(k => scale(shiftOf(route), k));
    if (isNothing(shifts[0])) return '';
    const files = shifts.map((_, i) => path.join(work, `tone-${i + 1}.png`));
    for (const [i, s] of shifts.entries()) await shiftCut(current, files[i], s, main);
    const sheet = path.join(work, 'tone-strip.png');
    await strip([current, ...files], sheet);
    const { pick, why } = await ask(pickPrompt(fix, !!original, files.length), [...refs, sheet], PICK_SCHEMA, 'pick') as { pick: number; why: string };
    const s = shifts[pick - 1];
    log(s ? `  색만 옮김: 후보 ${pick}번 (밝기 ${s.dL.toFixed(1)} · 붉은빛 ${s.da.toFixed(1)} · 노란빛 ${s.db.toFixed(1)} · 진하기 ${s.sat.toFixed(2)}) ${why}` : `  맞는 색 후보가 없어 다시 만듭니다: ${why}`);
    return s ? files[pick - 1] : '';
  } catch (e) {
    log(`  색만 옮기지 못해 다시 만듭니다: ${e instanceof Error ? e.message : e}`);
    return '';
  }
}
