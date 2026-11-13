// 모양 속성 선 아이콘 (64×64 격자). d = 기본 선, a = 강조 선(그 속성의 핵심 부분), dots = 단추 같은 작은 점.
import { kindOf, type OptionKey } from './attr-options';
import type { Item } from './wardrobe';

export type IconDef = { d: string; a: string; dots?: [number, number][]; r?: number };
const L = (x: number) => 32 - x, R = (x: number) => 32 + x;

// ── 상의: 짧은 소매 티셔츠 실루엣. w0 = 겨드랑이 반폭, w1 = 밑단 반폭, h = 밑단 높이
const topPath = (w0: number, w1: number, h: number) => `M25 8 L13 13 L10 21 L${L(w0)} 22 L${L(w1)} ${h} L${R(w1)} ${h} L${R(w0)} 22 L54 21 L51 13 L39 8`;
const topNeck = 'M25 8 C27 13 37 13 39 8';
const TOP_FIT: Record<string, IconDef> = {
  슬림: { d: topNeck, a: topPath(13, 11, 50) },
  레귤러: { d: topNeck, a: topPath(15, 15, 50) },
  루즈: { d: topNeck, a: topPath(17, 20, 50) },
  오버핏: { d: topNeck, a: 'M25 8 L9 13 L6 31 L13 32 L13 52 L51 52 L51 32 L58 31 L55 13 L39 8' },
};
const TOP_LENGTH: Record<string, IconDef> = Object.fromEntries(([['크롭', 34], ['기본', 48], ['롱', 58]] as const)
  .map(([k, h]) => [k, { d: topNeck + ' ' + topPath(15, 15, h), a: `M${L(15)} ${h} H${R(15)}` }]));

// ── 아우터: 긴소매 코트. 칼라 V와 앞여밈 선을 둔다
const coatPath = (w0: number, w1: number, h: number, sh = 12) => `M25 6 L${sh} 11 L6 42 L12 43 L${L(w0)} 20 L${L(w1)} ${h} L${R(w1)} ${h} L${R(w0)} 20 L52 43 L58 42 L${64 - sh} 11 L39 6`;
const coatFront = (h: number) => `M25 6 L32 16 L39 6 M32 16 V${h}`;
const OUTER_FIT: Record<string, IconDef> = {
  슬림: { d: coatFront(48), a: coatPath(13, 13, 48) },
  레귤러: { d: coatFront(48), a: coatPath(16, 16, 48) },
  오버핏: { d: coatFront(50), a: 'M25 6 L8 12 L4 44 L11 45 L13 24 L13 50 L51 50 L51 24 L53 45 L60 44 L56 12 L39 6' },
};
const OUTER_LENGTH: Record<string, IconDef> = Object.fromEntries(([['크롭', 30], ['기본', 40], ['미디', 50], ['롱', 60]] as const)
  .map(([k, h]) => [k, { d: coatFront(h) + ' ' + coatPath(16, 16 + (h - 30) * 0.08, h), a: `M${L(16 + (h - 30) * 0.08)} ${h} H${R(16 + (h - 30) * 0.08)}` }]));

