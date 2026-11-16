// CSS를 고치기 전후로 모든 요소의 계산된 스타일을 비교한다. 「모양을 바꾸지 않는 정리」가 정말 안 바꿨는지 확인하는 용도.
// 사용:
//   npm run screens:styles -- snapshot      지금 화면들의 HTML을 저장한다 (.screens/html, 고치기 전에 한 번)
//   npm run screens:styles -- measure before  저장한 HTML로 계산된 스타일을 잰다 (.screens/before.json)
//   (CSS를 고친다)
//   npm run screens:styles -- measure after
//   npm run screens:styles -- compare before after
// 같은 HTML을 스크립트 없이 다시 띄워 재므로, 시간에 따라 바뀌는 화면(컨시어지 예시)도 전후가 같은 상태다.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { BASE, OUT, open, walk } from './lib.mjs';

const [cmd, a, b] = process.argv.slice(2);
const NOIR = { paper: '#25211e', surface: '#312b25', wall: '#3e352d', ink: '#e9e3d8', muted: '#b3a695', line: '#51463b', wood: '#80705d', 'wood-light': '#a18b71', metal: '#b4a186', soft: '#443a30', white: '#2d2722', accent: '#a18b71' };

if (cmd === 'snapshot') {
  mkdirSync(`${OUT}/html`, { recursive: true });
  const { browser, page } = await open();
  const skipped = await walk(page, async name => writeFileSync(`${OUT}/html/${name}.html`, await page.evaluate(() => '<!doctype html>' + document.documentElement.outerHTML)));
  await browser.close();
  console.log('저장:', readdirSync(`${OUT}/html`).length, '개');
  if (skipped.length) console.log('건너뜀:\n  ' + skipped.join('\n  '));
} else if (cmd === 'measure') {
  // 개발 서버가 고친 CSS를 다시 만들도록 한 번 불러 둔다
  for (const path of ['/', '/wardrobe', '/ai', '/lookbook']) await fetch(BASE + path).catch(() => {});
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, javaScriptEnabled: false })).newPage();
  const vals = [], idx = new Map(), result = {};
  const id = v => { let i = idx.get(v); if (i === undefined) { i = vals.length; vals.push(v); idx.set(v, i); } return i; };
  for (const f of readdirSync(`${OUT}/html`).filter(f => f.endsWith('.html'))) {
    const html = readFileSync(`${OUT}/html/${f}`, 'utf8').replace('</head>', '<style>*,*::before,*::after{animation-play-state:paused!important;animation-delay:0s!important;transition:none!important}</style></head>');
    await page.route(BASE + '/__snap', r => r.fulfill({ status: 200, contentType: 'text/html', body: html }));
    await page.goto(BASE + '/__snap', { waitUntil: 'networkidle' });
    await page.unroute(BASE + '/__snap');
    const modes = f.startsWith('concierge') ? [['natural', 'brief'], ['natural', 'full'], ['noir', 'brief']] : [['natural', 'brief'], ['noir', 'brief']];
    for (const [theme, desk] of modes) {
      const o = await page.evaluate(([theme, desk, NOIR]) => {
        const r = document.documentElement; r.dataset.theme = theme; r.dataset.desk = desk;
        for (const k of Object.keys(NOIR)) r.style.removeProperty('--' + k);
        if (theme === 'noir') for (const [k, v] of Object.entries(NOIR)) r.style.setProperty('--' + k, v);
        const cs0 = getComputedStyle(document.body), props = [];
        for (let i = 0; i < cs0.length; i++) if (!/^(-webkit-|block-size|inline-size|inset-|margin-(block|inline)|padding-(block|inline)|border-(block|inline|start|end)|perspective-origin|transform-origin|min-(block|inline)|max-(block|inline))/.test(cs0[i])) props.push(cs0[i]);
        const path = el => { const p = []; for (let e = el; e && e !== document.documentElement; e = e.parentElement) { const i = e.parentElement ? [...e.parentElement.children].indexOf(e) : 0; p.unshift(e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).join('.') : '') + ':' + i); } return p.join('>'); };
        const o = {};
        for (const el of document.querySelectorAll('body, body *:not(script):not(style):not(link):not(nextjs-portal):not(template)')) for (const pseudo of [null, '::before', '::after']) {
          const cs = getComputedStyle(el, pseudo);
          if (pseudo && (cs.content === 'none' || cs.content === 'normal')) continue;
          const box = el.getBoundingClientRect();
          o[path(el) + (pseudo || '')] = props.map(p => p + ':' + cs.getPropertyValue(p)).concat(pseudo ? [] : ['rect:' + [box.x, box.y, box.width, box.height].map(n => Math.round(n)).join(',')]);
        }
        return o;
      }, [theme, desk, NOIR]);
      result[`${f}|${theme}|${desk}`] = Object.fromEntries(Object.entries(o).map(([k, list]) => [k, list.map(id)]));
    }
  }
  await browser.close();
  writeFileSync(`${OUT}/${a || 'before'}.json`, JSON.stringify({ vals, result }));
  console.log('상태', Object.keys(result).length, '· 요소', Object.values(result).reduce((n, o) => n + Object.keys(o).length, 0));
} else if (cmd === 'compare') {
  const [A, B] = [a, b].map(n => JSON.parse(readFileSync(`${OUT}/${n}.json`, 'utf8')));
  // 글자 렌더링 때문에 생기는 1px 안팎의 차이는 같은 값으로 본다
  const same = (x, y) => { if (x === y) return true; const nx = x.match(/-?[\d.]+/g) || [], ny = y.match(/-?[\d.]+/g) || []; if (nx.length !== ny.length || x.replace(/-?[\d.]+/g, '#') !== y.replace(/-?[\d.]+/g, '#')) return false; return nx.every((v, i) => Math.abs(+v - +ny[i]) < 1.5); };
  const split = s => { const k = s.indexOf(':'); return [s.slice(0, k), s.slice(k + 1)]; };
  let n = 0; const kinds = new Map();
  for (const state of Object.keys(A.result)) {
    const x = A.result[state], y = B.result[state] || {};
    for (const el of new Set([...Object.keys(x), ...Object.keys(y)])) {
      if (!x[el] || !y[el]) { if (n++ < 40) console.log(state, el.slice(-110), x[el] ? '없어짐' : '새로 생김'); continue; }
      const after = new Map(y[el].map(i => split(B.vals[i])));
      for (const i of x[el]) {
        const [p, v] = split(A.vals[i]), w = after.get(p) ?? '(없음)';
        if (same(v, w)) continue;
        const key = el.split('>').pop().replace(/:\d+/, '') + ' ' + p; kinds.set(key, (kinds.get(key) || 0) + 1);
        if (n++ < 40) console.log(state, el.slice(-100), p, JSON.stringify(v.slice(0, 80)), '->', JSON.stringify(w.slice(0, 80)));
      }
    }
  }
  console.log('차이', n, '건');
  if (n) console.log([...kinds].sort((p, q) => q[1] - p[1]).slice(0, 30).map(([k, c]) => c + ' ' + k).join('\n'));
} else {
  console.log('사용: screens:styles -- snapshot | measure <이름> | compare <전> <후>');
}
