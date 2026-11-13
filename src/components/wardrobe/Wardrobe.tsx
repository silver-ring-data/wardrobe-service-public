'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { saveLook, setHidden, updateItem } from '@/app/actions';
import { cat, colorOf, floorOf, type Item } from '@/lib/wardrobe';
import { Building } from './Building';
import { DetailPanel } from './DetailPanel';
import { ListView } from './ListView';
import { AnalyzeDialog } from './AnalyzeDialog';
import { FilterMenu } from './FilterMenu';
import { EMPTY_FILTER, type BoutiqueFilter } from '@/lib/item-filter';
import { SiteHeader } from '@/components/site/SiteHeader';
import { getSettings, putSettings } from '@/components/site/settings';
import { StylingRoom } from './StylingRoom';
import { KEYS, readLS, writeLS } from './storage';
import type { Api, ListFilter, Mode, Nav } from './types';

type Edits = Record<number, { name: string; seg: string; option: string; shop?: string; bought_at?: string | null; attrs: Item['attrs'] }>;
const floorLabels = [[1, '쇼윈도'], [2, '의류'], [3, '슈즈 · 백'], [4, '패션 소품'], [5, '주얼리']] as const;
const reduceMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const floorFromHash = (fallback: number) => Number(location.hash.match(/^#floor-([1-5])$/)?.[1] || fallback);

export function Wardrobe({ initialItems, initialFloor, dataMode, readOnly = false }: { initialItems: Item[]; initialFloor: number; dataMode: 'supabase' | 'local'; readOnly?: boolean }) {
  const [items, setItems] = useState(initialItems);
  const [floor, setFloor] = useState(initialFloor);
  const [mode, setModeState] = useState<Mode>('boutique');
  // 처음엔 닫힌 상태로 그린다. 열린 채로 시작하면 모바일에서 첫 1초 동안 패널이 진열장 위를 덮어 옷이 눌리지 않는다
  const [stylingOpen, setStylingOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [boutiqueFilter, setBoutiqueFilter] = useState<BoutiqueFilter>(EMPTY_FILTER);
  const [selection, setSelection] = useState<number[]>([]);
  const [mood, setMood] = useState('로맨틱');
  const [detail, setDetail] = useState<number | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [expanded, setExpandedState] = useState<string | null>(null);
  const [offset, setOffsetMap] = useState<Record<string, number>>({});
  const [bayWidths, setBayWidthsState] = useState<Record<number, number[]>>({});
  const [listFilter, setListFilterState] = useState<ListFilter>({ floor: 'all', seg: 'all', subtype: 'all', season: 'all', tpo: 'all', mood: 'all', status: 'all', sort: 'recent' });
  const [listEdit, setListEdit] = useState(false);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [nav, setNav] = useState<Nav>(null);
  const [stage, setStage] = useState({ w: 1440, h: 485, fittingWidth: 1440 });
  const [dragging, setDragging] = useState(false);
  const [edits, setEdits] = useState<Edits>({});
  const [toastState, setToast] = useState<{ msg: string; undo?: () => void } | null>(null);
  const [avoid, setAvoid] = useState<string[]>([]);
  const stageRef = useRef<HTMLDivElement>(null);
  const registerRef = useRef<HTMLDialogElement>(null);
  const returnTo = useRef<{ item?: string; detail?: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const bayRef = useRef<Record<number, number[]>>({});
  const syncSettings = useRef(false);
  const baySave = useRef<ReturnType<typeof setTimeout>>(undefined);

  const toast = useCallback((msg: string, undo?: () => void) => {
    setToast({ msg, undo });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), undo ? 6000 : 3500);
  }, []);

  // 처음 열 때 브라우저 저장값 복원 (서버 렌더와 어긋나지 않게 마운트 후에)
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- 마운트 후 브라우저 저장값 복원 */
    setFloor(floorFromHash(initialFloor));
    setStylingOpen(window.matchMedia('(min-width: 1000px)').matches);
    setModeState(readLS<Mode>(KEYS.mode, 'boutique') === 'list' ? 'list' : 'boutique');
    const localBays = readLS<Record<number, number[]>>(KEYS.bays, {});
    bayRef.current = localBays; setBayWidthsState(localBays);
    const applyProfile = (p: { moods?: string[]; avoid?: string[] }) => { if (p.moods?.[0]) setMood(p.moods[0]); setAvoid(p.avoid || []); };
    applyProfile(readLS(KEYS.profile, {}));
    // DB에 저장된 칸 너비·내 정보로 맞춘다. 주인은 DB가 기준, 구경용은 이 브라우저에 값이 없을 때만
    getSettings().then(s => {
      if (!s) return;
      syncSettings.current = s.sync;
      const bays = s.data.bays;
      if (bays && (s.sync || !Object.keys(localBays).length)) { bayRef.current = bays; setBayWidthsState(bays); writeLS(KEYS.bays, bays); }
      if (s.sync && s.data.profile) applyProfile(s.data.profile as { moods?: string[]; avoid?: string[] });
    });
    let list = initialItems;
    if (dataMode === 'local') {
      const e = readLS<Edits>(KEYS.edits, {}), hidden = new Set(readLS<number[]>(KEYS.hidden, []));
      setEdits(e);
      list = [...initialItems, ...readLS<Item[]>(KEYS.userItems, [])].map(it => {
        const ed = e[it.id];
        return { ...it, ...(ed ? { name: ed.name || it.name, seg: (ed.seg || it.seg) as Item['seg'], option: ed.option || it.option, attrs: { ...it.attrs, ...ed.attrs } } : {}), hidden: hidden.has(it.id) };
      });
      setItems(list);
    }
    setSelection(readLS<number[]>(KEYS.selection, []).filter(id => list.some(x => x.id === id && !x.hidden)));
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const visible = useMemo(() => items.filter(it => !it.hidden), [items]);

  // body 속성: 기존 CSS가 body[data-floor] 등으로 층·모드별 스타일을 고른다
  useEffect(() => {
    const b = document.body;
    b.dataset.page = 'wardrobe'; b.dataset.floor = String(floor); b.dataset.mode = mode;
    b.classList.remove('is-showwindow');
    b.classList.toggle('detail-open', detail != null);
  }, [floor, mode, detail]);
  // 좁은 화면에서 쇼윈도는 가로로 넘치니, 처음엔 가운데(마네킹)를 보여준다
  useEffect(() => {
    if (floor !== 1) return;
    const room = document.querySelector<HTMLElement>('.interior-room');
    if (room && room.scrollWidth > room.clientWidth) room.scrollLeft = (room.scrollWidth - room.clientWidth) / 2;
  }, [floor]);
  useEffect(() => () => {
    const b = document.body;
    for (const k of ['page', 'floor', 'mode']) delete b.dataset[k];
    b.classList.remove('is-showwindow', 'detail-open', 'is-resizing');
  }, []);

  // 진열 벽 크기 (3F 아치 열 수·2F 옷 크기 보정에 씀)
  useEffect(() => {
    const el = stageRef.current;
    if (!el || !window.ResizeObserver) return;
    const ro = new ResizeObserver(() => setStage(s => {
      const w = Math.round(el.clientWidth), h = Math.round(el.clientHeight);
      const layout = el.closest<HTMLElement>('.wardrobe-layout');
      const panel = layout?.querySelector<HTMLElement>('#styling-panel');
      const fittingWidth = floor === 2 && layout && panel && window.matchMedia('(min-width: 1000px)').matches
        ? Math.max(parseFloat(getComputedStyle(el).minWidth) || 0, layout.clientWidth - panel.offsetWidth)
        : w;
      return s.w === w && s.h === h && s.fittingWidth === fittingWidth ? s : { w, h, fittingWidth };
    }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [floor, mode, expanded]);

  useEffect(() => {
    const onHash = () => /^#floor-[1-5]$/.test(location.hash) && setFloor(floorFromHash(floor));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [floor]);

  useEffect(() => {
    if (mode !== 'boutique') return;
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) setFloor(Number((entry.target as HTMLElement).dataset.floor));
      }
    }, { rootMargin: '-35% 0px -55% 0px', threshold: 0 });
    document.querySelectorAll('.sketch-floor').forEach(el => observer.observe(el));
    return () => observer.disconnect();
  }, [mode]);

  const changeFloor = useCallback((f: number) => {
    setFloor(f); setExpandedState(null);
    try { history.replaceState(null, '', '#floor-' + f); } catch { /* 무시 */ }
    document.getElementById('building-floor-' + f)?.scrollIntoView({ behavior: reduceMotion() ? 'instant' : 'smooth', block: 'start' });
  }, []);

  useEffect(() => {
    if (mode !== 'boutique') return;
    let lastWheel = -Infinity;
    let lastMove = -Infinity;

    const onWheel = (event: WheelEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest('.interior-room .sketch-floor')) return;
      if (event.ctrlKey || event.shiftKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      if (event.target.closest('dialog, input, select, textarea')) return;

      event.preventDefault();
      const now = performance.now();
      const continuing = now - lastWheel < 150;
      lastWheel = now;
      if (continuing || now - lastMove < 480) return;

      const sections = Array.from(document.querySelectorAll<HTMLElement>('.sketch-floor'));
      const current = sections.reduce((nearest, section) => {
        const distance = (element: HTMLElement) => Math.abs(element.getBoundingClientRect().top - parseFloat(getComputedStyle(element).scrollMarginTop));
        return distance(section) < distance(nearest) ? section : nearest;
      });
      const next = Number(current.dataset.floor) - Math.sign(event.deltaY);
      if (next < 1 || next > 5) return;
      lastMove = now;
      changeFloor(next);
    };

    window.addEventListener('wheel', onWheel, { passive: false });
    return () => window.removeEventListener('wheel', onWheel);
  }, [changeFloor, mode]);

  const setMode = (m: Mode) => {
    if (m === mode) return;
    writeLS(KEYS.mode, m); setModeState(m);
    if (m === 'list') setListFilterState(f => ({ ...f, floor: floor > 1 ? String(floor) : 'all', seg: 'all', subtype: 'all' }));
  };

  const persistLocal = (nextItems: Item[], nextEdits: Edits) => {
    writeLS(KEYS.hidden, nextItems.filter(x => x.hidden).map(x => x.id));
    writeLS(KEYS.edits, nextEdits);
  };
  const setHiddenFor = async (ids: number[], hidden: boolean) => {
    const next = items.map(it => (ids.includes(it.id) ? { ...it, hidden } : it));
    setItems(next);
    if (dataMode === 'local') persistLocal(next, edits);
    else { const r = await setHidden(ids, hidden); if (!r.ok) toast('저장하지 못했어요: ' + (r.error || '')); }
  };

  const toggleStyling = () => setStylingOpen(open => !open);

  const api: Api = {
    items, visible, floor, mode, query, boutiqueFilter, selection, mood, detail, editing, expanded, offset, bayWidths,
    listFilter, listEdit, picked, nav, stage, dragging, dataMode, readOnly,
    changeCount: dataMode === 'local' ? items.filter(x => x.hidden).length + Object.keys(edits).length : 0,
    isSelected: id => selection.includes(id),
    openDetail: (id, trigger) => {
      returnTo.current = trigger ? { item: trigger.dataset.item, detail: trigger.dataset.detail } : null;
      setDetail(id); setEditing(null);
    },
    closeDetail: () => {
      if (detail == null) return;
      setDetail(null); setEditing(null);
      const back = returnTo.current;
      requestAnimationFrame(() => {
        const el = back?.item ? document.querySelector<HTMLElement>(`#store-content [data-item="${back.item}"]`) : back?.detail ? document.querySelector<HTMLElement>(`#selected-list [data-detail="${back.detail}"]`) : null;
        el?.focus({ preventScroll: true });
      });
    },
    toggleSelection: id => {
      let next: number[];
      if (selection.includes(id)) next = selection.filter(x => x !== id);
      else next = [...selection, id];
      setSelection(next); writeLS(KEYS.selection, next);
    },
    setExpanded: key => {
      setExpandedState(key);
      requestAnimationFrame(() => {
        const room = document.querySelector('.interior-room');
        if (room) room.scrollLeft = 0;
        if (floor !== 2 && !reduceMotion()) stageRef.current?.animate?.([{ opacity: 0.35 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' });
        document.querySelector<HTMLElement>(key ? `#store-content [data-expand="${key}"]` : '#store-content .wall-lettering')?.focus({ preventScroll: true });
      });
    },
    moveRack: (key, step, total, capacity) => {
      const max = Math.max(0, Math.ceil(total / capacity) - 1) * capacity;
      const cur = Math.floor((offset[key] || 0) / capacity) * capacity, next = Math.max(0, Math.min(max, cur + step * capacity));
      if (next === cur) return;
      setNav(nav => ({ key, step, token: (nav?.token ?? 0) + 1 }));
      setOffsetMap(o => ({ ...o, [key]: next }));
    },
    setOffset: (key, v) => setOffsetMap(o => ({ ...o, [key]: v })),
    setBayWidths: (f, fr, persist) => {
      const next = { ...bayRef.current };
      if (fr) next[f] = fr; else delete next[f];
      bayRef.current = next; setBayWidthsState(next);
      if (!persist) return;
      writeLS(KEYS.bays, next);
      // 방향키로 연달아 움직여도 멈춘 뒤 한 번만 저장
      if (syncSettings.current) { clearTimeout(baySave.current); baySave.current = setTimeout(() => putSettings({ bays: bayRef.current }), 800); }
    },
    setDragging,
    setListFilter: patch => setListFilterState(f => ({ ...f, ...patch })),
    setListEdit,
    setPicked,
    setEditing,
    removeItems: ids => {
      ids = ids.filter(id => !items.find(x => x.id === id)?.hidden);
      if (!ids.length) return;
      setHiddenFor(ids, true);
      const sel = selection.filter(id => !ids.includes(id));
      setSelection(sel); writeLS(KEYS.selection, sel);
      setPicked(new Set());
      if (detail != null && ids.includes(detail)) { setDetail(null); setEditing(null); }
      toast(`${ids.length}개를 삭제했어요.`, () => setHiddenFor(ids, false));
    },
    restoreItems: ids => { setHiddenFor(ids, false); setPicked(new Set()); toast(`${ids.length}개를 복원했어요.`); },
    saveEdit: async (id, patch) => {
      const next = items.map(it => (it.id === id ? { ...it, ...patch, seg: patch.seg as Item['seg'] } : it));
      setItems(next); setEditing(null);
      if (dataMode === 'local') { const e = { ...edits, [id]: patch }; setEdits(e); persistLocal(next, e); toast('정보를 고쳤어요.'); }
      else { const r = await updateItem(id, patch); toast(r.ok ? '정보를 고쳤어요.' : '저장하지 못했어요: ' + (r.error || '')); }
    },
    exportEdits: () => {
      const data = {
        exportedAt: new Date().toISOString(), note: 'scripts/apply-list-edits.mjs 로 반영',
        deleted: items.filter(x => x.hidden).map(it => ({ id: it.id, name: it.name, source: it.source })), edits,
      };
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }));
      a.download = `wardrobe-edits-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      toast('변경사항 파일을 내려받았어요.');
    },
  };

  // 부티크 진열: 해당 층 + (검색 중이면 전체, 아니면 상품컷 있는 것만)
  const q = query.toLowerCase();
  const boutiqueList = visible.filter(it => floorOf(it) === floor && (q ? [it.name, it.option, it.shop, colorOf(it), ...Object.values(it.attrs)].some(v => String(v || '').toLowerCase().includes(q)) : it.prepared));
  const isWindow = false;

  const saveToLookbook = async (title: string, r: { items: Item[]; reason: string }) => {
    const ids = r.items.map(x => x.id);
    if (dataMode === 'supabase') {
      const res = await saveLook({ title, item_ids: ids, reason: r.reason, mood });
      return toast(res.ok ? '룩북에 저장했어요.' : '저장하지 못했어요: ' + (res.error || ''));
    }
    const looks = readLS<unknown[]>(KEYS.looks, []);
    writeLS(KEYS.looks, [{ id: Date.now().toString(), title, item_ids: ids, reason: r.reason, created_at: new Date().toISOString() }, ...looks]);
    toast('룩북에 저장했어요.');
  };

  return <>
    <SiteHeader active={isWindow ? 'home' : 'wardrobe'} onFloor={f => changeFloor(f)} />
    <main className="wardrobe-layout interior-layout building-layout" data-styling-open={stylingOpen && !isWindow}>
      <section className="boutique-controls" aria-label="옷장 메뉴">
        <nav className="floor-nav" id="floors" aria-label="층 선택">
          {floorLabels.map(([f, label]) => (
            <button key={f} className="floor-button" data-floor={f} aria-current={f === floor ? 'page' : undefined} onClick={() => changeFloor(+f)}><b>{f}F</b><span>{label}</span></button>
          ))}
        </nav>
        {/* 오른쪽 아이콘: 검색(누르면 입력칸이 펼쳐진다) · 필터 · 보기 전환 · 옷 등록 */}
        <div className="interior-toolbar building-tools" inert={isWindow} aria-hidden={isWindow}>
          <div className="search tool-search" data-open={searchOpen || !!query}>
            <button type="button" className="tool-icon" aria-label="옷 검색" title="옷 검색" aria-expanded={searchOpen || !!query}
              onClick={() => { setSearchOpen(true); requestAnimationFrame(() => document.getElementById('search')?.focus()); }}>
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.3" /><path d="m16 16 4 4" stroke="currentColor" strokeWidth="1.3" /></svg>
            </button>
            <input id="search" type="search" aria-label="옷 검색어" placeholder="옷 검색" value={query}
              onChange={e => { setQuery(e.target.value.trim() ? e.target.value : ''); setOffsetMap({}); }}
              onBlur={() => { if (!query) setSearchOpen(false); }}
              onKeyDown={e => { if (e.key === 'Escape') { setQuery(''); setOffsetMap({}); setSearchOpen(false); } }} />
          </div>
          {mode === 'boutique' && <FilterMenu icon items={visible} value={boutiqueFilter} onChange={f => { setBoutiqueFilter(f); setOffsetMap({}); }} />}
          <div className="mode-switch tool-modes" role="group" aria-label="보기 방식">
            <button type="button" data-mode="boutique" aria-pressed={mode === 'boutique'} aria-label="진열 보기" title="진열 보기" onClick={() => setMode('boutique')}>
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" fill="none" stroke="currentColor" strokeWidth="1.3" /></svg>
            </button>
            <button type="button" data-mode="list" aria-pressed={mode === 'list'} aria-label="목록 보기" title="목록 보기" onClick={() => setMode('list')}>
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" fill="none" stroke="currentColor" strokeWidth="1.3" /></svg>
            </button>
          </div>
          {!readOnly && <button type="button" className="tool-icon tool-add" aria-label="옷 분석 · 등록" title="옷 분석 · 등록" onClick={() => registerRef.current?.showModal()}>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="1.3" /></svg>
          </button>}
        </div>
      </section>
      <section className="wardrobe-main interior-room" aria-label={mode === 'list' && !isWindow ? '옷 목록' : '부티크 진열 벽'}>
        <div className="room-ceiling" aria-hidden="true"><i /><i /><i /><i /><i /></div>
        {mode === 'list' ? <ListView api={api} /> : <Building api={api} stageRef={stageRef} />}
        <p id="display-count" className="sr-only" aria-live="polite">
          {isWindow ? '1F 쇼윈도' : mode === 'list' ? '목록 보기' : `${boutiqueList.length}점 · ${query ? '검색 결과' : '상품컷으로 정리한 컬렉션'}`}
        </p>
      </section>
      {!isWindow && <button type="button" className="styling-toggle" aria-controls="styling-panel" aria-expanded={stylingOpen} aria-label={stylingOpen ? "Styling Room 닫기" : "Styling Room 열기"} onClick={toggleStyling}>{stylingOpen ? ">>" : "<<"}</button>}
      <StylingRoom api={api} setMood={setMood} onSave={saveToLookbook} avoid={avoid} inert={isWindow || !stylingOpen} />
    </main>
    <AnalyzeDialog ref={registerRef} dataMode={dataMode} toast={toast}
      onAdded={it => {
      setItems(list => [...list, it]); setListFilterState(f => f); setExpandedState(null);
      changeFloor(cat(it.seg)![2]);
    }} />
    <DetailPanel api={api} toast={toast} />
    <div className="toast" id="toast" role="status" aria-live="polite">
      {toastState && <><span>{toastState.msg}</span>{toastState.undo && <button type="button" className="toast-undo" onClick={() => { toastState.undo!(); toast('되돌렸어요.'); }}>되돌리기</button>}</>}
    </div>
  </>;
}
