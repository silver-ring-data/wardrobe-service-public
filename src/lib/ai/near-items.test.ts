import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sameColorGroup } from './color-groups';
import { nearItems } from './near-items';

const it = (id: number, role: string, subtype: string, color: string, image: string | null = 'products/a.webp') => ({ id, role, subtype, color, image });
const ids = (l: { id: number }[]) => l.map(x => x.id);

test('같은 자리의 옷만, 색과 소분류가 가까운 순서로 고른다', () => {
  const items = [it(1, '아우터', '코트', '블랙'), it(2, '상의', '니트', '스카이블루'), it(3, '아우터', '재킷', '블랙'), it(4, '아우터', '점퍼', '스카이블루, 핑크'), it(5, '아우터', '재킷', '스카이블루')];
  assert.deepEqual(ids(nearItems(items, [{ role: '아우터', subtype: '재킷', color: '스카이블루' }], 10)), [5, 4, 3, 1]);
});

test('색 이름이 달라도 색 묶음이 같으면 먼저 고른다', () => {
  const items = [it(1, '아우터', '코트', '네이비'), it(2, '아우터', '코트', '핑크'), it(3, '아우터', '코트', '아이보리')];
  assert.deepEqual(ids(nearItems(items, [{ role: '아우터', subtype: '코트', color: '아이보리' }], 10)), [3, 2, 1]);
});

test('무채색은 잘게 나눠 화이트와 베이지, 블랙과 그레이를 같은 묶음으로 보지 않는다', () => {
  assert.ok(sameColorGroup('화이트', '아이보리') && sameColorGroup('아이보리', '베이지') && sameColorGroup('블랙', '차콜'));
  assert.ok(!sameColorGroup('화이트', '베이지') && !sameColorGroup('블랙', '그레이') && !sameColorGroup('화이트', '그레이'));
});

test('사진이 없는 옷은 빼고 정한 수까지만 고른다', () => {
  const items = [it(1, '상의', '니트', '블랙', null), it(2, '상의', '니트', '블랙'), it(3, '상의', '니트', '블랙')];
  assert.deepEqual(ids(nearItems(items, [{ role: '상의' }], 1)), [2]);
});

test('후보가 여럿이면 번갈아 담고 같은 옷은 한 번만 담는다', () => {
  const items = [it(1, '아우터', '코트', '블랙'), it(2, '아우터', '코트', '블랙'), it(3, '신발', '힐', '블랙'), it(4, '신발', '힐', '블랙')];
  assert.deepEqual(ids(nearItems(items, [{ role: '아우터' }, { role: '신발' }, { role: '아우터' }], 3)), [1, 3, 2]);
});
