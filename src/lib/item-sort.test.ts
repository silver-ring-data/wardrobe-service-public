// 옷장 정렬: 진열 순서에서만 찜 · 수거함 자리를 정하고, 다른 기준은 섞는다.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sortItems, type Sort } from './item-sort';
import type { Item } from './wardrobe';

const HELD = -1_000_000_901;
const item = (id: number, name: string, bought_at: string | null, created_at: string) => ({ id, name, bought_at, created_at, seg: 'top', attrs: {} }) as unknown as Item;
const items = [
  item(1, '나', '2026-01-01', '2026-11-01T00:00:00+00:00'),
  item(2, '다', '2026-03-01', '2026-11-02T00:00:00+00:00'), // 수거함
  item(3, '라', null, '2026-11-03T00:00:00+00:00'),
  item(4, '마', '2026-02-01', '2026-12-01T00:00:00+00:00'),
  item(HELD, '가', null, '2026-11-20T00:00:00.000Z'),
];
const order = (key: Sort['key'], dir: Sort['dir']) => sortItems(items, { key, dir }, new Set([2])).map(it => it.id);

test('진열 순서: 찜한 옷은 맨 앞, 수거함 옷은 맨 끝', () => {
  assert.deepEqual(order('shelf', 'asc'), [HELD, 1, 3, 4, 2]);
  assert.deepEqual(order('shelf', 'desc'), [HELD, 4, 3, 1, 2]);
});
test('구매일: 수거함 옷도 섞고, 구매일을 모르는 옷은 방향과 상관없이 맨 끝', () => {
  assert.deepEqual(order('bought', 'desc').slice(0, 3), [2, 4, 1]);
  assert.deepEqual(order('bought', 'asc').slice(0, 3), [1, 4, 2]);
});
test('등록일: 찜한 옷은 찜한 날로 섞는다', () => {
  assert.deepEqual(order('added', 'desc'), [4, HELD, 3, 2, 1]);
});
test('이름: 찜 · 수거함을 가르지 않는다', () => {
  assert.deepEqual(order('name', 'asc'), [HELD, 1, 2, 3, 4]);
});
