import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hemSpot, outerLines } from './outer-length';

test('총장과 키로 밑단이 닿는 자리를 찾는다', () => {
  assert.equal(hemSpot(40, 165), '허리선');
  assert.equal(hemSpot(60, 165), '엉덩이 바로 아래');
  assert.equal(hemSpot(110, 163), '종아리 중간');
});

test('아우터만 적고, 실측이 있으면 기장 값보다 실측을 따른다', () => {
  const lines = outerLines([
    { name: '코트', role: 'outer', length: '기본', sleeve: '긴팔', m_length: '110' },
    { name: '티셔츠', role: 'top', length: '크롭', sleeve: '반팔' },
  ], 163);
  assert.equal(lines.length, 1);
  assert.match(lines[0], /총장 110cm.*종아리 중간/);
  assert.doesNotMatch(lines[0], /기장 기본/);
  assert.match(lines[0], /소매 긴팔/);
});

test('적힌 값이 없어도 상품컷의 소매와 밑단 비율은 지키게 한다', () => {
  assert.match(outerLines([{ name: '재킷', role: 'outer' }])[0], /상품컷과 같다/);
});
