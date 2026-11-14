'use client';
import type { CSSProperties, RefObject } from 'react';
import { floorOf } from '@/lib/wardrobe';
import { matchesFilter } from '@/lib/item-filter';
import { NormalizedImage } from './ProductImage';
import type { Api } from './types';

// 배경 원본의 백분율 좌표. 상품 수가 바뀌어도 진열 크기는 유지한다.
const bays = [
  { key: 'outer', label: '아우터', floor: 2, x: 18, y: 59.8, w: 18, h: 9.4, count: 5, segs: ['outer'] },
  { key: 'dress', label: '드레스 · 셋업', floor: 2, x: 41, y: 59.8, w: 18, h: 9.4, count: 5, segs: ['dress'] },
  { key: 'top', label: '상의', floor: 2, x: 65, y: 59.8, w: 17, h: 4.6, count: 5, segs: ['top'] },
  { key: 'bottom', label: '하의', floor: 2, x: 65, y: 64.5, w: 17, h: 4.7, count: 5, segs: ['bottom'] },
  { key: 'shoes', label: '슈즈', floor: 3, x: 16.5, y: 43.5, w: 31.5, h: 10.6, count: 8, segs: ['heels', 'casual'] },
  { key: 'bags', label: '백', floor: 3, x: 53.5, y: 43.5, w: 30.5, h: 10.6, count: 8, segs: ['bigbag', 'minibag'] },
  {"key":"hats","label":"모자","floor":4,"x":18,"y":31,"w":10,"h":8,"count":3,"segs":["belthat"],"types":["모자"]},
  {"key":"hair","label":"헤어 소품","floor":4,"x":30,"y":31,"w":8,"h":8,"count":6,"segs":["belthat"],"types":["헤어 소품","기타",""]},
  {"key":"belts","label":"벨트","floor":4,"x":40,"y":31.5,"w":9,"h":8,"count":3,"segs":["belthat"],"types":["벨트"]},
  {"key":"eyes","label":"안경 · 시계","floor":4,"x":51,"y":31,"w":9,"h":8,"count":6,"segs":["eyewatch"]},
  {"key":"scarves","label":"스카프 · 머플러","floor":4,"x":62,"y":31.5,"w":9,"h":8,"count":3,"segs":["scarfleg"],"types":["스카프","머플러"]},
  {"key":"legwear","label":"레그웨어","floor":4,"x":73,"y":31,"w":9,"h":8.5,"count":3,"segs":["scarfleg"],"types":["양말","스타킹","레그워머","기타",""]},
  {"key":"necklaces","label":"목걸이 · 초커","floor":5,"x":18,"y":15,"w":19,"h":12,"count":12,"segs":["jewel"],"types":["목걸이","초커"]},
  {"key":"earrings","label":"귀걸이 · 귀찌","floor":5,"x":43,"y":15,"w":14,"h":12,"count":12,"segs":["jewel"],"types":["귀걸이","귀찌","이어커프"]},
  {"key":"bracelets","label":"팔찌","floor":5,"x":63,"y":14.5,"w":18,"h":8,"count":6,"segs":["jewel"],"types":["팔찌"]},
  {"key":"jewelry","label":"반지 · 기타","floor":5,"x":63,"y":23,"w":18,"h":4.5,"count":6,"segs":["jewel"],"types":["반지","기타",""]},
];

// Percentages of the opening, measured against maison-facade-v3.png.
const positions: Record<string, [number, number, number, number]> = {
  outer: [9, 6, 26, 86], dress: [37.5, 6, 25, 86],
  top: [65, 6, 26, 40], bottom: [65, 50, 26, 42],
  shoes: [10, 10, 38, 82.5], bags: [52, 10, 38, 82.5],
  hats: [9, 10, 13, 82], hair: [23.5, 10, 12, 82],
  belts: [37, 8, 13, 72], eyes: [51.5, 8, 13, 72],
  scarves: [65.5, 22, 12.5, 68], legwear: [80, 27, 11, 63],
  necklaces: [10, 10, 25, 79], earrings: [38.5, 10, 23, 79],
  bracelets: [65, 10, 25, 55], jewelry: [65, 73, 25, 17],
};

const englishLabels: Record<string, string> = {
  outer: 'Outerwear', dress: 'Dresses & Sets', top: 'Tops & Bottoms',
  shoes: 'Shoes', bags: 'Bags', hats: 'Hats', hair: 'Hair Accessories',
  belts: 'Belts', eyes: 'Eyewear & Watches', scarves: 'Scarves', legwear: 'Legwear',
  necklaces: 'Necklaces & Chokers', earrings: 'Earrings & Ear Cuffs',
  bracelets: 'Bracelets & Rings',
};

