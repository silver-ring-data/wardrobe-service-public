// 샘플 옷 상품컷을 글만으로 만든다 (이슈 #281). PC의 Codex 구독을 쓰므로 한도가 남을 때 몇 벌씩 돌린다.
//   npx tsx scripts/starter-cuts/index.ts --out <폴더> [--only key,key] [--limit 5] [--jobs 3]
// 이미 만든 옷은 건너뛴다. 다시 만들려면 그 파일과 「작업/<key>」 폴더를 지운다. 결과는 git에 넣지 않고, 서버에도 올리지 않는다.
import { execSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { buildImagePrompt, isOpenNecklace } from '../../src/lib/image-rules';
import { STARTER_ITEMS, type StarterItem } from './items';

const arg = (name: string) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? '' : process.argv[i + 1] ?? ''; };
if (!arg('out')) throw new Error('결과를 둘 폴더를 --out으로 지정해 주세요.');
const OUT = path.resolve(arg('out'));
const only = arg('only').split(',').filter(Boolean);
const unknown = only.filter(k => !STARTER_ITEMS.some(it => it.key === k));
if (unknown.length) throw new Error(`목록에 없는 옷입니다: ${unknown.join(', ')}`);
const TIMEOUT = 8 * 60_000;

/** 상품컷 규칙은 그대로 쓰고, 참고 사진을 전제로 한 첫 줄만 바꾼다 */
function promptOf(it: StarterItem, out: string) {
  const [, ...rules] = buildImagePrompt(it, out).split('\n');
  return [
    `$imagegen 스킬로 상품컷 한 장을 새로 만들어. 최종 이미지를 반드시 이 절대 경로에 저장해: ${out}  저장 후 파일 경로만 답해.`,
    '참고 사진은 없다. 아래 설명만으로 그린다. 규칙에 나오는 「참고 사진」 「원본」은 [대상 상품]과 [필수]의 설명으로 읽는다.',
    '누구나 한 벌쯤 가진 평범한 기본 디자인이다. 특정 브랜드를 떠올리게 하는 로고 · 글씨 · 상징 · 고유 디자인을 넣지 않는다. 실제 쇼핑몰 상품 사진처럼 실사로, 원단의 결과 봉제선이 자연스럽게 보이게 한다.',
    ...(['outer', 'dress', 'top', 'bottom'].includes(it.seg) ? ['여성복이다. 어깨 폭과 품을 여성 M 사이즈 비율로 그리고, 남성복처럼 어깨가 넓고 각지게 그리지 않는다.'] : []),
    ...(it.attrs.color === '화이트' ? ['흰색은 푸른 기나 회색 기 없는 깨끗하고 자연스러운 흰색으로 그린다.'] : []),
    ...rules,
  ].join('\n');
}

function codex(prompt: string, cwd: string): Promise<void> {
  const js = path.join(execSync('npm root -g').toString().trim(), '@openai', 'codex', 'bin', 'codex.js');
  const [bin, pre] = existsSync(js) ? [process.execPath, [js]] : ['codex', []];
  // API 키가 잡혀 있으면 구독 대신 API 요금으로 처리되므로 지운다
  const env = { ...process.env };
  delete env.OPENAI_API_KEY;
  return new Promise((resolve, reject) => {
    const child = spawn(bin, [...pre, 'exec', '--skip-git-repo-check', '--ephemeral', '-s', 'workspace-write', '-C', cwd, '-'], { cwd, env, windowsHide: true });
    let out = '';
    child.stdout.on('data', d => { out += d; });
    child.stderr.on('data', d => { out += d; });
    const timer = setTimeout(() => {
      if (process.platform === 'win32' && child.pid) spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true });
      else child.kill();
      reject(new Error('응답 시간이 초과되었습니다.'));
    }, TIMEOUT);
    child.on('error', e => { clearTimeout(timer); reject(e); });
    child.on('close', code => {
      clearTimeout(timer);
      writeFileSync(path.join(cwd, 'codex.log'), out);
      if (code === 0) resolve(); else reject(new Error(`Codex 실패 (${code}): ${out.slice(-400)}`));
    });
    child.stdin.end(prompt);
  });
}

/** 비치는 옷의 실 색. 올이 가장 촘촘한 곳의 색이다 */
const SHEER_YARN: Record<string, [number, number, number]> = { 블랙: [28, 26, 26], 베이지: [186, 140, 108] };