// ── 원피스: 민소매 몸판 + 치마. hh = 밑단 반폭
const dressNeck = 'M25 6 C27 11 37 11 39 6';
const dressPath = (hh: number, h: number, waist = 26, flare = 0) => `M25 6 L19 8 L18 ${waist} L${L(hh)} ${h}${flare ? ` Q32 ${h + flare} ${R(hh)} ${h}` : ` L${R(hh)} ${h}`} L46 ${waist} L45 8 L39 6`;
const waistLine = 'M18 26 H46';
const DRESS_FIT: Record<string, IconDef> = {
  슬림: { d: dressNeck, a: 'M25 6 L19 8 L20 26 L19 50 L45 50 L44 26 L45 8 L39 6' },
  레귤러: { d: dressNeck + ' ' + waistLine, a: dressPath(16, 50) },
  루즈: { d: dressNeck, a: 'M25 6 L18 8 L12 50 L52 50 L46 8 L39 6' },
  A라인: { d: dressNeck + ' ' + waistLine, a: dressPath(22, 50) },
  H라인: { d: dressNeck + ' ' + waistLine, a: dressPath(14, 50) },
  플레어: { d: dressNeck + ' ' + waistLine, a: dressPath(25, 48, 26, 6) },
  머메이드: { d: dressNeck, a: 'M25 6 L19 8 L20 26 L21 42 C18 48 13 51 10 54 L54 54 C51 51 46 48 43 42 L44 26 L45 8 L39 6' },
};
const DRESS_LENGTH: Record<string, IconDef> = Object.fromEntries(([['미니', 34], ['미디', 46], ['롱', 54], ['맥시', 62]] as const)
  .map(([k, h]) => { const hh = 14 + (h - 26) * 0.25; return [k, { d: dressNeck + ' ' + waistLine + ' ' + dressPath(hh, h), a: `M${L(hh)} ${h} H${R(hh)}` }]; }));

// ── 스커트: 허리 밴드 + 치마
const band = 'M20 8 H44 V13 H20 Z';
const skirtPath = (hh: number, h: number, flare = 0) => `M20 13 L${L(hh)} ${h}${flare ? ` Q32 ${h + flare} ${R(hh)} ${h}` : ` L${R(hh)} ${h}`} L44 13`;
const SKIRT_FIT: Record<string, IconDef> = {
  A라인: { d: band, a: skirtPath(20, 48) },
  H라인: { d: band, a: skirtPath(13, 48) },
  플레어: { d: band, a: skirtPath(24, 46, 7) },
  머메이드: { d: band, a: 'M20 13 L21 38 C18 45 13 49 11 52 L53 52 C51 49 46 45 43 38 L44 13' },
};
const SKIRT_LENGTH: Record<string, IconDef> = Object.fromEntries(([['미니', 28], ['미디', 42], ['롱', 54], ['맥시', 62]] as const)
  .map(([k, h]) => { const hh = 12 + (h - 13) * 0.18; return [k, { d: band + ' ' + skirtPath(hh, h), a: `M${L(hh)} ${h} H${R(hh)}` }]; }));

// ── 팬츠·쇼츠: 허리 밴드 + 두 다리. o = 바깥 선 반폭, i = 안쪽 선 반폭(가랑이 기준)
const pband = 'M17 8 H47 V13 H17 Z';
const legs = (o: number, i: number, h: number) => `M17 13 L${L(o)} ${h} L${L(i)} ${h} L32 26 L${R(i)} ${h} L${R(o)} ${h} L47 13`;
const PANTS_FIT: Record<string, IconDef> = {
  슬림: { d: pband, a: legs(13, 3, 60) },
  스트레이트: { d: pband, a: legs(15, 2, 60) },
  와이드: { d: pband, a: legs(20, 2, 60) },
  부츠컷: { d: pband, a: 'M17 13 L19 40 L15 60 L30 60 L30 40 L32 26 L34 40 L34 60 L49 60 L45 40 L47 13' },
};
// 기본 = 발목까지 오는 보통 기장(에이블리 '기본기장'), 롱 = 그보다 긴 롱기장
const PANTS_LENGTH: Record<string, IconDef> = Object.fromEntries(([['숏', 28], ['5부', 38], ['7부', 46], ['기본', 56], ['롱', 62]] as const)
  .map(([k, h]) => [k, { d: pband + ' ' + legs(16, 2, h), a: `M${L(16)} ${h} H${L(2)} M${R(2)} ${h} H${R(16)}` }]));
const SHORTS_FIT: Record<string, IconDef> = {
  슬림: { d: pband, a: legs(14, 2, 30) },
  와이드: { d: pband, a: legs(19, 2, 30) },
  A라인: { d: pband, a: legs(22, 5, 30) },
};
const SHORTS_LENGTH: Record<string, IconDef> = { 숏: { d: pband + ' ' + legs(16, 2, 30), a: `M${L(16)} 30 H${L(2)} M${R(2)} 30 H${R(16)}` } };