export function Building({ api, stageRef }: { api: Api; stageRef: RefObject<HTMLDivElement | null> }) {
  const q = api.query.toLowerCase();
  const items = api.visible.filter(it => it.prepared && matchesFilter(it, api.boutiqueFilter) && (!q || [it.name, it.option, ...Object.values(it.attrs)].join(' ').toLowerCase().includes(q)));
  const focus = bays.find(bay => bay.key === api.expanded && englishLabels[bay.key]);
  return <div className="maison-building" id="store-content" ref={stageRef}>
    {[5,4,3,2,1].map(f => <section className="sketch-floor" id={'building-floor-' + f} key={f} data-floor={f}>
      <h2>{f}F <span>{({1:'The Showwindow',2:'Clothing',3:'Shoes & Bags',4:'Accessories',5:'Jewelry'} as Record<number,string>)[f]}</span></h2>
      <div className="sketch-floor-scene">
      <div className="building-category-labels">
        {bays.filter(bay => bay.floor === f && englishLabels[bay.key]).map(bay => {
          const [left, , width] = positions[bay.key];
          return <span key={bay.key} style={{ left: left + '%', width: width + '%' }}>
            <button type="button" className="building-label" data-expand={bay.key} aria-expanded={api.expanded === bay.key} title={`${englishLabels[bay.key]}만 모아 보기`} onClick={() => { api.setExpanded(api.expanded === bay.key ? null : bay.key); document.getElementById('building-floor-' + f)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}>
              {englishLabels[bay.key]}
            </button>
          </span>;
        })}
      </div>
      {bays.filter(bay => bay.floor === f).map(bay => {
      const group = items.filter(it => bay.segs.includes(it.seg) && (!bay.types || bay.types.includes(it.attrs.subtype || '')));
      const key = 'building-' + bay.key;
      const last = Math.max(0, Math.ceil(group.length / bay.count) - 1);
      const page = Math.min(last, Math.floor((api.offset[key] || 0) / bay.count));
      return <section key={key} className="building-bay" data-kind={bay.floor === 2 ? 'clothes' : 'objects'} data-bay={bay.key} aria-label={`${bay.floor}층 ${bay.label}`} style={{ left: positions[bay.key][0] + '%', top: positions[bay.key][1] + '%', width: positions[bay.key][2] + '%', height: positions[bay.key][3] + '%' } as CSSProperties}>
        <div className="building-products" style={{ '--capacity': bay.count, '--columns': bay.key === 'shoes' || bay.key === 'bags' ? 4 : 3 } as CSSProperties}>
          {group.slice(page * bay.count, (page + 1) * bay.count).map((it, i) => <button key={it.id} type="button" data-item={it.id} className="building-product" style={{ '--position': i } as CSSProperties} aria-label={`${it.name} 상세 보기`} title={it.name} onClick={e => api.openDetail(it.id, e.currentTarget)}>
            <NormalizedImage it={it} garments={floorOf(it) === 2} selected={api.isSelected(it.id)} />
          </button>)}
        </div>
        {last > 0 && <div className="building-pagination"><button aria-label={`${bay.label} 이전`} disabled={page === 0} onClick={() => api.moveRack(key, -1, group.length, bay.count)}>‹</button><span>{page + 1}/{last + 1}</span><button aria-label={`${bay.label} 다음`} disabled={page === last} onClick={() => api.moveRack(key, 1, group.length, bay.count)}>›</button></div>}
      </section>;
    })}
    {focus && focus.floor === f && <FocusedBay api={api} bayKey={focus.key} items={items} />}
    {/* 쇼윈도 파노라마 한 장을 문 양쪽 창에 나눠 보여 준다. */}
    {f === 1 && <>
      <div className="building-window is-left" aria-label="보유한 옷으로 꾸민 겨울 쇼윈도">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/interiors/showwindow-christmas-v1.webp" alt="보유 의류를 입은 겨울 쇼윈도 마네킹" />
      </div>
      <div className="building-window is-right" aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/interiors/showwindow-christmas-v1.webp" alt="" />
      </div>
      <div className="building-door-glass" aria-hidden="true" />
    </>}
      </div>
    </section>)}
  </div>;
}

// 이름표 하나가 여러 칸을 함께 가리키는 경우 (상의·하의, 팔찌·반지)
const labelGroups: Record<string, string[]> = { top: ['top', 'bottom'], bracelets: ['bracelets', 'jewelry'] };

/** 중분류 이름표를 누르면 그 층 진열장 위에 해당 칸만 모은 진열판을 띄운다. */
function FocusedBay({ api, bayKey, items }: { api: Api; bayKey: string; items: Api['visible'] }) {
  const members = bays.filter(bay => (labelGroups[bayKey] || [bayKey]).includes(bay.key));
  const group = items.filter(it => members.some(bay => bay.segs.includes(it.seg) && (!bay.types || bay.types.includes(it.attrs.subtype || ''))));
  const garments = members[0].floor === 2, capacity = garments ? 10 : 12, key = 'focus-' + bayKey;
  const last = Math.max(0, Math.ceil(group.length / capacity) - 1);
  const page = Math.min(last, Math.floor((api.offset[key] || 0) / capacity));
  const close = () => {
    api.setExpanded(null);
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`#store-content [data-expand="${bayKey}"]`)?.focus({ preventScroll: true }));
  };
  return <section className="building-focus" data-kind={garments ? 'clothes' : 'objects'} aria-label={`${englishLabels[bayKey]} 모아 보기`}
    onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }}>
    <header>
      <h3>{englishLabels[bayKey]} <small>{group.length}점</small></h3>
      <button type="button" className="building-focus-close" onClick={close}>전체 공간으로</button>
    </header>
    {group.length ? <div className="building-focus-grid">
      {group.slice(page * capacity, (page + 1) * capacity).map(it => <button key={it.id} type="button" data-item={it.id} className="building-product" aria-label={`${it.name} 상세 보기`} title={it.name} onClick={e => api.openDetail(it.id, e.currentTarget)}>
        <NormalizedImage it={it} garments={garments} selected={api.isSelected(it.id)} />
      </button>)}
    </div> : <p className="building-focus-empty">아직 이 칸에 진열한 옷이 없어요.</p>}
    {last > 0 && <div className="building-focus-pages">
      <button aria-label="이전 묶음" disabled={page === 0} onClick={() => api.moveRack(key, -1, group.length, capacity)}>‹</button>
      <span>{page + 1}/{last + 1}</span>
      <button aria-label="다음 묶음" disabled={page === last} onClick={() => api.moveRack(key, 1, group.length, capacity)}>›</button>
    </div>}
  </section>;
}