/**
 * 생성 모델은 비치는 옷도 불투명한 옅은 색으로 칠한다. 흰 바탕에 실이 얇게 덮인 것으로 보고 그만큼 투명하게 바꾼다.
 * 흰 바탕에 얹으면 받은 그림과 같고, 진한 허리 밴드 · 봉제선은 불투명하게 남는다
 */
async function makeSheer(file: string, color: string): Promise<Buffer> {
  const yarn = SHEER_YARN[color], PAPER = 245;
  if (!yarn) throw new Error(`비치는 옷의 실 색이 없습니다: ${color}`);
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    const cover = Math.min(1, Math.max(0.3, ...yarn.map((y, c) => (PAPER - data[i + c]) / (PAPER - y))));
    for (let c = 0; c < 3; c++) data[i + c] = Math.min(255, Math.max(0, Math.round((data[i + c] - (1 - cover) * PAPER) / cover)));
    data[i + 3] = Math.round(data[i + 3] * cover);
  }
  return sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
}

/** 투명 여백을 걷고 긴 변이 84%가 되게 정사각형 가운데에 둔다. 배경이 투명하지 않거나 잘렸으면 까닭을 돌려준다.
 * fade: 목걸이 줄의 위 끝이 뚝 잘려 보이지 않게 위쪽 18%를 서서히 투명하게 한다(작업자의 fadeTop과 같다) */
async function tidy(from: string | Buffer, to: string, fade = false): Promise<string> {
  const { data, info: { width: W, height: H } } = await sharp(from).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let x0 = W, x1 = -1, y0 = H, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (data[(y * W + x) * 4 + 3] > 20) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 < 0) return '빈 그림입니다.';
  if (x0 <= 1 || y0 <= 1 || x1 >= W - 2 || y1 >= H - 2) return '배경이 투명하지 않거나 상품이 잘렸습니다.';
  const w = x1 - x0 + 1, h = y1 - y0 + 1, side = Math.round(Math.max(w, h) / 0.84);
  const left = Math.floor((side - w) / 2), top = Math.floor((side - h) / 2);
  if (fade) {
    const end = y0 + h * 0.18;
    for (let y = y0; y < end; y++) {
      const t = (y - y0) / (end - y0), k = t * t * (3 - 2 * t);
      for (let x = 0; x < W; x++) { const i = (y * W + x) * 4 + 3; data[i] = Math.round(data[i] * k); }
    }
  }
  await sharp(data, { raw: { width: W, height: H, channels: 4 } }).extract({ left: x0, top: y0, width: w, height: h })
    .extend({ left, top, right: side - w - left, bottom: side - h - top, background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toFile(to);
  return '';
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const todo = STARTER_ITEMS.filter(it => (!only.length || only.includes(it.key)) && !existsSync(path.join(OUT, `${it.key}.png`)))
    .slice(0, Number(arg('limit')) || undefined);
  const failed: string[] = [];
  console.log(`만들 옷 ${todo.length}벌 → ${OUT}`);
  const lane = async () => {
    for (let it = todo.shift(); it; it = todo.shift()) {
      const started = Date.now(), work = path.join(OUT, '작업', it.key), raw = path.join(work, 'cut.png');
      mkdirSync(work, { recursive: true });
      try {
        // 받아 둔 그림이 있으면 다시 그리지 않고 다듬기만 한다
        const prompt = promptOf(it, raw.replace(/\\/g, '/'));
        if (!existsSync(raw)) {
          writeFileSync(path.join(work, 'prompt.txt'), prompt);
          await codex(prompt, work);
        }
        if (!existsSync(raw)) throw new Error('결과 이미지를 저장하지 않았습니다.');
        const problem = await tidy(it.attrs.sheerness === '비침' ? await makeSheer(raw, it.attrs.color ?? '') : raw, path.join(OUT, `${it.key}.png`), isOpenNecklace(it));
        if (problem) { renameSync(raw, path.join(work, 'failed.png')); throw new Error(problem); }
        console.log(`완료 ${it.name} · ${Math.round((Date.now() - started) / 1000)}초`);
      } catch (e) {
        failed.push(it.key);
        console.log(`실패 ${it.name}: ${e instanceof Error ? e.message : e}`);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(3, Math.max(1, Number(arg('jobs')) || 1)) }, lane));
  if (failed.length) { console.log(`다시 돌리면 이어서 만듭니다: ${failed.join(', ')}`); process.exitCode = 1; }
}
main();
