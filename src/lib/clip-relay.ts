// 「옷장에 담기」 버튼이 연 탭(/wardrobe#clip=)이, 링크를 기다리는 컨시어지 상담 탭에 상품을 건넨다.
// 같은 브라우저의 같은 앱 주소끼리만 오가는 BroadcastChannel을 쓴다. 북마크 바에 설치된 버튼의 형식은 바꾸지 않는다.
// 순서: 버튼 탭이 ask → 기다리는 상담이 here(자기 id) → 버튼 탭이 먼저 답한 상담에 give. 답이 없으면 그 탭에서 컨시어지 새 상담의 「옷 추가」를 열어 상품을 첨부로 둔다(2026-12-16, 예전에는 새 옷 넣기 창).
import type { Clip } from './clip';

const CHANNEL = 'maison-clip';
/** 상담 탭의 답을 기다리는 시간 (뒤에 있는 탭도 메시지는 바로 받는다) */
const WAIT_MS = 600;
/** 버튼이 여는 탭의 이름 (src/lib/clip.ts의 bookmarklet) */
export const CLIP_TAB = 'maison-clip';

type Wire = { t: 'ask'; ask: string } | { t: 'here'; ask: string; id: string } | { t: 'give'; id: string; clip: Clip };
const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;

/** 기다리는 상담에 상품을 건넨다. 받은 상담이 있으면 true */
export function offerClip(clip: Clip): Promise<boolean> {
  if (typeof BroadcastChannel === 'undefined') return Promise.resolve(false);
  return new Promise(resolve => {
    const ch = new BroadcastChannel(CHANNEL), ask = uid();
    const end = (ok: boolean) => { clearTimeout(timer); ch.onmessage = null; setTimeout(() => ch.close(), 50); resolve(ok); };
    const timer = setTimeout(() => end(false), WAIT_MS);
    ch.onmessage = (e: MessageEvent<Wire>) => {
      if (e.data?.t !== 'here' || e.data.ask !== ask) return;
      ch.postMessage({ t: 'give', id: e.data.id, clip } satisfies Wire);
      end(true);
    };
    ch.postMessage({ t: 'ask', ask } satisfies Wire);
  });
}

/** 상담 탭: 링크를 기다리는 동안 상품을 받는다. 돌려준 함수로 그만둔다 */
export function awaitClip(take: (clip: Clip) => void): () => void {
  if (typeof BroadcastChannel === 'undefined') return () => {};
  const ch = new BroadcastChannel(CHANNEL), id = uid();
  ch.onmessage = (e: MessageEvent<Wire>) => {
    if (e.data?.t === 'ask') ch.postMessage({ t: 'here', ask: e.data.ask, id } satisfies Wire);
    else if (e.data?.t === 'give' && e.data.id === id) take(e.data.clip);
  };
  return () => ch.close();
}
