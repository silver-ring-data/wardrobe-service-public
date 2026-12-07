'use client';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import { saveLook, setHidden, updateItem } from '@/app/actions';
import { buyHeldItem, releaseHeldItem } from '@/app/ai-job-actions';
import { holdOf, isCandidate, jobOfCandidate, type HoldInfo, type HoldStage } from '@/lib/candidate';
import { removeMisfitRecord, rejudgeHeldItem, reportMisfitHeld, reportMisfitItem, updateHeldItem } from '@/app/hold-actions';
import type { MisfitView } from '@/lib/misfit-options';
import { HoldShelf } from './HoldShelf';
import { HoldNoteDialog, MisfitDialog, type MisfitReport } from './HoldDialogs';
import { announceJobs } from '@/components/site/ConciergeBell';
import { cat, colorOf, floorOf, type Item } from '@/lib/wardrobe';
import { Building } from './Building';
import { DetailPanel } from './DetailPanel';
import { ListView, ListFilterBar } from './ListView';
import { AnalyzeDialog } from './AnalyzeDialog';
import { FilterBar, boutiqueFields } from './FilterBar';
import { EMPTY_FILTER, type BoutiqueFilter } from '@/lib/item-filter';
import { FLOOR_EVENT, FLOOR_NOW_EVENT } from '@/components/site/SiteHeader';
import { getSettings } from '@/components/site/settings';
import { StylingRoom } from './StylingRoom';
import { KEYS, readLS, readSS, SESSION_KEYS, writeLS, writeSS } from './storage';
import { isOwnPage, OWN_PAGE_MSG, readClipHash, type Clip } from '@/lib/clip';
import { offerClip } from '@/lib/clip-relay';
import { askConfirm } from '@/components/site/ConfirmDialog';
import { DEFAULT_SORT, parseSort, type Sort } from '@/lib/item-sort';
import { SortMenu } from './SortMenu';
import { EMPTY_LIST_FILTER, type Api, type ListFilter, type ListView as ListViewKind, type Mode } from './types';

