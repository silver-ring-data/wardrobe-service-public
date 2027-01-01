// 이름 뒤에 붙는 조사를 받침에 맞춰 고른다. 옷 이름은 한글 · 영문 · 숫자 · 괄호로 끝나므로 끝소리를 짐작할 수 있는 글자까지 거슬러 읽는다.

/** 받침 있을 때 / 없을 때 */
export type Josa = '을/를' | '이/가' | '은/는' | '과/와' | '으로/로' | '이에요/예요';

/** 숫자를 읽은 끝소리의 받침 (영 일 이 삼 사 오 육 칠 팔 구) */
const DIGIT = ['ㅇ', 'ㄹ', '', 'ㅁ', '', '', 'ㄱ', 'ㄹ', 'ㄹ', ''];
/** 영문은 글자 이름의 끝소리로 읽는다 (FL 에프엘, XS 엑스에스). 낱말 끝의 r은 소리가 나지 않는다 */
const LETTER: Record<string, string> = { l: 'ㄹ', L: 'ㄹ', m: 'ㅁ', M: 'ㅁ', n: 'ㄴ', N: 'ㄴ', R: 'ㄹ' };

/** 끝소리의 받침. 없으면 빈 글자, ㄹ은 「로」를 가르려고 따로 알린다 */
function tail(word: string): string {
  const c = word.replace(/[^가-힣A-Za-z0-9]+$/, '').slice(-1);
  if (/[가-힣]/.test(c)) { const b = (c.charCodeAt(0) - 0xac00) % 28; return b === 8 ? 'ㄹ' : b ? '받침' : ''; }
  return /\d/.test(c) ? DIGIT[Number(c)] : LETTER[c] ?? '';
}

/** word 뒤에 붙일 조사만 돌려준다: `「${name}」${josa(name, '을/를')}` */
export function josa(word: string, pair: Josa): string {
  const [closed, open] = pair.split('/'), t = tail(word);
  return t && !(pair === '으로/로' && t === 'ㄹ') ? closed : open;
}
