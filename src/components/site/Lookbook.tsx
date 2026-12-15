'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { deleteLook, renameLook, setShowcase, setVolumes as saveVolumes, type Look, type Volume } from '@/app/actions';
import { cat, floorOf, type Item } from '@/lib/wardrobe';
import { KEYS, readLS, writeLS } from '@/components/wardrobe/storage';
import { useItemPeek } from './LookBoard';
import { useLookShot } from './LookShot';
import { requestLookReview } from '@/app/ai-job-actions';
import { announceJobs } from './ConciergeBell';
import { askConfirm } from './ConfirmDialog';
import { LookCalendar } from './LookCalendar';
import type { LookDays } from '@/lib/look-days';
import { NAV } from './PageFade';

// 살롱 = 6층. 브랜드 월 앞 책상의 독서대에 룩북 한 권이 펼쳐져 있고, 그 옆 상판에 다른 권이 서 있다 (docs/screens/lookbook.md)
// 권: 「All Looks」(착샷이 있는 룩 전부) + 주인이 착샷을 골라 엮은 권(계절, 분위기 등).
// 쪽 순서: 표지 → 목차(인덱스, 룩이 많으면 여러 펼친 면) → 룩마다 펼친 면 하나. 할 일 버튼과 쪽 넘기기는 지면 안(룩 면 글 끝, 아래 모서리)에 둔다.
// 시안 시절 저장분은 item_ids 대신 items 배열을 가지고 있다
type StoredLook = Look & { items?: { id: number }[] };
const ALL = 'all';
/** 검색 결과로 펼친 권 (저장하지 않는다) */
const SEARCH = 'search';
const COVER = 0;
const CONTENTS = 1;
// 목차(인덱스): 착샷을 룩 번호와 함께 바둑판(2×2)으로 싣는다. 제목은 한 줄로 작게 두어 첫 면도 다른 면과 같은 수를 싣는다
const INDEX_FIRST = 4;
const INDEX_PAGE = 4;
/** 인덱스에 필요한 펼친 면 수 (펼친 면마다 왼쪽·오른쪽 4개씩) */
const indexSpreads = (n: number) => 1 + Math.ceil(Math.max(0, n - INDEX_FIRST - INDEX_PAGE) / (2 * INDEX_PAGE));
/** 인덱스 쪽(0부터)에 실리는 룩 범위 [처음, 끝) */
const indexRange = (page: number): [number, number] => page === 0 ? [0, INDEX_FIRST] : [INDEX_FIRST + (page - 1) * INDEX_PAGE, INDEX_FIRST + page * INDEX_PAGE];
const SHELF_SIZE = 6;
// 기본값을 렌더마다 새 배열로 만들면 아래 동기화 effect가 매번 다시 돌므로 고정 값을 쓴다
const NO_IDS: string[] = [];
const NO_VOLUMES: Volume[] = [];
const NO_DAYS: LookDays = {};

/** 시즌 표기: 8월~1월은 Autumn–Winter, 2월~7월은 Spring–Summer */
function season(now = new Date()) {
  const m = now.getMonth() + 1;
  const aw = m >= 8 || m === 1;
  return `${aw ? 'Autumn–Winter' : 'Spring–Summer'} ${m === 1 ? now.getFullYear() - 1 : now.getFullYear()}`;
}

