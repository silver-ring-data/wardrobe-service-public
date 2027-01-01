import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeable, photoOf, refPhotoLines } from './ref-photos';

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
test('앞의 후보가 있으면 방금 함께 올린 사진만 한 벌로 묶는다', () => {
  const pic = (lot: number, plain = true) => ({ plain, lot });
  assert.equal(mergeable([pic(1), pic(2), pic(2)], 8), 2);
  assert.equal(mergeable([pic(1, false), pic(2), pic(2)], 4), 2);
  assert.equal(mergeable([pic(1), pic(1), pic(1)], 8), 3);
});
test('한 장씩 올렸으면 모두 사진뿐일 때 모두 묶는다', () => {
  assert.equal(mergeable([{ plain: true, lot: 1 }, { plain: true, lot: 2 }], 8), 2);
  assert.equal(mergeable([{ plain: false, lot: 1 }, { plain: true, lot: 2 }], 8), 0);
  assert.equal(mergeable([{ plain: true, lot: 1 }], 8), 0);
});
test('더 붙일 수 있는 사진 수를 넘으면 묶지 않는다', () => {
  const three = [1, 1, 1].map(lot => ({ plain: true, lot }));
  assert.equal(mergeable(three, 1), 0);
  assert.equal(mergeable(three, 2), 3);
  assert.equal(mergeable([...three, ...three], 8), 0);
});