// ── 넥라인: 공통 몸판 위에 목 부분만 다르게
const BODY = 'M23 13 L9 19 L7 27 L14 28 L15 58 L49 58 L50 28 L57 27 L55 19 L41 13';
const NECK: Record<string, IconDef> = {
  라운드: { d: BODY, a: 'M23 13 C25 21 39 21 41 13' },
  유넥: { d: BODY, a: 'M23 13 C23 32 41 32 41 13' },
  브이넥: { d: BODY, a: 'M23 13 L32 30 L41 13' },
  스퀘어넥: { d: BODY, a: 'M23 13 L23 24 L41 24 L41 13' },
  하트넥: { d: BODY, a: 'M23 13 L24 22 C26 17 30 17 32 23 C34 17 38 17 40 22 L41 13' },
  반목: { d: BODY, a: 'M23 13 C26 17 38 17 41 13 M26 15 V8 M38 15 V8 M26 8 C30 6 34 6 38 8' },
  하이넥: { d: BODY, a: 'M23 13 C26 17 38 17 41 13 M26 15 V4 M38 15 V4 M26 4 C30 2 34 2 38 4' },
  터틀넥: { d: BODY, a: 'M23 13 C26 17 38 17 41 13 M25 15 V3 M39 15 V3 M25 3 C29 1 35 1 39 3 M25 9 C29 11 35 11 39 9' },
  오프숄더: { d: 'M8 30 L5 38 L12 39 L14 33 L15 58 L49 58 L50 33 L52 39 L59 38 L56 30', a: 'M7 25 C20 29 44 29 57 25 M8 30 C20 34 44 34 56 30 M7 25 L8 30 M57 25 L56 30' },
  홀터: { d: 'M16 32 L15 58 L49 58 L48 32', a: 'M16 32 C21 30 26 22 28 11 M48 32 C43 30 38 22 36 11 M28 11 C30 9 34 9 36 11' },
};

// ── 소매: 같은 몸판에 소매 길이만 다르게
const sleeveBody = 'M25 10 C27 15 37 15 39 10 M25 10 L15 14 M39 10 L49 14 M15 26 L15 58 L49 58 L49 26';
const SLEEVE: Record<string, IconDef> = {
  민소매: { d: 'M25 10 C27 15 37 15 39 10 M25 10 L20 11 M39 10 L44 11 M15 28 L15 58 L49 58 L49 28', a: 'M20 11 C20 20 18 25 15 28 M44 11 C44 20 46 25 49 28' },
  반팔: { d: sleeveBody, a: 'M15 14 L7 25 L14 28 L15 22 M49 14 L57 25 L50 28 L49 22' },
  '7부': { d: sleeveBody, a: 'M15 14 L5 39 L11 41 L15 27 M49 14 L59 39 L53 41 L49 27' },
  긴팔: { d: sleeveBody, a: 'M15 14 L4 53 L10 54 L15 28 M49 14 L60 53 L54 54 L49 28' },
};

