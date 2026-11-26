/**
 * 담당 스타일리스트의 성향. 내 정보에서 기본 담당을 정하고, 상담마다 바꿀 수 있다.
 * 내 정보(profile 데이터)의 `stylist` 키에 저장한다. 실제로는 작업자 프롬프트(TONE 등)로 넘어가 답장의 말투와 고르는 기준이 된다.
 */
export type Tone = 'polite' | 'casual';
export type Stylist = { mark: string; tone: Tone; field: string; fit: string; tries: string; budget: string };

export const TONE_LABEL: Record<Tone, string> = { polite: '존댓말', casual: '반말' };
export const FIELDS = ['두루두루', '오피스 · 포멀', '캐주얼 · 주말', '미니멀'];
export const FITS = ['내 사이즈대로 편하게', '사이즈와 핏 균형', '조금 무리해도 핏이 예쁘게'];
export const TRIES = ['익숙한 것 위주', '가끔 새로운 것', '과감하게'];
/** 가격 기준: 구매 판정 · 비교에서 무엇을 먼저 보는지 */
export const BUDGETS = ['가성비 먼저', '가격과 소재 균형', '소재 · 품질 먼저'];

/** 이름 붙은 담당. 첫 번째(모든 축이 가운데인 기본 담당)가 처음 쓰는 사람의 기본값이다. 세부 축은 「맞춤」에서 바꾼다 */
export const STYLISTS: (Stylist & { key: string; name: string })[] = [
  { key: 'e', name: '두루 맞춰 주는 기본 담당', mark: 'E', tone: 'polite', field: '두루두루', fit: '사이즈와 핏 균형', tries: '가끔 새로운 것', budget: '가격과 소재 균형' },
  { key: 'm', name: '정중한 오피스 담당', mark: 'M', tone: 'polite', field: '오피스 · 포멀', fit: '내 사이즈대로 편하게', tries: '익숙한 것 위주', budget: '소재 · 품질 먼저' },
  { key: 'j', name: '편한 친구 같은 캐주얼 담당', mark: 'J', tone: 'casual', field: '캐주얼 · 주말', fit: '조금 무리해도 핏이 예쁘게', tries: '가끔 새로운 것', budget: '가성비 먼저' },
  { key: 's', name: '과감한 미니멀 담당', mark: 'S', tone: 'polite', field: '미니멀', fit: '조금 무리해도 핏이 예쁘게', tries: '과감하게', budget: '가격과 소재 균형' },
];

/** 맞춤에서 고르는 축: [이름, 선택지, 키] */
export const STYLIST_AXES: [string, string[], Exclude<keyof Stylist, 'mark'>][] = [
  ['말투', Object.keys(TONE_LABEL), 'tone'], ['담당 분야', FIELDS, 'field'], ['핏 기준', FITS, 'fit'], ['시도 정도', TRIES, 'tries'], ['가격 기준', BUDGETS, 'budget'],
];
export const axisLabel = (key: keyof Stylist, v: string) => key === 'tone' ? TONE_LABEL[v as Tone] : v;
export const sameStylist = (a: Stylist, b: Stylist) => STYLIST_AXES.every(([, , k]) => a[k] === b[k]) && a.mark === b.mark;
/** 저장된 값이 없거나 깨졌으면 첫 담당으로 */
export const readStylist = (v: unknown): Stylist => {
  const s = v as Partial<Stylist> | undefined;
  return s && s.mark && s.tone ? { ...STYLISTS[0], ...s } as Stylist : STYLISTS[0];
};

/**
 * 상담에서 알게 된 정보(치수 · 취향)를 내 정보에 적는 방식. 내 정보(profile 데이터)의 `consult_memory` 키 (docs/adr/0017).
 * ask: 바뀔 때 물어보기(기본) · auto: 바로 적고 되돌리기 · off: 적지 않기
 */
export type MemoryMode = 'ask' | 'auto' | 'off';
export const MEMORY_MODES: [MemoryMode, string, string][] = [
  ['ask', '바뀔 때 물어보기', '「몸무게 55 → 52로 적어 둘까요?」처럼 여쭤보고, 네를 누르면 적어요.'],
  ['auto', '바로 적기', '바로 적고, 상담 화면에서 되돌릴 수 있어요.'],
  ['off', '적지 않기', '그 상담 안에서만 참고하고 내 정보에는 남기지 않아요.'],
];
/** 저장값을 읽는다. 예전 켜기/끄기 값은 true → 바로 적기, false → 적지 않기 */
export const readMemory = (v: unknown): MemoryMode =>
  v === true ? 'auto' : v === false ? 'off' : MEMORY_MODES.some(([k]) => k === v) ? v as MemoryMode : 'ask';