export function Lookbook({ items, initialLooks, initialShowcase = NO_IDS, initialVolumes = NO_VOLUMES, initialDays = NO_DAYS, openLook, dataMode, readOnly = false }: { items: Item[]; initialLooks: Look[] | null; initialShowcase?: string[]; initialVolumes?: Volume[]; initialDays?: LookDays; openLook?: string; dataMode: 'supabase' | 'local'; readOnly?: boolean }) {
  const router = useRouter();
  const [looks, setLooks] = useState<StoredLook[]>(initialLooks ?? []);
  const [volumes, setVolumes] = useState<Volume[]>(initialVolumes);
  const [bookId, setBookId] = useState(ALL);
  const [spread, setSpread] = useState(COVER);
  // 검색어: 있으면 독서대의 책이 검색 결과 권이 되고 인덱스 면이 펼쳐진다. 지우면 보던 권으로 돌아간다
  const [query, setQuery] = useState('');
  // 이름을 고치는 중인 룩 (룩 면 제목이 입력 칸으로 바뀐다)
  const [renaming, setRenaming] = useState<string | null>(null);
  // 코디 상담을 적고 있는 룩 (룩 면의 할 일 자리에 적는 칸을 연다)
  const [consulting, setConsulting] = useState<string | null>(null);
  const consult = async (l: StoredLook, text: string) => {
    const r = await requestLookReview(l.id, text);
    if (!r.ok) return setMsg(r.error);
    setConsulting(null); announceJobs();
    setMsg(`「${l.title}」 코디 상담을 101 스타일링 아틀리에에 맡겨 두었어요. 준비되는 대로 컨시어지에서 전해 드릴게요.`);
  };
  const [turn, setTurn] = useState<'next' | 'prev' | null>(null);
  const [msg, setMsg] = useState('');
  const [showcase, setShowcaseIds] = useState<string[]>(initialShowcase);
  const [draft, setDraft] = useState<Volume | null>(null);
  const [shelfPage, setShelfPage] = useState(0);
  const [shelfMotion, setShelfMotion] = useState<'out' | 'in' | null>(null);
  const editorRef = useRef<HTMLDialogElement>(null);
  // 서버가 준 목록으로 맞춘다. 이 Next는 화면을 옮겨도 살롱을 지우지 않고 숨겨 상태를 보존하므로(cacheComponents의 Activity),
  // 처음 받은 목록만 쓰면 다시 들어왔을 때 새 착샷·권이 보이지 않는다. 로컬 모드는 브라우저 저장값을 앞에 붙인다
  useEffect(() => {
    document.body.dataset.page = 'lookbook';
    const local = dataMode === 'local';
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 서버 목록(과 브라우저 저장값)으로 다시 맞춘다
    setLooks([...(local ? readLS<StoredLook[]>(KEYS.looks, []) : []), ...(initialLooks ?? [])]);
    setVolumes([...(local ? readLS<Volume[]>(KEYS.volumes, []) : []), ...initialVolumes]);
    if (!local) setShowcaseIds(initialShowcase);
  }, [dataMode, initialLooks, initialVolumes, initialShowcase]);
  // ?look=<id>로 들어오면 All Looks에서 그 룩의 쪽을 펼친다. 같은 룩으로는 한 번만 옮긴다
  const opened = useRef<string | null>(null);
  useEffect(() => {
    if (!openLook || opened.current === openLook) return;
    const all = looks.filter(l => l.src);
    const i = all.findIndex(l => l.id === openLook);
    if (i < 0) return;
    opened.current = openLook;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 주소로 받은 룩을 펼친다
    setBookId(ALL); setSpread(CONTENTS + indexSpreads(all.length) + i); setTurn(null);
  }, [openLook, looks]);
  const shot = useLookShot(m => { setMsg(m); router.refresh(); });
  const peek = useItemPeek();
  const byId = new Map(items.map(it => [it.id, it]));
  const itemsOf = (l: StoredLook) => (l.item_ids ?? l.items?.map(x => x.id) ?? []).map(id => byId.get(id)).filter((x): x is Item => !!x);

  // 싣는 룩: 착샷이 있는 것만. LOOK 번호는 어느 권에서든 같다(오래된 룩이 01)
  const shown = looks.filter(l => l.src);
  const numberOf = (l: StoredLook) => String(shown.length - shown.indexOf(l)).padStart(2, '0');
  const inWindow = (l: StoredLook) => showcase.includes(l.id);
  const lookById = new Map(shown.map(l => [l.id, l]));

  // 검색: 룩 이름과 입은 옷의 이름·색·소분류에서 찾는다 (대소문자·띄어쓰기 무시)
  const norm = (v: unknown) => String(v ?? '').toLowerCase().replace(/\s+/g, '');
  const q = norm(query);
  const searchBook: Volume | null = q ? {
    id: SEARCH, title: `“${query.trim()}”`,
    look_ids: shown.filter(l => norm(l.title).includes(q) || itemsOf(l).some(it => [it.name, it.attrs?.color, it.attrs?.subtype].some(v => norm(v).includes(q)))).map(l => l.id),
  } : null;
  // 테이블에 펼친 권. 권에서 지운 룩·착샷이 없는 룩은 빼고 싣는다
  const book = searchBook ?? volumes.find(v => v.id === bookId) ?? null;
  const inBook = book ? book.look_ids.map(id => lookById.get(id)).filter((l): l is StoredLook => !!l) : shown;
  const bookTitle = book?.title ?? 'All Looks';
  const cover = book ? inBook[0] : shown.find(inWindow) ?? shown[0];
  // 벽 액자: 표지와 겹치지 않는 룩 하나. 진열창에 고른 룩을 먼저, 없으면 가장 최근 룩
  const framed = shown.filter(inWindow).find(l => l.id !== cover?.id) ?? shown.find(l => l.id !== cover?.id);
  const indexCount = indexSpreads(inBook.length);
  const firstLook = CONTENTS + indexCount;
  const lastSpread = Math.max(CONTENTS, firstLook + inBook.length - 1);
  const at = Math.min(spread, lastSpread);
  const current = at >= firstLook ? inBook[at - firstLook] : null;
  // 룩 펼친 면의 쪽 번호: 표지 1, 인덱스 2·3(펼친 면마다 두 쪽), 그 뒤로 두 쪽씩
  const folioOf = (i: number) => 2 + 2 * indexCount + i * 2;

  const goTo = (n: number) => {
    const next = Math.max(COVER, Math.min(lastSpread, n));
    if (next === at) return;
    setTurn(next > at ? 'next' : 'prev');
    setSpread(next);
  };
  const openBook = (id: string) => { setBookId(id); setSpread(COVER); setTurn(null); };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]') || (e.target as HTMLElement).closest('input, textarea, select')) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); goTo(at + 1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); goTo(at - 1); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  /** 벽 달력에서 룩을 누르면 All Looks에서 그 룩의 쪽을 펼친다 */
  const openAt = (id: string) => { setQuery(''); setBookId(ALL); setSpread(CONTENTS + indexSpreads(shown.length) + shown.findIndex(l => l.id === id)); setTurn(null); };

  const reuse = (l: StoredLook) => { writeLS(KEYS.selection, itemsOf(l).map(it => it.id)); router.push('/wardrobe'); };
  const toggleWindow = async (l: StoredLook) => {
    const on = !inWindow(l);
    if (dataMode === 'local') {
      // 로컬 모드에는 표지 저장이 없다. 화면 확인용으로 이 화면에서만 바꾼다
      setShowcaseIds(on ? [l.id] : []);
    } else {
      const r = await setShowcase(l.id, on);
      if (!r.ok) return setMsg('표지를 바꾸지 못했어요: ' + (('error' in r && r.error) || ''));
      setShowcaseIds(r.ids ?? []);
    }
    setMsg(on ? `「${l.title}」을 표지로 올려 두었어요.` : `「${l.title}」을 표지에서 내렸어요. 표지는 가장 최근 룩으로 돌아가요.`);
  };
  const rename = async (l: StoredLook, title: string) => {
    const t = title.trim().slice(0, 60);
    if (!t || t === l.title) return setRenaming(null);
    if (dataMode === 'supabase') { const r = await renameLook(l.id, t); if (!r.ok) return setMsg('이름을 바꾸지 못했어요: ' + (r.error || '')); }
    const next = looks.map(x => (x.id === l.id ? { ...x, title: t } : x));
    if (dataMode === 'local') writeLS(KEYS.looks, next.filter(x => !x.id.startsWith('demo-'))); // 예시 룩은 저장하지 않는다
    setLooks(next); setRenaming(null); setMsg(`이름을 「${t}」로 바꿨어요.`);
  };
  const remove = async (l: StoredLook) => {
    if (!(await askConfirm({ title: `「${l.title}」 룩을 지울까요?`, body: '갤러리에서 이 룩과 착샷이 사라지고 되돌릴 수 없어요. 입은 옷은 옷장에 그대로 있어요.' }))) return;
    const next = looks.filter(x => x.id !== l.id);
    if (dataMode === 'local') writeLS(KEYS.looks, next.filter(x => !x.id.startsWith('demo-'))); // 예시 룩은 저장하지 않는다
    else { const r = await deleteLook(l.id); if (!r.ok) return setMsg('삭제하지 못했어요: ' + (r.error || '')); }
    setLooks(next); setMsg('룩을 삭제했어요.');
  };

  // ── 권 엮기 ── 새 권은 빈 초안으로, 고치기는 지금 권의 사본으로 연다
  const editVolume = (v: Volume | null) => {
    setDraft(v ? { ...v, look_ids: [...v.look_ids] } : { id: crypto.randomUUID(), title: '', look_ids: [] });
    editorRef.current?.showModal();
  };
  const persistVolumes = async (next: Volume[]) => {
    if (dataMode === 'local') writeLS(KEYS.volumes, next.filter(v => !v.id.startsWith('demo-'))); // 예시 권은 저장하지 않는다
    else {
      const r = await saveVolumes(next);
      if (!r.ok) { setMsg('책꽂이를 바꾸지 못했어요: ' + (('error' in r && r.error) || '')); return false; }
    }
    setVolumes(next);
    return true;
  };
  const saveDraft = async () => {
    if (!draft || !draft.title.trim()) return setMsg('권 이름을 적어 주세요.');
    const exists = volumes.some(v => v.id === draft.id);
    const clean = { ...draft, title: draft.title.trim() };
    if (!(await persistVolumes(exists ? volumes.map(v => v.id === draft.id ? clean : v) : [...volumes, clean]))) return;
    editorRef.current?.close();
    openBook(clean.id);
    setMsg(exists ? `「${clean.title}」을 고쳤어요.` : `「${clean.title}」을 엮어 책꽂이에 꽂았어요.`);
  };
  const dropVolume = async (v: Volume) => {
    if (!(await persistVolumes(volumes.filter(x => x.id !== v.id)))) return;
    editorRef.current?.close();
    openBook(ALL);
    setMsg(`「${v.title}」을 책꽂이에서 뺐어요. 실린 룩은 그대로 남아요.`);
  };
  const toggleDraft = (id: string) => setDraft(d => d && { ...d, look_ids: d.look_ids.includes(id) ? d.look_ids.filter(x => x !== id) : [...d.look_ids, id] });

  // 착샷은 지면과 같은 3:4로 만든다. 예전 2:3 착샷은 꽉 채우면 발이 잘리므로 전신을 다 넣고(아래 맞춤) 남는 양옆은 흰 여백으로 둔다
  const shotImg = (src: string, alt: string, className = '') => <span className={`mag-shot ${className}`}>
    <img src={src} alt={alt} />
  </span>;
  const running = (side: 'left' | 'right') => side === 'left'
    ? <span className="mag-running">Maison Eun</span>
    : <span className="mag-running">The Gallery · {book ? bookTitle : season()}</span>;

  // 크레딧: 입은 옷을 잡지 크레딧처럼 글로 적는다. 누르면 상세를 연다
  const credits = (list: Item[]) => <ul className="mag-credits">
    {list.map(it => {
      const c = cat(it.seg);
      return <li key={it.id}><button type="button" onClick={() => peek.open(it)} aria-label={it.name + ' 상세 보기'}>
        <span className="mag-credit-cat">{c?.[3] ?? ''}</span>
        <span className="mag-credit-name">{it.name}</span>
        <span className="mag-credit-where">{[it.source === 'photo' ? '' : it.shop, floorOf(it) ? floorOf(it) + 'F' : ''].filter(Boolean).join(' · ')}</span>
      </button></li>;
    })}
  </ul>;

  // 쪽 모서리: 왼쪽 면 아래에 이전 쪽, 오른쪽 면 아래에 다음 쪽. 쪽 번호가 옆에 붙는다
  const corner = (side: 'left' | 'right', folio: number) => <footer className="mag-foot">
    {side === 'left' && <button type="button" className="mag-corner" aria-label="이전 쪽" disabled={at <= COVER} onClick={() => goTo(at - 1)}>‹</button>}
    <span className="mag-folio">{folio}</span>
    {side === 'right' && <button type="button" className="mag-corner" aria-label="다음 쪽" disabled={at >= lastSpread} onClick={() => goTo(at + 1)}>›</button>}
  </footer>;

  // 룩 면의 할 일: 오른쪽 면 글 끝에 둔다. 가장 먼저 할 일 하나만 채운 버튼이다
  const lookActions = (l: StoredLook, list: Item[]) => consulting === l.id
    ? <form className="mag-consult" onSubmit={e => { e.preventDefault(); consult(l, String(new FormData(e.currentTarget).get('ask') || '')); }}>
      <label htmlFor={'consult-' + l.id}>어디를 바꾸면 좋을지 여쭤볼까요?</label>
      <textarea id={'consult-' + l.id} name="ask" rows={2} maxLength={300} autoFocus placeholder="예: 신발을 바꾸면 더 가벼워 보일까요? (비워 두시면 전체를 봐 드려요)"
        onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setConsulting(null); } }} />
      <div className="mag-actions">
        <button type="submit" className="mag-action is-primary">상담 맡기기</button>
        <button type="button" className="mag-action" onClick={() => setConsulting(null)}>취소</button>
      </div>
    </form>
    : <div className="mag-actions">
    {!readOnly && <button type="button" className={inWindow(l) ? 'mag-action' : 'mag-action is-primary'} onClick={() => toggleWindow(l)}>{inWindow(l) ? '표지에서 내리기' : '표지로 쓰기'}</button>}
    {list.length > 0 && <button type="button" className={readOnly || inWindow(l) ? 'mag-action is-primary' : 'mag-action'} onClick={() => reuse(l)}>Styling room에 담기</button>}
    {!readOnly && dataMode === 'supabase' && list.length > 0 && <button type="button" className="mag-action" onClick={() => shot.open({ look_id: l.id, title: l.title, item_ids: list.map(it => it.id) })}>착샷 다시 만들기</button>}
    {!readOnly && dataMode === 'supabase' && list.length > 1 && <button type="button" className="mag-action" onClick={() => setConsulting(l.id)}>코디 상담 받기</button>}
    {!readOnly && <button type="button" className="mag-action" onClick={() => setRenaming(l.id)}>이름 고치기</button>}
    {!readOnly && <button type="button" className="mag-action is-quiet" onClick={() => remove(l)}>룩 삭제</button>}
  </div>;

  // 룩 펼친 면. 입은 옷이 있으면 크레딧 면(credits), 없으면 풀블리드(bleed)와 크롭 대비(crop)를 번갈아 쓴다
  const lookSpread = (l: StoredLook, i: number) => {
    const list = itemsOf(l);
    const layout = list.length ? 'credits' : i % 2 ? 'crop' : 'bleed';
    const folio = folioOf(i);
    return <>
      <section className="mag-page is-left" data-layout={layout}>
        {layout === 'bleed' ? shotImg(l.src!, l.title + ' 착샷', 'mag-bleed')
          : <figure className="mag-plate">{shotImg(l.src!, l.title + ' 착샷')}<figcaption>{l.title}</figcaption></figure>}
        {layout !== 'bleed' && running('left')}
        {corner('left', folio)}
      </section>
      <section className="mag-page is-right" data-layout={layout}>
        {running('right')}
        {layout === 'crop' && <div className="mag-detail" aria-hidden="true"><img src={l.src!} alt="" /></div>}
        <div className="mag-copy">
          <span className="mag-kicker">Look {numberOf(l)}</span>
          {renaming === l.id
            ? <form className="mag-rename" onSubmit={e => { e.preventDefault(); rename(l, String(new FormData(e.currentTarget).get('title') || '')); }}>
              <input name="title" defaultValue={l.title} maxLength={60} autoFocus aria-label="룩 이름" onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); setRenaming(null); } }} />
              <button type="submit" className="mag-action is-primary">저장</button>
              <button type="button" className="mag-action" onClick={() => setRenaming(null)}>취소</button>
            </form>
            : <h2>{l.title}</h2>}
          {/* 옷장에 없는 옷(예시 옷)이 든 룩: 딱지와 예시 옷 이름 */}
          {l.extras?.length ? <p className="mag-example"><em>예시 옷 포함</em>{l.extras.map(e => e.name).join(' · ')}</p> : null}
          {l.reason?.trim() && <p className="mag-standfirst">{l.reason}</p>}
          {layout === 'credits' ? <><h3 className="mag-credits-title">Credits</h3>{credits(list)}</>
            : <p className="mag-credit-note">착샷만 있는 참고 룩이에요.</p>}
          {lookActions(l, list)}
        </div>
        {corner('right', folio + 1)}
        {inWindow(l) && <span className="mag-ribbon" title="표지로 쓴 룩"><span className="sr-only">표지로 쓴 룩</span></span>}
      </section>
    </>;
  };

  const coverPage = <button type="button" className="mag-cover" onClick={() => goTo(CONTENTS)} aria-label={`${bookTitle} 펼치기`}>
    {cover ? shotImg(cover.src!, '') : <span className="mag-cover-empty">아직 실린 착샷이 없어요.</span>}
    <span>
      <span className="mag-cover-mast">Maison Eun</span>
      <span className="mag-cover-season">The Gallery Lookbook · {season()}</span>
      {book && <span className="mag-cover-title">{bookTitle}</span>}
    </span>
    <span className="mag-cover-line"><em>{inBook.length} Looks</em>{cover?.title}</span>
  </button>;

  // 인덱스 한 쪽: 착샷 바둑판. 누르면 그 룩 면으로 간다. 이름은 마우스를 올리면 보인다
  const indexGrid = (page: number) => {
    const [a, b] = indexRange(page);
    const list = inBook.slice(a, b);
    return list.length ? <ol className="mag-index">{list.map((l, j) => <li key={l.id}>
      <button type="button" onClick={() => goTo(firstLook + a + j)} title={l.title} aria-label={`LOOK ${numberOf(l)} ${l.title} · ${folioOf(a + j)}쪽`}>
        {shotImg(l.src!, '')}<span className="mag-toc-no">{numberOf(l)}</span>
      </button>
    </li>)}</ol> : null;
  };
  const indexSpread = (k: number) => {
    const right = indexGrid(2 * k + 1);
    return <>
      <section className="mag-page is-left">
        {running('left')}
        <div className="mag-contents">
          {k === 0 && <h2 className="mag-index-title"><em>Index</em><span>{book ? bookTitle : 'All Looks'}</span></h2>}
          {indexGrid(2 * k)}
          {k === 0 && !inBook.length && <p className="mag-index-empty">찾으시는 룩이 없어요. 룩 이름이나 입은 옷의 이름·색으로 찾아 주세요.</p>}
          {k === 0 && book && !searchBook && !readOnly && <div className="mag-actions"><button type="button" className="mag-action" onClick={() => editVolume(book)}>이 권 고치기</button></div>}
        </div>
        {corner('left', 2 + 2 * k)}
      </section>
      <section className="mag-page is-right">
        {right ? <>{running('right')}<div className="mag-contents">{right}</div></>
          : cover && <>{shotImg(cover.src!, cover.title + ' 착샷', 'mag-bleed')}
            <p className="mag-on-cover"><span>On the cover</span>{cover.title}</p></>}
        {corner('right', 3 + 2 * k)}
      </section>
    </>;
  };

  // 책꽂이: 펼쳐 둔 권은 독서대에 있으므로 책꽂이에서 빼고 빈자리 없이 붙여 꽂는다. 책등 두께는 실린 룩 수를 따른다(몇 벌인지는 책등에 적지 않는다)
  // 권이 많으면 SHELF_SIZE권씩 보이고, 옆 버튼을 누르면 지금 책이 위로 빠지고 다음 책이 위에서 내려와 꽂힌다
  const shelf = [{ id: ALL, title: 'All Looks', look_ids: shown.map(l => l.id) }, ...volumes].filter(v => v.id !== bookId);
  // 「새 권 엮기」도 한 칸으로 센다(마지막 묶음이 SHELF_SIZE칸을 넘지 않게)
  const newAt = readOnly ? -1 : shelf.length;
  const shelfPages = Math.max(1, Math.ceil((shelf.length + (readOnly ? 0 : 1)) / SHELF_SIZE));
  const shelfAt = Math.min(shelfPage, shelfPages - 1);
  const nextShelf = () => {
    if (shelfMotion) return;
    const next = (shelfAt + 1) % shelfPages;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return setShelfPage(next);
    setShelfMotion('out');
    // 빠지는 움직임(책마다 50ms씩 늦게 시작)이 끝난 뒤 다음 책을 꽂는다
    window.setTimeout(() => { setShelfPage(next); setShelfMotion('in'); }, 260 + SHELF_SIZE * 50);
  };

  return <>
    <main className="salon">
      <h1 className="sr-only">갤러리</h1>
      {/* 브랜드 월 앞 책상: 가운데 독서대에 룩북, 오른쪽에 북엔드 사이로 다른 권. 할 일과 쪽 넘기기는 잡지 지면에 있다 */}
      <div className="salon-room">
        <p className="salon-sign"><span className="salon-sign-brand">Maison Eun</span><span className="salon-sign-floor">RF · The Gallery</span></p>
        {shown.length > 0 && <label className="salon-search">
          <span className="sr-only">룩 검색</span>
          <input type="search" value={query} placeholder="룩·입은 옷 검색" maxLength={40}
            onChange={e => { setQuery(e.target.value); setSpread(CONTENTS); setTurn(null); }}
            onKeyDown={e => { if (e.key === 'Escape') { setQuery(''); setSpread(COVER); } }} />
        </label>}
        {/* 책 오른쪽 위 빈 벽에 걸린 달력 */}
        <LookCalendar looks={shown} initialDays={initialDays} dataMode={dataMode} readOnly={readOnly} onOpenLook={openAt}
          itemIds={id => { const l = lookById.get(id); return l ? itemsOf(l).map(it => it.id) : []; }} onShot={l => shot.open({ look_id: l.id, title: l.title, item_ids: itemsOf(l).map(it => it.id) })} />
        {shown.length ? <div className="mag-stage">
          {/* 오브제 위 벽에 건 액자. 누르면 그 룩을 펼친다 */}
          {framed && <button type="button" className="salon-frame" onClick={() => openAt(framed.id)} aria-label={`벽에 건 룩 ${framed.title} 펼치기`} title={framed.title}>
            <img src={framed.src!} alt="" />
          </button>}
          {/* 독서대 왼쪽 상판 위의 오브제: 화병(뒤)과 디퓨저(앞 오른쪽) */}
          <div className="salon-objet" aria-hidden="true">
            <img className="salon-vase" src="/interiors/salon-objet-vase-v2.webp" alt="" width={420} height={1120} />
            <img className="salon-diffuser" src="/interiors/salon-objet-diffuser-v1.webp" alt="" width={160} height={320} />
          </div>
          {/* 독서대: 고정 자리 · 고정 크기. 표지는 펼친 면 자리의 가운데에 선다 */}
          <div className="lectern">
            <span className="lectern-base" aria-hidden="true" />
            <article className="mag" data-spread={at === COVER ? 'cover' : 'open'} data-turn={turn ?? undefined} key={bookId + at}
              aria-label={`${bookTitle} · ${at === COVER ? '표지' : !current ? '목차' : `LOOK ${numberOf(current)} ${current.title}`}`}>
              {at === COVER ? coverPage : !current ? indexSpread(at - CONTENTS) : lookSpread(current, at - firstLook)}
            </article>
          </div>
          <div className="shelf">
            <ul className="shelf-row" aria-label="책꽂이" data-motion={shelfMotion ?? undefined}
              onAnimationEnd={e => { if (shelfMotion === 'in' && e.target === e.currentTarget.lastElementChild) setShelfMotion(null); }}>
              {shelf.slice(shelfAt * SHELF_SIZE, (shelfAt + 1) * SHELF_SIZE).map((v, i) => {
                const count = v.look_ids.filter(id => lookById.has(id)).length;
                const width = 30 + Math.min(count, 10) * 1.6;
                const delay = { animationDelay: i * 50 + 'ms' };
                return <li key={v.id} style={delay}><button type="button" className="spine" style={{ width }} onClick={() => openBook(v.id)} aria-label={`${v.title} 펼치기`} title={`${v.title} · ${count}벌`}>
                    <span className="spine-title">{v.title}</span><span className="spine-mark">ME</span>
                  </button></li>;
              })}
              {newAt >= 0 && Math.floor(newAt / SHELF_SIZE) === shelfAt && <li style={{ animationDelay: (newAt % SHELF_SIZE) * 50 + 'ms' }}><button type="button" className="spine is-new" onClick={() => editVolume(null)}>새 권 엮기</button></li>}
            </ul>
            {shelfPages > 1 && <button type="button" className="shelf-more" onClick={nextShelf} aria-label={`다른 권 보기 (${shelfAt + 1} / ${shelfPages})`}>›<small>{shelfAt + 1} / {shelfPages}</small></button>}
          </div>
        </div> : (
          <div className="empty"><p>갤러리에는 착샷이 있는 룩을 모아 두어요. 컨시어지 102 포토 스튜디오에 착샷을 맡겨 주시면 완성된 룩을 이곳에 실어 드릴게요.</p>{!readOnly && <Link transitionTypes={NAV} className="button" href="/ai">컨시어지로 가기</Link>}</div>
        )}
      </div>
      {/* 책상: 상판만 보인다 */}
      <div className="salon-desk" aria-hidden="true" />
      {dataMode === 'local' && <p className="prototype-note">이 브라우저에 저장한 코디예요.</p>}

      {/* 권 엮기: 이름을 적고 실을 착샷을 고른다. 누른 순서대로 실린다 */}
      <dialog ref={editorRef} className="volume-editor" aria-label="권 엮기" onClose={() => setDraft(null)}>
        {draft && <form method="dialog" onSubmit={e => { e.preventDefault(); saveDraft(); }}>
          <div className="dialog-top">
            <h2>{volumes.some(v => v.id === draft.id) ? '권 고치기' : '새 권 엮기'}</h2>
            <button type="button" className="close" aria-label="닫기" onClick={() => editorRef.current?.close()}>×</button>
          </div>
          <label className="field">권 이름
            <input value={draft.title} maxLength={40} placeholder="예: 로맨틱 모음, 2026 겨울" onChange={e => setDraft({ ...draft, title: e.target.value })} autoFocus />
          </label>
          <p className="volume-editor-hint">실을 착샷을 누르세요. 누른 순서대로 실립니다. ({draft.look_ids.length}벌)</p>
          <ul className="volume-picks">
            {shown.map(l => {
              const order = draft.look_ids.indexOf(l.id);
              return <li key={l.id}><button type="button" aria-pressed={order >= 0} onClick={() => toggleDraft(l.id)} aria-label={l.title}>
                <img src={l.src!} alt="" loading="lazy" />
                {order >= 0 && <span className="volume-pick-no">{order + 1}</span>}
                <span className="volume-pick-title">{l.title}</span>
              </button></li>;
            })}
          </ul>
          <div className="volume-editor-actions">
            {volumes.some(v => v.id === draft.id) && <button type="button" className="quiet" onClick={() => dropVolume(draft)}>책꽂이에서 빼기</button>}
            <button type="submit" className="button primary">{volumes.some(v => v.id === draft.id) ? '고친 대로 두기' : '엮어서 꽂기'}</button>
          </div>
        </form>}
      </dialog>
      {peek.dialog}
      {shot.dialog}
    </main>
    <div className="toast" role="status" aria-live="polite">{msg}</div>
  </>;
}
