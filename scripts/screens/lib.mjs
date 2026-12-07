// 화면 확인 도구가 같이 쓰는 것: 브라우저 열기, 화면 상태 목록.
// 로컬 모드(Supabase 키 없음) 개발 서버를 대상으로 한다. 주소는 SCREENS_URL로 바꾼다.
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

export const BASE = process.env.SCREENS_URL || 'http://localhost:3000';
export const OUT = '.screens';
export const THEMES = ['natural', 'gallery', 'noir'];

/** 테마·컨시어지 표시 방식은 앱이 읽는 브라우저 저장값으로 넣는다 (src/components/wardrobe/storage.ts의 KEYS) */
export async function open({ theme = 'natural', desk = 'brief', seen = [31, 22, 19, 33, 29, 36] } = {}) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.addInitScript(([theme, desk, seen]) => {
    try {
      localStorage.setItem('boutique-theme', theme);
      localStorage.setItem('maison-desk-v1', desk);
      localStorage.setItem('maison-seen-v1', JSON.stringify(seen));
    } catch {}
  }, [theme, desk, seen]);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  mkdirSync(OUT, { recursive: true });
  return { browser, page, errors };
}

const wait = (page, ms = 600) => page.waitForTimeout(ms);
const go = async (page, path) => { await page.goto(BASE + path, { waitUntil: 'networkidle' }); await wait(page, 700); };
const esc = async page => { await page.keyboard.press('Escape'); await wait(page, 300); };
/** 옷장 툴바의 보기 전환 (0 진열, 1 바둑판, 2 표) */
const view = (page, n) => page.evaluate(n => { const b = [...document.querySelectorAll('button')].find(b => b.getAttribute('aria-label') === '진열 보기'); b.parentElement.children[n].click(); }, n);
const floor = (page, n) => page.evaluate(n => document.querySelectorAll('.topbar nav a[href*="#floor-"]')[n].click(), n);
const bag = (page, id) => page.locator(`.svc-mount[data-job="${id}"]`).click({ timeout: 4000 });

/**
 * 화면 상태 목록. 이름 → 그 상태로 만드는 함수. 화면을 새로 만들거나 구조를 바꾸면 여기에 상태를 더한다.
 * 예전 컨시어지 예시는 /ai/classic?demo= 로 고른다 (src/data/demo-jobs.ts): 기본(20초마다 진행) · busy · away · guest · empty
 */
export const STATES = [
  ['entrance', p => go(p, '/')],
  ['wardrobe-building', p => go(p, '/wardrobe')],
  ['wardrobe-detail', async p => { await p.locator('.building-product').first().click({ timeout: 4000 }); }],
  ['wardrobe-floor-3f', async p => { await go(p, '/wardrobe'); await floor(p, 1); await wait(p, 900); }],
  ['wardrobe-floor-5f', async p => { await floor(p, 3); await wait(p, 900); }],
  ['wardrobe-filter', async p => { await go(p, '/wardrobe'); await p.getByRole('button', { name: '필터' }).click({ timeout: 4000 }); }],
  ['wardrobe-add', async p => { await go(p, '/wardrobe'); await p.locator('.tool-add').click({ timeout: 4000 }); }],
  ['wardrobe-grid', async p => { await go(p, '/wardrobe'); await view(p, 1); }],
  ['wardrobe-table', async p => { await view(p, 2); }],
  ['concierge-chat', p => go(p, '/ai?demo=busy')],
  ['concierge-busy', p => go(p, '/ai/classic?demo=busy')],
  ['concierge-open-outfit', async p => { await bag(p, 27); }, esc],
  ['concierge-open-shot', async p => { await bag(p, 34); }, esc],
  ['concierge-open-purchase', async p => { await bag(p, 33); }, esc],
  ['concierge-open-compare', async p => { await bag(p, 29); }, esc],
  ['concierge-open-failed', async p => { await bag(p, 36); }, esc],
  ['concierge-open-running', async p => { await p.locator('.svc-mount[data-status=running]').first().click({ timeout: 4000 }); }, esc],
  ['concierge-request', async p => { await p.locator('.svc-ask').nth(2).click({ timeout: 4000 }); }, esc],
  ['concierge-away', p => go(p, '/ai/classic?demo=away')],
  ['concierge-guest', p => go(p, '/ai/classic?demo=guest')],
  ['concierge-empty', p => go(p, '/ai/classic?demo=empty')],
  // 100 프레싱 룸: 진열 완료와 보류를 펼친 모습, 「새 옷 맡기기」 창
  ['concierge-pressing-done', async p => { await go(p, '/ai/classic?demo=busy'); await p.locator('.svc-room[data-room=pressing] .svc-done .svc-mount').first().click({ timeout: 4000 }); }, esc],
  ['concierge-pressing-hold', async p => { await p.locator('.svc-room[data-room=pressing] li[data-failed] .svc-mount').first().click({ timeout: 4000 }); }, esc],
  ['concierge-pressing-ask', async p => { await p.locator('.svc-room[data-room=pressing] .svc-ask').click({ timeout: 4000 }); }, esc],
  ['lookbook', p => go(p, '/lookbook')],
  // 살롱: 테이블 위 룩북 한 권. 표지 → 목차 → 룩마다 펼친 면 (예시 룩은 src/data/demo-looks.ts)
  ['lookbook-contents', async p => { await p.locator('.mag-cover').click({ timeout: 4000 }); }],
  ['lookbook-bleed', async p => { await p.keyboard.press('ArrowRight'); }],
  ['lookbook-crop', async p => { await p.keyboard.press('ArrowRight'); }],
  ['lookbook-credits', async p => { await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowLeft'); await wait(p); await p.locator('.mag-index button').nth(3).click({ timeout: 4000 }); }],
  ['lookbook-window', async p => { await p.getByRole('button', { name: '쇼윈도에 걸기' }).click({ timeout: 4000 }); }],
  // 책꽂이: 엮은 권을 꺼내 펼치고, 그 권을 고친다 (예시 권은 demoVolumes)
  ['lookbook-volume', async p => { await p.getByRole('button', { name: '로맨틱 모음 펼치기' }).click({ timeout: 4000 }); }],
  ['lookbook-volume-contents', async p => { await p.keyboard.press('ArrowRight'); }],
  ['lookbook-volume-edit', async p => { await p.getByRole('button', { name: '이 권 고치기' }).click({ timeout: 4000 }); }, esc],
  ['lookbook-shelf-next', async p => { await p.locator('.shelf-more').click({ timeout: 4000 }); await p.waitForTimeout(900); }],
  ['settings', p => go(p, '/settings')],
  ['profile', p => go(p, '/profile')],
];

/** 상태를 차례로 만들며 each(이름)를 부른다. 못 만든 상태는 건너뛰고 이름을 돌려준다 */
export async function walk(page, each, only) {
  const skipped = [];
  for (const [name, make, after] of STATES) {
    try { await make(page); await wait(page); if (!only || only.some(o => name.includes(o))) await each(name); }
    catch (e) { skipped.push(name + ': ' + String(e).split('\n')[0].slice(0, 100)); }
    if (after) await after(page);
  }
  return skipped;
}
