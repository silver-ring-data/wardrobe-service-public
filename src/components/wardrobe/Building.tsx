'use client';
import { useState, type CSSProperties, type RefObject } from 'react';
import { floorOf } from '@/lib/wardrobe';
import { matchesFilter } from '@/lib/item-filter';
import { sortItems } from '@/lib/item-sort';
import { NormalizedImage } from './ProductImage';
import type { Api } from './types';

// 배경 원본의 백분율 좌표. 상품 수가 바뀌어도 진열 크기는 유지한다.
const bays = [
  { key: 'outer', label: '아우터', floor: 2, x: 18, y: 59.8, w: 18, h: 9.4, count: 5, segs: ['outer'] },
  { key: 'dress', label: '드레스 · 셋업', floor: 2, x: 41, y: 59.8, w: 18, h: 9.4, count: 5, segs: ['dress'] },
  { key: 'top', label: '상의', floor: 2, x: 65, y: 59.8, w: 17, h: 4.6, count: 8, segs: ['top'] },
  { key: 'bottom', label: '하의', floor: 2, x: 65, y: 64.5, w: 17, h: 4.7, count: 8, segs: ['bottom'] },
  { key: 'shoes', label: '슈즈', floor: 3, x: 16.5, y: 43.5, w: 31.5, h: 10.6, count: 8, segs: ['heels', 'casual'] },
  { key: 'bags', label: '백', floor: 3, x: 53.5, y: 43.5, w: 30.5, h: 10.6, count: 8, segs: ['bigbag', 'minibag'] },
  {"key":"hats","label":"모자","floor":4,"x":18,"y":31,"w":10,"h":8,"count":3,"segs":["belthat"],"types":["모자"]},
  {"key":"hair","label":"헤어 소품","floor":4,"x":30,"y":31,"w":8,"h":8,"count":9,"segs":["belthat"],"types":["헤어 소품","기타",""]},
  {"key":"belts","label":"벨트","floor":4,"x":40,"y":31.5,"w":9,"h":8,"count":3,"segs":["belthat"],"types":["벨트"]},
  {"key":"eyes","label":"안경 · 시계","floor":4,"x":51,"y":31,"w":9,"h":8,"count":6,"segs":["eyewatch"]},
  {"key":"scarves","label":"스카프 · 머플러","floor":4,"x":62,"y":31.5,"w":9,"h":8,"count":4,"segs":["scarfleg"],"types":["스카프","머플러"]},
  {"key":"legwear","label":"레그웨어","floor":4,"x":73,"y":31,"w":9,"h":8.5,"count":4,"segs":["scarfleg"],"types":["양말","스타킹","레그워머","기타",""]},
  {"key":"necklaces","label":"목걸이 · 초커","floor":5,"x":18,"y":15,"w":19,"h":12,"count":12,"segs":["jewel"],"types":["목걸이","초커"]},
  {"key":"earrings","label":"귀걸이 · 귀찌","floor":5,"x":43,"y":15,"w":14,"h":12,"count":12,"segs":["jewel"],"types":["귀걸이","귀찌","이어커프"]},
  {"key":"bracelets","label":"팔찌","floor":5,"x":63,"y":14.5,"w":18,"h":8,"count":6,"segs":["jewel"],"types":["팔찌"]},
  {"key":"jewelry","label":"반지 · 기타","floor":5,"x":63,"y":23,"w":18,"h":4.5,"count":6,"segs":["jewel"],"types":["반지","기타",""]},
];

