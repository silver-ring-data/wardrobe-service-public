import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanFits } from './fits';

test('모양이 맞는 조건만 순서대로 남긴다', () => {
  const ok = { want: '토요일 전시회', fit: 'yes', why: '색이 차분해요.' };
  assert.deepEqual(cleanFits([ok, { want: '편한 신발', fit: 'good', why: '굽이 낮아요.' }, { want: '', fit: 'no', why: '까닭' }, { want: '따뜻하게', fit: 'maybe', why: '' }, null]), [ok]);
});
test('같은 조건은 한 번만, 다섯 개까지 남긴다', () => {
  const many = Array.from({ length: 8 }, (_, k) => ({ want: `조건 ${k % 7}`, fit: 'no', why: '까닭' }));
  assert.equal(cleanFits(many).length, 5);
  assert.equal(cleanFits([many[0], many[0]]).length, 1);
});
test('까닭을 걷어 낸 뒤 남는 말이 없으면 버린다', () => {
  assert.deepEqual(cleanFits([{ want: '조건', fit: 'yes', why: '빠진 옷 이야기' }], () => ''), []);
});
test('배열이 아니면 빈 목록이다', () => { assert.deepEqual(cleanFits(undefined), []); });
