// 외부(ChatGPT·자동 등록)에서 받은 속성 중 정해진 선택지에 맞는 값만 남긴다.
// 브라우저·서버·자동 등록 스크립트가 함께 쓰므로 서버 전용 모듈을 불러오지 않는다.
import { ATTR_OPTIONS, isMulti, joinValues, optionValues, type OptionKey } from './attr-options';
import type { Item } from './wardrobe';
import { cleanCm, FIT_REF_KEY, MEASURE_KEYS } from './measures';

export const OPTION_KEYS = Object.keys(ATTR_OPTIONS) as OptionKey[];
/** 선택지 없이 짧은 글로 적는 속성 (굽 높이 7cm, 셋업 구성, 구매 사이즈 등) */
export const FREE_KEYS = ['heel_height', 'set_pieces', 'purchase_size'] as const;

/** 선택지 밖 값은 dropped로 돌려준다. 빈 문자열은 삭제 표시로 둔다 */
export function cleanAttrs(input: Record<string, string | undefined>, ctx: Pick<Item, 'seg' | 'name' | 'attrs'>) {
  const out: Record<string, string> = {}, dropped: string[] = [];
  for (const [key, raw] of Object.entries(input)) {
    if (raw === undefined) continue;
    const value = raw.trim();
    if (key === 'notes') { out.notes = value.slice(0, 300); continue; }
    // 실측(cm)과 기준 옷 표시 (src/lib/measures.ts). 숫자가 아니면 버린다
    if ((MEASURE_KEYS as readonly string[]).includes(key)) { const cm = cleanCm(value); if (cm || !value) out[key] = cm; else dropped.push(`${key}=${value}`); continue; }
    if (key === FIT_REF_KEY) { out[key] = /^(1|true|예|네)$/i.test(value) ? '1' : ''; continue; }
    // 구매 사이즈의 free는 저장된 다른 옷과 같이 FREE로 맞춘다
    if ((FREE_KEYS as readonly string[]).includes(key)) { out[key] = (key === 'purchase_size' && /^free$/i.test(value) ? 'FREE' : value).slice(0, 60); continue; }
    if (!OPTION_KEYS.includes(key as OptionKey)) { dropped.push(key); continue; }
    if (!value) { out[key] = ''; continue; }
    const k = key as OptionKey, allowed = optionValues(k, ctx);
    if (isMulti(k)) {
      const parts = value === '사계절' && k === 'season' ? [...allowed] : value.split(/[,·]/).map(s => s.trim());
      const kept = allowed.filter(v => parts.includes(v));
      if (kept.length) out[k] = joinValues(k, kept);
      if (kept.length < parts.length) dropped.push(`${k}=${parts.filter(p => !kept.includes(p)).join('/')}`);
    } else if (allowed.includes(value)) out[k] = value;
    else dropped.push(`${k}=${value}`);
  }
  return { attrs: out, dropped };
}
