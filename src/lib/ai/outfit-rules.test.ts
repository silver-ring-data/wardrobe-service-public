// 코디 규칙 검사의 테스트 (npm test). 옷장 자료 없이 자리와 계절만으로 확인한다.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkLook, dropSentences, headOf, moodMix, needsInner, paletteRule, type Piece } from './outfit-rules';
import { paletteByLabel, paletteLabel, PALETTES, palettesFor } from '../palettes';

const p = (id: number, role: Piece['role'], season = ''): Piece => ({ id, role, season });
const KNIT = p(1, 'top', '겨울'), SKIRT = p(2, 'bottom', '가을·겨울'), BOOTS = p(3, 'shoes', '가을·겨울'), SANDALS = p(4, 'shoes', '여름'), TEE = p(5, 'top', '여름');

test('온전한 한 벌은 그대로 둔다', () => {
  assert.deepEqual(checkLook([KNIT, SKIRT, BOOTS], { month: 12 }), { ids: [1, 2, 3], dropped: [], missing: [] });
});

test('계절이 부딪히는 옷은 나중에 적힌 쪽을 빼고, 빈 자리를 알린다', () => {
  const c = checkLook([KNIT, SKIRT, SANDALS]);
  assert.deepEqual([c.ids, c.dropped, c.missing], [[1, 2], [{ id: 4, rule: 'season' }], ['신발']]);
});

test('주인이 고른 옷은 빼지 않고 부딪히는 다른 옷을 뺀다', () => {
  const c = checkLook([KNIT, SKIRT, BOOTS, SANDALS], { keep: [4], month: 12 });
  assert.ok(c.ids.includes(4));
  assert.deepEqual(c.dropped.map(d => d.id), [1, 2, 3]);
});

test('입을 달에 맞지 않는 옷을 뺀다. 주인이 고른 옷이 이미 철이 아니면 그 계절을 따른다', () => {
  const summer = [TEE, p(6, 'bottom', '여름'), SANDALS];
  assert.deepEqual(checkLook(summer, { month: 1 }).dropped.map(d => d.rule), ['day', 'day', 'day']);
  assert.deepEqual(checkLook(summer, { month: 1, keep: [6] }).dropped, []);
  assert.deepEqual(checkLook(summer, { month: 10 }).dropped, []);
});

test('계절을 모르는 옷은 통과한다', () => {
  assert.deepEqual(checkLook([p(1, 'top'), SKIRT, SANDALS, p(7, 'bag')].slice(0, 2).concat(p(8, 'shoes')), { month: 12 }).dropped, []);
});

test('하의 · 신발 · 가방은 하나씩, 상의는 겹쳐 입을 수 있다', () => {
  const c = checkLook([KNIT, p(10, 'top', '겨울'), SKIRT, p(11, 'bottom', '겨울'), BOOTS, p(12, 'shoes', '겨울')]);
  assert.deepEqual([c.ids, c.dropped.map(d => d.id), c.missing], [[1, 10, 2, 3], [11, 12], []]);
});

test('원피스는 상의 · 하의를 채우고, 하의와 함께면 겹친 것으로 본다', () => {
  const dress = p(20, 'dress', '가을·겨울');
  assert.deepEqual(checkLook([dress, BOOTS]).missing, []);
  assert.deepEqual(checkLook([dress, SKIRT, BOOTS]).dropped, [{ id: 2, rule: 'double' }]);
});

test('룩북 코디 상담: 새 신발을 더하고 원래 신발을 빼지 않았으면 원래 신발을 뺀다', () => {
  const c = checkLook([KNIT, SKIRT, BOOTS, p(30, 'shoes', '사계절')], { original: [1, 2, 3] });
  assert.deepEqual(c.ids, [1, 2, 30]);
});

test('예시 옷과 사려는 옷도 자리를 채운다', () => {
  assert.deepEqual(checkLook([SKIRT], { extras: [{ slot: '상의', name: '크림 니트' }, { slot: '신발', name: '갈색 롱부츠' }, { slot: '스타킹', name: '기모 타이츠' }] }).missing, []);
  const c = checkLook([KNIT, BOOTS, SANDALS], { worn: [p(0, 'bottom', '겨울')] });
  assert.deepEqual([c.ids, c.missing], [[1, 3], []]);
});

