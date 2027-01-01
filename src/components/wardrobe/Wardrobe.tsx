'use client';
import { inTour, roomPath, tellTour } from '@/lib/tour';
import { josa } from '@/lib/josa';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import { saveLook, setHidden, updateItem } from '@/app/actions';
import { buyHeldItem, releaseHeldItem } from '@/app/ai-job-actions';
import { holdOf, isCandidate, jobOfCandidate, type HoldInfo, type HoldStage } from '@/lib/candidate';
import { binItem, discardBinned, removeMisfitRecord, rejudgeHeldItem, reportMisfitHeld, reportMisfitItem, updateHeldItem } from '@/app/hold-actions';
import { binOf, inBin, type MisfitView } from '@/lib/misfit-options';
import { HoldShelf } from './HoldShelf';
import { BinShelf } from './BinShelf';
import { BinDialog, HoldNoteDialog, MisfitDialog, type BinReport, type MisfitReport } from './HoldDialogs';
import { announceJobs } from '@/components/site/ConciergeBell';
import type { Item } from '@/lib/wardrobe';
import { DetailPanel } from './DetailPanel';
import { PhoneWardrobe } from './PhoneWardrobe';
import { ListView, ListFilterBar } from './ListView';
import { FLOOR_EVENT, FLOOR_NOW_EVENT } from '@/components/site/SiteHeader';
import { getSettings } from '@/components/site/settings';
import { StylingRoom } from './StylingRoom';
import { KEYS, readLS, readSS, SESSION_KEYS, writeLS, writeSS } from './storage';
import { isOwnPage, OWN_PAGE_MSG, readClipHash, type Clip } from '@/lib/clip';
import { offerClip } from '@/lib/clip-relay';
import { askConcierge } from '@/lib/consult-return';
import { askConfirm } from '@/components/site/ConfirmDialog';
import { InlineScript } from '@/components/site/InlineScript';
import { peekParked } from '@/lib/consult-return';
import { DEFAULT_SORT, parseSort, type Sort } from '@/lib/item-sort';
import { SortMenu } from './SortMenu';
import { Insights } from '@/components/site/Insights';
import { computeInsights } from '@/lib/insights';
import { insightLookIds } from '@/app/insights-actions';
import { EMPTY_LIST_FILTER, type Api, type ListFilter, type ListView as ListViewKind } from './types';

/** 구독할 것이 없는 외부 값(useSyncExternalStore)에 넘긴다 */
const noSubscribe = () => () => {};
/** 연결이 끊겨 서버의 답을 받지 못했을 때 */
const OFFLINE: { ok: boolean; error?: string } = { ok: false, error: '연결이 잠시 끊겼어요. 다시 눌러 주세요.' };
/** 착용컷이 없는 코디는 룩북이 아니라 갤러리의 「보관한 코디」에 모인다 (SavedLooks.tsx) */
const SAVED = '갤러리의 「보관한 코디」에 넣어 드렸어요.';

