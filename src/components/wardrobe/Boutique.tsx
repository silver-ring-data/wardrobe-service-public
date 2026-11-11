'use client';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { CATS, cat, type Item } from '@/lib/wardrobe';
import { NormalizedImage } from './ProductImage';
import type { Api } from './types';

const reduceMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const K = (h: number) => (h || 485) / 724; // 벽 사진(높이 724px) 대비 배율
export const expectedCols = (w: number, h: number) => Math.max(1, Math.round(w / (212 * K(h))));
const gridColumns = (fr: number[]) => fr.map(f => `minmax(0,${(+f).toFixed(4)}fr)`).join(' ');
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

/** 저장된 칸 너비. 너무 좁게 저장된 값은 무시하고 같은 너비로 */
export function bayFractions(api: Api, floor: number) {
  const def = floor === 3 ? [1, 1] : [1, 1, 1], v = api.bayWidths[floor];
  const min = Math.max(0.1, ((floor === 3 ? 424 : 300) * K(api.stage.h)) / (api.stage.w || 1440)) - 0.005;
  if (!Array.isArray(v) || v.length !== def.length) return def;
  const t = sum(v);
  return v.every(x => x > 0 && x / t >= min) ? v : def;
}

function rackPage(api: Api, key: string, group: Item[], capacity: number) {
  const lastPage = Math.max(0, Math.ceil(group.length / capacity) - 1);
  const offset = Math.min(lastPage * capacity, Math.floor(Math.max(0, api.offset[key] || 0) / capacity) * capacity);
  return { capacity, offset, shown: group.slice(offset, offset + capacity), lastPage };
}

const Chevron = ({ dir }: { dir: number }) => (
  <svg viewBox="0 0 12 24" aria-hidden="true"><path d={dir < 0 ? 'M9 3 3 12l6 9' : 'M3 3l6 9-6 9'} fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" /></svg>
);

function RackNav({ api, rackKey, label, total, page }: { api: Api; rackKey: string; label: string; total: number; page: ReturnType<typeof rackPage> }) {
  if (!page.lastPage) return null;
  const { capacity, offset, lastPage } = page;
  return (
    <div className="rack-navigation">
      <button type="button" data-page={rackKey} data-step="-1" aria-label={`${label} 이전 묶음`} disabled={offset === 0}
        onClick={() => api.moveRack(rackKey, -1, total, capacity)}><Chevron dir={-1} /></button>
      <span className="sr-only" aria-live="polite">{offset + 1}–{Math.min(offset + capacity, total)} / {total}</span>
      <button type="button" data-page={rackKey} data-step="1" aria-label={`${label} 다음 묶음`} disabled={offset >= lastPage * capacity}
        onClick={() => api.moveRack(rackKey, 1, total, capacity)}><Chevron dir={1} /></button>
    </div>
  );
}

function Lettering({ api, k, text }: { api: Api; k: string; text: string }) {
  const open = api.expanded === k;
  return (
    <button type="button" className="rack-label wall-lettering" data-expand={k} aria-expanded={open}
      title={open ? '전체 공간으로' : `${text} 넓게 보기`} onClick={() => api.setExpanded(open ? null : k)}>{text}</button>
  );
}

/** 진열 상품 버튼. 2F 레일은 겹쳐 걸리므로 보이는 띠(hit-zone)만 누르게 한다 */
function ItemButton({ api, it, index, group, railScale, overlap }: { api: Api; it: Item; index: number; group: Item[]; railScale?: Record<string, number>; overlap: boolean }) {
  const garments = cat(it.seg)?.[2] === 2, n = group.length, wide = overlap && !!api.expanded;
  const focusIndex = group.findIndex(x => x.id === api.focus);
  const slide = !overlap || focusIndex < 0 || index === focusIndex ? 0 : index < focusIndex ? -24 : 24;
  const base = n <= 1 ? 55 : n <= 3 ? 52 : 40;
  const width = wide ? (n <= 1 ? 18 : n <= 3 ? 17 : 15) : Math.min(100, base * (railScale?.[it.seg] || 1));
  const span = wide ? 96 : 92, start = wide ? 2 : 4;
  const left = n <= 1 ? (100 - width) / 2 : start + (index * (span - width)) / (n - 1);
  const step = n <= 1 ? width : (span - width) / (n - 1);
  const hit = index === n - 1 ? 72 : Math.min(72, (step / width) * 100);
  const selected = api.isSelected(it.id), focused = api.focus === it.id;
  return (
    <button type="button" className={'item-button ' + (it.prepared ? 'prepared' : '')} data-item={it.id} aria-haspopup="dialog"
      aria-label={`${it.name} 상세 보기${selected ? ' · 코디에 담김' : ''}`} data-selected={selected} data-focused={focused}
      style={{ ['--i' as string]: index, ['--slide' as string]: slide + '%', ['--rack-left' as string]: left + '%', ['--rack-width' as string]: width + '%', ['--hit-width' as string]: hit.toFixed(1) + '%', zIndex: focused ? 20 : index + 1 }}
      onClick={e => api.openDetail(it.id, e.currentTarget)}>
      {overlap && <span className="hit-zone" aria-hidden="true" />}
      <NormalizedImage it={it} garments={garments} selected={selected} />
    </button>
  );
}

