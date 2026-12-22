import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hairLines } from './look-options';

test('머리 모양은 앞머리 · 옆머리 · 뒷머리 차례로 적는다', () => {
  const lines = hairLines({ hair: 'wave', bangs: 'soft', side: 'hime' });
  assert.deepEqual(lines.map(l => l.slice(0, 6)), ['1) 앞머리', '2) 옆머리', '3) 뒷머리']);
  assert.match(lines[2], /웨이브.*어깨 뒤로 넘긴다/);
});

test('앞머리와 옆머리를 고르지 않으면 헤어만 적는다', () => {
  assert.deepEqual(hairLines({ hair: 'bob', bangs: 'auto' }), ['헤어: 턱선 길이의 단발.']);
});