// ── 신발 옆모습 (앞코가 왼쪽). 바닥 y=56, H = 굽 높이
const G = 56;
const upper = (H: number) => `M6 ${G} C4 ${G - 7} 10 ${G - 10} 18 ${G - 11} L30 ${G - 12 - H * 0.4} L46 ${G - 14 - H} C51 ${G - 14 - H} 52 ${G - 9 - H} 52 ${G - H}`;
const sole = (H: number) => `M6 ${G} L22 ${G} C32 ${G} 40 ${G - H} 52 ${G - H}`;
const HEEL: Record<string, IconDef> = {
  플랫: { d: upper(0), a: `M6 ${G} H52 M46 ${G} V${G + 2} H52 V${G}` },
  블록힐: { d: upper(12) + ' ' + sole(12), a: `M44 ${G - 12} L45 ${G} H52 L52 ${G - 12}` },
  키튼힐: { d: upper(6) + ' ' + sole(6), a: `M47 ${G - 6} C48 ${G - 3} 47 ${G - 1} 48 ${G} M52 ${G - 6} C51 ${G - 3} 50 ${G - 1} 50 ${G}` },
  스틸레토: { d: upper(16) + ' ' + sole(16), a: `M46 ${G - 16} L49 ${G} H50 L52 ${G - 16}` },
  웨지: { d: upper(12), a: `M6 ${G} H52 V${G - 12} C40 ${G - 12} 30 ${G - 3} 22 ${G - 1}` },
  플랫폼: { d: upper(14), a: `M5 ${G - 6} L22 ${G - 6} C32 ${G - 6} 40 ${G - 14} 52 ${G - 14} M5 ${G - 6} V${G} H24 M44 ${G - 14} L44 ${G} H52 V${G - 14}` },
  가보시: { d: upper(16), a: `M5 ${G - 4} L22 ${G - 4} C32 ${G - 4} 40 ${G - 16} 52 ${G - 16} M5 ${G - 4} V${G} H22 M45 ${G - 16} L47 ${G} H51 L52 ${G - 16}` },
};

// ── 앞코 (위에서 본 모습, 앞코가 위)
const TOE: Record<string, IconDef> = {
  라운드: { d: 'M18 44 C26 40 38 40 46 44', a: 'M18 60 L18 30 C18 12 46 12 46 30 L46 60' },
  스퀘어: { d: 'M18 44 C26 40 38 40 46 44', a: 'M18 60 L18 20 C18 15 20 13 25 13 L39 13 C44 13 46 15 46 20 L46 60' },
  포인티드: { d: 'M18 46 C26 42 38 42 46 46', a: 'M18 60 L18 36 C18 24 29 10 32 4 C35 10 46 24 46 36 L46 60' },
  오픈토: { d: 'M18 60 L18 30 C18 12 46 12 46 30 L46 60 M18 44 C26 40 38 40 46 44', a: 'M25 22 C25 15 39 15 39 22 C39 27 25 27 25 22' },
};

// ── 부츠 높이 (옆모습). top = 목 높이
const boot = (top: number) => `M6 ${G} C4 ${G - 7} 10 ${G - 10} 20 ${G - 11} L30 ${G - 14} L32 ${top} H50 L52 ${G - 8}`;
const BOOT: Record<string, IconDef> = Object.fromEntries(([['앵클', 36], ['미들', 26], ['롱', 16], ['니하이', 9], ['사이하이', 3]] as const)
  .map(([k, top]) => [k, { d: `${sole(8)} M44 ${G - 8} L45 ${G} H52 L52 ${G - 8}`, a: boot(top) + ` M32 ${top} H50` }]));

// ── 가방 (앞모습)
const BAG: Record<string, IconDef> = {
  숄더: { d: 'M14 30 H50 L47 56 H17 Z', a: 'M22 30 C22 8 42 8 42 30' },
  토트: { d: 'M12 26 H52 L50 56 H14 Z', a: 'M22 26 C22 14 30 14 30 26 M34 26 C34 14 42 14 42 26' },
  크로스: { d: 'M18 36 H46 V56 H18 Z', a: 'M18 38 L8 4 M46 38 L56 4' },
  백팩: { d: 'M16 20 C16 12 48 12 48 20 V56 H16 Z M22 40 H42 V52 H22 Z', a: 'M16 24 C24 30 40 30 48 24 M28 12 C28 7 36 7 36 12' },
  클러치: { d: 'M8 24 H56 V48 H8 Z', a: 'M8 24 L32 38 L56 24' },
  벨트백: { d: 'M14 28 H50 V48 H14 Z M18 34 H46', a: 'M2 36 H14 M50 36 H62' },
  손목: { d: 'M20 34 H46 V56 H20 Z', a: 'M24 34 C18 18 30 10 34 20 L30 34' },
};

