import Link from 'next/link';
import type { Look } from '@/app/actions';
import { NAV } from './PageFade';

// 매장 입구(첫 화면). 1층 외관: 좌우 쇼윈도와 가운데 문.
// 쇼윈도에는 살롱(룩북)에서 「쇼윈도에 걸기」한 코디를 걸고, 모자라면 최근 착샷으로 채운다 (없으면 기본 쇼윈도 그림). 문으로 들어가면 부티크(옷장), 옆의 데스크로 가면 컨시어지.
const DEFAULT_WINDOWS = [
  { src: '/interiors/modular-window-left-v1.webp', alt: '버건디와 핑크 코디의 겨울 쇼윈도' },
  { src: '/interiors/modular-window-right-v1.webp', alt: '아이보리 코트 코디의 겨울 쇼윈도' },
];

export function Entrance({ looks, showcase = [] }: { looks: Look[]; showcase?: string[] }) {
  const withShot = looks.filter(l => l.src);
  const picked = showcase.map(id => withShot.find(l => l.id === id)).filter((l): l is Look => !!l);
  const shots = [...picked, ...withShot.filter(l => !picked.includes(l))].slice(0, 2);
  return (
    <main className="entrance">
      <div className="maison-building modular-building storefront">
        <div className="building-crown" aria-hidden="true"><span>Maison Eun</span></div>
        <section className="sketch-floor" data-floor={1} aria-label="매장 입구">
          <div className="sketch-floor-scene">
            {[0, 1].map(i => {
              const shot = shots[i];
              return (
                <div key={i} className={'building-window ' + (i ? 'is-right' : 'is-left')} data-shot={!!shot}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {shot ? <img src={shot.src} alt={`${shot.title} 착샷`} /> : <img src={DEFAULT_WINDOWS[i].src} alt={DEFAULT_WINDOWS[i].alt} />}
                  {shot && <Link transitionTypes={NAV} className="window-plate" href="/lookbook"><small>{picked.includes(shot) ? 'IN THE WINDOW' : 'THIS WEEK'}</small>{shot.title}</Link>}
                </div>
              );
            })}
            {/* 가운데 문: 부티크로 들어간다 */}
            <Link transitionTypes={NAV} className="building-door-glass entrance-door" href="/wardrobe" aria-label="부티크 둘러보기">
              <span>ENTER<small>부티크 둘러보기</small></span>
            </Link>
          </div>
        </section>
      </div>
      {/* 들어와서 고르기: 옷을 먼저 구경할지, 컨시어지 데스크에서 상담할지, 살롱에서 남겨 둔 룩을 볼지 */}
      <nav className="entrance-choices" aria-label="어디로 안내해 드릴까요">
        <Link transitionTypes={NAV} href="/wardrobe" className="entrance-choice">
          <span className="eyebrow">THE BOUTIQUE</span>
          <b>옷 먼저 둘러보기</b>
          <small>진열된 옷을 둘러보시고 Styling room에 담아 보세요.</small>
        </Link>
        <Link transitionTypes={NAV} href="/ai" className="entrance-choice">
          <span className="eyebrow">CONCIERGE DESK</span>
          <b>컨시어지에게 상담받기</b>
          <small>오늘의 코디, 착샷, 구매 상담을 도와 드려요.</small>
        </Link>
        <Link transitionTypes={NAV} href="/lookbook" className="entrance-choice">
          <span className="eyebrow">THE SALON</span>
          <b>살롱에서 룩 펼쳐 보기</b>
          <small>모아 두신 룩을 넘겨 보시고, 쇼윈도에 걸 룩을 골라 보세요.</small>
        </Link>
      </nav>
    </main>
  );
}