type Edits = Record<number, { name: string; seg: string; option: string; shop?: string; bought_at?: string | null; attrs: Item['attrs'] }>;
/** 이미 받은 「옷장에 담기」 값(주소의 # 부분, 최근 20개). 같은 값으로 창을 다시 열지 않는다 */
const CLIP_TAKEN_KEY = 'maison-clip-taken-list';
const floorFromHash = (fallback: number) => Number(location.hash.match(/^#floor-([2-5])$/)?.[1] || fallback);

// PC 2단 화면(1000px 이상)에서는 상세를 Styling room 아래 칸에 넣는다
const WIDE = '(min-width: 1000px)';
const onWide = (cb: () => void) => { const m = matchMedia(WIDE); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); };
const useWide = () => useSyncExternalStore(onWide, () => matchMedia(WIDE).matches, () => false);

/** 진열 자리에 보일 화면 */
type Pane = 'wall' | 'held' | 'bin' | 'stats';
/** 화면을 바꿀 때 지금 화면을 흐리게 지우는 시간(ms). building.css의 .wardrobe-main[data-leaving]과 맞춘다 */
const PANE_OUT = 180;

export function Wardrobe({ initialItems, initialHeld = [], initialMisfits = [], initialFloor, dataMode, readOnly = false, phone = false }: { initialItems: Item[]; initialHeld?: Item[]; initialMisfits?: MisfitView[]; initialFloor: number; dataMode: 'supabase' | 'local'; readOnly?: boolean; phone?: boolean }) {
  const [items, setItems] = useState(initialItems);
  // 찜한 옷: 살까 고민하는 옷. Styling room 손잡이 아래 「찜」 손잡이를 누르면 진열 자리에 보인다
  const [held, setHeld] = useState(initialHeld);
  const [serverHeld, setServerHeld] = useState(initialHeld);
  if (initialHeld !== serverHeld) { setServerHeld(initialHeld); setHeld(initialHeld); }
  // 받아 보니 맞지 않았던 옷의 기록 (이슈 #160, 찜한 옷 맨 아래)
  const [misfits, setMisfits] = useState(initialMisfits);
  const [serverMisfits, setServerMisfits] = useState(initialMisfits);
  if (initialMisfits !== serverMisfits) { setServerMisfits(initialMisfits); setMisfits(initialMisfits); }
  // 열린 창: 찜한 옷 메모 · 다시 판정(note), 맞지 않았어요(misfit, 찜한 옷), 수거함에 넣기(bin) · 폐기 이유 고치기(discard, 옷장 옷)
  const [holdDialog, setHoldDialog] = useState<{ kind: 'note' | 'misfit' | 'bin' | 'discard'; it: Item; m?: MisfitView } | null>(null);
  // 진열 자리에 보일 것: 진열 벽 · 찜한 옷 · 수거함 · 옷장 기록. 상단 메뉴와 오른쪽 칸 · 서랍은 그대로 두고 이 자리만 바꾼다.
  // 바꿀 때는 지금 화면을 흐리게 지운 뒤(PANE_OUT) 새 화면을 띄운다. drawn이 지금 그리고 있는 화면이다
  const [pane, setPane] = useState<Pane>('wall');
  const [drawn, setDrawn] = useState<Pane>('wall');
  const holdOpen = pane === 'held', binOpen = pane === 'bin', statsOpen = pane === 'stats';
  useEffect(() => {
    if (pane === drawn) return;
    const t = setTimeout(() => { setDrawn(pane); window.scrollTo({ top: 0, behavior: 'instant' }); }, PANE_OUT);
    return () => clearTimeout(t);
  }, [pane, drawn]);
  // 옷장 기록: 룩북 룩의 옷 묶음은 처음 열 때 한 번 받고, 통계는 지금 옷 목록으로 계산한다
  const [lookIds, setLookIds] = useState<number[][] | null>(null);
  useEffect(() => { if (statsOpen && !lookIds) insightLookIds().then(setLookIds, () => setLookIds([])); }, [statsOpen, lookIds]);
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
  // 층을 옮길 때 진열 벽이 위아래로 움직이도록 방향을 남긴다(올라가면 up). 벽이 움직임을 마치면 지운다
  const floorRef = useRef(initialFloor);
  const [listView, setListViewState] = useState<ListViewKind>('grid');
  // 처음엔 닫힌 상태로 그린다. 열린 채로 시작하면 모바일에서 첫 1초 동안 패널이 진열장 위를 덮어 옷이 눌리지 않는다
  const [stylingOpen, setStylingOpen] = useState(true);
  // 컨시어지에서 「옷장에서 고르기」로 왔으면 아래에 「상담으로 돌아가기」 띠를 띄운다 (consult-return.ts)
  // (맡겨 둔 상태는 옷장에 있는 동안 바뀌지 않으므로 구독할 것이 없다. 서버 그림에서는 띄우지 않는다)
  const fromConsult = useSyncExternalStore(noSubscribe, () => peekParked() != null, () => false);
  const [query, setQuery] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  // 진열 자리 화면을 연다(같은 것을 다시 누르면 진열 벽으로). 펼친 필터는 닫는다
  const togglePane = (p: Pane) => { setFilterOpen(false); setPane(now => (now === p ? 'wall' : p)); };
  const [selection, setSelection] = useState<number[]>([]);
  const [mood, setMood] = useState('로맨틱');
  const [detail, setDetail] = useState<number | null>(null);
  const [info, setInfo] = useState(false);
  useEffect(() => { tellTour({ hint: detail == null ? null : 'sheet' }); }, [detail]);
  const [editing, setEditing] = useState<number | null>(null);
  const [listFilter, setListFilterState] = useState<ListFilter>(EMPTY_LIST_FILTER);
  // 옷장 정렬 (기본은 진열 순서)
  const [sort, setSort] = useState<Sort>(DEFAULT_SORT);
  // 되살린 값이 화면 상태에 반영된 뒤에만 저장한다. ref로 표시하면 상태가 반영되기 전(개발 모드의 효과 두 번 실행 등)에 빈 값을 써 버린다
  const [filtersRestored, setFiltersRestored] = useState(false);
  // 필터·검색어가 바뀌면 탭 저장소에 남긴다
  useEffect(() => {
    if (filtersRestored) writeSS(SESSION_KEYS.filters, { list: listFilter, query, sort });
  }, [filtersRestored, listFilter, query, sort]);
  const [listEdit, setListEdit] = useState(false);
  // 진열 벽에서 보고 있는 면(탭). 빈 값은 층의 첫 면이다
  const [face, setFaceState] = useState('');
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [edits, setEdits] = useState<Edits>({});
  const [toastState, setToast] = useState<{ msg: string; undo?: () => Promise<boolean> } | null>(null);
  /** 옷 추가는 컨시어지 새 상담의 「옷 추가」로 시작한다. 「옷장에 담기」로 가져온 상품은 그 상담의 첨부로 건넨다 */
  const addViaConcierge = (clip?: Clip) => { askConcierge({ flow: 'pressing', ...(clip ? { clip } : {}) }); router.push(roomPath('/ai')); };
  const returnTo = useRef<{ item?: string; detail?: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // 「옷장에 담기」 버튼이 주소 # 뒤에 담아 보낸 상품을 받아 컨시어지 「옷 추가」 상담으로 넘긴다.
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
      askConcierge({ flow: 'pressing', clip: c }); router.push(roomPath('/ai'));
    };
    void take(true);
    const again = () => void take(false);
    window.addEventListener('hashchange', again);
    return () => window.removeEventListener('hashchange', again);
  }, [readOnly, router]);

  const toast = useCallback((msg: string, undo?: () => Promise<boolean>) => {
    setToast({ msg, undo });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), undo ? 6000 : 3500);
  }, []);

  // 처음 열 때 브라우저 저장값 복원 (서버 렌더와 어긋나지 않게 마운트 후에)
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect -- 마운트 후 브라우저 저장값 복원 */
    const startFloor = floorFromHash(initialFloor);
    setFloor(startFloor);
    floorRef.current = startFloor;
    // 컨시어지의 「찜한 옷 보기」는 /wardrobe#hold로 온다
    if (location.hash === '#hold') { setPane('held'); history.replaceState(null, '', location.pathname + location.search); }
    setStylingOpen(window.matchMedia('(min-width: 1000px)').matches);
    // 필터·검색어: 같은 탭에서는 화면을 옮기거나 새로고침해도 이어 쓴다. 지금 형식에 있는 칸만 받는다
    const saved = readSS<{ list?: Record<string, unknown>; query?: unknown; sort?: unknown }>(SESSION_KEYS.filters, {});
    const pick = <T extends Record<string, unknown>>(base: T, v?: Record<string, unknown>): T => Object.fromEntries(Object.entries(base).map(([k, d]) => {
      const x = v?.[k];
      return [k, Array.isArray(d) ? (Array.isArray(x) ? x.filter(e => typeof e === 'string') : d) : typeof x === typeof d ? x : d];
    })) as T;
    // 층은 주소(#floor-N)가 정한다. 중분류 · 소분류는 다른 층의 것일 수 있어 비운다
    setListFilterState({ ...pick(EMPTY_LIST_FILTER, saved.list), floor: [String(startFloor)], seg: [], subtype: [] });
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
      const mine = readLS<Item[]>(KEYS.userItems, []);
      // 매장 안내에서는 방금 건 옷을 바로 찾도록 앞에 건다
      list = (inTour() ? [...mine, ...initialItems] : [...initialItems, ...mine]).map(it => {
        const ed = e[it.id];
        return { ...it, ...(ed ? { name: ed.name || it.name, seg: (ed.seg || it.seg) as Item['seg'], option: ed.option || it.option, attrs: { ...it.attrs, ...ed.attrs } } : {}), hidden: hidden.has(it.id) };
      });
      setItems(list);
    }
    setSelection(readLS<number[]>(KEYS.selection, []).filter(id => list.some(x => x.id === id && !x.hidden) || initialHeld.some(x => x.id === id)));
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const visible = useMemo(() => items.filter(it => !it.hidden), [items]);

  /** 다른 화면에서 이 화면으로 온 때. 화면이 통째로 움직이는 동안(PageFade) 벽까지 따로 움직이지 않게 한다 */
  const arrived = useRef(0);
  // body 속성: 기존 CSS가 body[data-floor] 등으로 층·모드별 스타일을 고른다.
  // 칠하기 전에 붙여야 속성 없는 바탕(예전 스타일)이 잠깐 보이지 않는다: 첫 방문은 아래 InlineScript가,
  // 다른 화면에서 옮겨 올 때와 층 · 상세가 바뀔 때는 이 레이아웃 효과가 붙인다
  useLayoutEffect(() => {
    const b = document.body;
    // data-mode=list: 예전 진열 보기와 구분하던 값. 목록 CSS가 아직 이 값으로 고른다
    if (b.dataset.page !== 'wardrobe') arrived.current = performance.now();
    // 핸드폰은 다른 이름을 붙여 PC 옷장의 CSS가 걸리지 않게 한다
    if (phone) { b.dataset.page = 'phone-wardrobe'; return; }
    b.dataset.page = 'wardrobe'; b.dataset.floor = String(floor); b.dataset.mode = 'list';
    b.classList.remove('is-showwindow');
    b.classList.toggle('detail-open', detail != null);
  }, [floor, detail, phone]);
  useEffect(() => () => {
    const b = document.body;
    for (const k of ['page', 'floor', 'mode']) delete b.dataset[k];
    b.classList.remove('is-showwindow', 'detail-open');
  }, []);

  // 층을 바꾸면 목록을 그 층으로 거르고 중분류 · 소분류를 비운다. 찜한 옷 · 수거함을 보고 있었으면 닫는다
  const changeFloor = useCallback((f: number) => {
    if (f !== floorRef.current && performance.now() - arrived.current > 900) document.body.dataset.floorMove = f > floorRef.current ? 'up' : 'down';
    floorRef.current = f;
    setPane('wall');
    setFloor(f);
    setListFilterState(x => ({ ...x, floor: [String(f)], seg: [], subtype: [] }));
    setFaceState('');
    try { history.replaceState(null, '', '#floor-' + f); } catch { /* 무시 */ }
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);
  // 층 주소(#floor-N)로 바뀌면 그 층을 연다 (상단 메뉴 · 입구의 층 링크)
  useEffect(() => {
    const onHash = () => /^#floor-[2-5]$/.test(location.hash) && changeFloor(floorFromHash(2));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [changeFloor]);
  // 지금 층을 상단 메뉴에 알린다 (층 선택은 상단 메뉴가 맡는다. 찜을 보는 동안은 층 없음)
  useEffect(() => { window.dispatchEvent(new CustomEvent(FLOOR_NOW_EVENT, { detail: pane === 'wall' ? floor : 0 })); }, [floor, pane]);
  // 상단 메뉴의 로고 · 옷장 링크는 옷장 안에서 층 이동이 된다
  useEffect(() => {
    const go = (e: Event) => changeFloor(Number((e as CustomEvent<number>).detail));
    window.addEventListener(FLOOR_EVENT, go);
    return () => window.removeEventListener(FLOOR_EVENT, go);
  }, [changeFloor]);

  // 보기는 바둑판 · 표 두 가지
  // 소분류 선택지는 보기마다 다르므로(바둑판은 지금 면, 표는 층 · 중분류) 보기를 바꾸면 비운다
  const showList = (v: ListViewKind) => { writeLS(KEYS.listView, v); setListViewState(v); setListFilterState(x => ({ ...x, subtype: [] })); };

  /** 화면을 먼저 바꾸고 저장한다. 저장하지 못하면 화면을 되돌리고 알린 뒤 false */
  const setHiddenFor = async (ids: number[], hidden: boolean): Promise<boolean> => {
    const mark = (v: boolean) => setItems(list => list.map(it => (ids.includes(it.id) ? { ...it, hidden: v } : it)));
    mark(hidden);
    if (dataMode === 'local') {
      const rest = readLS<number[]>(KEYS.hidden, []).filter(id => !ids.includes(id));
      writeLS(KEYS.hidden, hidden ? [...rest, ...ids] : rest);
      return true;
    }
    const r = await setHidden(ids, hidden).catch(() => OFFLINE);
    if (!r.ok) { mark(!hidden); toast('저장하지 못했어요: ' + (r.error || '')); }
    return r.ok;
  };

  const toggleStyling = () => setStylingOpen(open => !open);

  const misfitIds = useMemo(() => new Set(misfits.filter(inBin).map(m => m.clothes_id!)), [misfits]);
  const binRecord = (id: number) => misfits.find(m => inBin(m) && m.clothes_id === id);
  const api: Api = {
    items, visible, held, misfitIds,
    toBin: it => setHoldDialog({ kind: 'bin', it }),
    addSamples: () => { askConcierge({ flow: 'pressing', sample: floor }); router.push(roomPath('/ai')); },
    wearAgain: id => { const m = binRecord(id); if (m) void wearAgain(m); },
    discard: id => { const m = binRecord(id); if (m) void discard(m); },
    find: id => items.find(x => x.id === id) ?? held.find(x => x.id === id), floor, query, sort, selection, mood, detail, editing, info,
    listFilter, listEdit, listView: phone ? 'grid' : listView, picked, dataMode, readOnly, face,
    setFace: k => { setFaceState(k); setListFilterState(x => ({ ...x, subtype: [] })); },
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
    setListFilter: patch => setListFilterState(f => ({ ...f, ...patch })),
    setListEdit,
    setPicked,
    setEditing,
    removeItems: async ids => {
      ids = ids.filter(id => !items.find(x => x.id === id)?.hidden);
      if (!ids.length) return;
      const one = ids.length === 1 ? items.find(x => x.id === ids[0]) : null;
      if (!(await askConfirm({ title: one ? `「${one.name}」 옷을 목록에서 지울까요?` : `${ids.length}벌을 목록에서 지울까요?`, body: '옷장 목록에서 숨겨요. 삭제한 옷은 나중에 복원할 수 있어요.' }))) return;
      if (!(await setHiddenFor(ids, true))) return;
      const sel = selection.filter(id => !ids.includes(id));
      setSelection(sel); writeLS(KEYS.selection, sel);
      setPicked(new Set());
      if (detail != null && ids.includes(detail)) { setDetail(null); setEditing(null); }
      toast(`${ids.length}개를 삭제했어요.`, () => setHiddenFor(ids, false));
    },
    restoreItems: async ids => { if (!(await setHiddenFor(ids, false))) return; setPicked(new Set()); toast(`${ids.length}개를 복원했어요.`); },
    saveEdit: async (id, patch) => {
      // 저장한 뒤에 서식을 닫는다. 저장하지 못하면 적은 내용을 그대로 두어 다시 저장하실 수 있게 한다
      if (dataMode === 'local') { const e = { ...edits, [id]: patch }; setEdits(e); writeLS(KEYS.edits, e); }
      else { const r = await updateItem(id, patch).catch(() => OFFLINE); if (!r.ok) return toast('저장하지 못했어요: ' + (r.error || '')); }
      setItems(list => list.map(it => (it.id === id ? { ...it, ...patch, seg: patch.seg as Item['seg'] } : it)));
      setEditing(at => (at === id ? null : at));
      toast('정보를 고쳐 두었어요.');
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

  const isWindow = false;
  const wide = useWide() && !isWindow;

  // 찜한 옷: 샀어요(옷장 진열로 옮긴다) · 안 살래요(찜한 옷에서 뺀다)
  const jobOf = (it: Item) => jobOfCandidate(it.id);
  const buyHeld = async (it: Item) => {
    if (dataMode !== 'supabase') return toast('아카이브에 연결되지 않아 찜한 옷을 바꿀 수 없어요.');
    if (!(await askConfirm({ title: `「${it.name}」${josa(it.name, '을/를')} 옷장에 들일까요?`, body: '상품컷으로 진열하고 찜한 옷에서 빼요. 정보는 진열한 뒤 고치실 수 있어요.', confirm: '옷장에 들이기' }))) return;
    const r = await buyHeldItem(jobOf(it));
    if (!r.ok) return toast(r.error);
    const bought = r.item!;
    setHeld(h => h.filter(x => x.id !== it.id));
    setItems(list => [...list, bought]);
    // Styling room에 담겨 있었으면 새 옷으로 바꿔 담는다
    if (selection.includes(it.id)) { const next = selection.map(id => (id === it.id ? bought.id : id)); setSelection(next); writeLS(KEYS.selection, next); }
    toast(`「${bought.name}」${josa(bought.name, '을/를')} 옷장에 들여 두었어요.`);
  };
  const releaseHeld = async (it: Item) => {
    if (dataMode !== 'supabase') return toast('아카이브에 연결되지 않아 찜한 옷을 바꿀 수 없어요.');
    if (!(await askConfirm({ title: `「${it.name}」${josa(it.name, '을/를')} 찜한 옷에서 뺄까요?`, body: '찜한 옷에서 빠지고 되돌릴 수 없어요. 상담 요청이 남아 있으면 컨시어지에서 다시 찜하실 수 있어요.', confirm: '찜한 옷에서 빼기' }))) return;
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
    toast('다시 상담을 맡겼어요. 컨시어지 103 프라이빗 상담실에서 처음 상담에 이어 보실 수 있어요.');
    return true;
  };
  const reportMisfit = async (it: Item, report: MisfitReport) => {
    if (dataMode !== 'supabase') { toast('아카이브에 연결되지 않아 기록을 남길 수 없어요.'); return false; }
    const fromHeld = isCandidate(it);
    if (report.returned && !(await askConfirm(fromHeld
      ? { title: `「${it.name}」${josa(it.name, '을/를')} 찜한 옷에서 뺄까요?`, body: '반품한 옷으로 기록을 남기고 찜한 옷에서 빼요. 찜한 옷에서 뺀 것은 되돌릴 수 없어요.', confirm: '기록하고 빼기' }
      : { title: `「${it.name}」${josa(it.name, '을/를')} 진열에서 내릴까요?`, body: '반품한 옷으로 기록을 남기고 진열에서 내려요. 목록의 숨긴 옷에서 복원하실 수 있어요.', confirm: '기록하고 내리기' }))) return false;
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
    toast(report.returned ? '기록을 남기고 정리해 두었어요.' : '기록을 남기고 수거함에 맡아 두었어요. 다음 구매 상담에서 짚어 드릴게요.');
    return true;
  };
  /** 옷장 옷을 수거함에 넣는다 (옷은 벽에 그대로 걸려 수거함 색 액자가 된다) */
  const putInBin = async (it: Item, r: BinReport) => {
    if (dataMode !== 'supabase') { toast('아카이브에 연결되지 않아 수거함에 넣을 수 없어요.'); return false; }
    const res = await binItem(it.id, r);
    if (!res.ok) { toast(res.error); return false; }
    if (res.misfit) setMisfits(m => [{ ...res.misfit!, src: it.src }, ...m]);
    toast('수거함에 맡아 두었어요.');
    return true;
  };
  /** 다시 입기: 수거함 기록을 지운다 (옷은 그대로) */
  const wearAgain = async (m: MisfitView) => {
    if (dataMode !== 'supabase') return void local();
    if (!(await askConfirm({ title: `「${m.name}」${josa(m.name, '을/를')} 다시 입으실까요?`, body: `수거함에서 빼고 적어 둔 이유(${binOf(m).join(' · ')})를 지워요. 지운 이유는 되돌릴 수 없어요. 옷은 옷장에 그대로 있어요.`, confirm: '수거함에서 빼기' }))) return;
    const r = await removeMisfitRecord(m.id);
    if (!r.ok) return toast(r.error);
    setMisfits(list => list.filter(x => x.id !== m.id));
    toast('수거함에서 꺼내 두었어요.');
  };
  /**
   * 폐기: 정말 폐기할지 묻고, 적어 둔 이유와 같은지 다시 묻는다. 같으면 그대로, 다르면 이유를 고치는 창을 연 뒤 폐기한다.
   * 옷은 목록에서 빠지고(숨긴 옷에서 복원할 수 있다) 기록은 통계에 남는다
   */
  const discard = async (m: MisfitView) => {
    if (dataMode !== 'supabase') return void local();
    const it = items.find(x => x.id === m.clothes_id);
    if (!it) return toast('옷장에서 이 옷을 찾지 못했어요. 화면을 새로 고쳐 주세요.');
    if (!(await askConfirm({ title: `「${m.name}」${josa(m.name, '을/를')} 폐기할까요?`, body: '옷 목록에서 빠지고 진열 벽에도 걸리지 않아요. 이유 기록은 옷장 기록에 남아요. 잘못 폐기하셨으면 목록의 숨긴 옷에서 복원하실 수 있어요.', confirm: '폐기' }))) return;
    const why = [binOf(m).join(' · '), m.reasons.length ? `맞지 않는 곳 ${m.reasons.join(' · ')}` : '', m.note].filter(Boolean).join(' / ');
    const same = await askConfirm({ title: '폐기하는 이유가 적어 둔 이유와 같나요?', body: `적어 둔 이유: ${why}`, confirm: '같아요 · 폐기', cancel: '이유 고치기' });
    if (same) return void finishDiscard(m, it, { bin: binOf(m), reasons: m.reasons, note: m.note });
    setHoldDialog({ kind: 'discard', it, m });
  };
  const finishDiscard = async (m: MisfitView, it: Item, r: BinReport) => {
    const res = await discardBinned(m.id, r);
    if (!res.ok) { toast(res.error); return false; }
    setMisfits(list => list.map(x => (x.id === m.id ? { ...res.misfit!, src: x.src } : x)));
    setItems(list => list.map(x => (x.id === it.id ? { ...x, hidden: true } : x)));
    if (selection.includes(it.id)) { const next = selection.filter(id => id !== it.id); setSelection(next); writeLS(KEYS.selection, next); }
    if (detail === it.id) { setDetail(null); setEditing(null); setInfo(false); }
    toast('폐기해 두었어요. 이유는 옷장 기록에 남겨 두었어요.');
    return true;
  };
  const forgetMisfit = async (m: MisfitView) => {
    if (dataMode !== 'supabase') return void local();
    if (!(await askConfirm({ title: `「${m.name}」 기록을 지울까요?`, body: '안 입게 된 이유의 기록만 지워지고 되돌릴 수 없어요. 옷장 기록의 통계에서도 빠져요.', confirm: '기록 지우기' }))) return;
    const r = await removeMisfitRecord(m.id);
    if (!r.ok) return toast(r.error);
    setMisfits(list => list.filter(x => x.id !== m.id));
    toast('기록을 지웠어요.');
  };

  /** 저장했으면 true. 저장하지 못하면 창을 열어 둔다 */
  const saveToLookbook = async (title: string, r: { items: Item[]; reason: string }): Promise<boolean> => {
    const ids = r.items.map(x => x.id);
    if (dataMode === 'supabase') {
      const res = await saveLook({ title, item_ids: ids, reason: r.reason, mood }).catch(() => OFFLINE);
      toast(res.ok ? SAVED : '저장하지 못했어요: ' + (res.error || ''));
      return res.ok;
    }
    const looks = readLS<unknown[]>(KEYS.looks, []);
    writeLS(KEYS.looks, [{ id: Date.now().toString(), title, item_ids: ids, reason: r.reason, created_at: new Date().toISOString() }, ...looks]);
    toast(SAVED);
    return true;
  };

  const holdHandlers = { onBuy: buyHeld, onRelease: releaseHeld, onStage: setHoldStage, onNote: (it: Item) => setHoldDialog({ kind: 'note', it }), onMisfit: (it: Item) => setHoldDialog({ kind: 'misfit', it }) };
  const binHandlers = { onWear: wearAgain, onDiscard: discard, onForget: forgetMisfit };
  const overlays = <>
    <DetailPanel api={api} toast={toast} sheet={wide} phone={phone} />
    {holdDialog?.kind === 'note' && holdOf(holdDialog.it) && <HoldNoteDialog it={holdDialog.it} info={holdOf(holdDialog.it)!} onClose={() => setHoldDialog(null)} onSave={(v, again) => saveHoldNote(holdDialog.it, v, again)} />}
    {holdDialog?.kind === 'bin' && <BinDialog it={holdDialog.it} mode="add" onClose={() => setHoldDialog(null)} onSubmit={r => putInBin(holdDialog.it, r)} />}
    {holdDialog?.kind === 'discard' && holdDialog.m && <BinDialog it={holdDialog.it} mode="discard" init={{ bin: binOf(holdDialog.m), reasons: holdDialog.m.reasons, note: holdDialog.m.note }} onClose={() => setHoldDialog(null)} onSubmit={r => finishDiscard(holdDialog.m!, holdDialog.it, r)} />}
    {holdDialog?.kind === 'misfit' && <MisfitDialog it={holdDialog.it} from={isCandidate(holdDialog.it) ? 'held' : 'wardrobe'} onClose={() => setHoldDialog(null)} onSubmit={r => reportMisfit(holdDialog.it, r)} />}
    {fromConsult && <div className="consult-return" role="region" aria-label="상담 중">
      <span>상담 중이에요 · Styling room {selection.length}벌</span>
      <button type="button" className="button primary" onClick={() => router.push(roomPath('/ai'))}>상담으로 돌아가기</button>
    </div>}
    <div className="toast" id="toast" role="status" aria-live="polite">
      {toastState && <><span>{toastState.msg}</span>{toastState.undo && <button type="button" className="toast-undo" onClick={async () => { if (await toastState.undo!()) toast('되돌렸어요.'); }}>되돌리기</button>}</>}
    </div>
  </>;

  if (phone) return <>
    <InlineScript html="document.body.dataset.page='phone-wardrobe'" />
    <PhoneWardrobe api={api} pane={pane} onPane={togglePane} onFloor={changeFloor} onQuery={setQuery} onSort={setSort} onAdd={() => addViaConcierge()}
      misfits={misfits} hold={holdHandlers} bin={binHandlers}
      stats={lookIds && <Insights data={computeInsights(items, lookIds, misfits)} embedded readOnly={readOnly} />}
      room={pick => <StylingRoom api={api} onSave={saveToLookbook} onMessage={toast} onPick={pick} />} />
    {overlays}
  </>;

  return <>
    <InlineScript html={`document.body.dataset.page='wardrobe';document.body.dataset.floor='${Number(initialFloor)}';document.body.dataset.mode='list'`} />
    <main className="wardrobe-layout interior-layout building-layout" data-styling-open={stylingOpen && !isWindow}>
      <section className="boutique-controls" aria-label="옷장 메뉴" data-filter-open={filterOpen}>
        {/* 바둑판(진열 벽)의 중분류 탭이 들어오는 자리 (ListView의 FrameWall이 채운다) */}
        <div className="list-tabs" id="list-tabs" />
        {/* 오른쪽: 옷 검색 · 필터(왼쪽으로 펼쳐진다) · 정렬 · 보기 전환 */}
        {/* 도구 줄은 모두 진열 벽에 쓰는 것이다: 옷 추가 · 검색 · 필터 · 정렬 · 보기 전환. 찜한 옷 · 수거함 · 옷장 기록은 따로 된 화면이라
            도구 줄을 흐리게 지운 뒤(data-off) 빼고(data-gone) 그 화면을 상단 메뉴 바로 아래로 당긴다 */}
        <div className="interior-toolbar building-tools" inert={isWindow || pane !== 'wall'} aria-hidden={isWindow || pane !== 'wall'} data-off={pane !== 'wall' || undefined} data-gone={drawn !== 'wall' || undefined}>
          {/* 목록 보기의 개수 · 목록 편집 자리 (ListView가 채운다) */}
          <div className="list-tools-slot" id="list-tools" />
          {/* 옷 추가(분석 · 등록): 검색 왼쪽. 구경용에는 두지 않는다 */}
          {!readOnly && <button type="button" className="tool-pill" aria-label="옷 추가 (분석 · 등록)" onClick={() => addViaConcierge()}>
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M7.5 5.5a1.5 1.5 0 1 1 1.5 1.5v1.5L2.6 13.4c-.6.5-.3 1.4.5 1.4h11.8c.8 0 1.1-.9.5-1.4L9 8.5M19 15v6M16 18h6" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" /></svg>
            옷 추가
          </button>}
          {/* 옷 검색: 오른쪽 도구 아이콘 앞 */}
          <label className="toolbar-search building-search" inert={isWindow} aria-hidden={isWindow}>
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.3" /><path d="m16 16 4 4" stroke="currentColor" strokeWidth="1.3" /></svg>
            <input id="search" type="search" aria-label="옷 검색" placeholder="옷 검색" value={query}
              onChange={e => setQuery(e.target.value.trim() ? e.target.value : '')}
              onKeyDown={e => { if (e.key === 'Escape') setQuery(''); }} />
          </label>
          <ListFilterBar api={api} open={filterOpen} onOpen={setFilterOpen} />
          <SortMenu value={sort} onChange={setSort} />
          <div className="mode-switch tool-modes" role="group" aria-label="보기 방식">
            <button type="button" data-mode="list" aria-pressed={listView === 'grid'} aria-label="바둑판 목록" title="바둑판 목록" onClick={() => showList('grid')}>
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" fill="none" stroke="currentColor" strokeWidth="1.3" /></svg>
            </button>
            <button type="button" data-mode="table" aria-pressed={listView === 'table'} aria-label="표 목록 (속성 전체)" title="표 목록 (속성 전체)" onClick={() => showList('table')}>
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 5h16v14H4zM4 10h16M4 14.5h16M9 5v14" fill="none" stroke="currentColor" strokeWidth="1.3" /></svg>
            </button>
          </div>
        </div>
      </section>
      <section key={drawn} className="wardrobe-main interior-room" aria-label="옷 목록" data-pane={drawn} data-leaving={pane !== drawn || undefined}>
        <div className="room-ceiling" aria-hidden="true"><i /><i /><i /><i /><i /></div>
        {drawn === 'held' ? <HoldShelf api={api} on={holdHandlers} />
          : drawn === 'bin' ? <BinShelf api={api} misfits={misfits} on={binHandlers} />
          : drawn === 'stats' ? <div className="hold-shelf stats-shelf">{lookIds ? <Insights data={computeInsights(items, lookIds, misfits)} embedded readOnly={readOnly} /> : <p className="route-loading" role="status">옷장 기록을 정리하는 중…</p>}</div>
          : <ListView api={api} />}
        <p id="display-count" className="sr-only" aria-live="polite">
          {isWindow ? '1F 쇼윈도' : '목록 보기'}
        </p>
      </section>
      {/* Styling room 손잡이: 컨시어지 서랍과 같은 탭 그림. 서랍이 열리면 서랍 바깥 끝으로 옮긴다 */}
      {!isWindow && <button type="button" className="styling-toggle" aria-controls="styling-panel" aria-expanded={stylingOpen} onClick={toggleStyling}>Styling room</button>}
      {/* 서랍 위 칸: 진열 벽 대신 진열 자리에 띄우는 옷장 공용 화면 셋. 찜한 옷(찜한 옷 표), 수거함(지금 입지 않는 옷과 폐기 · 반품 기록, 이슈 #180),
          옷장 기록(가진 옷의 스타일 · 계절별 수 같은 통계, /insights 주소로도 열린다. 컨시어지 고객 카드에는 싣지 않고 여기서 본다).
          층과 상관없는 옷장 공용 화면이라 진열 벽과 이어지지 않게 서랍 폭의 흰 칸에 따로 두고, 세 버튼을 나란히 둔다.
          버튼마다 아이콘 · 이름 · 수(옷장 기록은 가진 옷 수)만 둔다. 서랍을 닫아도 남는다 */}
      {!isWindow && (
        <div className="building-intake">
          <button type="button" className="intake-button" data-kind="held" aria-pressed={holdOpen} aria-label={`찜한 옷 ${held.length}벌`} onClick={() => togglePane('held')}>
            <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M12 19.5s-7.5-4.6-7.5-10A4.1 4.1 0 0 1 12 7.2a4.1 4.1 0 0 1 7.5 2.3c0 5.4-7.5 10-7.5 10Z" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" /></svg>
            찜
            <b className="intake-count">{held.length}</b>
          </button>
          <button type="button" className="intake-button" data-kind="misfit" aria-pressed={binOpen} aria-label={`수거함 ${misfitIds.size}벌`} onClick={() => togglePane('bin')}>
            <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M4 8h16l-1.5 11.5h-13zM3 8l2.5-3.5h13L21 8M9.5 12h5" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" /></svg>
            수거함
            <b className="intake-count">{misfitIds.size}</b>
          </button>
          <button type="button" className="intake-button" data-kind="stats" aria-pressed={statsOpen} aria-label={`옷장 기록 (가진 옷 ${visible.length}벌)`} onClick={() => togglePane('stats')}>
            <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M6 4h10l2 2v14H6zM9 17v-3M12 17V10M15 17v-5" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" /></svg>
            옷장 기록
            <b className="intake-count">{visible.length}</b>
          </button>
        </div>
      )}
      <StylingRoom api={api} onSave={saveToLookbook} onMessage={toast} inert={isWindow || !stylingOpen} />
    </main>
    {overlays}
  </>;
}
