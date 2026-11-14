'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { saveLook } from '@/app/actions';
import { deleteAiJob, requestOutfit, requestPurchase, retryAiJob, saveShotToLookbook, type AiStatus, type JobView } from '@/app/ai-job-actions';
import type { LookImageResult, OutfitResult, PurchaseResult } from '@/lib/ai-jobs';
import { imgUrl } from '@/lib/img-url';
import { BACKGROUNDS, FACE_STYLES, HAIRS, LOOK_MODELS } from '@/lib/look-options';
import type { Item } from '@/lib/wardrobe';
import { KEYS, readLS, writeLS } from '@/components/wardrobe/storage';
import { shrinkPhoto } from '@/components/wardrobe/shrink';
import { AiConnection } from './AiConnection';
import { LookBoard, useItemPeek } from './LookBoard';
import { ShotForm, useLookShot, type ShotTarget } from './LookShot';
import { Footer, SiteHeader } from './SiteHeader';
import { FilterBar, type FilterField } from '@/components/wardrobe/FilterBar';

// 컨시어지: 요청은 옷에 다는 행택(번호·도장), 제안은 Maison Eun 쇼핑백으로 보인다. 상태는 행택에 찍힌 도장으로 표시한다.
const KIND_LABEL = { purchase: '살까 말까', outfit: '코디 추천', look_image: '착샷', model_samples: '매장 모델 얼굴' } as const;
const STATUS_LABEL = { pending: '접수', running: '준비 중', done: '제안 도착', failed: '다시 요청 필요' } as const;
const STATUS_STAMP = { pending: 'RECEIVED', running: 'PREPARING', done: 'READY', failed: 'RETURNED' } as const;
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
/** 소인 날짜: 한국 시간 기준 「NOV 14 · 2026」 */
const stampDate = (iso: string) => {
  const d = new Date(new Date(iso).getTime() + 9 * 3_600_000);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()} · ${d.getUTCFullYear()}`;
};
const tagNo = (id: number) => 'No.' + String(id).padStart(3, '0');
/** 제안을 보낸 스타일리스트. 지금은 Maison Eun 컨시어지 한 명이고, 스타일리스트가 늘면 결과에 이름이 실린다 */
const stylistOf = (job: JobView) => String((job.result as { stylist?: unknown } | null)?.stylist || 'MAISON EUN');
const SENT_GROUPS = [['진행 중', ['running']], ['대기 중', ['pending']], ['실패 · 다시 요청 필요', ['failed']]] as const;
const PERIODS = [['all', '전체 기간', 0], ['week', '최근 7일', 7], ['month', '최근 30일', 30]] as const;
// 종류마다 다른 그림: 코디 추천(옷걸이), 착샷(카메라), 살까 말까(쇼핑백), 매장 모델 얼굴(얼굴)
const KIND_ICON = {
  outfit: 'M12 6a2 2 0 1 1 2 2c-1 .4-2 1-2 2v1M12 11 3.5 17.5c-.6.5-.3 1.5.5 1.5h16c.8 0 1.1-1 .5-1.5L12 11Z',
  look_image: 'M4 8h3l2-2.5h6L17 8h3v11H4V8Zm8 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
  purchase: 'M5 8h14l-1 12H6L5 8Zm4 0V6a3 3 0 0 1 6 0v2',
  model_samples: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8c0-3.3 3.1-6 7-6s7 2.7 7 6',
} as const;
const KindIcon = ({ kind }: { kind: keyof typeof KIND_ICON }) => (
  <svg className="kind-icon" viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path d={KIND_ICON[kind]} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round" /></svg>
);
const VERDICT_LABEL = { skip: '보류 권장', think: '한 번 더 생각', buy: '구매 추천' } as const;

// 시각은 서버와 브라우저가 같은 글자를 내도록 한국 시간(UTC+9)으로 직접 만든다 (toLocaleString은 환경마다 「AM」·「오전」이 달라 화면이 어긋났다)
const two = (n: number) => String(n).padStart(2, '0');
const kst = (iso: string) => {
  const d = new Date(new Date(iso).getTime() + 9 * 3_600_000);
  const md = `${two(d.getUTCMonth() + 1)}.${two(d.getUTCDate())}`;
  return { md, full: `${d.getUTCFullYear()}.${md} ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}` };
};
/** 몇 분 전. 브라우저 시각(now)을 받기 전(서버 렌더)에는 절대 시각을 보여 준다 */
const ago = (iso: string, now: number) => {
  if (!now) return kst(iso).full;
  const m = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
  return m < 1 ? '방금' : m < 60 ? `${m}분 전` : m < 1440 ? `${Math.round(m / 60)}시간 전` : `${Math.round(m / 1440)}일 전`;
};

function Thumbs({ items, caption, onOpen }: { items: Item[]; caption?: (it: Item) => string; onOpen: (it: Item) => void }) {
  return <ul className="ai-thumbs">{items.map(it => (
    <li key={it.id}>
      <button type="button" className="ai-thumb-open" aria-label={it.name + ' 상세 보기'} onClick={() => onOpen(it)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {it.src ? <img src={it.src} alt="" loading="lazy" /> : <span className="ai-thumb-empty" aria-hidden="true" />}
      </button>
      <span>{it.name}</span>{caption && <small>{caption(it)}</small>}
    </li>
  ))}</ul>;
}

/** Styling room에 담아 둔 옷 (브라우저 저장). 새 요청의 기준 옷이 된다 */
function useSelection(byId: Map<number, Item>) {
  const [ids, setIds] = useState<number[]>([]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- 마운트 후 브라우저에 담아 둔 옷을 읽는다
  useEffect(() => { setIds(readLS<number[]>(KEYS.selection, []).filter(id => byId.has(id))); }, [byId]);
  return ids.map(id => byId.get(id)).filter((x): x is Item => !!x);
}

/** 새 요청 · 코디 추천: 어떤 하루인지 적고, Styling room에 담은 옷을 함께 맡긴다 */
function OutfitRequest({ byId, onDone }: { byId: Map<number, Item>; onDone: (msg: string) => void }) {
  const [text, setText] = useState('');
  const [useBase, setUseBase] = useState(true);
  const [busy, setBusy] = useState(false);
  const baseItems = useSelection(byId);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await requestOutfit(text, useBase ? baseItems.map(it => it.id) : []);
      if (!r.ok) return onDone(r.error);
      setText('');
      onDone('요청을 남겼어요. 제안이 준비되면 「받은 제안」에 도착해요.');
    } finally { setBusy(false); }
  };
  return (
    <form className="letter-compose" onSubmit={submit}>
      <span className="eyebrow">NEW REQUEST</span>
      <label className="field">컨시어지에게 · 어떤 하루를 준비하고 있나요?
        <textarea rows={3} maxLength={300} value={text} onChange={e => setText(e.target.value)} placeholder="예: 주말 전시회에 갈 거예요. 단정하지만 편안한 코디를 부탁해요." />
      </label>
      {baseItems.length > 0 && (
        <label className="letter-enclosed">
          <input type="checkbox" checked={useBase} onChange={e => setUseBase(e.target.checked)} />
          함께 맡김: Styling room에 담은 {baseItems.length}벌을 꼭 넣기
        </label>
      )}
      {baseItems.length > 0 && <SelectionThumbs items={baseItems} />}
      <button className="button primary" type="submit" disabled={busy || (!text.trim() && !(useBase && baseItems.length))}>{busy ? '남기는 중…' : '요청 남기기'}</button>
    </form>
  );
}

function SelectionThumbs({ items }: { items: Item[] }) {
  return <ul className="tag-items" aria-label="Styling room에 담은 옷">{items.slice(0, 12).map(it => (
    // eslint-disable-next-line @next/next/no-img-element
    <li key={it.id} title={it.name}><span>{it.src ? <img src={it.src} alt="" loading="lazy" /> : <span className="ai-thumb-empty" />}</span></li>
  ))}</ul>;
}

/** 새 요청 · 착샷: Styling room에 담은 옷으로 모델·얼굴·헤어를 골라 착샷을 부탁한다 */
function ShotRequest({ byId, onDone, prepare }: { byId: Map<number, Item>; onDone: (msg: string) => void; prepare: (t: ShotTarget) => Promise<string | null> }) {
  const chosen = useSelection(byId);
  const [title, setTitle] = useState('Styling room 코디');
  const [error, setError] = useState('');
  if (chosen.length < 2) return (
    <div className="letter-compose">
      <span className="eyebrow">LOOK SHOT</span>
      <p className="muted">착샷은 Styling room에 담은 옷으로 만들어요. 옷장에서 두 벌 이상 담아 주세요.</p>
      <Link className="button" href="/wardrobe">옷장으로</Link>
    </div>
  );
  return (
    <div className="letter-compose shot-request">
      <span className="eyebrow">LOOK SHOT</span>
      <label className="field">코디 이름<input value={title} maxLength={40} onChange={e => setTitle(e.target.value)} /></label>
      <SelectionThumbs items={chosen} />
      {error && <p className="ai-status" data-state="error">{error}</p>}
      <ShotForm target={{ title: title.trim() || 'Styling room 코디', item_ids: chosen.map(it => it.id) }} prepare={prepare} onDone={(m, ok) => { if (ok) onDone(m); else setError(m); }} />
    </div>
  );
}

/** 새 요청 · 살까 말까: 사려는 옷의 사진이나 쇼핑몰 링크와 메모 */
function PurchaseRequest({ onDone }: { onDone: (msg: string) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [link, setLink] = useState('');
  const [memo, setMemo] = useState('');
  const [busy, setBusy] = useState(false);
  const pick = (f?: File) => {
    if (!f || !/^image\/(png|jpeg|webp)$/.test(f.type)) return;
    setFile(f); setPreview(URL.createObjectURL(f)); setLink('');
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const d = new FormData();
      if (file) d.set('image', await shrinkPhoto(file)); else d.set('source_url', link.trim());
      d.set('memo', memo.trim());
      const r = await requestPurchase(d);
      if (!r.ok) return onDone(r.error);
      setFile(null); setPreview(''); setLink(''); setMemo('');
      onDone('살까 말까를 요청했어요. 내 옷장과 비교한 제안이 「받은 제안」에 도착해요.');
    } finally { setBusy(false); }
  };
  return (
    <form className="letter-compose purchase-request" onSubmit={submit}>
      <span className="eyebrow">SHOULD I BUY IT?</span>
      <div className="purchase-pick">
        <label className="purchase-photo" data-filled={!!preview}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {preview ? <img src={preview} alt="사려는 옷" /> : <span>＋ 사진</span>}
          <input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={e => pick(e.target.files?.[0])} />
        </label>
        <label className="field">또는 쇼핑몰 링크
          <input type="url" inputMode="url" placeholder="https://…" value={link} onChange={e => { setLink(e.target.value); setFile(null); setPreview(''); }} />
        </label>
      </div>
      <label className="field">메모 (선택)
        <textarea rows={2} maxLength={300} value={memo} onChange={e => setMemo(e.target.value)} placeholder="예: 검정 스커트만 보고 판단해 주세요 / 출근용으로 고민 중이에요" />
      </label>
      <button className="button primary" type="submit" disabled={busy || (!file && !/^https:\/\//.test(link.trim()))}>{busy ? '남기는 중…' : '요청 남기기'}</button>
    </form>
  );
}

type Kind = 'outfit' | 'look' | 'purchase';

/** 컨시어지: 왼쪽 요청 목록, 오른쪽에 고른 요청을 펼친다. 한 화면 안에 들어가고 펼친 칸은 스크롤하지 않는다 */
export function AiDesk({ status, jobs, items }: { status: AiStatus | null; jobs: JobView[]; items: Item[] }) {
  const router = useRouter();
  const peek = useItemPeek();
  const [msg, setMsg] = useState('');
  // 룩북에 없는 코디로 착샷을 만들 때는 룩북에 먼저 저장해 착샷을 그 코디에 붙인다
  const prepareShot = async (t: ShotTarget) => {
    const r = await saveLook({ title: t.title, item_ids: t.item_ids, reason: '', mood: '' });
    return r.ok && 'id' in r && r.id ? r.id : null;
  };
  const shot = useLookShot(m => { setMsg(m); router.refresh(); }, prepareShot);
  // 진행 중: 접수·준비 중·다시 요청 필요 / 받은 제안: 제안 도착 (얼굴 샘플은 설정의 매장 모델에서 본다)
  // 메일함처럼 둘로 나눈다. 받은 제안: 도착한 제안(결과를 보는 곳) / 보낸 요청: 아직 끝나지 않은 요청(진행 중·대기 중·실패로 묶어 보여 준다)
  const inbox = jobs.filter(j => j.status === 'done' && j.kind !== 'model_samples');
  const sent = jobs.filter(j => j.status !== 'done');
  const failedCount = sent.filter(j => j.status === 'failed').length;
  const [tab, setTab] = useState<'inbox' | 'sent'>(inbox.length || !sent.length ? 'inbox' : 'sent');
  const [openId, setOpenId] = useState<number | null>(null);
  const [lookIdx, setLookIdx] = useState(0);
  // 왼쪽 목록 거르기·나열: 종류, 기간, 스타일리스트, 날짜순
  const [filterOpen, setFilterOpen] = useState(false);
  const [kindFilter, setKindFilter] = useState<string[]>([]);
  const [period, setPeriod] = useState<string>('all');
  const [stylist, setStylist] = useState<string[]>([]);
  const [order, setOrder] = useState<string>('new');
  const compose = useRef<HTMLDialogElement>(null);
  const [kind, setKind] = useState<Kind>('outfit');
  const [now, setNow] = useState(0);
  const byId = new Map(items.map(it => [it.id, it]));
  const busy = jobs.some(j => j.status === 'pending' || j.status === 'running') || (status?.inbox ?? 0) > 0;

  useEffect(() => { document.body.dataset.page = 'ai'; }, []);
  // Styling room의 「컨시어지에 코디 요청」으로 들어오면 새 요청 창을 바로 연다
  useEffect(() => {
    const want = new URLSearchParams(window.location.search).get('new');
    if (want !== 'outfit' && want !== 'purchase' && want !== 'look') return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 주소에 적힌 요청 종류로 창을 연다
    setKind(want);
    compose.current?.showModal();
    window.history.replaceState(null, '', '/ai');
  }, []);
  // 처리할 것이 남아 있으면 20초마다 새로 읽는다
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 마운트 후 현재 시각으로 지난 시간을 계산한다
    setNow(Date.now());
    if (!busy) return;
    const t = setInterval(() => { router.refresh(); setNow(Date.now()); }, 20_000);
    return () => clearInterval(t);
  }, [busy, router]);

  if (!status) return <>
    <SiteHeader active="ai" />
    <main className="lookbook ai-desk"><div className="empty"><p>컨시어지는 옷장 DB(Supabase)에 연결했을 때만 쓸 수 있어요.</p></div></main>
    <Footer />
  </>;

  const act = async (fn: () => Promise<{ ok: boolean; error?: string }>, done: string) => {
    const r = await fn();
    setMsg(r.ok ? done : r.error || '처리하지 못했어요.');
    router.refresh();
  };
  const saveToLookbook = async (look: OutfitResult['looks'][number]) => {
    const r = await saveLook({ title: look.title, item_ids: look.item_ids, reason: look.reason, mood: '' });
    setMsg(r.ok ? `「${look.title}」을 룩북에 저장했어요.` : ('error' in r && r.error) || '저장하지 못했어요.');
  };
  // 제안받은 코디를 Styling room에 담고 옷장으로 간다 (거기서 이어서 바꾸거나 룩북에 저장)
  const toStylingRoom = (ids: number[]) => { writeLS(KEYS.selection, ids); router.push('/wardrobe'); };
  const sentDone = (m: string) => { setMsg(m); setTab('sent'); setOpenId(null); compose.current?.close(); router.refresh(); };
  const pickRow = (id: number) => { setOpenId(id); setLookIdx(0); };
  const itemsOf = (ids: number[]) => ids.map(id => byId.get(id)).filter((x): x is Item => !!x);

  // 요청 한 건의 공통 정보
  const describe = (job: JobView) => {
    const input = job.input as { name?: string; memo?: string; source_url?: string; request?: string; base_ids?: number[]; item_ids?: number[]; title?: string; model?: string; hair?: string; background?: string; background_note?: string; face?: { style?: string } };
    const baseItems = itemsOf(input.base_ids ?? input.item_ids ?? []);
    // 입력 사진이 없는 요청은 기준 옷(착샷은 코디 옷) 사진을 붙인다
    const thumb = job.src || baseItems.find(it => it.src)?.src;
    const faceName = input.face?.style ? FACE_STYLES.find(f => f.key === input.face!.style)?.label : '';
    const subject = job.kind === 'outfit' ? (input.request || '기준 옷으로 코디')
      : job.kind === 'look_image' ? input.title || '코디'
      : job.kind === 'model_samples' ? `얼굴 샘플 ${FACE_STYLES.length}종`
      : input.name || (job.result as PurchaseResult | null)?.name || '이름 없는 옷';
    const detail = job.kind === 'look_image'
      ? [LOOK_MODELS.find(m => m.key === input.model)?.label, faceName && `얼굴 ${faceName}`, HAIRS.find(h => h.key === input.hair)?.label,
        input.background && `배경 ${input.background === 'custom' ? input.background_note : BACKGROUNDS.find(b => b.key === input.background)?.label}`].filter(Boolean).join(' · ')
      : '';
    return { input, baseItems, thumb, subject, detail };
  };

  // 왼쪽 목록의 행택 한 줄
  const row = (job: JobView, active: boolean) => {
    const { thumb, subject } = describe(job);
    return (
      <li key={job.id}>
        <button type="button" className="tag-row" aria-current={active || undefined} data-status={job.status} onClick={() => pickRow(job.id)}>
          <span className="hangtag is-mini" aria-hidden="true">
            <i className="hangtag-hole" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {thumb ? <img src={thumb} alt="" loading="lazy" /> : <span className="ai-thumb-empty" />}
          </span>
          <span className="tag-row-text">
            <small className="kind-label" data-kind={job.kind}><KindIcon kind={job.kind} />{KIND_LABEL[job.kind]} · {tagNo(job.id)}</small>
            <b>{subject}</b>
            <em data-status={job.status}>{STATUS_LABEL[job.status]} · {ago(job.status === 'done' ? job.updated_at : job.created_at, now)}</em>
          </span>
        </button>
      </li>
    );
  };

  // 오른쪽에 펼친 요청: 위에 제목(행택 내용·도장), 아래에 사진과 Styling room처럼 놓은 옷
  const opened = (job: JobView) => {
    const { input, baseItems, subject, detail } = describe(job);
    const done = job.status === 'done' && job.result;
    const shotResult = done && job.kind === 'look_image' ? job.result as LookImageResult : null;
    const outfit = done && job.kind === 'outfit' ? (job.result as OutfitResult).looks : null;
    const look = outfit?.[Math.min(lookIdx, outfit.length - 1)];
    // Styling room처럼 몸 위치대로 놓은 옷. 누르면 상세를 연다
    const board = (list: Item[]) => list.length ? <LookBoard items={list} onOpen={peek.open} full /> : null;

    // 위: 무엇을 맡겼는지(행택 내용)와 상태 도장
    const head = (
      <header className="pane-head">
        <div>
          <span className="eyebrow kind-label" data-kind={job.kind}><KindIcon kind={job.kind} />{KIND_LABEL[job.kind]} · {tagNo(job.id)}</span>
          <h2>{subject}</h2>
        </div>
        {/* 우편 소인처럼 찍힌 상태 도장: 위에 매장 이름, 가운데 상태, 아래 날짜 (도착하면 도착일, 아니면 접수일) */}
        <span className="postmark" role="img" aria-label={`${STATUS_LABEL[job.status]} · ${kst(done ? job.updated_at : job.created_at).full}`} title={STATUS_LABEL[job.status]}>
          <small>MAISON EUN</small><b>{STATUS_STAMP[job.status]}</b><small>{stampDate(done ? job.updated_at : job.created_at)}</small>
        </span>
      </header>
    );

    let body: React.ReactNode = null;
    if (shotResult) {
      // 착샷과 입힌 옷을 같은 높이로 나란히 둔다
      body = <div className="pane-body is-shot">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="pane-shot" src={imgUrl(shotResult.image)} alt={subject + ' 착샷'} />
        {board(baseItems)}
      </div>;
    } else if (outfit) {
      const list = look ? itemsOf(look.item_ids) : [];
      body = <div className="pane-body is-outfit">
        {board(list)}
        <div className="pane-note">
          {outfit.length > 1 && <nav className="look-tabs" role="tablist" aria-label="제안 코디">{outfit.map((l, i) => (
            <button key={i} type="button" role="tab" aria-selected={l === look} onClick={() => setLookIdx(i)}>LOOK {String(i + 1).padStart(2, '0')}</button>
          ))}</nav>}
          {look && <h3 className="letter-title">{look.title}</h3>}
          {/* 이 코디에 쓴 옷 목록. 누르면 상세를 연다 */}
          {list.length > 0 && <ul className="look-items">{list.map(it => (
            <li key={it.id}><button type="button" onClick={() => peek.open(it)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {it.src ? <img src={it.src} alt="" loading="lazy" /> : <span className="ai-thumb-empty" />}
              <span>{it.name}</span>
            </button></li>
          ))}</ul>}
        </div>
      </div>;
    } else if (done && job.kind === 'purchase') {
      const r = job.result as PurchaseResult;
      const dups = r.duplicates.map(d => ({ d, it: byId.get(d.id) })).filter((x): x is { d: PurchaseResult['duplicates'][number]; it: Item } => !!x.it);
      const pairs = itemsOf(r.pair_ids);
      body = <div className="pane-body is-purchase">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {job.src ? <img className="pane-shot" src={job.src} alt={subject} /> : <span className="ai-thumb-empty pane-shot" />}
        <div className="pane-note ai-verdict" data-verdict={r.verdict}>
          <span className="ai-verdict-tag">{VERDICT_LABEL[r.verdict]}</span>
          <h3 className="letter-title">{r.headline}</h3>
          <h4>겹치는 옷 {dups.length}벌</h4>
          {dups.length ? <Thumbs items={dups.map(x => x.it)} onOpen={peek.open} caption={it => {
            const d = dups.find(x => x.it === it)!.d;
            return `${d.level === 'same' ? '거의 같음' : '비슷함'} · ${d.why}`;
          }} /> : <p className="muted">비슷한 옷이 없어요.</p>}
          <h4>같이 입을 수 있는 옷 {pairs.length}벌</h4>
          {pairs.length > 0 && <Thumbs items={pairs} onOpen={peek.open} />}
        </div>
      </div>;
    } else {
      // 아직 준비 중이거나 다시 요청이 필요한 요청: 맡긴 옷(또는 사진)과 안내
      body = <div className="pane-body is-waiting">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {baseItems.length ? board(baseItems) : job.src ? <img className="pane-shot" src={job.src} alt={subject} /> : null}
        <div className="pane-note">
          {job.status === 'failed'
            ? <p className="ai-status" data-state="error">다시 요청이 필요한 이유: {job.error}</p>
            : <p className="pane-wait">{job.status === 'running'
              ? '컨시어지가 지금 제안을 준비하고 있어요. 도착하면 「받은 제안」으로 옮겨져요.'
              : status.enabled ? '차례를 기다리고 있어요. 앞의 요청을 마치면 준비를 시작해요.' : '차례를 기다리고 있어요. AI 연결이 꺼져 있어 설정에서 켜면 시작해요.'}</p>}
        </div>
      </div>;
    }

    // 아래: 누가 보냈는지(from)와 스타일리스트 한마디, 요청 조건, 할 일 버튼
    const comment = shotResult?.comment || look?.reason || (done && job.kind === 'purchase' ? (job.result as PurchaseResult).reason : '');
    const conditions = [detail, input.memo && `메모: ${input.memo}`].filter(Boolean).join(' · ');
    const ids = shotResult ? baseItems.map(it => it.id) : look?.item_ids;
    const foot = (
      <footer className="pane-foot">
        <div className="pane-from">
          {/* 지금은 Maison Eun 컨시어지 한 명. 스타일리스트가 늘면 보낸 사람이 바뀐다 */}
          {done && <span className="eyebrow">FROM · {stylistOf(job)} · {ago(job.updated_at, now)}</span>}
          {/* 한마디는 문장마다 줄을 바꾼다 */}
          {comment && <p className="pane-comment">{comment.split(/(?<=[.!?])\s+/).map((line, i) => <span key={i}>{line}</span>)}</p>}
          {(conditions || input.source_url) && <p className="pane-meta">
            요청 조건 · {conditions}{input.source_url && <> <a className="text-link" href={input.source_url} target="_blank" rel="noreferrer">상품 페이지</a></>}
          </p>}
        </div>
        {status.owner && (
          <div className="pane-actions">
            {ids && <button type="button" className="button primary" onClick={() => toStylingRoom(ids)}>Styling room에 담기</button>}
            {shotResult && (shotResult.look_id
              ? <Link className="button" href="/lookbook">룩북에서 보기</Link>
              : <button type="button" className="button" onClick={() => act(() => saveShotToLookbook(job.id), '룩북에 저장했어요.')}>룩북에 저장</button>)}
            {look && <button type="button" className="button" onClick={() => saveToLookbook(look)}>룩북에 저장</button>}
            {look && <button type="button" className="button" onClick={() => shot.open({ title: look.title, item_ids: look.item_ids })}>착샷 만들기</button>}
            {(job.status === 'failed' || job.status === 'running') && <button type="button" className="button" onClick={() => act(() => retryAiJob(job.id), '다시 요청했어요.')}>다시 요청</button>}
            {job.status !== 'running' && <button type="button" className="quiet" onClick={() => act(() => deleteAiJob(job.id), '요청을 지웠어요.')}>요청 삭제</button>}
          </div>
        )}
      </footer>
    );
    return <article className="pane-letter" data-kind={job.kind} data-status={job.status} key={job.id}>{head}{body}{foot}</article>;
  };

  const folder = tab === 'sent' ? sent : inbox;
  const kindsInFolder = [...new Set(folder.map(j => j.kind))];
  const stylists = [...new Set(folder.map(stylistOf))];
  const days = PERIODS.find(p => p[0] === period)?.[2] ?? 0;
  const list = folder
    .filter(j => !kindFilter.length || kindFilter.includes(j.kind))
    .filter(j => !stylist.length || stylist.includes(stylistOf(j)))
    .filter(j => !days || !now || now - new Date(j.created_at).getTime() <= days * 86_400_000)
    .sort((a, b) => (order === 'old' ? 1 : -1) * (new Date(a.created_at).getTime() - new Date(b.created_at).getTime()));
  const ordered = tab === 'sent' ? SENT_GROUPS.flatMap(([, st]) => list.filter(j => (st as readonly string[]).includes(j.status))) : list;
  const current = ordered.find(j => j.id === openId) ?? ordered[0];
  const active = kindFilter.length + stylist.length + (period !== 'all' ? 1 : 0);
  const filtered = active > 0;
  const pick = <T,>(set: (v: T) => void) => (v: T) => { set(v); setOpenId(null); };
  // 옷장과 같은 필터 막대: 종류(여러 개) · 기간 · 나열. 스타일리스트는 둘 이상일 때만 칸을 보인다
  const fields: FilterField[] = [
    { key: 'kind', label: '종류', value: kindFilter, options: kindsInFolder.map(k => [k, KIND_LABEL[k]]), onChange: pick(setKindFilter) },
    { key: 'period', label: '기간', value: [period], single: true, options: PERIODS.map(([k, l]) => [k, l]), onChange: v => pick(setPeriod)(v[0] ?? 'all') },
    ...(stylists.length > 1 ? [{ key: 'stylist', label: '스타일리스트', value: stylist, options: stylists.map(n => [n, n] as [string, string]), onChange: pick(setStylist) }] : []),
    { key: 'order', label: '나열', value: [order], single: true, options: [['new', '최신 순'], ['old', '오래된 순']], onChange: v => setOrder(v[0] ?? 'new') },
  ];
  const tabs: [typeof tab, string, number][] = [['inbox', '받은 제안', inbox.length], ['sent', '보낸 요청', sent.length]];
  // 새 요청 세 가지: 왼쪽 위 버튼으로 바로 그 요청 창을 연다
  const kinds: { key: Kind; label: string; note: string; icon: keyof typeof KIND_ICON }[] = [
    { key: 'outfit', label: '코디 추천', note: '내 옷장으로 하루의 코디', icon: 'outfit' },
    { key: 'look', label: '착샷', note: '담은 옷을 모델이 입은 사진', icon: 'look_image' },
    { key: 'purchase', label: '살까 말까', note: '사기 전에 옷장과 비교', icon: 'purchase' },
  ];
  const openCompose = (k: Kind) => { setKind(k); compose.current?.showModal(); };
  const kindNow = kinds.find(k => k.key === kind)!;

  return <>
    <SiteHeader active="ai" />
    <main className="ai-desk concierge">
      <div className="concierge-head">
        <div><span className="eyebrow">AT YOUR SERVICE</span><h1>Concierge</h1></div>
        <AiConnection status={status} />
      </div>
      {msg && <p className="ai-status" role="status">{msg}</p>}

      <div className="concierge-layout">
        <aside className="concierge-list" aria-label="요청함">
          {status.owner && <section className="request-tiles" aria-label="새 요청">
            <span className="eyebrow">NEW REQUEST</span>
            <div>
              {kinds.map(k => (
                <button key={k.key} type="button" className="request-tile" onClick={() => openCompose(k.key)}>
                  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d={KIND_ICON[k.icon]} fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" strokeLinecap="round" /></svg>
                  <b>{k.label}</b>
                  <small>{k.note}</small>
                </button>
              ))}
            </div>
          </section>}
          <div className="concierge-toolbar">
            <nav className="concierge-tabs" role="tablist" aria-label="요청함 보기">
              {tabs.map(([k, label, n]) => (
                <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => { setTab(k); setOpenId(null); setLookIdx(0); setKindFilter([]); }}>
                  {label}{n > 0 && <small data-alert={k === 'sent' && failedCount > 0}>{n}</small>}
                </button>
              ))}
            </nav>
            {folder.length > 0 && <FilterBar open={filterOpen} onOpen={setFilterOpen} fields={fields} active={active} summary={`${list.length}건`}
              onReset={() => { setKindFilter([]); setPeriod('all'); setStylist([]); setOpenId(null); }} />}
          </div>
          {list.length
            ? <ol className="tag-list">{tab === 'inbox' ? list.map(job => row(job, job === current))
              // 보낸 요청은 상태별로 묶는다: 진행 중 → 대기 중 → 실패
              : SENT_GROUPS.map(([label, statuses]) => {
                const group = list.filter(j => (statuses as readonly string[]).includes(j.status));
                return group.length ? [<li key={label} className="tag-group" data-group={statuses[0]}>{label} <small>{group.length}</small></li>, ...group.map(job => row(job, job === current))] : [];
              })}</ol>
            : <p className="concierge-empty">{filtered ? '조건에 맞는 요청이 없어요.' : tab === 'sent' ? '끝나지 않은 요청이 없어요.' : '아직 받은 제안이 없어요.'}</p>}
        </aside>

        <section className="concierge-pane" aria-label="펼친 요청">
          {current ? opened(current)
            : <div className="concierge-blank"><p>{tab !== 'inbox' ? '왼쪽 위에서 코디 추천·착샷·살까 말까를 부탁해 보세요.' : '제안이 도착하면 여기에서 펼쳐 볼 수 있어요.'}</p></div>}
        </section>
      </div>

      {status.owner && (
        <dialog ref={compose} className="compose-dialog" aria-labelledby="compose-title" onClick={e => { if (e.target === e.currentTarget) compose.current?.close(); }}>
          <div className="dialog-top">
            <h2 id="compose-title" className="compose-title">
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d={KIND_ICON[kindNow.icon]} fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" strokeLinecap="round" /></svg>
              {kindNow.label}<small>{kindNow.note}</small>
            </h2>
            <button type="button" className="close" aria-label="닫기" onClick={() => compose.current?.close()}>×</button>
          </div>
          {kind === 'outfit' && <OutfitRequest byId={byId} onDone={sentDone} />}
          {kind === 'look' && <ShotRequest byId={byId} onDone={sentDone} prepare={prepareShot} />}
          {kind === 'purchase' && <PurchaseRequest onDone={sentDone} />}
          <p className="muted post-hint">새 옷 등록은 옷장의 「새 옷 넣기」에서 해요.</p>
        </dialog>
      )}
      {peek.dialog}
      {shot.dialog}
    </main>
    {/* 한 화면 안에서 쓰는 페이지라 바닥글을 두지 않는다 */}
  </>;
}
