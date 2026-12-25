import { Suspense, type CSSProperties } from 'react';
import Link from 'next/link';
import { getRole } from '@/lib/auth-server';
import { getAiStatus } from '@/app/ai-job-actions';
import { ParkClock, WeatherBoard, WeatherPreview, WeatherScene } from './EntranceWeather';
import { StaffWalk } from './EntranceStaff';
import { NAV } from './PageFade';
import { NightStars } from './NightStars';
import { TourInvite } from './TourInvite';
import '@/styles/tour.css';

// 매장 입구(첫 화면): 아이보리 벽지 위 돌바닥에 매장 건물을 정면으로 세우고, 양옆에 울타리 · 수풀 화단을 줄지어 둔다.
// 벤치는 가로등 옆에 하나씩 두어 입구를 막지 않는다. 구름은 크기를 달리해 건물 뒤로 한쪽으로 흐르고,
// 차양 물결 자락과 나뭇잎은 바람에 살랑인다. 그림은 살롱 · 컨시어지와 같은 팔레트로 그렸다. 양옆 여백에 층 안내를 단다.
// 건물은 서비스의 안내도다: 옥상 온실 = 살롱(룩북), 2~5층 = 옷장의 각 층, 1층 = 컨시어지.
// 왼쪽 나무 앞 돌바닥에는 지금 시각을 가리키는 공원 기둥 시계가, 왼쪽 벤치 바깥 옆에는 지역 · 날씨 · 기온을 적은 날씨 안내판이 선다(EntranceWeather.tsx).
// 층 안내와 건물의 그 층은 같은 곳으로 가고, 어느 쪽에 마우스를 올려도 둘이 함께 밝아진다.
// 건물 뒤 양옆에는 작업자 넷의 작은 집이 있고, 작업실이 닫혀 있으면 작업자들이 입구 돌바닥을 오간다(EntranceStaff.tsx).
// 건물 창은 늘 켜 두고(밤에 작업실이 닫혀 있으면 1층만 끈다), 밤에는 가로등 · 안내판에, 작업실이 닫혀 있으면 작업자 집 창에 불이 켜지고, 계절에 따라 나무 잎과 가을 낙엽이 바뀐다.
const ART = '/interiors/';

/** 작업실이 닫혀 있으면(설정의 작업실 스위치를 끔) 작업자들이 입구에 나온다. 상태를 읽지 못하면(로컬 모드 · 로그인 전) 나오지 않는다 */
async function WorkshopStaff() {
  const status = await getAiStatus().catch(() => null);
  return <StaffWalk closed={status?.enabled === false} />;
}

/** 작업자 넷의 집: 장면 양쪽 끝 뒷줄(나무 앞, 울타리 뒤)에 둘씩 마주 보게 둔다. x는 장면 가운데에서 집 가운데까지(cqh). 작업실이 닫혀 있으면 창 불빛을 겹친다 */
const HOUSES = [
  { key: 'squirrel', x: -88 },
  { key: 'fox', x: -74.5 },
  { key: 'raccoon', x: 74.5 },
  { key: 'owl', x: 88 },
] as const;

/** 날씨 미리보기 버튼은 주인에게만 보인다. 쿠키를 읽으므로 장면과 따로 Suspense 안에서 그린다 */
async function OwnerWeatherPreview() {
  return (await getRole()) === 'owner' ? <WeatherPreview /> : null;
}

// 구름: 두 모양(a 큰 구름 · b 납작한 구름, entrance-cloud-{a,b}-v2)을 크기 · 높이 · 빠르기를 섞어 띄운다.
// flip은 좌우를 뒤집어 같은 구름이 달라 보이게 한다.
// top · size는 장면 높이(cqh), sec는 화면을 한 번 건너는 시간, at은 처음 자리를 흩기 위한 시작 지점(초).
// on: 맑은 날에도 띄우는 작은 구름(always) · 흐림 · 비 · 눈에 더하는 구름(dull) · 흐린 날에만 더하는 구름(cloudy). 보이고 숨기는 것은 building.css가 data-sky로 정한다
const CLOUDS: { kind: 'a' | 'b'; flip?: boolean; top: number; size: number; sec: number; at: number; on: 'always' | 'dull' | 'cloudy' }[] = [
  { kind: 'a', top: 2, size: 22, sec: 260, at: 40, on: 'dull' },
  { kind: 'b', top: 24, size: 11, sec: 190, at: 120, flip: true, on: 'always' },
  { kind: 'b', top: 40, size: 15, sec: 220, at: 170, on: 'dull' },
  { kind: 'a', top: 12, size: 15, sec: 240, at: 210, flip: true, on: 'dull' },
  { kind: 'b', top: 55, size: 9, sec: 170, at: 60, on: 'always' },
  { kind: 'a', top: 30, size: 20, sec: 250, at: 5, on: 'cloudy' },
  { kind: 'a', top: -2, size: 18, sec: 230, at: 130, flip: true, on: 'cloudy' },
  { kind: 'b', top: 8, size: 17, sec: 210, at: 85, on: 'cloudy' },
];