// ── 무늬: 원단 조각 안에 무늬
const PATTERN: Record<string, IconDef> = {
 "무지": {
  "d": "M10 10 H54 V54 H10 Z",
  "a": ""
 },
 "체크": {
  "d": "M10 10 H54 V54 H10 Z",
  "a": "M21 10 V54 M32 10 V54 M43 10 V54 M10 21 H54 M10 32 H54 M10 43 H54"
 },
 "헤링본": {
  "d": "M10 10 H54 V54 H10 Z",
  "a": "M10 14 L16 20 L22 14 M10 24 L16 30 L22 24 M10 34 L16 40 L22 34 M10 44 L16 50 L22 44 M26 14 L32 20 L38 14 M26 24 L32 30 L38 24 M26 34 L32 40 L38 34 M26 44 L32 50 L38 44 M42 14 L48 20 L54 14 M42 24 L48 30 L54 24 M42 34 L48 40 L54 34 M42 44 L48 50 L54 44"
 },
 "스트라이프": {
  "d": "M10 10 H54 V54 H10 Z",
  "a": "M10 19 H54 M10 28 H54 M10 37 H54 M10 46 H54"
 },
 "플라워": {
  "d": "M10 10 H54 V54 H10 Z",
  "a": "M19.4 18 a2.6 2.6 0 1 0 5.2 0 a2.6 2.6 0 1 0 -5.2 0 M23.4 21 a2.6 2.6 0 1 0 5.2 0 a2.6 2.6 0 1 0 -5.2 0 M21.9 26 a2.6 2.6 0 1 0 5.2 0 a2.6 2.6 0 1 0 -5.2 0 M16.9 26 a2.6 2.6 0 1 0 5.2 0 a2.6 2.6 0 1 0 -5.2 0 M15.4 21 a2.6 2.6 0 1 0 5.2 0 a2.6 2.6 0 1 0 -5.2 0 M20.8 22 a1.2 1.2 0 1 0 2.4 0 a1.2 1.2 0 1 0 -2.4 0 M39.4 38 a2.6 2.6 0 1 0 5.2 0 a2.6 2.6 0 1 0 -5.2 0 M43.4 41 a2.6 2.6 0 1 0 5.2 0 a2.6 2.6 0 1 0 -5.2 0 M41.9 46 a2.6 2.6 0 1 0 5.2 0 a2.6 2.6 0 1 0 -5.2 0 M36.9 46 a2.6 2.6 0 1 0 5.2 0 a2.6 2.6 0 1 0 -5.2 0 M35.4 41 a2.6 2.6 0 1 0 5.2 0 a2.6 2.6 0 1 0 -5.2 0 M40.8 42 a1.2 1.2 0 1 0 2.4 0 a1.2 1.2 0 1 0 -2.4 0"
 },
 "도트": {
  "d": "M10 10 H54 V54 H10 Z",
  "a": "",
  "r": 2.4,
  "dots": [
   [
    18,
    18
   ],
   [
    18,
    32
   ],
   [
    18,
    46
   ],
   [
    32,
    18
   ],
   [
    32,
    32
   ],
   [
    32,
    46
   ],
   [
    46,
    18
   ],
   [
    46,
    32
   ],
   [
    46,
    46
   ]
  ]
 },
 "레터링": {
  "d": "M10 10 H54 V54 H10 Z",
  "a": "M16 42 L22 22 L28 42 M18.5 35 H25.5 M34 22 V42 M34 22 C44 22 44 32 34 32 C46 32 46 42 34 42"
 },
 "프린트": {
  "d": "M10 10 H54 V54 H10 Z",
  "a": "M16 22 q4 -6 8 0 q4 6 8 0 M38 16 l4 6 l-4 6 l-4 -6 Z M18 42 l6 -6 M24 42 l-6 -6 M36 44 c0 -6 10 -6 10 0 c0 4 -5 6 -5 6 c0 0 -5 -2 -5 -6"
 },
 "자수": {
  "d": "M10 10 H54 V54 H10 Z",
  "a": "M17 17 l6 6 M23 17 l-6 6 M29 17 l6 6 M35 17 l-6 6 M41 17 l6 6 M47 17 l-6 6 M23 29 l6 6 M29 29 l-6 6 M35 29 l6 6 M41 29 l-6 6 M17 41 l6 6 M23 41 l-6 6 M29 41 l6 6 M35 41 l-6 6 M41 41 l6 6 M47 41 l-6 6"
 },
 "니트 패턴": {
  "d": "M10 10 H54 V54 H10 Z",
  "a": "M10 24 L16 18 L22 24 L28 18 L34 24 L40 18 L46 24 L52 18 M10 46 L16 40 L22 46 L28 40 L34 46 L40 40 L46 46 L52 40 M24 32 L28 28 L32 32 L28 36 Z M36 32 L40 28 L44 32 L40 36 Z"
 },
 "오픈워크": {
  "d": "M10 10 H54 V54 H10 Z",
  "a": "M14 18 a4 4 0 1 0 8 0 a4 4 0 1 0 -8 0 M14 32 a4 4 0 1 0 8 0 a4 4 0 1 0 -8 0 M14 46 a4 4 0 1 0 8 0 a4 4 0 1 0 -8 0 M28 18 a4 4 0 1 0 8 0 a4 4 0 1 0 -8 0 M28 32 a4 4 0 1 0 8 0 a4 4 0 1 0 -8 0 M28 46 a4 4 0 1 0 8 0 a4 4 0 1 0 -8 0 M42 18 a4 4 0 1 0 8 0 a4 4 0 1 0 -8 0 M42 32 a4 4 0 1 0 8 0 a4 4 0 1 0 -8 0 M42 46 a4 4 0 1 0 8 0 a4 4 0 1 0 -8 0"
 }
};

