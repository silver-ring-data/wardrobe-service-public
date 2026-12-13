// 색만 옮기기의 테스트 (npm test). Codex의 답은 정해 두고 색 계산과 갈림길만 확인한다.
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import sharp from 'sharp';
import { labToRgb, mainColor, matchShift, rgbToLab, shiftCut, shiftOf, shiftPixel, shiftTone, type Lab, type Route } from './tone';

sharp.cache(false);
const dir = mkdtempSync(path.join(tmpdir(), 'tone-'));
after(() => rmSync(dir, { recursive: true, force: true }));

/** 투명 배경 가운데에 단색 네모를 둔 상품컷 */
async function cut(name: string, rgb: [number, number, number]) {
  const file = path.join(dir, name), [r, g, b] = rgb;
  const body = await sharp({ create: { width: 60, height: 60, channels: 4, background: { r, g, b, alpha: 1 } } }).png().toBuffer();
  await sharp({ create: { width: 100, height: 100, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: body, left: 20, top: 20 }]).png().toFile(file);
  return file;
}
const FULL = { x: 0.3, y: 0.3, w: 0.4, h: 0.4 };
const route = (p: Partial<Route>): Route => ({ way: 'tone', light: 0, red: 0, yellow: 0, vivid: 0, original_box: FULL, cut_box: FULL, why: '', ...p });
/** 정해 둔 답을 차례로 돌려주는 도구 */
const tools = (...answers: unknown[]) => { const asked: string[] = []; return { asked, t: { ask: async (_p: string, _i: string[], _s: object, name: string) => { asked.push(name); return answers.shift(); }, onGray: async (f: string) => f, log: () => {} } }; };

test('Lab으로 바꿨다가 되돌리면 같은 색이다', () => {
  for (const [r, g, b] of [[0, 0, 0], [255, 255, 255], [216, 195, 162], [20, 60, 90]]) assert.deepEqual(labToRgb(...rgbToLab(r, g, b)), [r, g, b]);
});

test('노란빛 1은 밝기 3 · 노란빛 5이고, 밝기를 따로 말하면 그 밝기를 따른다', () => {
  assert.deepEqual(shiftOf({ light: 0, red: 0, yellow: 1, vivid: 0 }), { dL: 3, da: 0, db: 5, sat: 0 });
  assert.equal(shiftOf({ light: -1, red: 0, yellow: 1, vivid: 0 }).dL, -5);
});

test('검정 옷을 어둡게 해도 주름의 밝기 차이가 남는다', () => {
  const main: Lab = [5, 0, 0], s = { dL: -11, da: 0, db: 0, sat: 0 };
  const [fold, body] = [shiftPixel([2, 0, 0], main, s)[0], shiftPixel(main, main, s)[0]];
  assert.ok(fold > 0 && body > fold && body < 5);
});

test('원본에 맞출 때 색감은 그대로, 밝기는 절반까지만 따른다', () => {
  assert.deepEqual(matchShift([77, 1, 4], [73, 2, 9]), { dL: -2, da: 1, db: 5, sat: 0 });
  assert.equal(matchShift([77, 1, 4], [57, 1, 4]).dL, -6);
});

test('색만 옮기고 크기와 투명도는 그대로 둔다', async () => {
  const file = await cut('a.png', [194, 190, 183]), out = path.join(dir, 'a-out.png'), main = (await mainColor(file))!;
  await shiftCut(file, out, { dL: 3, da: 0, db: 5, sat: 0 }, main);
  const alpha = (f: string) => sharp(f).extractChannel(3).raw().toBuffer();
  assert.ok((await alpha(file)).equals(await alpha(out)));
  const now = (await mainColor(out))!;
  assert.ok(Math.abs(now[2] - main[2] - 5) < 0.7 && Math.abs(now[0] - main[0] - 3) < 0.7);
});

test('다시 그려야 하는 요청이면 색 후보를 만들지 않는다', async () => {
  const file = await cut('b.png', [194, 190, 183]), { asked, t } = tools(route({ way: 'redraw' }));
  assert.equal(await shiftTone(file, '', '소매를 길게', dir, t), '');
  assert.deepEqual(asked, ['route']);
});

test('색 요청이면 고른 후보를 돌려주고, 맞는 후보가 없으면 다시 그리기로 넘긴다', async () => {
  const file = await cut('c.png', [194, 190, 183]);
  assert.equal(path.basename(await shiftTone(file, '', '노란빛', dir, tools(route({ yellow: 1 }), { pick: 2, why: '' }).t)), 'tone-2.png');
  assert.equal(await shiftTone(file, '', '노란빛', dir, tools(route({ yellow: 1 }), { pick: 0, why: '' }).t), '');
});

test('원본에 맞추는 요청은 두 사진의 색을 재고, 원본이 없으면 다시 그리기로 넘긴다', async () => {
  const file = await cut('d.png', [194, 190, 183]), original = await cut('d-o.png', [200, 190, 165]);
  const out = await shiftTone(file, original, '원본에 맞춰줘', dir, tools(route({ way: 'match' }), { pick: 1, why: '' }).t);
  assert.ok(Math.abs((await mainColor(out))![2] - (await mainColor(original))![2]) < 1);
  assert.equal(await shiftTone(file, '', '원본에 맞춰줘', dir, tools(route({ way: 'match' })).t), '');
});

test('판단을 받지 못하면 다시 그리기로 넘긴다', async () => {
  const file = await cut('e.png', [194, 190, 183]);
  assert.equal(await shiftTone(file, '', '노란빛', dir, { ...tools().t, ask: async () => { throw new Error('응답 없음'); } }), '');
});
