'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { saveLook } from '@/app/actions';
import { askConcierge, deleteAiJob, retryAiJob, saveShotToLookbook, type AiStatus, type JobView } from '@/app/ai-job-actions';
import type { CompareResult, LookImageResult, OutfitResult, PurchaseResult, QuestionResult } from '@/lib/ai-jobs';
import { candidateItem, type Candidate, type CandidateLook } from '@/lib/candidate';
import { imgUrl } from '@/lib/img-url';
import { BACKGROUNDS, FACE_STYLES, HAIRS, LOOK_MODELS } from '@/lib/look-options';
import type { Item } from '@/lib/wardrobe';
import { KEYS, writeLS } from '@/components/wardrobe/storage';
import { AiConnection } from './AiConnection';
import { LookBoard, useItemPeek } from './LookBoard';
import { useLookShot } from './LookShot';
import { KIND_ICON, KindIcon, prepareShot, REQUEST_KINDS, useConciergeRequest } from './ConciergeRequest';
import { Footer } from './SiteHeader';
import { FilterBar, type FilterField } from '@/components/wardrobe/FilterBar';

// 컨시어지: 요청은 옷에 다는 행택(번호·도장), 제안은 Maison Eun 쇼핑백으로 보인다. 상태는 행택에 찍힌 도장으로 표시한다.
const KIND_LABEL = { purchase: '살까 말까', outfit: '코디 추천', look_image: '착샷', model_samples: '매장 모델 얼굴', compare: '비교', question: '질문' } as const;
/** 제안이 도착하면 이어서 물을 수 있는 요청 */
const ASKABLE = ['outfit', 'look_image', 'purchase', 'compare'];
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
// 요청함 폴더: 받은 제안, 그리고 보낸 요청 아래의 진행 중·대기 중·실패
type FolderKey = 'inbox' | 'running' | 'waiting' | 'failed';
const SENT_FOLDERS: [FolderKey, string, JobView['status']][] = [['running', '진행 중', 'running'], ['waiting', '대기 중', 'pending'], ['failed', '실패', 'failed']];
const PERIODS = [['all', '전체 기간', 0], ['week', '최근 7일', 7], ['month', '최근 30일', 30]] as const;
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

/** 받은 제안 아래 질문 칸. 질문은 원래 요청에 붙고, 답이 오면 그 아래에 이어진다 */
function AskForm({ parentId, onAsked }: { parentId: number; onAsked: (msg: string) => void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    try {
      const r = await askConcierge(parentId, text);
      if (r.ok) setText('');
      onAsked(r.ok ? '질문을 남겼어요. 답이 오면 이 제안 아래에 이어져요.' : r.error);
    } finally { setBusy(false); }
  };
  return (
    <form className="ask-form" onSubmit={submit}>
      <input value={text} maxLength={300} onChange={e => setText(e.target.value)} placeholder="이 제안에 대해 물어보기 (예: 신발을 바꾸면 어때요?)" aria-label="컨시어지에게 질문" />
      <button type="submit" className="button" disabled={busy || !text.trim()}>{busy ? '남기는 중…' : '묻기'}</button>
    </form>
  );
}