type Floor = { key: string; no: string; name: string; desc: string; href: string; side: 'left' | 'right' };
// 위에서 아래 순서. 옷장 층 이름은 ITEM_FLOORS(src/lib/wardrobe.ts)와 같다
const FLOORS: Floor[] = [
  { key: 'salon', no: '6', name: 'THE GALLERY', desc: '룩 전시', href: '/lookbook', side: 'left' },
  { key: 'f5', no: '5', name: 'JEWELLERY', desc: '주얼리', href: '/wardrobe#floor-5', side: 'right' },
  { key: 'f4', no: '4', name: 'ACCESSORIES', desc: '패션 소품', href: '/wardrobe#floor-4', side: 'left' },
  { key: 'f3', no: '3', name: 'SHOES & BAGS', desc: '슈즈 · 백', href: '/wardrobe#floor-3', side: 'right' },
  { key: 'f2', no: '2', name: 'CLOTHES', desc: '의류', href: '/wardrobe#floor-2', side: 'left' },
  { key: 'concierge', no: '1', name: 'CONCIERGE', desc: '상담', href: '/ai', side: 'right' },
];

/** 계절별 잎 그림 (여름은 화단 초록으로 색을 맞춘 판) */
const LEAVES = { summer: 'v4-hedge', spring: 'spring-v1', autumn: 'autumn-v1' } as const;

/**
 * 나무: 줄기 위에 잎 덩어리 셋을 겹쳐, 잎마다 따로 살랑인다. 봄 · 가을은 그 계절의 잎으로 바꾸고(data-s),
 * 겨울과 눈 오는 날은 잎을 빼고 겨울 줄기로, 눈 오는 날에는 그 위에 눈을 얹는다. 쓰지 않는 계절의 그림은 받지 않는다(loading="lazy")
 */
function Tree({ side }: { side: 'left' | 'right' }) {
  return (
    <span className={`plan-tree is-${side}`} aria-hidden>
      <img data-s="trunk" src={`${ART}entrance-tree-trunk-summer-v2-oak.webp`} alt="" loading="lazy" draggable={false} />
      {(Object.keys(LEAVES) as (keyof typeof LEAVES)[]).map(season => (['a', 'b', 'c'] as const).map(k => (
        <img key={season + k} data-s={season} className={`is-${k}`} src={`${ART}entrance-tree-leaves-${k}-${LEAVES[season]}.webp`} alt="" loading="lazy" draggable={false} />
      )))}
      <img data-s="winter" src={`${ART}entrance-tree-trunk-winter-v2-oak.webp`} alt="" loading="lazy" draggable={false} />
      <img data-s="snow" src={`${ART}entrance-tree-trunk-winter-v2-snow.webp`} alt="" loading="lazy" draggable={false} />
    </span>
  );
}

