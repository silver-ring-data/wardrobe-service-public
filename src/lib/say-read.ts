// 상담 첫마디에서 코디를 부탁하는 말인지, 입을 날과 사이즈를 낱말 규칙으로 읽는다. 앱 안에서는 AI를 부르지 않는다 (docs/adr/0001).
// 확실하지 않으면 읽지 않고 상담에서 여쭤본다. 잘못 읽은 날은 날씨 · 일정까지 틀리게 가져온다.

const shift = (day: string, n: number) => { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
/** 월요일부터 센 요일 (월 0 … 일 6) */
const weekday = (day: string) => (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;

/** 글에 적힌 입을 날 (YYYY-MM-DD). today도 같은 모양이다. 읽지 못하거나 지난 날이면 undefined */
export function sayDay(text: string, today: string): string | undefined {
  if (/모레/.test(text)) return shift(today, 2);
  if (/내일/.test(text)) return shift(today, 1);
  if (/오늘/.test(text)) return today;
  const md = text.match(/(\d{1,2})\s*월\s*(\d{1,2})\s*일/);
  if (md) {
    const at = (y: number) => `${y}-${md[1].padStart(2, '0')}-${md[2].padStart(2, '0')}`, y = Number(today.slice(0, 4));
    const day = at(y) < today ? at(y + 1) : at(y);
    return Number(md[1]) >= 1 && Number(md[1]) <= 12 && !Number.isNaN(Date.parse(day)) && shift(day, 0) === day ? day : undefined;
  }
  const name = text.match(/([월화수목금토일])요일/)?.[1], weekend = /주말/.test(text);
  if ((!name && !weekend) || /지난|저번/.test(text)) return undefined;
  const want = name ? '월화수목금토일'.indexOf(name) : 5, now = weekday(today);
  const week = /다다음\s*주/.test(text) ? 2 : /(다음|담)\s*주/.test(text) ? 1 : undefined;
  if (week != null) return shift(today, want - now + 7 * week);
  // 일요일에 말하는 「주말」은 오늘이다
  if (weekend && !name && now === 6) return today;
  if (/이번\s*주(?!말)/.test(text) && want < now) return undefined;
  return shift(today, (want - now + 7) % 7);
}

/** 코디를 짜 달라는 말인지. 「하객룩 추천해 줘」처럼 코디라는 말이 없어도 받는다. 룩북 이야기나 「이 룩 어때?」는 아니다 */
export const wantsLook = (text: string) => /코디|뭐 입|입을|입고 싶|차림|조합/.test(text) || /룩(?!북)\s*(?:을|를|도|좀|하나|한 벌|\s)*(?:추천|골라|제안|권해|짜|맞춰|부탁)/.test(text);

/** 글에 적힌 사이즈. 값(32만 원) · 길이 · 시각처럼 단위가 붙은 숫자는 사이즈로 읽지 않는다 */
export function saySize(text: string): string | undefined {
  return text.match(/\b(XS|S|M|L|XL|FREE)\b/)?.[1]
    ?? text.match(/(?<![\d.,])(\d{2,3})(?![\d.,]*\d)(?!\s*(?:만|천|원|%|퍼센트|cm|mm|센티|시|분|일|월|년|살(?![까지래게])|대|명|개|번|벌|도|주|박))/)?.[1];
}