test('뺀 옷을 말하는 문장만 설명에서 지운다', () => {
  assert.equal(dropSentences('{{1}}로 단정해요. {{4}}를 더해 가벼워요. 저녁에도 좋아요.', [4]), '{{1}}로 단정해요. 저녁에도 좋아요.');
});

test('받쳐 입는 옷은 이너 상의가 있어야 한 벌이다 (#292)', () => {
  const bustier: Piece = { id: 40, role: 'dress', season: '사계절', inner: true };
  assert.deepEqual(checkLook([bustier, BOOTS]).missing, ['이너']);
  assert.deepEqual(checkLook([bustier, KNIT, BOOTS]).missing, []);
  assert.deepEqual(checkLook([bustier, BOOTS], { extras: [{ slot: '상의', name: '흰 블라우스' }] }).missing, []);
  assert.equal(needsInner('트위드 뷔스티에 원피스'), true);
  assert.equal(needsInner('니트 원피스', '이너 필수'), true);
  assert.equal(needsInner('니트 원피스'), false);
});

// 분위기 섞임: 옷 이름 없이 분위기 속성만으로 확인한다
const w = (mood: string) => ({ name: '', seg: 'top', attrs: { mood } }) as unknown as Parameters<typeof moodMix>[0][number];
test('격식 쪽 옷과 캐주얼 쪽 옷이 함께 있으면 분위기가 섞였다고 본다', () => {
  assert.equal(moodMix([w('클래식'), w('캐주얼')]), true);
  assert.equal(moodMix([w('클래식'), w('로맨틱, 페미닌'), w('시크')]), false);
  // 두 쪽에 다 걸친 옷(캐주얼 · 시크)은 어느 쪽으로도 세지 않는다
  assert.equal(moodMix([w('클래식'), w('캐주얼, 시크')]), false);
});

test('모자와 머리띠는 함께 두지 않고, 헤어핀은 모자와 함께 둔다', () => {
  assert.equal(headOf('블랙 새틴 머리띠', '머리띠'), 'band');
  assert.equal(headOf('울 베레모', '모자'), 'hat');
  assert.equal(headOf('스타 헤어핀', '헤어핀'), undefined);
  const hat: Piece = { id: 7, role: 'acc', head: 'hat' }, band: Piece = { id: 8, role: 'acc', head: 'band' }, pin: Piece = { id: 9, role: 'acc' };
  const c = checkLook([KNIT, SKIRT, BOOTS, hat, band, pin]);
  assert.deepEqual(c.dropped, [{ id: 8, rule: 'head' }]);
  assert.deepEqual(checkLook([KNIT, SKIRT, BOOTS, hat, band], { keep: [8] }).dropped, [{ id: 7, rule: 'head' }]);
});

test('팔레트를 고른 때만 규칙을 붙이고, 한 벌이 되는 조합만 권한다', () => {
  assert.deepEqual([paletteRule(), paletteRule('없는 값')], [[], []]);
  assert.match(paletteRule('wine-black')[0], /클래식 \(버건디 · 블랙\)/);
  const w = (id: number, seg: 'top' | 'bottom' | 'heels', color: string, season = '사계절') => ({ id, seg, name: '', option: '', attrs: { color, season } });
  const closet = [w(1, 'top', '아이보리'), w(2, 'bottom', '블랙'), w(3, 'top', '버건디'), w(4, 'bottom', '네이비', '여름'), w(5, 'heels', '핑크')];
  const keys = (o: Parameters<typeof palettesFor>[1]) => palettesFor(closet, o).flatMap(g => g.list.map(x => x.key)).sort();
  assert.deepEqual(keys({ month: 12 }), ['wine-black']);                    // 여름 하의(네이비)와 신발의 핑크는 세지 않는다
  assert.equal(keys({ month: 7 }).length, 2);                               // 클래식 셋이 맞아도 한 테마에 두 개까지
  assert.deepEqual(keys({ month: 12, chosen: [1] }), []);                   // 넣을 옷의 색으로 한 벌이 되는 조합이 없다
  assert.deepEqual(keys({ month: 12, picked: 'pink-ivory' }), ['pink-ivory', 'wine-black']);
  assert.ok(PALETTES.every(p => paletteByLabel(paletteLabel(p.key)) === p.key));
  assert.equal(new Set(PALETTES.map(p => [...p.colors].sort().join())).size, PALETTES.length);
});
