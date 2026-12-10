// 결과를 담는 작업실별 틀 그림(public/interiors/concierge-mount-*-v1.webp, 260×332). 예전 컨시어지 리본과 참고자료 서랍의 「받은 결과」가 함께 쓴다.

/** 방마다 맡긴 일(wait)과 받은 결과(done)를 담는 틀 */
export const MOUNT_ART: Record<string, { wait: string; done: string }> = {
  pressing: { wait: 'press-hanger', done: 'press-hanger' }, atelier: { wait: 'atelier-order', done: 'atelier-bag' },
  studio: { wait: 'studio-polaroid', done: 'studio-print' }, private: { wait: 'private-card', done: 'private-card' },
};
/** 틀마다 사진 창의 [왼쪽, 위, 오른쪽, 아래] % (../wardrobe-handoff/claude.md) */
export const MOUNT_WIN: Record<string, [number, number, number, number]> = {
  'press-hanger': [8, 22, 92, 100], 'atelier-order': [26.2, 30.1, 56.2, 53.9], 'atelier-bag': [20, 34.9, 80, 90.1],
  'studio-polaroid': [16.2, 15.1, 83.8, 59.9], 'studio-print': [11.9, 12, 88.1, 78], 'private-card': [30, 22, 70, 55.1],
};
