'use client';
import type { CSSProperties, RefObject } from 'react';
import { floorOf } from '@/lib/wardrobe';
import { matchesFilter } from '@/lib/item-filter';
import { NormalizedImage } from './ProductImage';
import type { Api } from './types';

// 배경 원본의 백분율 좌표. 상품 수가 바뀌어도 진열 크기는 유지한다.
const bays = [
  { key: 'outer', label: '아우터', floor: 2, x: 18, y: 59.8, w: 18, h: 9.4, count: 5, segs: ['outer'] },
  { key: 'dress', label: '드레스 · 세트', floor: 2, x: 41, y: 59.8, w: 18, h: 9.4, count: 5, segs: ['dress'] },
  { key: 'top', label: '상의', floor: 2, x: 65, y: 59.8, w: 17, h: 4.6, count: 5, segs: ['top'] },
  { key: 'bottom', label: '하의', floor: 2, x: 65, y: 64.5, w: 17, h: 4.7, count: 5, segs: ['bottom'] },
  { key: 'shoes', label: '슈즈', floor: 3, x: 16.5, y: 43.5, w: 31.5, h: 10.6, count: 12, segs: ['heels', 'casual'] },
  { key: 'bags', label: '백', floor: 3, x: 53.5, y: 43.5, w: 30.5, h: 10.6, count: 12, segs: ['bigbag', 'minibag'] },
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

export function Building({ api, stageRef }: { api: Api; stageRef: RefObject<HTMLDivElement | null> }) {
  const q = api.query.toLowerCase();
  const items = api.visible.filter(it => it.prepared && matchesFilter(it, api.boutiqueFilter) && (!q || [it.name, it.option, ...Object.values(it.attrs)].join(' ').toLowerCase().includes(q)));
  return <div className="maison-building" id="store-content" ref={stageRef}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img className="building-architecture" src="/interiors/maison-building-detail-v4.png" alt="Maison Eun, 석재 외벽과 따뜻한 조명의 5층 부티크 단면" fetchPriority="high" />
    {[{ f: 5, y: 12.5 }, { f: 4, y: 27.5 }, { f: 3, y: 41.5 }, { f: 2, y: 56.5 }, { f: 1, y: 74.5 }].map(({ f, y }) => <span key={f} id={`building-floor-${f}`} className="building-floor-marker" style={{ top: y + '%' }}>{f}F</span>)}
    {bays.map(bay => {
      const group = items.filter(it => bay.segs.includes(it.seg) && (!bay.types || bay.types.includes(it.attrs.subtype || '')));
      const key = 'building-' + bay.key;
      const last = Math.max(0, Math.ceil(group.length / bay.count) - 1);
      const page = Math.min(last, Math.floor((api.offset[key] || 0) / bay.count));
      return <section key={key} className="building-bay" data-kind={bay.floor === 2 ? 'clothes' : 'objects'} data-bay={bay.key} aria-label={`${bay.floor}층 ${bay.label}`} style={{ left: bay.x + '%', top: bay.y + '%', width: bay.w + '%', height: bay.h + '%' } as CSSProperties}>
        <span className="building-bay-label">{bay.label}</span>
        <div className="building-products" style={{ '--capacity': bay.count, '--columns': bay.key === 'shoes' || bay.key === 'bags' ? 4 : 3 } as CSSProperties}>
          {group.slice(page * bay.count, (page + 1) * bay.count).map((it, i) => <button key={it.id} type="button" data-item={it.id} className="building-product" style={{ '--position': i } as CSSProperties} aria-label={`${it.name} 상세 보기`} title={it.name} onClick={e => api.openDetail(it.id, e.currentTarget)}>
            <NormalizedImage it={it} garments={floorOf(it) === 2} selected={api.isSelected(it.id)} />
          </button>)}
        </div>
        {last > 0 && <div className="building-pagination"><button aria-label={`${bay.label} 이전`} disabled={page === 0} onClick={() => api.moveRack(key, -1, group.length, bay.count)}>‹</button><span>{page + 1}/{last + 1}</span><button aria-label={`${bay.label} 다음`} disabled={page === last} onClick={() => api.moveRack(key, 1, group.length, bay.count)}>›</button></div>}
      </section>;
    })}
    <div className="building-window" aria-label="보유한 옷으로 꾸민 겨울 쇼윈도">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/interiors/showwindow-christmas-v1.webp" alt="보유 의류를 입은 겨울 쇼윈도 마네킹" />
    </div>
  </div>;
}
