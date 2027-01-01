'use client';
import { useRef, useState, type CSSProperties } from 'react';
import { isCandidate } from '@/lib/candidate';
import { itemGroup, subtypeLabel, type Item } from '@/lib/wardrobe';
import { FitPhoto, Photo } from '@/components/wardrobe/ProductImage';
import { allZones, fittingSlot, fittingZones, shoeCap, trimOf, zoneOf, type FittingSlot } from '@/components/wardrobe/StylingRoom';

/**
 * 코디를 Styling room처럼 몸의 위치대로 겹쳐 보여 준다 (배치 기준은 Styling room과 같다).
 * full이면 Styling room 패널처럼 아래를 전신(신발) 높이까지 둔 틀로 그린다.
 * 옷을 누르면 상세를 연다.
 */
/** plain: 아직 안 산 옷 표시를 달지 않는다 (컨시어지 코디 보드) */
export function LookBoard({ items, onOpen, full, plain }: { items: Item[]; onOpen: (it: Item) => void; full?: boolean; plain?: boolean }) {
  const occupied = (Object.keys(fittingZones) as FittingSlot[])
    .map(slot => ({ slot, items: items.filter(item => fittingSlot(item) === slot) }))
    .filter(({ items }) => items.length);
  if (!occupied.length) return null;
  const placed = occupied.map(({ slot }) => zoneOf(slot, occupied));
  const zones = full ? allZones : placed;
  // 위 끝은 담은 것 중 가장 위 칸이다(머리 소품이 없으면 옷이 위로 붙는다). full이면 아래만 전신까지 둔다
  const top = Math.min(...placed.map(z => z[2]));
  const bottom = Math.max(...zones.map(z => z[2] + z[4]));
  const heightPercent = Math.max(24, bottom - top + 8);
  return (
    <div className={'look-board' + (full ? ' is-full' : '')} style={{ aspectRatio: 106 / (150 * heightPercent / 100) } as CSSProperties}>
      {occupied.map(({ slot, items: list }) => {
        const [label, x, y, width, height, layer] = zoneOf(slot, occupied);
        return (
          <section key={slot} className="fitting-slot" data-slot={slot} aria-label={label} style={{
            left: x + '%', top: ((y - top + 4) / heightPercent * 100) + '%', width: width + '%',
            '--zone-space': ((100 - x - width) / width * 100) + '%', '--item-height': (height * 150 / 106) + 'cqw', zIndex: layer,
          } as CSSProperties}>
            <ul>
              {list.map((it, index) => (
                <li key={it.id} title={it.name} className={isCandidate(it) ? 'is-candidate' : undefined} style={{ '--item-index': index, '--item-count': list.length, ...(slot === 'shoes' ? { '--shoe-cap': shoeCap(it) } : {}) } as CSSProperties}>
                  <button type="button" className="selected-open" aria-haspopup="dialog" aria-label={it.name + ' 상세 보기'} onClick={() => onOpen(it)}>
                    <FitPhoto it={it} trim={trimOf(slot, it)} />
                  </button>
                  {/* 아직 사지 않은 옷(살까 말까·비교 후보)에는 표시를 단다 */}
                  {isCandidate(it) && !plain && <span className="candidate-mark">아직 안 산 옷</span>}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

/** 옷 하나의 간단한 상세 (코디 속 옷 · 옷장 기록의 옷을 눌렀을 때). onLook을 주면 그 옷으로 코디 추천을 부탁하는 버튼을 둔다 */
export function useItemPeek(onLook?: (it: Item) => void) {
  const ref = useRef<HTMLDialogElement>(null);
  const [item, setItem] = useState<Item | null>(null);
  const open = (it: Item) => { setItem(it); requestAnimationFrame(() => ref.current?.showModal()); };
  const a = item?.attrs ?? {};
  const facts = item ? ([
    ['분류', [itemGroup(item).label, subtypeLabel(item)].filter(Boolean).join(' · ')],
    ['색', [a.color, a.point].filter(Boolean).join(' · ')], ['계절', a.season], ['소재', a.material],
    ['핏 · 기장', [a.fit, a.length].filter(Boolean).join(' · ')], ['분위기', a.mood], ['용도', a.tpo], ['옵션', item.option],
  ] as [string, string | undefined][]).filter(([, v]) => v) : [];
  const dialog = (
    <dialog ref={ref} className="item-peek" aria-label={item?.name ?? '옷 상세'} onClick={e => { if (e.target === e.currentTarget) ref.current?.close(); }}>
      {item && <>
        <div className="item-peek-photo"><Photo it={item} /></div>
        <div className="item-peek-info">
          <h3>{item.name}</h3>
          <dl>{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          {onLook && <button type="button" className="button primary" onClick={() => { ref.current?.close(); onLook(item); }}>이 옷으로 코디 추천받기</button>}
          <button type="button" className="text-link" onClick={() => ref.current?.close()}>닫기</button>
        </div>
      </>}
    </dialog>
  );
  return { open, dialog };
}