/** 묶음을 넘길 때 이전 묶음(ghost)은 반대쪽으로 빠지고 새 묶음이 밀려 들어온다 */
function Rail({ api, rackKey, className, count, render }: { api: Api; rackKey: string; className: string; count: number; render: (items: Item[] | null) => ReactNode }) {
  const rail = useRef<HTMLDivElement>(null), ghost = useRef<HTMLDivElement>(null);
  const [done, setDone] = useState(0);
  const nav = api.nav && api.nav.key === rackKey && api.nav.token !== done ? api.nav : null;
  useLayoutEffect(() => {
    if (!nav) return;
    const t = setTimeout(() => setDone(nav.token), 460);
    if (!reduceMotion()) {
      ghost.current?.animate([{ transform: 'translateX(0)', opacity: 1 }, { transform: `translateX(${-nav.step * 60}%)`, opacity: 0 }], { duration: 440, easing: 'cubic-bezier(.45,.05,.35,1)' });
      rail.current?.animate([{ transform: `translateX(${nav.step * 60}%)`, opacity: 0 }, { transform: 'translateX(0)', opacity: 1 }], { duration: 440, easing: 'cubic-bezier(.22,.7,.25,1)' });
    }
    return () => clearTimeout(t);
  }, [nav?.token]); // eslint-disable-line react-hooks/exhaustive-deps
  return <>
    <div ref={rail} className={className} data-count={count}>{render(null)}</div>
    {nav && !reduceMotion() && <div ref={ghost} className={className + ' rail-ghost'} data-count={nav.prev.length} aria-hidden="true" inert>{render(nav.prev)}</div>}
  </>;
}

function GarmentRack({ api, k, list, label, railScale }: { api: Api; k: string; list: Item[]; label?: ReactNode; railScale: Record<string, number> }) {
  const group = list.filter(it => it.seg === k), page = rackPage(api, k, group, api.expanded ? 16 : 10);
  const c = cat(k)!;
  return (
    <div className="rack-section" data-rack={k} data-capacity={page.capacity} data-total={group.length} data-start={page.offset}>
      {label}
      <Rail api={api} rackKey={k} className="rail-items overlap-rack" count={page.shown.length}
        render={prev => {
          const shown = prev || page.shown;
          return shown.length ? shown.map((it, i) => <ItemButton key={it.id} api={api} it={it} index={i} group={shown} railScale={railScale} overlap />) : <p className="empty">아직 진열한 상품이 없어요.</p>;
        }} />
      <RackNav api={api} rackKey={k} label={c[1]} total={group.length} page={page} />
    </div>
  );
}

function Resizers({ fr, names }: { fr: number[]; names: string[] }) {
  const total = sum(fr);
  return <>{fr.slice(0, -1).map((f, i) => {
    const acc = sum(fr.slice(0, i + 1));
    return (
      <div key={i} className="bay-resizer" role="separator" tabIndex={0} aria-orientation="vertical" aria-valuemin={0} aria-valuemax={100}
        aria-valuenow={Math.round((f / total) * 100)} aria-label={`${names[i]} 칸과 ${names[i + 1]} 칸 너비 조절`}
        title="끌어서 칸 너비 조절 · 더블클릭하면 같은 너비로" data-resize={i} style={{ left: (acc / total) * 100 + '%' }}><span /></div>
    );
  })}</>;
}

const RETURN = (api: Api) => <button type="button" className="wall-return" data-collapse onClick={() => api.setExpanded(null)}>전체 공간으로</button>;

