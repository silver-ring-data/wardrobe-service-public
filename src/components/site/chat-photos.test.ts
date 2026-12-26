// 대화 첨부에 사진을 채우는 규칙 (새로 고친 뒤 사진 대신 이름만 남지 않게 한다)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { JobView } from '@/app/ai-job-actions';
import type { Attach, Msg, Talk } from './Consult';
import { fillPhotos, sharePhotos } from './consult-jobs';

const say = (...attach: Attach[]): Msg => ({ by: 'me', at: '', text: '', attach });
const photo = (label: string, src?: string): Attach => ({ kind: 'photo', label, src });
const link = (url: string): Attach => ({ kind: 'link', label: url, url, pic: true });
const job = (kind: string, input: object, src?: string, srcs?: string[]) => ({ id: 1, kind, input, src, srcs }) as unknown as JobView;
const srcs = (ms: Msg[]) => ms.flatMap(m => (m.by === 'me' ? m.attach ?? [] : []).map(a => a.src));

test('링크는 주소가 같은 후보의 사진을 채운다', () => {
  const j = job('compare', { candidates: [{ source_url: 'https://a' }, { source_url: '' }, { source_url: 'https://c' }] }, undefined, ['A', 'B', 'C']);
  assert.deepEqual(srcs(fillPhotos([say(link('https://c')), say(photo('b')), say(link('https://a'))], j)), ['C', 'B', 'A']);
});
test('참고 사진이 이미 저장돼 있으면 링크에 참고 사진을 채우지 않는다', () => {
  const j = job('purchase', { source_url: 'https://a', photos: ['p1', 'p2'] }, 'A');
  assert.deepEqual(srcs(fillPhotos([say(link('https://a')), say(photo('x', 'X'), photo('y', 'Y'))], j)), ['A', 'X', 'Y']);
});
test('예전 대화: 후보는 링크, 올린 사진은 참고 사진이다', () => {
  const j = job('purchase', { source_url: 'https://a', photos: ['/p1', '/p2'] }, 'A');
  assert.deepEqual(srcs(fillPhotos([say(link('https://a')), say(photo('x'), photo('y'))], j)), ['A', '/p1', '/p2']);
});
test('사진을 바꿔 올렸으면 마지막에 올린 것이 맡긴 사진이다', () => {
  assert.deepEqual(srcs(fillPhotos([say(photo('x')), say(photo('y'))], job('pressing', {}, 'A'))), [undefined, 'A']);
});
test('새 옷 맡기기의 원본은 input.image에서 찾는다', () => {
  assert.deepEqual(srcs(fillPhotos([say(photo('x'))], job('pressing', { image: 'products/inbox/a.webp' }))), ['/img/products/inbox/a.webp']);
});
test('다른 말에 남은 같은 파일로 채우고, 흔한 이름은 채우지 않는다', () => {
  const talk = (...msgs: Msg[]) => ({ id: 1, title: '', updated: '', msgs }) as Talk;
  const out = sharePhotos([talk(say(photo('스크린샷 2026-12-24 163145', 'S'), photo('image', 'I'))), talk(say(photo('스크린샷 2026-12-24 163145'), photo('image')))]);
  assert.deepEqual(srcs(out[1].msgs), ['S', undefined]);
});
