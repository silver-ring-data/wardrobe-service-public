'use client';
import { useMemo, useSyncExternalStore, type ComponentProps } from 'react';
import { TOUR_EVENT } from '@/lib/tour';
import type { Item } from '@/lib/wardrobe';
import { Consult } from './Consult';
import { tourAddedText } from './tour-story';

const subscribe = (cb: () => void) => { window.addEventListener(TOUR_EVENT, cb); return () => window.removeEventListener(TOUR_EVENT, cb); };

/** 매장 안내의 컨시어지. 안내에서 새로 건 옷을 옷장 목록 앞에 더해, 이어지는 코디와 착용컷에 쓰이게 한다 */
export function TourConsult({ items, wardrobe, ...rest }: ComponentProps<typeof Consult>) {
  const text = useSyncExternalStore(subscribe, tourAddedText, () => '[]');
  const added = useMemo(() => JSON.parse(text) as Item[], [text]);
  const all = useMemo(() => ({ ...items, ...Object.fromEntries(added.map(it => [it.id, { name: it.name, img: it.src! }])) }), [items, added]);
  const mine = useMemo(() => [...added, ...wardrobe], [added, wardrobe]);
  return <Consult {...rest} items={all} wardrobe={mine} rehearsal />;
}
