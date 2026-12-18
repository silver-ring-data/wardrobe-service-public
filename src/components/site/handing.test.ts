// 결과에서 바로 맡긴 일이 목록에 나타났는지 (나타날 때까지 처음 메뉴를 띄우지 않는다)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { handedIn } from './handing';

const job = (status: 'pending' | 'done' | 'failed', past: string[] = []) => ({ id: 7, status, input: { past: past.map(again => ({ again })) } });

test('전하는 중이거나 목록에 없으면 기다린다', () => {
  assert.equal(handedIn({}, [job('done')]), false);
  assert.equal(handedIn({ job: 8 }, [job('done')]), false);
});
test('새 의뢰는 목록에 있으면 나타난 것이다', () => assert.equal(handedIn({ job: 7 }, [job('pending')]), true));
test('다시 맡긴 의뢰는 준비 중이거나 지난 결과가 늘어야 나타난 것이다', () => {
  assert.equal(handedIn({ job: 7, was: '' }, [job('failed')]), false);
  assert.equal(handedIn({ job: 7, was: '' }, [job('pending')]), true);
  assert.equal(handedIn({ job: 7, was: 'a' }, [job('done', ['a'])]), false);
  assert.equal(handedIn({ job: 7, was: 'a' }, [job('done', ['a', 'b'])]), true);
});
