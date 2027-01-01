import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chosenPhotos, unusedPhotos } from './job-photos';

const A = 'products/looks/1-a.webp', B = 'products/looks/1-b.webp', C = 'products/looks/1-c.webp';

test('검수에서 떨어진 사진 중 골라 쓴 사진은 지난 결과에 있어도 지우지 않는다', () => {
  assert.deepEqual(unusedPhotos([A, B, C], chosenPhotos({ image: B }, null)), [A, C]);
});
test('다른 곳에서 쓰는 사진도 남기고, 같은 사진은 한 번만 지운다', () => {
  assert.deepEqual(unusedPhotos([A, A, B, C], [C, null, undefined]), [A, B]);
});
test('확인을 기다리는 상품컷은 남길 사진이 아니다. 수선 전 상품컷은 남긴다', () => {
  assert.deepEqual(chosenPhotos({ image: A, before: B }, A), [B]);
});
test('결과가 없거나 실패한 의뢰는 남길 사진이 없다', () => {
  assert.deepEqual(chosenPhotos(null, null), []);
  assert.deepEqual(chosenPhotos({ attempts: [{ image: A }] }, null), []);
});