function Floor2({ api, list }: { api: Api; list: Item[] }) {
  const names: Record<string, string> = { outer: 'Outerwear', dress: 'Dresses & Sets', separates: 'Tops & Bottoms' };
  const expanded = api.expanded && names[api.expanded] ? api.expanded : null;
  const fr = expanded ? [1] : bayFractions(api, 2), total = sum(fr);
  // 칸 너비가 바뀌어도 옷 크기는 그대로 → 레일 폭 대비 비율 보정
  const railScale: Record<string, number> = {};
  if (!expanded) {
    const k = K(api.stage.h), base = api.stage.w / 3 - 80 * k;
    ['outer', 'dress', 'separates'].forEach((key, i) => {
      const w = Math.max(1, (api.stage.w * fr[i]) / total - 80 * k), r = Math.max(0.5, Math.min(3, base / w));
      (key === 'separates' ? ['top', 'bottom'] : [key]).forEach(x => (railScale[x] = r));
    });
  }
  const keys = expanded ? [expanded] : ['outer', 'dress', 'separates'];
  return <>
    {keys.map(key => key === 'separates'
      ? <section key={key} className="bay double-bay" data-segment="separates" data-type="garments"><div className="display-alcove"><div className="alcove-light" aria-hidden="true" />
          <GarmentRack api={api} k="top" list={list} railScale={railScale} label={<Lettering api={api} k="separates" text={names.separates} />} />
          <GarmentRack api={api} k="bottom" list={list} railScale={railScale} />
        </div></section>
      : <section key={key} className="bay" data-segment={key} data-type="garments"><div className="display-alcove"><div className="alcove-light" aria-hidden="true" />
          <GarmentRack api={api} k={key} list={list} railScale={railScale} label={<Lettering api={api} k={key} text={names[key]} />} />
        </div></section>)}
    {expanded ? RETURN(api) : <Resizers fr={fr} names={['아우터', '원피스 · 세트', '상의 · 하의']} />}
  </>;
}

function Floor3({ api, list }: { api: Api; list: Item[] }) {
  const zones: Record<string, [string, string[]]> = { shoes: ['Shoes', ['heels', 'casual']], bags: ['Bags', ['bigbag', 'minibag']] };
  const expanded = api.expanded && zones[api.expanded] ? api.expanded : null;
  const keys = expanded ? [expanded] : ['shoes', 'bags'], fr = expanded ? [1] : bayFractions(api, 3), total = sum(fr);
  return <>
    {keys.map((key, i) => {
      // 칸 너비에 맞춰 아치 열 수를 정한다 (한 묶음 = 열 × 2단)
      const [label, segs] = zones[key], cols = expectedCols((api.stage.w * fr[i]) / total, api.stage.h), capacity = cols * 2;
      const group = list.filter(it => segs.includes(it.seg)), page = rackPage(api, key, group, capacity);
      return (
        <section key={key} className="bay collection-bay" data-segment={key} data-type="objects" data-cols={cols} style={{ ['--cols' as string]: cols }}>
          <div className="display-alcove">
            <div className="rack-section" data-rack={key} data-capacity={capacity} data-total={group.length} data-start={page.offset}>
              <Lettering api={api} k={key} text={label} />
              <Rail api={api} rackKey={key} className="rail-items shelf-rack" count={page.shown.length}
                render={prev => {
                  const shown = prev || page.shown;
                  return Array.from({ length: capacity }, (_, j) => {
                    const it = shown[j];
                    return <div key={j} className={'display-cell ' + (key === 'shoes' ? 'shoe-cell' : 'bag-cell')} aria-hidden={it ? undefined : true}>
                      {it && <ItemButton api={api} it={it} index={j} group={shown} overlap={false} />}
                    </div>;
                  });
                }} />
              <RackNav api={api} rackKey={key} label={label} total={group.length} page={page} />
            </div>
          </div>
        </section>
      );
    })}
    {expanded ? RETURN(api) : <Resizers fr={fr} names={['슈즈', '가방']} />}
  </>;
}

function Floor4({ api, list }: { api: Api; list: Item[] }) {
  return <>{CATS.filter(c => c[2] === 4).map(c => {
    const group = list.filter(it => it.seg === c[0]), page = rackPage(api, c[0], group, 10);
    return (
      <section key={c[0]} className="bay" data-segment={c[0]} data-type="objects"><div className="display-alcove"><div className="alcove-light" aria-hidden="true" />
        <div className="rack-section" data-rack={c[0]} data-capacity={page.capacity} data-total={group.length} data-start={page.offset}>
          <div className="rack-label">{c[3]}</div>
          <Rail api={api} rackKey={c[0]} className="rail-items shelf-rack" count={page.shown.length}
            render={prev => {
              const shown = prev || page.shown;
              return shown.length ? shown.map((it, i) => <ItemButton key={it.id} api={api} it={it} index={i} group={shown} overlap={false} />) : <p className="empty">아직 진열한 상품이 없어요.</p>;
            }} />
          <RackNav api={api} rackKey={c[0]} label={c[1]} total={group.length} page={page} />
        </div>
      </div></section>
    );
  })}</>;
}