const FIT_BY_KIND: Record<string, Record<string, IconDef>> = { top: TOP_FIT, outer: OUTER_FIT, dress: DRESS_FIT, skirt: SKIRT_FIT, pants: PANTS_FIT, shorts: SHORTS_FIT };
const LENGTH_BY_KIND: Record<string, Record<string, IconDef>> = { top: TOP_LENGTH, outer: OUTER_LENGTH, dress: DRESS_LENGTH, skirt: SKIRT_LENGTH, pants: PANTS_LENGTH, shorts: SHORTS_LENGTH };

/** 아이콘이 있는 속성 */
export const ICON_KEYS: OptionKey[] = ['pattern', 'length', 'fit', 'neckline', 'sleeve', 'heel_shape', 'toe_shape', 'boot_height', 'bag_shape'];

/** 속성 값 → 아이콘. 기장·핏은 옷 종류(상의·스커트 등)에 따라 다르게 그린다 */
export function iconFor(key: string, value: string | undefined, it?: Pick<Item, 'seg' | 'name' | 'attrs'>): IconDef | null {
  if (!value) return null;
  const kind = it ? kindOf(it) : 'top';
  const table: Record<string, IconDef> | undefined = {
    pattern: PATTERN, length: LENGTH_BY_KIND[kind], fit: FIT_BY_KIND[kind], neckline: NECK, sleeve: SLEEVE,
    heel_shape: HEEL, toe_shape: TOE, boot_height: BOOT, bag_shape: BAG,
  }[key];
  return table?.[value] ?? null;
}

/** 미리보기·검토용: 종류별 전체 목록 */
export const ICON_SETS = {
  '상의 핏': TOP_FIT, '상의 기장': TOP_LENGTH, '아우터 핏': OUTER_FIT, '아우터 기장': OUTER_LENGTH,
  '원피스 핏': DRESS_FIT, '원피스 기장': DRESS_LENGTH, '스커트 핏': SKIRT_FIT, '스커트 기장': SKIRT_LENGTH,
  '팬츠 핏': PANTS_FIT, '팬츠 기장': PANTS_LENGTH, '쇼츠 핏': SHORTS_FIT,
  무늬: PATTERN, 넥라인: NECK, 소매: SLEEVE, '굽 형태': HEEL, '앞코 형태': TOE, '부츠 높이': BOOT, '메는 방식': BAG,
};
