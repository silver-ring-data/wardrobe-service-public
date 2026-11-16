// 주요 화면을 스크린샷으로 남긴다 (.screens/shots/<테마>-<상태>.png).
// 사용: npm run screens:shoot -- [테마(natural|gallery|noir|all)] [상태 이름 일부 ...]
//   예: npm run screens:shoot -- noir concierge
import { mkdirSync } from 'node:fs';
import { OUT, THEMES, open, walk } from './lib.mjs';

const [themeArg = 'natural', ...only] = process.argv.slice(2);
const themes = themeArg === 'all' ? THEMES : [themeArg];
mkdirSync(`${OUT}/shots`, { recursive: true });

for (const theme of themes) {
  const { browser, page, errors } = await open({ theme });
  const skipped = await walk(page, name => page.screenshot({ path: `${OUT}/shots/${theme}-${name}.png` }), only.length ? only : null);
  await browser.close();
  console.log(`${theme}: 저장 위치 ${OUT}/shots`);
  if (skipped.length) console.log('건너뜀:\n  ' + skipped.join('\n  '));
  if (errors.length) console.log('화면 오류:\n  ' + errors.join('\n  '));
}
