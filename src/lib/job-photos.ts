// 의뢰를 지우거나 다시 맡길 때 함께 지울 사진을 고른다 (ai-jobs.ts의 dropUnused).

/** 지우려는 사진에서 지금 쓰고 있는 사진을 뺀다. 같은 사진은 한 번만 남긴다 */
export function unusedPhotos(paths: Iterable<string>, used: Iterable<string | null | undefined>): string[] {
  const keep = new Set(used);
  return [...new Set(paths)].filter(p => !keep.has(p));
}

/**
 * 의뢰를 지워도 남길 결과 사진. 「이 사진 쓰기」로 고른 사진은 지난 결과(input.past)에도 들어 있어,
 * 지난 결과를 지울 때 함께 지우면 진열 중인 상품컷 · 갤러리의 착용컷이 사라진다.
 * 아직 확인을 기다리는 상품컷(staged)은 쓰는 곳이 없으므로 남기지 않는다
 */
export function chosenPhotos(result: unknown, staged: string | null): string[] {
  const r = (result ?? {}) as { image?: unknown; before?: unknown };
  return [r.image, r.before].filter((p): p is string => typeof p === 'string' && !!p && p !== staged);
}