// 층마다 한 벌 폭과 간격을 정하고, 칸에 들어가는 수는 칸 너비에서 계산한다 (칸이 넓어지거나 좁아지면 자동으로 맞춰진다)
// - 2층 옷: 상의 칸에 9벌이 들어가는 폭·간격이 기준. 한 벌 폭은 상의 칸의 30%.
//   칸 너비는 칸마다 기본으로 거는 벌수(FLOOR2_BASE)가 이 간격으로 들어가도록 정한다
// - 3층 신발·가방: 좁은 쪽 칸 한 줄에 5개가 들어가는 칸 폭이 기준, 두 줄
const TOPS_PER_BAY = 9, ITEM_RATIO = 0.3, SHOES_PER_ROW = 5;
const PITCH_RATIO = (1 - ITEM_RATIO) / (TOPS_PER_BAY - 1);
const FLOOR2_BASE: Record<string, number> = { outer: 5, dress: 5, top: TOPS_PER_BAY };
type Slots = { capacity: number; style: Record<string, string | number> };
function bayCapacity(positions: Record<string, [number, number, number, number]>): Record<string, Slots> {
  const wt = positions.top[2], itemW = wt * ITEM_RATIO, pitch = (wt - itemW) / (TOPS_PER_BAY - 1);
  const cell = Math.min(positions.shoes[2], positions.bags[2]) / SHOES_PER_ROW;
  return Object.fromEntries(bays.map(bay => {
    const w = positions[bay.key][2];
    if (bay.floor === 2) {
      // 칸 사이 여백(2%)만큼 칸이 살짝 좁아지므로 간격의 30%까지는 들어가는 것으로 본다
      const capacity = Math.max(1, Math.floor((w - itemW) / pitch + 0.3) + 1);
      return [bay.key, { capacity, style: { '--item-w': itemW / w * 100 + '%', '--pitch': pitch / w * 100 + '%' } }];
    }
    if (bay.key === 'shoes' || bay.key === 'bags') {
      const columns = Math.max(1, Math.floor(w / cell + 1e-6));
      return [bay.key, { capacity: columns * 2, style: { '--columns': columns } }];
    }
    return [bay.key, { capacity: bay.count, style: { '--columns': 3 } }];
  }));
}

// 칸 너비: 2층은 기본 벌수(FLOOR2_BASE)로, 나머지 층은 필터와 무관한 보유량으로 정한다.
const floorGroups: Record<number, string[][]> = {
  2: [['outer'], ['dress'], ['top', 'bottom']],
  3: [['shoes'], ['bags']],
  4: [['hats'], ['hair'], ['belts'], ['eyes'], ['scarves'], ['legwear']],
  5: [['necklaces'], ['earrings'], ['bracelets', 'jewelry']],
};
function layoutBays(items: Api['visible']) {
  const positions: Record<string, [number, number, number, number]> = {};
  const compartments: { key: string; floor: number; left: number; width: number }[] = [];
  for (const [floor, groups] of Object.entries(floorGroups)) {
    const weights = floor === '2' ? groups.map(keys => ITEM_RATIO + (FLOOR2_BASE[keys[0]] - 1) * PITCH_RATIO) : groups.map(keys => Math.sqrt(2 + items.filter(it => keys.some(key => {
      const bay = bays.find(b => b.key === key)!;
      return bay.segs.includes(it.seg) && (!bay.types || bay.types.includes(it.attrs.subtype || ''));
    })).length));
    const total = weights.reduce((a, b) => a + b, 0);
    let left = 6;
    groups.forEach((keys, i) => {
      const width = weights[i] / total * 88;
      compartments.push({ key: keys[0], floor: Number(floor), left, width });
      keys.forEach((key, row) => {
        positions[key] = [left + 1, 12 + row * (78 / keys.length), width - 2, 78 / keys.length - 3];
      });
      left += width;
    });
  }
  return { positions, compartments };
}

const floorNames: Record<number, string> = { 1: 'The Showwindow', 2: 'Clothing', 3: 'Shoes & Bags', 4: 'Accessories', 5: 'Jewelry' };

const englishLabels: Record<string, string> = {
  outer: 'Outerwear', dress: 'Dresses & Sets', top: 'Tops & Bottoms',
  shoes: 'Shoes', bags: 'Bags', hats: 'Hats', hair: 'Hair Accessories',
  belts: 'Belts', eyes: 'Eyewear & Watches', scarves: 'Scarves', legwear: 'Legwear',
  necklaces: 'Necklaces & Chokers', earrings: 'Earrings & Ear Cuffs',
  bracelets: 'Bracelets & Rings',
};

