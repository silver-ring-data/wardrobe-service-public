import { test } from 'node:test';
import assert from 'node:assert/strict';
import { josa } from './josa';

test('한글은 받침으로 고른다', () => {
  assert.equal(josa('옷장 전체', '을/를'), '를');
  assert.equal(josa('이번 계절 옷장', '을/를'), '을');
  assert.equal(josa('재킷', '이에요/예요'), '이에요');
  assert.equal(josa('코트', '이에요/예요'), '예요');
});
test('「로」는 ㄹ 받침에도 붙는다', () => {
  assert.equal(josa('청바지', '으로/로'), '로');
  assert.equal(josa('샌들', '으로/로'), '로');
  assert.equal(josa('니트 가디건', '으로/로'), '으로');
});
test('괄호 · 기호로 끝나면 그 앞 글자로 고른다', () => {
  assert.equal(josa('울 코트 (블랙)', '을/를'), '을');
  assert.equal(josa('울 코트 (그레이)…', '과/와'), '와');
});
test('영문 · 숫자는 읽는 소리로 고른다', () => {
  assert.equal(josa('메리제인슈즈 블랙 FL', '을/를'), '을');
  assert.equal(josa('메리제인슈즈 블랙 FL', '으로/로'), '로');
  assert.equal(josa('티셔츠 XS', '은/는'), '는');
  assert.equal(josa('데님 501', '이/가'), '이');
  assert.equal(josa('데님 505', '이/가'), '가');
  assert.equal(josa('', '을/를'), '를');
});
