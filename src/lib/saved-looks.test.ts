import { test } from 'node:test';
import assert from 'node:assert/strict';
import { savedTwin } from './saved-looks';

const saved = [{ id: 'a', item_ids: [1, 2, 3] }, { id: 'b', item_ids: [4, 5], extras: [{ name: '검정 로퍼' }] }, { id: 'c', item_ids: null }];

test('입은 옷이 똑같으면 순서가 달라도 그 코디를 찾는다', () => {
  assert.equal(savedTwin(saved, [3, 1, 2])?.id, 'a');
  assert.equal(savedTwin(saved, [5, 4], [{ name: '검정 로퍼' }])?.id, 'b');
});
test('한 벌이라도 다르거나 예시 옷이 다르면 다른 코디다', () => {
  assert.equal(savedTwin(saved, [1, 2]), undefined);
  assert.equal(savedTwin(saved, [4, 5]), undefined);
  assert.equal(savedTwin(saved, [1, 2, 3], [{ name: '검정 로퍼' }]), undefined);
});
test('입은 옷을 모르는 착용컷은 아무 코디에도 붙이지 않는다', () => {
  assert.equal(savedTwin(saved, []), undefined);
});
