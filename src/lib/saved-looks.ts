// 보관한 코디: 아직 착용컷이 없는 룩. 룩북에는 착용컷이 있는 룩만 싣고(docs/adr/0012), 이 룩들은 갤러리의 「보관한 코디」에서 본다.

type Saved = { id: string; item_ids?: number[] | null; extras?: { name: string }[] | null };
const keyOf = (ids: number[] | null | undefined, extras: { name: string }[] | null | undefined) =>
  [[...new Set(ids ?? [])].sort((a, b) => a - b).join(), (extras ?? []).map(e => e.name).sort().join()].join('|');

/** 새 착용컷과 입은 옷이 똑같은 보관한 코디. 있으면 새 룩을 만들지 않고 그 코디에 착용컷을 붙인다 */
export function savedTwin<T extends Saved>(saved: T[], ids: number[], extras?: { name: string }[] | null): T | undefined {
  return ids.length ? saved.find(l => keyOf(l.item_ids, l.extras) === keyOf(ids, extras)) : undefined;
}