type Edits = Record<number, { name: string; seg: string; option: string; shop?: string; bought_at?: string | null; attrs: Item['attrs'] }>;
/** 이미 받은 「옷장에 담기」 값(주소의 # 부분, 최근 20개). 같은 값으로 창을 다시 열지 않는다 */
const CLIP_TAKEN_KEY = 'maison-clip-taken-list';
const floorLabels = [[2, '의류'], [3, '슈즈 · 백'], [4, '패션 소품'], [5, '주얼리']] as const;
const reduceMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const floorFromHash = (fallback: number) => Number(location.hash.match(/^#floor-([2-5])$/)?.[1] || fallback);

// PC 2단 화면(1000px 이상)에서는 상세를 Styling room 아래 칸에 넣는다
const WIDE = '(min-width: 1000px)';
const onWide = (cb: () => void) => { const m = matchMedia(WIDE); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); };
const useWide = () => useSyncExternalStore(onWide, () => matchMedia(WIDE).matches, () => false);

export function Wardrobe({ initialItems, initialHeld = [], initialMisfits = [], initialFloor, dataMode, readOnly = false }: { initialItems: Item[]; initialHeld?: Item[]; initialMisfits?: MisfitView[]; initialFloor: number; dataMode: 'supabase' | 'local'; readOnly?: boolean }) {
  const [items, setItems] = useState(initialItems);
  // 찜한 옷: 살까 고민하는 옷. 층 버튼 끝의 「찜」을 누르면 진열 자리에 보인다
  const [held, setHeld] = useState(initialHeld);
  const [serverHeld, setServerHeld] = useState(initialHeld);
  if (initialHeld !== serverHeld) { setServerHeld(initialHeld); setHeld(initialHeld); }
  const [holdOpen, setHoldOpen] = useState(false);
  // 받아 보니 맞지 않았던 옷의 기록 (이슈 #160, 찜한 옷 맨 아래)
  const [misfits, setMisfits] = useState(initialMisfits);
  const [serverMisfits, setServerMisfits] = useState(initialMisfits);
  if (initialMisfits !== serverMisfits) { setServerMisfits(initialMisfits); setMisfits(initialMisfits); }
  // 열린 창: 찜한 옷 메모 · 다시 판정(note) 또는 맞지 않았어요(misfit, 찜한 옷 또는 옷장 옷)
  const [holdDialog, setHoldDialog] = useState<{ kind: 'note' | 'misfit'; it: Item } | null>(null);
  // 옷장 화면은 다른 화면에 갔다 와도 지워지지 않고 보존된다(Cache Components). 처음 받은 목록을 들고 있으면
  // 컨시어지에서 진열한 옷이 대기 중 모습으로 남으므로, 서버에서 새 목록이 오면 바꾸고 다시 보일 때 새로 받는다
  const router = useRouter();
  const [serverItems, setServerItems] = useState(initialItems);
  if (dataMode === 'supabase' && initialItems !== serverItems) { setServerItems(initialItems); setItems(initialItems); }
  const shown = useRef(false);
  useEffect(() => {
    if (dataMode !== 'supabase') return;
    if (shown.current) router.refresh();
    shown.current = true;
  }, [dataMode, router]);
  const [floor, setFloor] = useState(initialFloor);
  const [mode, setModeState] = useState<Mode>('boutique');
  const [listView, setListViewState] = useState<ListViewKind>('grid');
  // 처음엔 닫힌 상태로 그린다. 열린 채로 시작하면 모바일에서 첫 1초 동안 패널이 진열장 위를 덮어 옷이 눌리지 않는다
  const [stylingOpen, setStylingOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [boutiqueFilter, setBoutiqueFilter] = useState<BoutiqueFilter>(EMPTY_FILTER);
  const [filterOpen, setFilterOpen] = useState(false);
  const [selection, setSelection] = useState<number[]>([]);
  const [mood, setMood] = useState('로맨틱');
  const [detail, setDetail] = useState<number | null>(null);
  const [info, setInfo] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [expanded, setExpandedState] = useState<string | null>(null);
  const [offset, setOffsetMap] = useState<Record<string, number>>({});
  const [listFilter, setListFilterState] = useState<ListFilter>(EMPTY_LIST_FILTER);
  // 옷장 정렬 (진열·목록 공통, 기본은 진열 순서)
  const [sort, setSort] = useState<Sort>(DEFAULT_SORT);
  // 되살린 값이 화면 상태에 반영된 뒤에만 저장한다. ref로 표시하면 상태가 반영되기 전(개발 모드의 효과 두 번 실행 등)에 빈 값을 써 버린다
  const [filtersRestored, setFiltersRestored] = useState(false);
  // 필터·검색어가 바뀌면 탭 저장소에 남긴다
  useEffect(() => {
    if (filtersRestored) writeSS(SESSION_KEYS.filters, { boutique: boutiqueFilter, list: listFilter, query, sort });
  }, [filtersRestored, boutiqueFilter, listFilter, query, sort]);
  const [listEdit, setListEdit] = useState(false);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [stage, setStage] = useState({ w: 1440, h: 485 });
  const [edits, setEdits] = useState<Edits>({});
  const [toastState, setToast] = useState<{ msg: string; undo?: () => void } | null>(null);
  const [clip, setClip] = useState<Clip | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const registerRef = useRef<HTMLDialogElement>(null);
  const returnTo = useRef<{ item?: string; detail?: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // 「옷장에 담기」 버튼이 주소 # 뒤에 담아 보낸 상품을 받아 새 옷 넣기 창을 연다.
  // 같은 탭이 다시 쓰이면 # 부분만 바뀌므로 hashchange도 받는다. 받은 뒤에는 주소에서 # 부분을 지운다.
  // 이미 받은 값은 기억해 두고 다시 열지 않는다: 프로덕션에서는 다른 화면에 갔다가 돌아오면
  // 라우터가 이 탭을 처음 연 주소(#clip= 포함)를 되살리고, 보존된 화면의 이 효과가 다시 돈다.
  // 버튼은 누를 때마다 값이 달라지므로(t) 마지막 하나가 아니라 최근 값 여러 개를 기억한다
  const takenClips = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (readOnly) return;
    // fresh: 버튼이 이 탭을 새로 열었을 때 (쓰던 탭이 다시 쓰인 것이면 닫지 않는다)
    const take = async (fresh: boolean) => {
      const c = readClipHash(location.hash);
      if (!c) return;
      const raw = location.hash;
      let stored: string[] = [];
      try { stored = JSON.parse(sessionStorage.getItem(CLIP_TAKEN_KEY) || '[]'); } catch { /* 저장소를 못 쓰면 ref만 본다 */ }
      const seen = takenClips.current.has(raw) || (Array.isArray(stored) && stored.includes(raw));
      history.replaceState(null, '', location.pathname + location.search);
      if (seen) return;
      takenClips.current.add(raw);
      try { sessionStorage.setItem(CLIP_TAKEN_KEY, JSON.stringify([...(Array.isArray(stored) ? stored : []), raw].slice(-20))); } catch { /* 위와 같다 */ }
      // 컨시어지 상담이 링크를 기다리고 있으면 그 말풍선으로 건네고 이 탭은 닫는다 (src/lib/clip-relay.ts)
      if (await offerClip(c)) {
        if (fresh) window.close();
        // 닫지 못하는 탭이면 알리기만 한다
        setToast({ msg: isOwnPage(c, location.origin) ? OWN_PAGE_MSG : '컨시어지 상담에 담아 드렸어요. 이 탭은 닫으셔도 돼요.' });
        return;
      }
      if (isOwnPage(c, location.origin)) { setToast({ msg: OWN_PAGE_MSG }); return; }
      setClip(c);
      if (!registerRef.current?.open) registerRef.current?.showModal();
    };
    void take(true);
    const again = () => void take(false);
    window.addEventListener('hashchange', again);
    return () => window.removeEventListener('hashchange', again);
  }, [readOnly]);

  const toast = useCallback((msg: string, undo?: () => void) => {
    setToast({ msg, undo });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), undo ? 6000 : 3500);
  }, []);

  // 처음 열 때 브라우저 저장값 복원 (서버 렌더와 어긋나지 않게 마운트 후에)
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- 마운트 후 브라우저 저장값 복원 */
    const startFloor = floorFromHash(initialFloor);
    setFloor(startFloor);
    // 컨시어지의 「찜한 옷 보기」는 /wardrobe#hold로 온다
    if (location.hash === '#hold') { setHoldOpen(true); history.replaceState(null, '', location.pathname + location.search); }
    setStylingOpen(window.matchMedia('(min-width: 1000px)').matches);
    setModeState(readLS<Mode>(KEYS.mode, 'boutique') === 'list' ? 'list' : 'boutique');
    // 필터·검색어: 같은 탭에서는 화면을 옮기거나 새로고침해도 이어 쓴다. 지금 형식에 있는 칸만 받는다
    const saved = readSS<{ boutique?: Record<string, unknown>; list?: Record<string, unknown>; query?: unknown; sort?: unknown }>(SESSION_KEYS.filters, {});
    const pick = <T extends Record<string, unknown>>(base: T, v?: Record<string, unknown>): T => Object.fromEntries(Object.entries(base).map(([k, d]) => {
      const x = v?.[k];
      return [k, Array.isArray(d) ? (Array.isArray(x) ? x.filter(e => typeof e === 'string') : d) : typeof x === typeof d ? x : d];
    })) as T;
    setBoutiqueFilter(pick(EMPTY_FILTER, saved.boutique));
    setListFilterState(pick(EMPTY_LIST_FILTER, saved.list));
    if (typeof saved.query === 'string') setQuery(saved.query);
    setSort(parseSort(saved.sort));
    setFiltersRestored(true);
    setListViewState(readLS<ListViewKind>(KEYS.listView, 'grid') === 'table' ? 'table' : 'grid');
    const applyProfile = (p: { moods?: string[] }) => { if (p.moods?.[0]) setMood(p.moods[0]); };
    applyProfile(readLS(KEYS.profile, {}));
    // 주인은 DB에 저장된 내 정보(무드·피할 스타일)로 맞춘다
    getSettings().then(s => {
      if (s?.sync && s.data.profile) applyProfile(s.data.profile as { moods?: string[] });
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
    setSelection(readLS<number[]>(KEYS.selection, []).filter(id => list.some(x => x.id === id && !x.hidden) || initialHeld.some(x => x.id === id)));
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
  useEffect(() => () => {
    const b = document.body;
    for (const k of ['page', 'floor', 'mode']) delete b.dataset[k];
    b.classList.remove('is-showwindow', 'detail-open');
  }, []);

  // 진열 영역 크기 (피팅 영역 여백 계산에 씀)
  useEffect(() => {
    const el = stageRef.current;
    if (!el || !window.ResizeObserver) return;
    const ro = new ResizeObserver(() => setStage(s => {
      const w = Math.round(el.clientWidth), h = Math.round(el.clientHeight);
      return s.w === w && s.h === h ? s : { w, h };
    }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [floor, mode, expanded]);

  // 옷장은 2층(의류)에서 시작한다. 페이지 이동 뒤 맨 위로 올리는 동작, 글꼴·그림이 늦게 들어와 높이가 바뀌는 것보다
  // 늦게도 맞추도록 몇 번 다시 맞추고, 사용자가 먼저 움직이면 멈춘다.
  // 스크롤바 끌기처럼 입력 이벤트가 없는 스크롤도 있으므로, 마지막으로 맞춘 위치에서 벗어나 있으면 사용자가 움직인 것으로 본다
  useEffect(() => {
    const target = floorFromHash(initialFloor);
    try { history.scrollRestoration = 'manual'; } catch { /* 무시 */ }
    let stopped = false;
    let snappedY: number | null = null;
    const stop = () => { stopped = true; };
    const snap = () => {
      if (stopped) return;
      if (snappedY != null && Math.abs(window.scrollY - snappedY) > 2) { stopped = true; return; }
      document.getElementById('building-floor-' + target)?.scrollIntoView({ behavior: 'instant', block: 'start' });
      snappedY = window.scrollY;
    };
    const timers = [0, 120, 400, 900, 1600].map(ms => setTimeout(() => requestAnimationFrame(snap), ms));
    document.fonts?.ready.then(() => requestAnimationFrame(snap));
    const events = ['wheel', 'keydown', 'pointerdown', 'touchstart'] as const;
    events.forEach(e => window.addEventListener(e, stop, { once: true, passive: true }));
    return () => { stop(); timers.forEach(clearTimeout); events.forEach(e => window.removeEventListener(e, stop)); try { history.scrollRestoration = 'auto'; } catch { /* 무시 */ } };
  }, [initialFloor]);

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
    document.querySelectorAll('.sketch-floor:not(.is-ground)').forEach(el => observer.observe(el));
    return () => observer.disconnect();
  }, [mode, holdOpen]);

  const changeFloor = useCallback((f: number) => {
    setHoldOpen(false);
    setFloor(f); setExpandedState(null);
    try { history.replaceState(null, '', '#floor-' + f); } catch { /* 무시 */ }
    const go = () => document.getElementById('building-floor-' + f)?.scrollIntoView({ behavior: reduceMotion() ? 'instant' : 'smooth', block: 'start' });
    // 찜한 옷을 보고 있었으면 진열이 다시 그려진 뒤에 옮긴다
    if (document.getElementById('building-floor-' + f)) go(); else requestAnimationFrame(() => requestAnimationFrame(go));
  }, []);
  // 지금 층을 상단 메뉴에 알린다
  useEffect(() => { window.dispatchEvent(new CustomEvent(FLOOR_NOW_EVENT, { detail: floor })); }, [floor]);
  // 상단 메뉴의 로고·옷장 링크는 옷장 안에서 층 이동이 된다
  useEffect(() => {
    const go = (e: Event) => changeFloor(Number((e as CustomEvent<number>).detail));
    window.addEventListener(FLOOR_EVENT, go);
    return () => window.removeEventListener(FLOOR_EVENT, go);
  }, [changeFloor]);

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

      const sections = Array.from(document.querySelectorAll<HTMLElement>('.sketch-floor:not(.is-ground)'));
      const current = sections.reduce((nearest, section) => {
        const distance = (element: HTMLElement) => Math.abs(element.getBoundingClientRect().top - parseFloat(getComputedStyle(element).scrollMarginTop));
        return distance(section) < distance(nearest) ? section : nearest;
      });
      const next = Number(current.dataset.floor) - Math.sign(event.deltaY);
      if (next < 2 || next > 5) return;   // 1층(쇼윈도)은 입구 화면으로 옮겼다
      lastMove = now;
      changeFloor(next);
    };

    window.addEventListener('wheel', onWheel, { passive: false });
    return () => window.removeEventListener('wheel', onWheel);
  }, [changeFloor, mode]);

  // 목록 보기는 바둑판·표 두 가지. 목록이 아닐 때 고르면 목록으로 들어가며 그 방식으로 연다
  const showList = (v: ListViewKind) => {
    writeLS(KEYS.listView, v); setListViewState(v);
    setMode('list');
  };
  const setMode = (m: Mode) => {
    if (m === mode) return;
    writeLS(KEYS.mode, m); setModeState(m);
    if (m === 'list') setListFilterState(f => ({ ...f, floor: floor > 1 ? [String(floor)] : [], seg: [], subtype: [] }));
    if (m === 'list') window.scrollTo({ top: 0, behavior: 'instant' });   // 진열의 층 위치가 아니라 목록 맨 위에서 시작한다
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
    items, visible, held,
    reportMisfit: it => setHoldDialog({ kind: 'misfit', it }),
    find: id => items.find(x => x.id === id) ?? held.find(x => x.id === id), floor, mode, query, boutiqueFilter, sort, selection, mood, detail, editing, info, expanded, offset,
    listFilter, listEdit, listView, picked, stage, dataMode, readOnly,
    changeCount: dataMode === 'local' ? items.filter(x => x.hidden).length + Object.keys(edits).length : 0,
    isSelected: id => selection.includes(id),
    openDetail: (id, trigger, opts) => {
      returnTo.current = trigger ? { item: trigger.dataset.item, detail: trigger.dataset.detail } : null;
      setDetail(id); setEditing(null); setInfo(!!opts?.info);
    },
    setInfo,
    closeDetail: () => {
      if (detail == null) return;
      setDetail(null); setEditing(null); setInfo(false);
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
    clearSelection: () => { setSelection([]); writeLS(KEYS.selection, []); },
    setExpanded: key => {
      setExpandedState(key);
      if (key) requestAnimationFrame(() => document.querySelector<HTMLElement>(`#store-content [data-expand="${key}"]`)?.focus({ preventScroll: true }));
    },
    moveRack: (key, step, total, capacity) => {
      const max = Math.max(0, Math.ceil(total / capacity) - 1) * capacity;
      const cur = Math.floor((offset[key] || 0) / capacity) * capacity, next = Math.max(0, Math.min(max, cur + step * capacity));
      if (next === cur) return;
      setOffsetMap(o => ({ ...o, [key]: next }));
    },
    setListFilter: patch => setListFilterState(f => ({ ...f, ...patch })),
    setListEdit,
    setPicked,
    setEditing,
    removeItems: async ids => {
      ids = ids.filter(id => !items.find(x => x.id === id)?.hidden);
      if (!ids.length) return;
      const one = ids.length === 1 ? items.find(x => x.id === ids[0]) : null;
      if (!(await askConfirm({ title: one ? `「${one.name}」 옷을 목록에서 지울까요?` : `${ids.length}벌을 목록에서 지울까요?`, body: '옷장 목록에서 숨겨요. 삭제한 옷은 나중에 복원할 수 있어요.' }))) return;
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
      if (dataMode === 'local') { const e = { ...edits, [id]: patch }; setEdits(e); persistLocal(next, e); toast('정보를 고쳐 두었어요.'); }
      else { const r = await updateItem(id, patch); toast(r.ok ? '정보를 고쳐 두었어요.' : '저장하지 못했어요: ' + (r.error || '')); }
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
  const docked = useWide() && !isWindow;

  // 찜한 옷: 샀어요(옷장 진열로 옮긴다) · 안 살래요(찜한 옷에서 뺀다)
  const jobOf = (it: Item) => jobOfCandidate(it.id);
  const buyHeld = async (it: Item) => {
    if (dataMode !== 'supabase') return toast('아카이브에 연결되지 않아 찜한 옷을 바꿀 수 없어요.');
    if (!(await askConfirm({ title: `「${it.name}」을 옷장에 들일까요?`, body: '상품컷으로 진열하고 찜한 옷에서 빼요. 정보는 진열한 뒤 고치실 수 있어요.', confirm: '옷장에 들이기' }))) return;
    const r = await buyHeldItem(jobOf(it));
    if (!r.ok) return toast(r.error);
    const bought = r.item!;
    setHeld(h => h.filter(x => x.id !== it.id));
    setItems(list => [...list, bought]);
    // Styling room에 담겨 있었으면 새 옷으로 바꿔 담는다
    if (selection.includes(it.id)) { const next = selection.map(id => (id === it.id ? bought.id : id)); setSelection(next); writeLS(KEYS.selection, next); }
    toast(`「${bought.name}」을 옷장에 들여 두었어요.`);
  };
  const releaseHeld = async (it: Item) => {
    if (dataMode !== 'supabase') return toast('아카이브에 연결되지 않아 찜한 옷을 바꿀 수 없어요.');
    if (!(await askConfirm({ title: `「${it.name}」을 찜한 옷에서 뺄까요?`, body: '찜한 옷에서 빠지고 되돌릴 수 없어요. 상담 요청이 남아 있으면 컨시어지에서 다시 찜하실 수 있어요.', confirm: '찜한 옷에서 빼기' }))) return;
    const r = await releaseHeldItem(jobOf(it));
    if (!r.ok) return toast(r.error);
    setHeld(h => h.filter(x => x.id !== it.id));
    if (selection.includes(it.id)) { const next = selection.filter(id => id !== it.id); setSelection(next); writeLS(KEYS.selection, next); }
    toast('찜한 옷에서 빼 두었어요.');
  };
  // 찜한 뒤의 흐름 (이슈 #160): 진행 바꾸기 · 메모와 다시 판정 · 맞지 않았어요 · 기록 지우기
  const patchHold = (id: number, patch: Partial<HoldInfo>) =>
    setHeld(h => h.map(x => (x.id === id ? { ...x, hold: { ...holdOf(x)!, ...patch } } as Item : x)));
  const local = () => { toast('아카이브에 연결되지 않아 찜한 옷을 바꿀 수 없어요.'); return false; };
  const setHoldStage = async (it: Item, stage: HoldStage) => {
    if (dataMode !== 'supabase') return void local();
    const before = holdOf(it)?.stage;
    patchHold(it.id, { stage });
    const r = await updateHeldItem(jobOf(it), { stage });
    if (!r.ok) { if (before) patchHold(it.id, { stage: before }); toast(r.error); }
  };
  const saveHoldNote = async (it: Item, v: { notes: string; refs: string[] }, rejudge: boolean) => {
    if (dataMode !== 'supabase') return local();
    const r = await updateHeldItem(jobOf(it), v);
    if (!r.ok) { toast(r.error); return false; }
    patchHold(it.id, v);
    if (!rejudge) { toast('메모를 적어 두었어요.'); return true; }
    const j = await rejudgeHeldItem(jobOf(it));
    if (!j.ok) { toast(j.error); return false; }
    patchHold(it.id, { judging: j.id });
    announceJobs();
    toast('다시 판정을 맡겼어요. 컨시어지 103 프라이빗 상담실에서 처음 상담에 이어 보실 수 있어요.');
    return true;
  };
  const reportMisfit = async (it: Item, report: MisfitReport) => {
    if (dataMode !== 'supabase') { toast('아카이브에 연결되지 않아 기록을 남길 수 없어요.'); return false; }
    const fromHeld = isCandidate(it);
    if (report.returned && !(await askConfirm(fromHeld
      ? { title: `「${it.name}」을 찜한 옷에서 뺄까요?`, body: '반품한 옷으로 기록을 남기고 찜한 옷에서 빼요. 찜한 옷에서 뺀 것은 되돌릴 수 없어요.', confirm: '기록하고 빼기' }
      : { title: `「${it.name}」을 진열에서 내릴까요?`, body: '반품한 옷으로 기록을 남기고 진열에서 내려요. 목록의 숨긴 옷에서 복원하실 수 있어요.', confirm: '기록하고 내리기' }))) return false;
    if (fromHeld) {
      const r = await reportMisfitHeld(jobOf(it), report);
      if (!r.ok) { toast(r.error); return false; }
      setHeld(h => h.filter(x => x.id !== it.id));
      if (r.item) setItems(list => [...list, r.item!]);
      if (selection.includes(it.id)) { const next = r.item ? selection.map(id => (id === it.id ? r.item!.id : id)) : selection.filter(id => id !== it.id); setSelection(next); writeLS(KEYS.selection, next); }
      if (r.misfit) setMisfits(m => [{ ...r.misfit!, src: it.src }, ...m]);
    } else {
      const r = await reportMisfitItem(it.id, report);
      if (!r.ok) { toast(r.error); return false; }
      if (report.returned) setItems(list => list.map(x => (x.id === it.id ? { ...x, hidden: true } : x)));
      if (r.misfit) setMisfits(m => [{ ...r.misfit!, src: it.src }, ...m]);
    }
    toast(report.returned ? '기록을 남기고 정리해 두었어요.' : '기록을 남겨 두었어요. 다음 구매 상담에서 짚어 드릴게요.');
    return true;
  };
  const forgetMisfit = async (m: MisfitView) => {
    if (dataMode !== 'supabase') return void local();
    if (!(await askConfirm({ title: `「${m.name}」 기록을 지울까요?`, body: '맞지 않았던 점의 기록만 지워지고 되돌릴 수 없어요. 옷장의 옷은 그대로예요.', confirm: '기록 지우기' }))) return;
    const r = await removeMisfitRecord(m.id);
    if (!r.ok) return toast(r.error);
    setMisfits(list => list.filter(x => x.id !== m.id));
    toast('기록을 지웠어요.');
  };

  const saveToLookbook = async (title: string, r: { items: Item[]; reason: string }) => {
    if (r.items.some(isCandidate)) return toast('아직 사지 않은 옷이 들어 있어 갤러리에 담을 수 없어요. 찜한 옷에서 「샀어요」를 누르신 뒤 담아 주세요.');
    const ids = r.items.map(x => x.id);
    if (dataMode === 'supabase') {
      const res = await saveLook({ title, item_ids: ids, reason: r.reason, mood });
      return toast(res.ok ? '갤러리에 보관해 드렸어요.' : '저장하지 못했어요: ' + (res.error || ''));
    }
    const looks = readLS<unknown[]>(KEYS.looks, []);
    writeLS(KEYS.looks, [{ id: Date.now().toString(), title, item_ids: ids, reason: r.reason, created_at: new Date().toISOString() }, ...looks]);
    toast('갤러리에 보관해 드렸어요.');
  };

  return <>
    <main className="wardrobe-layout interior-layout building-layout" data-styling-open={stylingOpen && !isWindow}>
      <section className="boutique-controls" aria-label="옷장 메뉴" data-filter-open={filterOpen}>
        {/* 옷 검색: 층 줄 왼쪽 */}
        <label className="toolbar-search building-search" inert={isWindow} aria-hidden={isWindow}>
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.3" /><path d="m16 16 4 4" stroke="currentColor" strokeWidth="1.3" /></svg>
          <input id="search" type="search" aria-label="옷 검색" placeholder="옷 검색" value={query}
            onChange={e => { setQuery(e.target.value.trim() ? e.target.value : ''); setOffsetMap({}); }}
            onKeyDown={e => { if (e.key === 'Escape') { setQuery(''); setOffsetMap({}); } }} />
        </label>
        <nav className="floor-nav" id="floors" aria-label="층 선택">
          {floorLabels.map(([f, label]) => (
            <button key={f} className="floor-button" data-floor={f} aria-current={!holdOpen && f === floor ? 'page' : undefined} onClick={() => changeFloor(+f)}><b>{f}F</b><span>{label}</span></button>
          ))}
          {/* 찜: 층이 아니라 살까 고민하는 옷을 찜해 둔 자리. 누르면 진열 자리에 찜한 옷이 보인다 */}
          <button className="floor-button floor-hold" aria-current={holdOpen ? 'page' : undefined} onClick={() => { setHoldOpen(true); window.scrollTo({ top: 0, behavior: 'instant' }); }}><b>찜</b><span>{held.length}</span></button>
        </nav>
        {/* 오른쪽 아이콘: 필터(왼쪽으로 펼쳐진다) · 보기 전환 · 옷 등록 */}
        <div className="interior-toolbar building-tools" inert={isWindow} aria-hidden={isWindow}>
          {mode === 'list' ? <ListFilterBar api={api} open={filterOpen} onOpen={setFilterOpen} /> : (() => {
            const bar = boutiqueFields(visible, boutiqueFilter, f => { setBoutiqueFilter(f); setOffsetMap({}); });
            return <FilterBar open={filterOpen} onOpen={setFilterOpen} fields={bar.fields} active={bar.active} summary={bar.summary} onReset={bar.reset} />;
          })()}
          <SortMenu value={sort} onChange={s => { setSort(s); setOffsetMap({}); }} />
          <div className="mode-switch tool-modes" role="group" aria-label="보기 방식">
            <button type="button" data-mode="boutique" aria-pressed={mode === 'boutique'} aria-label="진열 보기" title="진열 보기" onClick={() => setMode('boutique')}>
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M12 7.5a2 2 0 1 1 2-2c0 1-.9 1.4-2 2.2V9m0 0L3.5 15.5c-.7.5-.4 1.5.5 1.5h16c.9 0 1.2-1 .5-1.5L12 9Z" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" strokeLinecap="round" /></svg>
            </button>
            <button type="button" data-mode="list" aria-pressed={mode === 'list' && listView === 'grid'} aria-label="바둑판 목록" title="바둑판 목록" onClick={() => showList('grid')}>
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" fill="none" stroke="currentColor" strokeWidth="1.3" /></svg>
            </button>
            <button type="button" data-mode="table" aria-pressed={mode === 'list' && listView === 'table'} aria-label="표 목록 (속성 전체)" title="표 목록 (속성 전체)" onClick={() => showList('table')}>
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 5h16v14H4zM4 10h16M4 14.5h16M9 5v14" fill="none" stroke="currentColor" strokeWidth="1.3" /></svg>
            </button>
          </div>
          {!readOnly && <button type="button" className="tool-icon tool-add" aria-label="옷 분석 · 등록" title="옷 분석 · 등록" onClick={() => registerRef.current?.showModal()}>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="1.3" /></svg>
          </button>}
        </div>
      </section>
      <section className="wardrobe-main interior-room" aria-label={mode === 'list' && !isWindow ? '옷 목록' : '부티크 진열 벽'}>
        <div className="room-ceiling" aria-hidden="true"><i /><i /><i /><i /><i /></div>
        {holdOpen ? <HoldShelf api={api} misfits={misfits} on={{ onBuy: buyHeld, onRelease: releaseHeld, onStage: setHoldStage, onNote: it => setHoldDialog({ kind: 'note', it }), onMisfit: it => setHoldDialog({ kind: 'misfit', it }), onForget: forgetMisfit }} /> : mode === 'list' ? <ListView api={api} /> : <Building api={api} stageRef={stageRef} />}
        <p id="display-count" className="sr-only" aria-live="polite">
          {isWindow ? '1F 쇼윈도' : mode === 'list' ? '목록 보기' : `${boutiqueList.length}점 · ${query ? '검색 결과' : '상품컷으로 정리한 컬렉션'}`}
        </p>
      </section>
      {!isWindow && <button type="button" className="styling-toggle" aria-controls="styling-panel" aria-expanded={stylingOpen} aria-label={stylingOpen ? "Styling Room 닫기" : "Styling Room 열기"} onClick={toggleStyling}>{stylingOpen ? ">>" : "<<"}</button>}
      <StylingRoom api={api} onSave={saveToLookbook} onMessage={toast} inert={isWindow || !stylingOpen}
        detail={docked ? <DetailPanel api={api} toast={toast} docked /> : undefined} />
    </main>
    <AnalyzeDialog ref={registerRef} dataMode={dataMode} toast={toast} clip={clip}
      onAdded={it => {
      setItems(list => [...list, it]); setListFilterState(f => f); setExpandedState(null);
      changeFloor(cat(it.seg)![2]);
    }} />
    {!docked && <DetailPanel api={api} toast={toast} />}
    {holdDialog?.kind === 'note' && holdOf(holdDialog.it) && <HoldNoteDialog it={holdDialog.it} info={holdOf(holdDialog.it)!} onClose={() => setHoldDialog(null)} onSave={(v, again) => saveHoldNote(holdDialog.it, v, again)} />}
    {holdDialog?.kind === 'misfit' && <MisfitDialog it={holdDialog.it} from={isCandidate(holdDialog.it) ? 'held' : 'wardrobe'} onClose={() => setHoldDialog(null)} onSubmit={r => reportMisfit(holdDialog.it, r)} />}
    <div className="toast" id="toast" role="status" aria-live="polite">
      {toastState && <><span>{toastState.msg}</span>{toastState.undo && <button type="button" className="toast-undo" onClick={() => { toastState.undo!(); toast('되돌렸어요.'); }}>되돌리기</button>}</>}
    </div>
  </>;
}
