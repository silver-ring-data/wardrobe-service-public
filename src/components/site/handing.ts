type Job = { id: number; status: string; input: Record<string, unknown> };

/**
 * 결과에서 바로 맡기는 중인 일. job이 없으면 아직 전하는 중이고, was는 같은 의뢰를 다시 맡길 때 맡기기 전의 마지막 지난 결과(lastPast)다.
 * use는 만든 사진을 그대로 고른 것이다.
 * 새 의뢰는 목록에 있으면, 다시 맡긴 의뢰는 준비 중이거나 지난 결과가 하나 늘었으면 목록에 나타난 것이다
 */
export type Handing = { job?: number; was?: string; use?: boolean };
export const lastPast = (j: Pick<Job, 'input'>) => (Array.isArray(j.input.past) ? (j.input.past as { again?: string }[]).at(-1)?.again : undefined) ?? '';
export function handedIn(h: Handing, jobs: Job[]): boolean {
  const j = h.job == null ? undefined : jobs.find(x => x.id === h.job);
  return !!j && (h.was == null || j.status === 'pending' || j.status === 'running' || lastPast(j) !== h.was);
}