/** 컨시어지: 왼쪽 요청 목록, 오른쪽에 고른 요청을 펼친다. 한 화면 안에 들어가고 펼친 칸은 스크롤하지 않는다 */
export function AiDesk({ status, jobs, items }: { status: AiStatus | null; jobs: JobView[]; items: Item[] }) {
  const router = useRouter();
  const peek = useItemPeek();
  const [msg, setMsg] = useState('');
  // 룩북에 없는 코디로 착샷을 만들 때는 룩북에 먼저 저장해 착샷을 그 코디에 붙인다
  const shot = useLookShot(m => { setMsg(m); router.refresh(); }, prepareShot);
  // 진행 중: 접수·준비 중·다시 요청 필요 / 받은 제안: 제안 도착 (얼굴 샘플은 설정의 매장 모델에서 본다)
  // 메일함처럼 둘로 나눈다. 받은 제안: 도착한 제안(결과를 보는 곳) / 보낸 요청: 아직 끝나지 않은 요청(진행 중·대기 중·실패로 묶어 보여 준다)
  // 이어서 묻기의 질문은 목록에 따로 두지 않고 원래 요청 아래에 붙인다
  const requests = jobs.filter(j => j.kind !== 'question');
  const questionsOf = (parentId: number) => jobs.filter(j => j.kind === 'question' && Number(j.input.parent_id) === parentId).sort((a, b) => a.id - b.id);
  const inbox = requests.filter(j => j.status === 'done' && j.kind !== 'model_samples');
  const sent = requests.filter(j => j.status !== 'done');
  const byFolder: Record<FolderKey, JobView[]> = {
    inbox, running: sent.filter(j => j.status === 'running'), waiting: sent.filter(j => j.status === 'pending'), failed: sent.filter(j => j.status === 'failed'),
  };
  const firstSub = (['running', 'waiting', 'failed'] as const).find(k => byFolder[k].length) ?? 'waiting';
  const [outer, setOuter] = useState<'inbox' | 'sent'>(inbox.length || !sent.length ? 'inbox' : 'sent');
  const [sub, setSub] = useState<'running' | 'waiting' | 'failed'>(firstSub);
  const tab: FolderKey = outer === 'inbox' ? 'inbox' : sub;
  const openFolder = (o: 'inbox' | 'sent', s2?: 'running' | 'waiting' | 'failed') => {
    setOuter(o); if (s2) setSub(s2);
    setOpenId(null); setLookIdx(0); setKindFilter([]);
  };
  const [openId, setOpenId] = useState<number | null>(null);
  const [lookIdx, setLookIdx] = useState(0);
  // 왼쪽 목록 거르기·나열: 종류, 기간, 스타일리스트, 날짜순
  const [filterOpen, setFilterOpen] = useState(false);
  const [kindFilter, setKindFilter] = useState<string[]>([]);
  const [period, setPeriod] = useState<string>('all');
  const [stylist, setStylist] = useState<string[]>([]);
  const [order, setOrder] = useState<string>('new');
  const [now, setNow] = useState(0);
  const byId = new Map(items.map(it => [it.id, it]));
  // 요청을 남기면 보낸 요청을 보여 준다
  const request = useConciergeRequest(items, m => { setMsg(m); setOuter('sent'); setSub('waiting'); setOpenId(null); router.refresh(); });
  const busy = jobs.some(j => j.status === 'pending' || j.status === 'running') || (status?.inbox ?? 0) > 0;

  useEffect(() => { document.body.dataset.page = 'ai'; }, []);
  // 주소에 ?new=종류가 있으면 새 요청 창을 바로 연다
  useEffect(() => {
    const want = new URLSearchParams(window.location.search).get('new');
    if (want !== 'outfit' && want !== 'purchase' && want !== 'look' && want !== 'compare') return;
    request.open(want);
    window.history.replaceState(null, '', '/ai');
  // eslint-disable-next-line react-hooks/exhaustive-deps -- 처음 들어올 때 한 번만 연다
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
  const pickRow = (id: number) => { setOpenId(id); setLookIdx(0); };
  const itemsOf = (ids: number[]) => ids.map(id => byId.get(id)).filter((x): x is Item => !!x);

  // 요청 한 건의 공통 정보
  const describe = (job: JobView) => {
    const input = job.input as { name?: string; memo?: string; source_url?: string; request?: string; base_ids?: number[]; item_ids?: number[]; title?: string; model?: string; hair?: string; background?: string; background_note?: string; face?: { style?: string };
      candidates?: { name: string; source_url: string }[]; images?: string[] };
    const baseItems = itemsOf(input.base_ids ?? input.item_ids ?? []);
    // 입력 사진이 없는 요청은 기준 옷(착샷은 코디 옷) 사진을 붙인다
    const thumb = job.src || baseItems.find(it => it.src)?.src;
    const faceName = input.face?.style ? FACE_STYLES.find(f => f.key === input.face!.style)?.label : '';
    const subject = job.kind === 'outfit' ? (input.request || '기준 옷으로 코디')
      : job.kind === 'look_image' ? input.title || '코디'
      : job.kind === 'model_samples' ? `얼굴 샘플 ${FACE_STYLES.length}종`
      : job.kind === 'compare' ? (input.candidates ?? []).map((c, i) => c.name || (job.result as CompareResult | null)?.options[i]?.name || `후보 ${i + 1}`).join(' · ')
      : input.name || (job.result as PurchaseResult | null)?.name || '이름 없는 옷';
    // 비교 후보 사진 (후보 순서대로)
    const photos = job.kind === 'compare' ? (input.images ?? []).map(imgUrl) : [];
    const detail = job.kind === 'look_image'
      ? [LOOK_MODELS.find(m => m.key === input.model)?.label, faceName && `얼굴 ${faceName}`, HAIRS.find(h => h.key === input.hair)?.label,
        input.background && `배경 ${input.background === 'custom' ? input.background_note : BACKGROUNDS.find(b => b.key === input.background)?.label}`].filter(Boolean).join(' · ')
      : '';
    return { input, baseItems, thumb, subject, detail, photos };
  };

  // 폴더 안의 종이 한 장 = 요청 한 건. 클립으로 끼운 폴라로이드(맡긴 옷·착샷), 상태는 우표
  const row = (job: JobView, active: boolean) => {
    const { thumb, subject } = describe(job);
    const shot = job.kind === 'look_image' && job.status === 'done' ? (job.result as LookImageResult | null)?.image : null;
    const photo = shot ? imgUrl(shot) : thumb;
    return (
      <li key={job.id}>
        <button type="button" className="slip" aria-current={active || undefined} data-status={job.status} onClick={() => pickRow(job.id)}>
          <span className="polaroid" aria-hidden="true">
            <i className="paperclip" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {photo ? <img src={photo} alt="" loading="lazy" /> : <span className="ai-thumb-empty" />}
          </span>
          <span className="folder-text">
            <small className="kind-label"><KindIcon kind={job.kind} />{KIND_LABEL[job.kind]} · {tagNo(job.id)}</small>
            <b>{subject}</b>
            <small>{STATUS_LABEL[job.status]} · {ago(job.status === 'done' ? job.updated_at : job.created_at, now)}</small>
          </span>
          <span className="folder-stamp" data-status={job.status}>{STATUS_STAMP[job.status]}</span>
        </button>
      </li>
    );
  };

  // 오른쪽에 펼친 요청: 위에 제목(행택 내용·도장), 아래에 사진과 Styling room처럼 놓은 옷
  // 후보 옷을 넣은 코디: 후보 옷(상품컷이 있으면)과 고른 코디의 내 옷을 Styling room처럼 놓는다
  const candidateLooks = (job: JobView, candidate: Candidate | undefined, looks: CandidateLook[]) => {
    const look = looks[Math.min(lookIdx, looks.length - 1)];
    const cand = candidate ? candidateItem(candidate, job.id, imgUrl(candidate.image)) : null;
    return { look, boardItems: cand && look ? [cand, ...itemsOf(look.item_ids)] : [] };
  };
  const lookTabs = (looks: { title: string }[], current?: { title: string }) => looks.length > 1 && (
    <nav className="look-tabs" role="tablist" aria-label="제안 코디">{looks.map((l, i) => (
      <button key={i} type="button" role="tab" aria-selected={l === current} onClick={() => setLookIdx(i)}>LOOK {String(i + 1).padStart(2, '0')}</button>
    ))}</nav>
  );

  // 이어서 묻기: 앞서 물은 질문과 답, 그리고 질문 칸
  const thread = (job: JobView) => {
    if (!status.owner || job.status !== 'done' || !ASKABLE.includes(job.kind)) return null;
    return (
      <section className="pane-thread" aria-label="이어서 묻기">
        <h4>이어서 묻기</h4>
        {/* 질문·답은 넘치면 이 안에서만 스크롤하고, 질문 칸은 늘 보이게 둔다 */}
        <div className="qa-list">{questionsOf(job.id).map(q => {
          const r = q.status === 'done' ? q.result as QuestionResult | null : null;
          return (
            <div key={q.id} className="qa">
              <p className="qa-q">{String(q.input.question ?? '')}</p>
              {r ? <>
                <p className="qa-a">{r.answer}</p>
                {r.item_ids.length > 0 && <div className="qa-items">
                  <Thumbs items={itemsOf(r.item_ids)} onOpen={peek.open} />
                  <button type="button" className="text-link" onClick={() => toStylingRoom(r.item_ids)}>Styling room에 담기</button>
                </div>}
              </> : q.status === 'failed'
                ? <p className="qa-a" data-state="error">답하지 못했어요: {q.error} <button type="button" className="text-link" onClick={() => act(() => retryAiJob(q.id), '다시 물었어요.')}>다시 묻기</button></p>
                : <p className="qa-a" data-state="wait">컨시어지가 답을 준비하고 있어요.</p>}
            </div>
          );
        })}</div>
        <AskForm key={job.id} parentId={job.id} onAsked={m => { setMsg(m); router.refresh(); }} />
      </section>
    );
  };

  const opened = (job: JobView) => {
    const { input, baseItems, subject, detail, photos } = describe(job);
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
        {thread(job) && <div className="pane-side-col">{thread(job)}</div>}
      </div>;
    } else if (outfit) {
      const list = look ? itemsOf(look.item_ids) : [];
      body = <div className="pane-body is-outfit">
        {board(list)}
        <div className="pane-side-col">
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
          {thread(job)}
        </div>
      </div>;
    } else if (done && job.kind === 'purchase') {
      const r = job.result as PurchaseResult;
      const dups = r.duplicates.map(d => ({ d, it: byId.get(d.id) })).filter((x): x is { d: PurchaseResult['duplicates'][number]; it: Item } => !!x.it);
      const looks = r.looks ?? [];
      const { look: pl, boardItems } = candidateLooks(job, r.candidate, looks);
      const pairs = itemsOf(r.pair_ids);
      body = <div className="pane-body is-purchase">
        {/* 후보 옷 상품컷이 있으면 내 옷과 함께 Styling room처럼 놓고, 없으면(예전 제안) 맡긴 사진을 보여 준다 */}
        {boardItems.length ? board(boardItems)
          // eslint-disable-next-line @next/next/no-img-element
          : job.src ? <img className="pane-shot" src={job.src} alt={subject} /> : <span className="ai-thumb-empty pane-shot" />}
        <div className="pane-side-col">
          <div className="pane-note ai-verdict" data-verdict={r.verdict}>
            <span className="ai-verdict-tag">{VERDICT_LABEL[r.verdict]}</span>
            <h3 className="letter-title">{r.headline}</h3>
            {pl && <>
              {lookTabs(looks, pl)}
              <p className="look-reason"><b>{pl.title}</b> · {pl.reason}</p>
            </>}
            <h4>겹치는 옷 {dups.length}벌</h4>
            {dups.length ? <Thumbs items={dups.map(x => x.it)} onOpen={peek.open} caption={it => {
              const d = dups.find(x => x.it === it)!.d;
              return `${d.level === 'same' ? '거의 같음' : '비슷함'} · ${d.why}`;
            }} /> : <p className="muted">비슷한 옷이 없어요.</p>}
            {!pl && <>
              <h4>같이 입을 수 있는 옷 {pairs.length}벌</h4>
              {pairs.length > 0 && <Thumbs items={pairs} onOpen={peek.open} />}
            </>}
          </div>
          {thread(job)}
        </div>
      </div>;
    } else if (done && job.kind === 'compare') {
      const r = job.result as CompareResult;
      const looks = r.looks ?? [];
      const { look: pl, boardItems } = candidateLooks(job, r.candidate, looks);
      body = <div className="pane-body is-purchase is-compare">
        {/* 고른 후보를 내 옷과 함께 놓는다. 상품컷이 없으면 고른 후보의 사진 */}
        {boardItems.length ? board(boardItems)
          // eslint-disable-next-line @next/next/no-img-element
          : photos[r.pick] ? <img className="pane-shot" src={photos[r.pick]} alt={r.options[r.pick]?.name} /> : <span className="ai-thumb-empty pane-shot" />}
        <div className="pane-side-col">
          <div className="pane-note">
            <h3 className="letter-title">{r.headline}</h3>
            <ol className="compare-options">{r.options.map((o, i) => (
              <li key={i} data-pick={i === r.pick}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {photos[i] ? <img src={photos[i]} alt="" loading="lazy" /> : <span className="ai-thumb-empty" />}
                <div>
                  <span className="ai-verdict" data-verdict={o.verdict}><span className="ai-verdict-tag">{VERDICT_LABEL[o.verdict]}</span></span>
                  {i === r.pick && <span className="pick-mark">이걸로</span>}
                  <b>{o.name}</b>
                  <p>{o.why}</p>
                  {o.duplicates.length > 0 && <small>겹치는 옷: {itemsOf(o.duplicates.map(d => d.id)).map(it => it.name).join(', ')}</small>}
                </div>
              </li>
            ))}</ol>
            {pl && <>
              <h4>{r.options[r.pick]?.name}로 만든 코디</h4>
              {lookTabs(looks, pl)}
              <p className="look-reason"><b>{pl.title}</b> · {pl.reason}</p>
            </>}
          </div>
          {thread(job)}
        </div>
      </div>;
    } else {
      // 아직 준비 중이거나 다시 요청이 필요한 요청: 맡긴 옷(또는 사진)과 안내
      body = <div className="pane-body is-waiting">
        {/* eslint-disable @next/next/no-img-element -- 사진은 고정 주소(/img)라 next/image 최적화를 쓰지 않는다 */}
        {baseItems.length ? board(baseItems)
          : photos.length > 1 ? <div className="compare-photos">{photos.map((src, i) => <img key={i} src={src} alt={`후보 ${i + 1}`} />)}</div>
          : job.src ? <img className="pane-shot" src={job.src} alt={subject} /> : null}
        {/* eslint-enable @next/next/no-img-element */}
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
    const verdictResult = done && (job.kind === 'purchase' || job.kind === 'compare') ? job.result as PurchaseResult | CompareResult : null;
    const comment = shotResult?.comment || look?.reason || verdictResult?.reason || '';
    const conditions = [detail, input.memo && `메모: ${input.memo}`].filter(Boolean).join(' · ');
    // 살까 말까·비교는 고른 코디의 내 옷만 담는다 (후보 옷은 아직 옷장에 없다)
    const candLook = verdictResult?.looks?.[Math.min(lookIdx, verdictResult.looks.length - 1)];
    const ids = shotResult ? baseItems.map(it => it.id) : look?.item_ids ?? candLook?.item_ids;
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
            {ids && <button type="button" className="button" onClick={() => toStylingRoom(ids)}>{candLook ? '내 옷만 Styling room에 담기' : 'Styling room에 담기'}</button>}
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

  const folder = byFolder[tab];
  // 폴더 한 권: 이름표와 몸통. 몸통은 늘 그려 두고 높이만 바꿔 펼치고 접는다 (위아래로 미끄러지는 모션)
  const fileFolder = (key: string, label: string, n: number, open: boolean, onOpen: () => void, children: React.ReactNode, alert = false) => (
    <section key={key} className="file-folder" data-folder={key} data-open={open}>
      <button type="button" className="file-tab" aria-expanded={open} onClick={onOpen}>
        {label}<small data-alert={alert}>{n}</small>
      </button>
      <div className="file-body-wrap" inert={!open}><div className="file-body">{children}</div></div>
    </section>
  );
  // 폴더 안 종이 목록 (펼친 폴더만 거르기·나열을 적용한다)
  const sheets = (k: FolderKey) => {
    const jobs = k === tab ? list : byFolder[k];
    return jobs.length ? <ol className="tag-list">{jobs.map(job => row(job, job === current))}</ol>
      : <p className="concierge-empty">{k === tab && filtered ? '조건에 맞는 요청이 없어요.' : k === 'inbox' ? '아직 받은 제안이 없어요.' : '없음'}</p>;
  };
  const kindsInFolder = [...new Set(folder.map(j => j.kind))];
  const stylists = [...new Set(folder.map(stylistOf))];
  const days = PERIODS.find(p => p[0] === period)?.[2] ?? 0;
  const list = folder
    .filter(j => !kindFilter.length || kindFilter.includes(j.kind))
    .filter(j => !stylist.length || stylist.includes(stylistOf(j)))
    .filter(j => !days || !now || now - new Date(j.created_at).getTime() <= days * 86_400_000)
    .sort((a, b) => (order === 'old' ? 1 : -1) * (new Date(a.created_at).getTime() - new Date(b.created_at).getTime()));
  const ordered = list;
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

  return <>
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
              {REQUEST_KINDS.map(k => (
                <button key={k.key} type="button" className="request-tile" onClick={() => request.open(k.key)}>
                  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d={KIND_ICON[k.icon]} fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" strokeLinecap="round" /></svg>
                  <b>{k.label}</b>
                  <small>{k.note}</small>
                </button>
              ))}
            </div>
          </section>}
          {/* 요청함: 겹겹이 쌓인 폴더. 이름표를 누르면 그 폴더가 펼쳐지고 나머지는 이름표만 남는다 */}
          <div className="folder-toolbar">
            <span className="eyebrow">요청함</span>
            {folder.length > 0 && <FilterBar open={filterOpen} onOpen={setFilterOpen} fields={fields} active={active} summary={`${list.length}건`}
              onReset={() => { setKindFilter([]); setPeriod('all'); setStylist([]); setOpenId(null); }} />}
          </div>
          <div className="folder-stack">
            {fileFolder('inbox', '받은 제안', inbox.length, outer === 'inbox', () => openFolder('inbox'), sheets('inbox'))}
            {/* 보낸 요청 폴더 안에 진행 중·대기 중·실패 폴더를 겹쳐 둔다 */}
            {fileFolder('sent', '보낸 요청', sent.length, outer === 'sent', () => openFolder('sent'), (
              <div className="folder-stack is-inner">
                {SENT_FOLDERS.map(([k, label]) => fileFolder(k, label, byFolder[k].length, outer === 'sent' && sub === k,
                  () => openFolder('sent', k as 'running' | 'waiting' | 'failed'), sheets(k), k === 'failed' && byFolder[k].length > 0))}
              </div>
            ), byFolder.failed.length > 0)}
          </div>
        </aside>

        <section className="concierge-pane" aria-label="펼친 요청">
          {current ? opened(current)
            : <div className="concierge-blank"><p>{tab !== 'inbox' ? '왼쪽 위에서 코디 추천·착샷·살까 말까를 부탁해 보세요.' : '제안이 도착하면 여기에서 펼쳐 볼 수 있어요.'}</p></div>}
        </section>
      </div>

      {status.owner && request.dialog}
      {peek.dialog}
      {shot.dialog}
    </main>
    {/* 한 화면 안에서 쓰는 페이지라 바닥글을 두지 않는다 */}
  </>;
}
