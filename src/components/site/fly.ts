// 컨시어지에서 요청을 맡기면 요청 창이 작은 카드로 줄어들며 그 방의 접수 자리로 날아간다.
// 날아간 자리에 실제 대기 행택이 생기므로, 맡긴 요청이 어디로 가는지 보인다.
// 움직임 CSS는 ai.css의 .svc-fly · .svc-room-intake[data-arrived]

/** 창 자리(from)에서 방(room: pressing · atelier · studio · private)의 접수 자리로 카드를 날린다 */
export function flyToRoom(from: DOMRect, room: string) {
  if (typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const line = document.querySelector<HTMLElement>(`.svc-room[data-room="${room}"] .svc-room-intake`);
  if (!line || !from.width || !from.height) return;
  const to = line.getBoundingClientRect();
  const size = 40;
  const card = document.createElement('div');
  card.className = 'svc-fly';
  card.setAttribute('aria-hidden', 'true');
  Object.assign(card.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px` });
  document.body.append(card);
  // 접수 자리의 오른쪽으로 가며 행택 크기로 줄어든다
  const dx = to.right - size - 16 - from.left, dy = to.top + (to.height - size) / 2 - from.top;
  const anim = card.animate([
    { transform: 'none', opacity: 1 },
    { transform: `translate(${dx}px, ${dy}px) scale(${size / from.width}, ${size / from.height})`, opacity: 1, offset: 0.85 },
    { transform: `translate(${dx}px, ${dy}px) scale(${size / from.width}, ${size / from.height})`, opacity: 0 },
  ], { duration: 700, easing: 'cubic-bezier(.3,.7,.2,1)' });
  anim.onfinish = anim.oncancel = () => {
    card.remove();
    // 도착한 접수 자리를 잠깐 밝힌다
    line.dataset.arrived = '';
    setTimeout(() => { delete line.dataset.arrived; }, 900);
  };
}
