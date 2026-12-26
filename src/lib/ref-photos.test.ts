import { test } from 'node:test';
import assert from 'node:assert/strict';
import { photoOf, refPhotoLines } from './ref-photos';

test('속한 후보가 없거나 값이 이상하면 전체에 붙인 사진으로 본다', () => {
  assert.equal(photoOf(undefined, 0), -1);
  assert.equal(photoOf([0, 2], 1), 2);
  assert.equal(photoOf(['1', -3, 1.5, null], 0), -1);
  assert.equal(photoOf(['1', -3, 1.5, null], 1), -1);
  assert.equal(photoOf(['1', -3, 1.5, null], 2), -1);
});
test('후보 사진 뒤의 차례로 어느 후보의 사진인지 적는다', () => {
  const lines = refPhotoLines([1, 0, 1, -1], 2);
  assert.equal(lines.length, 3);
  assert.match(lines[0], /첨부 사진 4번째는 후보 1의/);
  assert.match(lines[1], /첨부 사진 3 · 5번째는 후보 2의/);
  assert.match(lines[2], /첨부 사진 6번째는 주인이 고민/);
});
test('한 벌 상담은 후보라고 부르지 않고, 사진이 없으면 줄도 없다', () => {
  assert.match(refPhotoLines([0], 1)[0], /첨부 사진 2번째는 상담하는 옷의/);
  assert.deepEqual(refPhotoLines([], 1), []);
});
