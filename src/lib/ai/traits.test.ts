import { test } from 'node:test';
import assert from 'node:assert/strict';
import { traitsOf } from './rules';
import type { Item } from '@/lib/wardrobe';

const item = (seg: string, attrs: Record<string, string>) => ({ id: 1, seg, name: '시험', attrs }) as unknown as Item;

test('가방은 적힌 크기와 끈만 잇는다', () => {
  assert.equal(traitsOf(item('bigbag', { bag_size: '미니', bag_strap: '체인' })), '크기 미니 · 끈 체인');
  assert.equal(traitsOf(item('bigbag', { bag_size: '라지' })), '크기 라지');
});
test('적힌 것이 없거나 옷이면 붙이지 않는다', () => {
  assert.equal(traitsOf(item('bigbag', {})), undefined);
  assert.equal(traitsOf(item('top', { bag_size: '미니' })), undefined);
});
test('신발은 굽, 주얼리는 금속과 크기를 잇는다', () => {
  assert.equal(traitsOf(item('heels', { heel_height: '7cm', heel_shape: '블록힐' })), '굽 7cm · 굽 형태 블록힐');
  assert.equal(traitsOf(item('jewel', { metal_color: '실버', drop_length: '스터드' })), '금속 실버 · 드롭 스터드');
});
