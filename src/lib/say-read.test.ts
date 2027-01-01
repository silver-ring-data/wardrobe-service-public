import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sayDay, saySize } from './say-read';

// 2026-12-30은 수요일이다
const WED = '2026-12-30';

test('오늘 · 내일 · 모레와 날짜를 읽는다', () => {
  assert.equal(sayDay('오늘 저녁 약속', WED), WED);
  assert.equal(sayDay('내일 출근룩', WED), '2026-12-31');
  assert.equal(sayDay('내일모레 결혼식', WED), '2027-01-01');
  assert.equal(sayDay('1월 9일 모임', WED), '2027-01-09');
  assert.equal(sayDay('2월 30일', WED), undefined);
});
test('요일은 다가오는 날, 「다음 주」는 다음 주의 그 요일로 읽는다', () => {
  assert.equal(sayDay('토요일에 입을 코디', WED), '2027-01-02');
  assert.equal(sayDay('일요일 나들이', WED), '2027-01-03');
  assert.equal(sayDay('월요일 회의', WED), '2027-01-04');
  assert.equal(sayDay('다음 주 토요일 하객룩', WED), '2027-01-09');
  assert.equal(sayDay('다음주 월요일', WED), '2027-01-04');
  assert.equal(sayDay('다다음 주 금요일', WED), '2027-01-15');
});
test('주말은 토요일로, 일요일에 말하면 오늘로 읽는다', () => {
  assert.equal(sayDay('이번 주말 데이트', WED), '2027-01-02');
  assert.equal(sayDay('다음 주말 데이트', WED), '2027-01-09');
  assert.equal(sayDay('주말에 뭐 입지', '2027-01-03'), '2027-01-03');
});
test('지난 날과 날이 없는 글은 읽지 않는다', () => {
  assert.equal(sayDay('이번 주 월요일', WED), undefined);
  assert.equal(sayDay('지난 토요일에 입은 옷', WED), undefined);
  assert.equal(sayDay('출근룩 추천해 주세요', WED), undefined);
});
test('값 · 길이 · 시각의 숫자는 사이즈로 읽지 않는다', () => {
  assert.equal(saySize('블랙 32만 원인데 살까요'), undefined);
  assert.equal(saySize('총장 53cm'), undefined);
  assert.equal(saySize('12시 약속'), undefined);
  assert.equal(saySize('159,000원'), undefined);
  assert.equal(saySize('검정 부츠 240 살까요'), '240');
  assert.equal(saySize('청바지 27 사이즈 32만 원'), '27');
  assert.equal(saySize('M사이즈 코트'), 'M');
});
