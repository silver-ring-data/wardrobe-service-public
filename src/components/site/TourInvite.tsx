'use client';
import { useState, useSyncExternalStore } from 'react';
import { KEYS, readLS, writeLS } from '@/components/wardrobe/storage';
import { PLACES, SPOTS } from './tour-spots';
import { TourSpot } from './TourSpot';

const CHANGED = 'maison:tour-asked';
const subscribe = (cb: () => void) => { window.addEventListener(CHANGED, cb); return () => window.removeEventListener(CHANGED, cb); };
const answered = () => { writeLS(KEYS.tour, true); window.dispatchEvent(new Event(CHANGED)); };

/**
 * 입구의 매장 안내 권유. 이 브라우저에서 처음이면 카드로 묻고, 한 번 답한 뒤에는 작은 버튼만 둔다.
 * 안내받기를 누르면 입구와 메뉴를 먼저 소개하고 1층 컨시어지로 간다. 앞서 하던 것이 남지 않게 화면을 새로 연다
 */
export function TourInvite() {
  // 저장값은 브라우저에만 있으므로 서버에서는 그리지 않는다
  const asked = useSyncExternalStore<boolean | null>(subscribe, () => readLS(KEYS.tour, false), () => null);
  const [telling, setTelling] = useState(false);
  if (asked === null) return null;
  const begin = () => {
    answered();
    // 뒤로 가기로 이 화면이 그대로 되살아나도 소개가 다시 뜨지 않게 닫아 둔다
    setTelling(false);
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- 지난 안내의 상태를 비우려고 일부러 새로 연다
    location.assign('/tour/ai');
  };
  if (telling) return <TourSpot spots={SPOTS.door} place={PLACES.door} go="1층으로 가기" onEnd={begin} onLeave={() => { answered(); setTelling(false); }} />;
  const start = (cls: string, label: string) => <button type="button" className={cls} onClick={() => setTelling(true)}>{label}</button>;
  if (asked) return start('plan-preview-toggle tour-again', '매장 안내');
  return (
    <aside className="tour-card tour-invite" aria-label="매장 안내">
      <span className="tour-face" aria-hidden />
      <div className="tour-said">
        <strong>어서 오세요. 처음 오셨나요?</strong>
        <p>새 옷 한 벌로 코디를 추천받고, 내일 입을 옷으로 달력에 걸기까지 해 보실 수 있어요. 예시라 내 옷장에는 아무것도 저장되지 않아요.</p>
      </div>
      <div className="tour-go">
        {start('button primary', '안내받기')}
        <button type="button" className="button" onClick={answered}>혼자 둘러보기</button>
      </div>
    </aside>
  );
}
