import assert from 'node:assert/strict';
import { test } from 'node:test';
import { markedIds } from '@/lib/item-marks';
import { DEMO_TODAY, demoStory } from './demo-story';

const TODAY = DEMO_TODAY;
const names = ['officeClosed', 'office', 'officeTrench', 'cafe', 'cafeSmile', 'walk', 'dinner', 'trenchBefore'] as const;
const photos = Object.fromEntries(names.map(n => [n, `/interiors/${n}.webp`])) as Record<(typeof names)[number], string>;
const none = Object.fromEntries(names.map(n => [n, ''])) as typeof photos;

// 첫 출근은 어느 요일에 들어와도 월요일이다
test('첫 출근은 월요일이다', () => {
  for (let i = 1; i <= 7; i++) {
    const { plans } = demoStory('/samples/', `2026-12-0${i}`, none);
    const day = Object.keys(plans).find(d => plans[d][0].title === '첫 출근')!;
    assert.equal(new Date(day).getUTCDay(), 1);
  }
});

for (const [label, shots] of [['사진이 모두 있을 때', photos], ['사진이 하나도 없을 때', none]] as const) {
  const s = demoStory('/samples/', TODAY, shots);
  const owned = new Set(s.items.map(x => x.id)), looks = new Set(s.looks.map(l => l.id)), text = JSON.stringify(s.jobs), talks = JSON.stringify(s.consults);

  test(`${label}: 이야기에 나오는 옷은 모두 옷장에 있다`, () => {
    const used = [...s.looks.flatMap(l => l.item_ids), ...markedIds(text), ...[...text.matchAll(/"(?:item_ids|base_ids|pair_ids|not_dup)":\[([\d,]*)\]/g)].flatMap(m => m[1].split(',').filter(Boolean).map(Number))];
    assert.ok(used.length > 50);
    assert.deepEqual(used.filter(x => !owned.has(x)), []);
  });
  test(`${label}: 일마다 맡기는 과정이 먼저 남아 있다`, () => {
    const all = s.consults.flatMap(c => c.messages);
    for (const j of s.jobs) {
      const own = all.filter(m => m.job_id === j.id), input = j.input as Record<string, unknown>;
      // 이의와 이어 묻는 말은 의뢰 글이 그대로 내 말로 보인다
      if (!own.length) { assert.ok(input.appeal ?? input.parent_id, `${j.id} ${j.kind}`); continue; }
      assert.ok(own.every(m => m.created_at <= j.created_at));
      if (j.kind === 'question' && !input.mode) assert.equal(own.at(-1)!.text, input.question);
      else assert.equal((own.at(-1)!.data as { step?: string }).step, 'confirm');
    }
    for (const c of s.consults) assert.ok(c.messages.every((m, i) => !i || c.messages[i - 1].created_at <= m.created_at), c.title ?? '');
    const ids = [...talks.matchAll(/"ids":\[([\d,]*)\]/g)].flatMap(m => m[1].split(',').map(Number));
    assert.ok(ids.length > 5 && ids.every(x => owned.has(x)));
    assert.ok(!talks.includes('undefined'));
  });
  test(`${label}: 권 · 표지 · 달력 · 착용컷은 있는 룩만 가리킨다`, () => {
    const used = [...s.showcase, ...s.volumes.flatMap(v => v.look_ids), ...Object.values(s.days).map(d => d.look!), ...[...text.matchAll(/"look_id":"([^"]+)"/g)].map(m => m[1])];
    assert.deepEqual(used.filter(x => !looks.has(x)), []);
    assert.ok([...looks].every(x => /^[0-9a-f-]{36}$/.test(x)));
  });
  test(`${label}: 빈 사진 주소가 없고, 상담은 오늘보다 앞선다`, () => {
    assert.ok(s.looks.every(l => l.src));
    assert.ok(!/"image":""|"images":\[""/.test(text));
    assert.ok(s.jobs.every(j => Date.parse(j.updated_at) < Date.parse(`${TODAY}T00:00:00+09:00`) && j.created_at < j.updated_at));
    const ids = [...s.jobs.map(j => j.id), ...s.consults.map(c => c.id)];
    assert.equal(new Set(ids).size, ids.length);
  });
}

test('달력의 일정과 룩은 모두 11월에 있다', () => {
  const { plans, days } = demoStory('/samples/', DEMO_TODAY, photos);
  assert.deepEqual([...Object.keys(plans), ...Object.keys(days)].filter(d => !d.startsWith('2026-11-')), []);
});
