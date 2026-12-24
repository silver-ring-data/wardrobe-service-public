import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanCritiqueAsk, cleanCritiquePicks, withCritiquePick } from './critique-ask';
import type { Seg } from './wardrobe';

const segs: Record<number, Seg> = { 1: 'top', 2: 'bottom', 3: 'heels', 4: 'bigbag', 5: 'jewel', 6: 'bigbag', 7: 'jewel', 8: 'top', 9: 'casual', 10: 'bigbag', 11: 'bigbag', 12: 'bigbag' };
const owned = Object.entries(segs).map(([id, seg]) => ({ id: Number(id), seg }));
const find = (id: number) => owned.find(x => x.id === id);

test('물음은 아는 것만, 옷은 코디에 든 것만 두 벌까지 받는다', () => {
  assert.equal(cleanCritiqueAsk(undefined, [1]), undefined);
  assert.equal(cleanCritiqueAsk({ kind: 'toString' }, [1]), undefined);
  assert.deepEqual(cleanCritiqueAsk({ kind: 'fit', item_ids: [1, 1, 99, 2, 3] }, [1, 2, 3]), { kind: 'fit', item_ids: [1, 2] });
  assert.deepEqual(cleanCritiqueAsk({ kind: 'find', slot: '가방', item_ids: [1] }, [1]), { kind: 'find', slot: '가방' });
  assert.deepEqual(cleanCritiqueAsk({ kind: 'find', slot: 'toString' }, [1]), { kind: 'find' });
});
test('권한 옷은 가진 옷 · 코디에 없는 옷 · 물어본 자리의 옷만 세 벌까지 남긴다', () => {
  const raw = [{ item_id: 4, why: '이미 든 가방' }, { item_id: 99, why: '없는 옷' }, { item_id: 5, why: '다른 자리' }, { item_id: 6, why: ' 좋아요 ' }, { item_id: 6, why: '중복' }, { item_id: 10 }, { item_id: 11 }, { item_id: 12 }];
  assert.deepEqual(cleanCritiquePicks(raw, owned, [1, 4], { kind: 'find', slot: '가방' }), [{ id: 6, why: '좋아요' }, { id: 10, why: '' }, { id: 11, why: '' }]);
  assert.deepEqual(cleanCritiquePicks(undefined, owned, []), []);
});
test('하나만 입는 자리는 바꾸고, 주얼리는 더하되 물어본 것이면 바꾼다', () => {
  assert.deepEqual(withCritiquePick([1, 2, 3, 4], 6, find), [1, 2, 3, 6]);
  assert.deepEqual(withCritiquePick([1, 2, 3], 9, find), [1, 2, 9]);
  assert.deepEqual(withCritiquePick([1, 2, 5], 7, find), [1, 2, 5, 7]);
  assert.deepEqual(withCritiquePick([1, 2, 5], 7, find, [5]), [1, 2, 7]);
  assert.deepEqual(withCritiquePick([1, 8, 2], 6, find, [1]), [1, 8, 2, 6]);
});