export function Entrance() {
  return (
    <main className="entrance-plan" aria-label="매장 입구">
      <NightStars />
      {CLOUDS.map((c, i) => (
        <span key={i} className={`plan-cloud is-${c.kind}${c.flip ? ' is-flip' : ''}`} data-on={c.on} aria-hidden
          style={{ '--top': `${c.top}cqh`, '--base-size': `${c.size}cqh`, animationDuration: `${c.sec}s`, animationDelay: `-${c.at}s` } as CSSProperties} />
      ))}
      <span className="plan-ground" aria-hidden />
      {/* 정원: 건물 양옆으로 나무 · 울타리 · 수풀 화단을 뒤에서 앞 순서로 쌓는다 */}
      <Tree side="left" />
      <Tree side="right" />
      {HOUSES.map(h => [
        <img key={h.key} className="plan-house" src={`${ART}entrance-house-${h.key}-v2.webp`} style={{ left: `calc(50% + ${h.x}cqh)` }} alt="" aria-hidden draggable={false} />,
        // 창 불빛: 장면의 어둡기를 받지 않도록 집 밖에 같은 자리로 겹친다
        <img key={h.key + '-lit'} className="plan-house plan-lit" src={`${ART}entrance-house-${h.key}-v2-lit.webp`} style={{ left: `calc(50% + ${h.x}cqh)` }} alt="" aria-hidden loading="lazy" draggable={false} />,
      ])}
      <span className="plan-fence is-left" aria-hidden />
      <span className="plan-fence is-right" aria-hidden />
      <span className="plan-hedge is-left" aria-hidden />
      <span className="plan-hedge is-right" aria-hidden />
      {/* 공원 기둥 시계: 가로등과 한 짝인 무광 오크 시계를 왼쪽 나무 앞에 세운다 */}
      <ParkClock />
      <img className="plan-prop plan-lamp is-left" src={`${ART}entrance-lamp-v1-oak.webp`} alt="" draggable={false} />
      <img className="plan-prop plan-lamp is-right" src={`${ART}entrance-lamp-v1-oak.webp`} alt="" draggable={false} />
      <img className="plan-prop plan-lamp is-left plan-snow" src={`${ART}entrance-lamp-v1-snow.webp`} alt="" loading="lazy" draggable={false} />
      <img className="plan-prop plan-lamp is-right plan-snow" src={`${ART}entrance-lamp-v1-snow.webp`} alt="" loading="lazy" draggable={false} />
      {/* 불 켜는 때의 가로등 불빛: 장면의 어둡기를 받지 않고 따로 빛난다 */}
      <img className="plan-prop plan-lamp is-left plan-lit" src={`${ART}entrance-lamp-v1-lit.webp`} alt="" loading="lazy" draggable={false} />
      <img className="plan-prop plan-lamp is-right plan-lit" src={`${ART}entrance-lamp-v1-lit.webp`} alt="" loading="lazy" draggable={false} />
      <div className="plan-building">
        <img src={`${ART}entrance-boutique-v2-pump.webp`} alt="Maison Eun 매장 건물" draggable={false} />
        <img className="plan-snow" src={`${ART}entrance-boutique-v2-snow.webp`} alt="" loading="lazy" draggable={false} />
        <img className="plan-lit" src={`${ART}entrance-boutique-v2-lit.webp`} alt="" loading="lazy" draggable={false} />
        <span className="plan-awning-shade" aria-hidden />
        <img className="plan-valance" src={`${ART}entrance-awning-valance-v1.webp`} alt="" draggable={false} />
        {FLOORS.map(f => (
          <Link key={f.key} transitionTypes={NAV} className={`plan-spot is-${f.key}`} href={f.href} aria-label={`${f.no}F ${f.name} · ${f.desc}`} />
        ))}
      </div>
      <img className="plan-prop plan-planter is-left" src={`${ART}entrance-planter-v1.webp`} alt="" draggable={false} />
      <img className="plan-prop plan-planter is-right" src={`${ART}entrance-planter-v1.webp`} alt="" draggable={false} />
      <img className="plan-prop plan-bench is-left" src={`${ART}entrance-bench-v1-oak.webp`} alt="" draggable={false} />
      <img className="plan-prop plan-bench is-right" src={`${ART}entrance-bench-v1-oak.webp`} alt="" draggable={false} />
      {/* 눈 오는 날의 쌓인 눈: 같은 자리 · 같은 크기로 겹치고, 그 날에만 보인다(loading="lazy"라 숨어 있는 동안은 받지 않는다) */}
      <img className="plan-prop plan-planter is-left plan-snow" src={`${ART}entrance-planter-v1-snow.webp`} alt="" loading="lazy" draggable={false} />
      <img className="plan-prop plan-planter is-right plan-snow" src={`${ART}entrance-planter-v1-snow.webp`} alt="" loading="lazy" draggable={false} />
      <img className="plan-prop plan-bench is-left plan-snow" src={`${ART}entrance-bench-v1-snow.webp`} alt="" loading="lazy" draggable={false} />
      <img className="plan-prop plan-bench is-right plan-snow" src={`${ART}entrance-bench-v1-snow.webp`} alt="" loading="lazy" draggable={false} />
      <WeatherBoard />
      <Suspense fallback={null}><WorkshopStaff /></Suspense>
      <WeatherScene />
      <TourInvite />
      <Suspense fallback={null}><OwnerWeatherPreview /></Suspense>
      {FLOORS.map(f => (
        <Link key={f.key} transitionTypes={NAV} className={`plan-note is-${f.key} is-${f.side}`} href={f.href} tabIndex={-1} aria-hidden>
          <span className="plan-note-text">
            <b><i>{f.no === '6' ? 'RF' : `${f.no}F`}</i>{f.name}</b>
            <small>{f.desc}</small>
          </span>
          <span className="plan-note-line" />
        </Link>
      ))}
    </main>
  );
}