export function Building({ api, stageRef }: { api: Api; stageRef: RefObject<HTMLDivElement | null> }) {
  const { positions, compartments } = layoutBays(api.visible.filter(it => it.prepared));
  // 칸을 넘긴 방향 (다음 1 / 이전 -1). 옷이 그 방향에서 미끄러져 들어온다
  const [slide, setSlide] = useState<Record<string, number>>({});
  const slots = bayCapacity(positions);
  const q = api.query.toLowerCase();
  const items = sortItems(api.visible.filter(it => it.prepared && matchesFilter(it, api.boutiqueFilter) && (!q || [it.name, it.option, ...Object.values(it.attrs)].join(' ').toLowerCase().includes(q))), api.shelfSort);
  const focus = bays.find(bay => bay.key === api.expanded && englishLabels[bay.key]);
  // 칸별 상품과 페이지. 칸 넘기기는 칸 이름표 옆에 붙여 상품을 가리지 않는다
  const paging = Object.fromEntries(bays.map(bay => {
    const group = items.filter(it => bay.segs.includes(it.seg) && (!bay.types || bay.types.includes(it.attrs.subtype || '')));
    const count = slots[bay.key].capacity;
    const key = 'building-' + bay.key, last = Math.max(0, Math.ceil(group.length / count) - 1);
    return [bay.key, { group, key, last, count, page: Math.min(last, Math.floor((api.offset[key] || 0) / count)) }];
  }));
  const pager = (bay: (typeof bays)[number], prefix?: string) => {
    const { last, page } = paging[bay.key];
    if (last <= 0) return null;
    // 이름표 옆에는 몇 번째 묶음인지만 적고, 넘기기는 칸 양쪽 끝의 화살표로 한다
    return <span key={bay.key} className="building-pagination is-count" aria-hidden="true">
      {prefix && <small>{prefix}</small>}
      <span>{page + 1}/{last + 1}</span>
    </span>;
  };
  // 칸 양쪽 끝의 넘기기 화살표. 화살표에 마우스를 올리면 넘길 묶음의 사진을 미리 받아 미끄러질 때 비어 보이지 않게 한다
  const arrows = (bay: (typeof bays)[number]) => {
    const { group, key, last, page, count } = paging[bay.key];
    if (last <= 0) return null;
    const preload = (p: number) => {
      if (p < 0 || p > last) return;
      for (const it of group.slice(p * count, (p + 1) * count)) if (it.src) { const img = new Image(); img.src = it.src; }
    };
    return <>
      <button type="button" className="bay-arrow is-prev" aria-label={`${bay.label} 이전 (${page + 1}/${last + 1})`} disabled={page === 0} onPointerEnter={() => preload(page - 1)} onFocus={() => preload(page - 1)} onClick={() => { setSlide(v => ({ ...v, [key]: -1 })); api.moveRack(key, -1, group.length, count); }}>‹</button>
      <button type="button" className="bay-arrow is-next" aria-label={`${bay.label} 다음 (${page + 1}/${last + 1})`} disabled={page === last} onPointerEnter={() => preload(page + 1)} onFocus={() => preload(page + 1)} onClick={() => { setSlide(v => ({ ...v, [key]: 1 })); api.moveRack(key, 1, group.length, count); }}>›</button>
    </>;
  };
  return <div className="maison-building modular-building" id="store-content" ref={stageRef}>
    <div className="building-crown" aria-hidden="true"><span>Maison Eun</span></div>
    {/* 1층(쇼윈도)은 매장 입구(첫 화면)로 옮겼다. 옷장은 2~5층 */}
    {[5,4,3,2].map(f => <section className="sketch-floor" id={'building-floor-' + f} key={f} data-floor={f}>
      <h2>{f}F <span>{floorNames[f]}</span></h2>
      {/* 층 소개 띠는 그 층 맨 위에 둔다. 층으로 스냅하면 자기 층 이름이 함께 보인다 */}
      <div className="building-storey-join" aria-hidden="true"><span>{f}F · {floorNames[f]}</span></div>
      <div className="sketch-floor-scene">
      {/* 진열장이 건물 벽에 들어가 있는 그림자. 외관 벽 위, 외관 선 아래에 그린다 */}
      {f > 1 && <i className="cabinet-recess" aria-hidden="true" />}
      {compartments.filter(c => c.floor === f).map(c => <div key={c.key} className="modular-compartment" data-cabinet={c.key} aria-hidden="true" style={{ left: c.left + '%', width: c.width + '%' }}>
        <i className="cabinet-divider" />
        {['outer', 'dress', 'top'].includes(c.key) && <i className="cabinet-rail" />}
        {['shoes', 'bags', 'top', 'bracelets'].includes(c.key) && <i className="cabinet-shelf" />}
      </div>)}
      <div className="building-category-labels">
        {bays.filter(bay => bay.floor === f && englishLabels[bay.key]).map(bay => {
          const [left, , width] = positions[bay.key];
          return <span key={bay.key} style={{ left: left + '%', width: width + '%' }}>
            <button type="button" className="building-label" data-expand={bay.key} aria-expanded={api.expanded === bay.key} title={`${englishLabels[bay.key]}만 모아 보기`} onClick={() => { api.setExpanded(api.expanded === bay.key ? null : bay.key); document.getElementById('building-floor-' + f)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}>
              {englishLabels[bay.key]}
            </button>
            <span className="building-pagers">
              {(labelGroups[bay.key] || [bay.key]).map(k => bays.find(b => b.key === k)!).map(b => pager(b, labelGroups[bay.key] ? b.label : undefined))}
            </span>
          </span>;
        })}
      </div>
      {bays.filter(bay => bay.floor === f).map(bay => {
      const { group, key, page, count } = paging[bay.key];
      return <section key={key} className="building-bay" data-kind={bay.floor === 2 ? 'clothes' : 'objects'} data-bay={bay.key} aria-label={`${bay.floor}층 ${bay.label}`} style={{ left: positions[bay.key][0] + '%', top: positions[bay.key][1] + '%', width: positions[bay.key][2] + '%', height: positions[bay.key][3] + '%' } as CSSProperties}>
        {/* 묶음이 바뀌면 다시 그려 넘긴 방향에서 미끄러져 들어오게 한다 */}
        <div key={page} className="building-products" data-slide={slide[key] ? (slide[key] > 0 ? 'next' : 'prev') : undefined} style={{ '--capacity': count, ...slots[bay.key].style } as CSSProperties}>
          {group.slice(page * count, (page + 1) * count).map((it, i) => <button key={it.id} type="button" data-item={it.id} className="building-product" data-active={api.detail === it.id} style={{ '--position': i } as CSSProperties} aria-label={`${it.name} 상세 보기`} title={it.name} onClick={e => api.openDetail(it.id, e.currentTarget)}>
            <NormalizedImage it={it} garments={floorOf(it) === 2} ground={floorOf(it) === 3} selected={api.isSelected(it.id)} />
          </button>)}
        </div>
        {arrows(bay)}
      </section>;
    })}
    {focus && focus.floor === f && <FocusedBay api={api} bayKey={focus.key} items={items} />}
      </div>
    </section>)}
    {/* 1층 외관: 2층 아래가 땅에 닿아 보이도록 그림으로만 둔다. 층 이동·스크롤 대상이 아니다 (실제 1층은 입구 화면) */}
    {/* data-floor를 1로 두지 않는다: 입구 화면(1층)과 달리 다른 층처럼 간판층과 간판 테두리를 얹는다 */}
    <section className="sketch-floor is-ground" data-floor="ground" aria-hidden="true">
      <div className="building-storey-join"><span>1F · {floorNames[1]}</span></div>
      <div className="sketch-floor-scene">
        {GROUND_WINDOWS.map((src, i) => <div key={src} className={'building-window ' + (i ? 'is-right' : 'is-left')}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt="" loading="lazy" />
        </div>)}
        <div className="building-door-glass" />
      </div>
    </section>
  </div>;
}

const GROUND_WINDOWS = ['/interiors/modular-window-left-v1.webp', '/interiors/modular-window-right-v1.webp'];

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
      {group.slice(page * capacity, (page + 1) * capacity).map(it => <button key={it.id} type="button" data-item={it.id} className="building-product" data-active={api.detail === it.id} aria-label={`${it.name} 상세 보기`} title={it.name} onClick={e => api.openDetail(it.id, e.currentTarget)}>
        <NormalizedImage it={it} garments={garments} ground={floorOf(it) === 3} selected={api.isSelected(it.id)} />
      </button>)}
    </div> : <p className="building-focus-empty">아직 이 칸에 진열한 옷이 없어요.</p>}
    {last > 0 && <div className="building-focus-pages">
      <button aria-label="이전 묶음" disabled={page === 0} onClick={() => api.moveRack(key, -1, group.length, capacity)}>‹</button>
      <span>{page + 1}/{last + 1}</span>
      <button aria-label="다음 묶음" disabled={page === last} onClick={() => api.moveRack(key, 1, group.length, capacity)}>›</button>
    </div>}
  </section>;
}
