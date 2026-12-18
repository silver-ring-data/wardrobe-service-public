import assert from 'node:assert/strict';
import { test } from 'node:test';
import { candidateItemId, swapCandidate } from './candidate';

const held = candidateItemId(157);

test('목록의 번호와 글 속 옷 표시를 함께 산 옷의 번호로 바꾼다', () => {
  const before = { item_ids: [held, 34, -1014], looks: [{ reason: `{{${held}}}에 흰 바지`, item_ids: [held] }] };
  assert.deepEqual(swapCandidate(before, 157, 100060), { item_ids: [100060, 34, -1014], looks: [{ reason: '{{100060}}에 흰 바지', item_ids: [100060] }] });
});

test('그 옷이 없으면 바꿀 것이 없고, 앞자리가 같은 다른 번호는 건드리지 않는다', () => {
  assert.equal(swapCandidate({ item_ids: [34, candidateItemId(158)] }, 157, 100060), undefined);
  assert.equal(swapCandidate({ item_ids: [Number(`${held}0`)] }, 157, 100060), undefined);
});