/** 부티크 진열 벽 (2~4F). 묶음 넘기기(휠·스와이프·방향키), 칸 너비 조절, 2F 이동 애니메이션 */
export function Boutique({ api, list, stageRef }: { api: Api; list: Item[]; stageRef: React.RefObject<HTMLDivElement | null> }) {
  const floor = api.floor;
  const expanded = (floor === 2 && ['outer', 'dress', 'separates'].includes(api.expanded || '')) || (floor === 3 && ['shoes', 'bags'].includes(api.expanded || '')) ? api.expanded : null;
  const fr = floor === 2 || floor === 3 ? (expanded ? [1] : bayFractions(api, floor)) : null;
  const apiRef = useRef(api);
  useLayoutEffect(() => { apiRef.current = api; });

  // 2F: 상세를 열면 이웃 옷이 비켜나고, 펼치기/접기 때 옷이 새 자리로 이동 (FLIP)
  const rects = useRef(new Map<string, DOMRect>()), lastNav = useRef<number | undefined>(undefined);
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const now = new Map<string, DOMRect>();
    const els = [...stage.querySelectorAll<HTMLElement>('.rail-items:not(.rail-ghost) [data-item]')];
    els.forEach(el => now.set(el.dataset.item!, el.getBoundingClientRect()));
    const navChanged = api.nav?.token !== lastNav.current;
    lastNav.current = api.nav?.token;
    if (floor === 2 && !navChanged && !api.dragging && !reduceMotion()) {
      for (const el of els) {
        const old = rects.current.get(el.dataset.item!), cur = now.get(el.dataset.item!)!;
        if (!old || !el.animate) continue;
        const dx = old.left - cur.left, dy = old.top - cur.top, sx = old.width / (cur.width || 1);
        if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5 || Math.abs(sx - 1) > 0.01) {
          const target = getComputedStyle(el).transform;
          el.animate([{ transformOrigin: '0 0', transform: `translate(${dx}px,${dy}px) scale(${sx}) ${target === 'none' ? '' : target}` }, { transformOrigin: '0 0', transform: target }], { duration: 380, easing: 'cubic-bezier(.22,.65,.3,1)' });
        }
      }
    }
    rects.current = now;
  });

  // 휠·스와이프·방향키 묶음 넘기기, 칸 경계 드래그 (passive:false 가 필요해서 직접 등록)
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const rackOf = (t: EventTarget | null) => (t as HTMLElement | null)?.closest<HTMLElement>('[data-rack],[data-continues]');
    const info = (r: HTMLElement) => ({ key: r.dataset.rack || r.dataset.continues!, total: +r.dataset.total!, cap: +r.dataset.capacity! });
    let wheelLock = 0, touch: { key: string; x: number; y: number; total: number; cap: number } | null = null;
    let drag: { i: number; rect: DOMRect; x: number; moved: boolean } | null = null, lastTap = { i: -1, t: 0 };
    const onWheel = (e: WheelEvent) => {
      const r = rackOf(e.target);
      if (!r) return;
      const { key, total, cap } = info(r);
      if (total <= cap) return;
      const amount = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
      if (!amount) return;
      e.preventDefault();
      if (Date.now() - wheelLock < 240) return;
      wheelLock = Date.now();
      apiRef.current.moveRack(key, Math.sign(amount), total, cap);
    };
    const onTouchStart = (e: TouchEvent) => {
      const r = rackOf(e.target);
      if (r && e.touches.length === 1) touch = { ...info(r), x: e.touches[0].clientX, y: e.touches[0].clientY };
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (!touch) return;
      const dx = e.changedTouches[0].clientX - touch.x, dy = e.changedTouches[0].clientY - touch.y;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.4) apiRef.current.moveRack(touch.key, dx < 0 ? 1 : -1, touch.total, touch.cap);
      touch = null;
    };
    // 칸 최소 너비: 3F는 아치 2열, 2F는 옷 크기는 두고 옷마다 22px은 보이도록
    const minBayPx = (j: number) => {
      const a = apiRef.current, k = K(a.stage.h);
      if (a.floor === 3) return 424 * k;
      const bay = stage.querySelectorAll(':scope > .bay')[j];
      const n = bay ? Math.max(0, ...[...bay.querySelectorAll<HTMLElement>('.rail-items:not(.rail-ghost)')].map(r => +(r.dataset.count || 0))) : 0;
      if (!n) return 300 * k;
      const item = (n <= 1 ? 0.55 : n <= 3 ? 0.52 : 0.4) * (a.stage.w / 3 - 80 * k) * 0.84;
      return (item + (n - 1) * 22) / (0.84 * 0.92) + 80 * k;
    };
    const moveDivider = (i: number, pos: number, persist: boolean) => {
      const a = apiRef.current, fr = bayFractions(a, a.floor).slice(), total = sum(fr), before = sum(fr.slice(0, i)), pair = fr[i] + fr[i + 1];
      const W = a.stage.w || 1, minL = Math.min(fr[i], total * Math.max(0.1, minBayPx(i) / W)), minR = Math.min(fr[i + 1], total * Math.max(0.1, minBayPx(i + 1) / W));
      if (minL + minR > pair) return;
      const x = Math.max(minL, Math.min(pair - minR, pos * total - before));
      fr[i] = x; fr[i + 1] = pair - x;
      a.setBayWidths(a.floor, fr, persist);
    };
    const onDown = (e: PointerEvent) => {
      const h = (e.target as HTMLElement).closest<HTMLElement>('.bay-resizer');
      if (!h) return;
      e.preventDefault();
      const i = +h.dataset.resize!, now = Date.now();
      if (lastTap.i === i && now - lastTap.t < 400) { lastTap = { i: -1, t: 0 }; apiRef.current.setBayWidths(apiRef.current.floor, null, true); return; }
      lastTap = { i, t: now };
      drag = { i, rect: stage.getBoundingClientRect(), x: e.clientX, moved: false };
      stage.setPointerCapture(e.pointerId);
      document.body.classList.add('is-resizing');
      apiRef.current.setDragging(true);
    };
    const onMove = (e: PointerEvent) => {
      if (!drag || (!drag.moved && Math.abs(e.clientX - drag.x) < 3)) return;
      drag.moved = true;
      moveDivider(drag.i, (e.clientX - drag.rect.left) / drag.rect.width, false);
    };
    const onUp = () => {
      if (!drag) return;
      const { moved } = drag;
      drag = null;
      document.body.classList.remove('is-resizing');
      apiRef.current.setDragging(false);
      if (moved) apiRef.current.setBayWidths(apiRef.current.floor, bayFractions(apiRef.current, apiRef.current.floor), true);
    };
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      const h = t.closest<HTMLElement>('.bay-resizer');
      if (h && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
        const a = apiRef.current, i = +h.dataset.resize!, fr = bayFractions(a, a.floor);
        moveDivider(i, sum(fr.slice(0, i + 1)) / sum(fr) + (e.key === 'ArrowRight' ? 0.03 : -0.03), true);
        return;
      }
      const r = rackOf(t);
      if (r && ['ArrowLeft', 'ArrowRight'].includes(e.key) && !t.closest('.bay-resizer')) {
        e.preventDefault();
        const { key, total, cap } = info(r);
        apiRef.current.moveRack(key, e.key === 'ArrowRight' ? 1 : -1, total, cap);
      }
    };
    stage.addEventListener('wheel', onWheel, { passive: false });
    stage.addEventListener('touchstart', onTouchStart, { passive: true });
    stage.addEventListener('touchend', onTouchEnd, { passive: true });
    stage.addEventListener('pointerdown', onDown);
    stage.addEventListener('pointermove', onMove);
    stage.addEventListener('pointerup', onUp);
    stage.addEventListener('pointercancel', onUp);
    stage.addEventListener('keydown', onKey);
    return () => {
      stage.removeEventListener('wheel', onWheel);
      stage.removeEventListener('touchstart', onTouchStart);
      stage.removeEventListener('touchend', onTouchEnd);
      stage.removeEventListener('pointerdown', onDown);
      stage.removeEventListener('pointermove', onMove);
      stage.removeEventListener('pointerup', onUp);
      stage.removeEventListener('pointercancel', onUp);
      stage.removeEventListener('keydown', onKey);
    };
  }, [stageRef]);

  const cls = floor === 2 ? 'store-wall clothing-wall' : floor === 3 ? 'store-wall accessory-wall third-floor-wall' : 'store-wall accessory-wall';
  return (
    <div id="store-content" ref={stageRef} className={cls + (expanded ? ' is-expanded' : '')} data-expanded={expanded || ''}
      style={{ gridTemplateColumns: fr ? gridColumns(fr) : undefined, ['--k' as string]: K(api.stage.h).toFixed(4) }}>
      {floor === 2 && <Floor2 api={api} list={list} />}
      {floor === 3 && <Floor3 api={api} list={list} />}
      {floor === 4 && <Floor4 api={api} list={list} />}
    </div>
  );
}
