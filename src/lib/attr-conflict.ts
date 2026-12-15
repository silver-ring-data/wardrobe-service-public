// 수선 요청과 옷 정보가 부딪히는 항목 (이슈 #288).
// 작업자가 고칠 점을 읽고 찾아 실패로 알리고(input.conflict), 주인은 옷 정보를 고치거나 요청대로 함께 고쳐 다시 맡긴다.
// 작업자가 바로 불러 쓰므로 `@/` 경로를 쓰지 않는다.
import { ATTR_OPTIONS, type AttrOption } from './attr-options';

/** key: 옷 속성 이름, now: 옷 정보의 값, asked: 요청한 값 (둘 다 그 속성의 선택지) */
export type AttrConflict = { key: string; label: string; now: string; asked: string };

const OPTIONS = ATTR_OPTIONS as Record<string, AttrOption>;

/** 값을 하나만 고르는 속성 중 옷 정보에 값이 있는 것. 요청과 견줄 후보다 */
export function conflictKeys(attrs: Record<string, string | undefined>): string[] {
  return Object.keys(OPTIONS).filter(k => !OPTIONS[k].multi && attrs[k] && OPTIONS[k].values.includes(String(attrs[k])));
}

/** 받은 값을 거른다: 선택지에 있는 값이고 지금 값과 다른 것만, 속성마다 하나, 최대 4개 */
export function cleanConflict(raw: unknown, attrs?: Record<string, string | undefined>): AttrConflict[] {
  const seen = new Set<string>();
  return (Array.isArray(raw) ? raw : []).flatMap((c): AttrConflict[] => {
    const key = String(c?.key ?? ''), asked = String(c?.asked ?? '').trim();
    const opt = OPTIONS[key];
    if (!opt || opt.multi || seen.has(key) || !opt.values.includes(asked)) return [];
    const now = String(attrs ? attrs[key] ?? '' : c?.now ?? '');
    if (!now || now === asked) return [];
    seen.add(key);
    return [{ key, label: opt.label, now, asked }];
  }).slice(0, 4);
}

/** 실패 까닭 문구. 예: 요청하신 내용이 옷 정보와 달라요: 기장 미디 → 미니. */
export function conflictMessage(conflict: AttrConflict[]): string {
  const rows = conflict.map(c => `${c.label} ${c.now} → ${c.asked}`).join(' · ');
  return `요청하신 내용이 옷 정보와 달라요: ${rows}. 옷 정보를 먼저 고쳐 주시거나, 「옷 정보도 고치고 다시 맡기기」를 누르시면 요청대로 함께 고쳐 드릴게요.`;
}
