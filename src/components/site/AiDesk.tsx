'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { saveLook } from '@/app/actions';
import { chooseModelFace, deleteAiJob, requestModelSamples, requestOutfit, requestPurchase, retryAiJob, type AiStatus, type JobView, type ModelFaceView } from '@/app/ai-job-actions';
import type { LookImageResult, ModelSamplesResult, OutfitResult, PurchaseResult } from '@/lib/ai-jobs';
import { imgUrl } from '@/lib/img-url';
import { FACE_STYLES, HAIRS, LOOK_MODELS } from '@/lib/look-options';
import type { Item } from '@/lib/wardrobe';
import { KEYS, readLS, writeLS } from '@/components/wardrobe/storage';
import { shrinkPhoto } from '@/components/wardrobe/shrink';
import { LookBoard, useItemPeek } from './LookBoard';
import { useLookShot, type ShotTarget } from './LookShot';
import { AiConnection } from './AiConnection';
import { Footer, SiteHeader } from './SiteHeader';

// 컨시어지: 요청은 옷에 다는 행택(번호·도장), 제안은 Maison Eun 쇼핑백으로 보인다. 상태는 행택에 찍힌 도장으로 표시한다.
const KIND_LABEL = { purchase: '살까 말까', outfit: '코디 추천', look_image: '착샷', model_samples: '매장 모델 얼굴' } as const;
const faceLabel = (key: string) => FACE_STYLES.find(f => f.key === key)?.label ?? key;
const STATUS_LABEL = { pending: '접수', running: '준비 중', done: '제안 도착', failed: '다시 요청 필요' } as const;
const STATUS_STAMP = { pending: 'RECEIVED', running: 'IN PREPARATION', done: 'READY', failed: 'RETURNED' } as const;
const tagNo = (id: number) => 'No.' + String(id).padStart(3, '0');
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
const postmark = (iso: string) => kst(iso).md;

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

function PurchaseView({ r, byId, onOpen }: { r: PurchaseResult; byId: Map<number, Item>; onOpen: (it: Item) => void }) {
  const dups = r.duplicates.map(d => ({ d, it: byId.get(d.id) })).filter((x): x is { d: PurchaseResult['duplicates'][number]; it: Item } => !!x.it);
  const pairs = r.pair_ids.map(id => byId.get(id)).filter((x): x is Item => !!x);
  return (
    <div className="ai-verdict" data-verdict={r.verdict}>
      <span className="ai-verdict-tag">{VERDICT_LABEL[r.verdict]}</span>
      <h3 className="letter-title">{r.headline}</h3>
      <p className="letter-body">{r.reason}</p>
      <h4>겹치는 옷 {dups.length}벌</h4>
      {dups.length ? <Thumbs items={dups.map(x => x.it)} onOpen={onOpen} caption={it => {
        const d = dups.find(x => x.it === it)!.d;
        return `${d.level === 'same' ? '거의 같음' : '비슷함'} · ${d.why}`;
      }} /> : <p className="muted">비슷한 옷이 없어요.</p>}
      <h4>같이 입을 수 있는 옷 {pairs.length}벌</h4>
      {pairs.length > 0 && <Thumbs items={pairs} onOpen={onOpen} />}
    </div>
  );
}

function OutfitView({ r, byId, owner, onSave, onOpen, onContinue, onShot }: {
  r: OutfitResult; byId: Map<number, Item>; owner: boolean;
  onSave: (look: OutfitResult['looks'][number]) => void; onOpen: (it: Item) => void; onContinue: (ids: number[]) => void; onShot: (t: ShotTarget) => void;
}) {
  return <div className="letter-looks">{r.looks.map((look, i) => {
    const items = look.item_ids.map(id => byId.get(id)).filter((x): x is Item => !!x);
    return (
      <section className="letter-look" key={i}>
        <span className="eyebrow">LOOK {String(i + 1).padStart(2, '0')}</span>
        <h3 className="letter-title">{look.title}</h3>
        <LookBoard items={items} onOpen={onOpen} />
        <p className="letter-body">{look.reason}</p>
        <div className="button-row">
          <button className="text-link" onClick={() => onContinue(look.item_ids)}>옷장에서 이어 고르기</button>
          {owner && <button className="text-link" onClick={() => onSave(look)}>룩북에 저장</button>}
          {owner && <button className="text-link" onClick={() => onShot({ title: look.title, item_ids: look.item_ids })}>착샷 만들기</button>}
        </div>
      </section>
    );
  })}</div>;
}

/** 매장 모델: 지금 얼굴과 샘플 만들기 */
function ModelDesk({ face, onDone, onChoose }: { face: ModelFaceView; onDone: (msg: string) => void; onChoose: (image: string, style: string) => void }) {
  const current = face?.current ?? null, library = face?.library ?? [];
  const [busy, setBusy] = useState(false);
  const [style, setStyle] = useState('all');
  const ask = async () => {
    setBusy(true);
    try {
      const r = await requestModelSamples(style === 'all' ? undefined : [style]);
      const n = style === 'all' ? `${FACE_STYLES.length}종` : `「${faceLabel(style)}」 1장`;
      onDone(r.ok ? `얼굴 샘플 ${n}을 부탁했어요. 한 장에 1~2분씩 걸려요.` : r.error);
    } finally { setBusy(false); }
  };
  return (
    <section className="model-desk" aria-label="매장 모델">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {current ? <img src={current.src} alt="" /> : <span className="ai-thumb-empty" aria-hidden="true" />}
      <div>
        <span className="eyebrow">HOUSE MODEL</span>
        <p>{current ? `매장 모델 · ${faceLabel(current.style)}` : '아직 매장 모델 얼굴이 없어요. 샘플을 만들어 하나를 골라 주세요.'}</p>
        <p className="muted">얼굴 있는 AI 모델 착샷은 이 얼굴로 만들어요. 스타일: {FACE_STYLES.map(f => f.label).join(' · ')}</p>
      </div>
      <div className="model-desk-ask">
        <select aria-label="만들 얼굴 스타일" value={style} onChange={e => setStyle(e.target.value)}>
          <option value="all">전체 {FACE_STYLES.length}종</option>
          {FACE_STYLES.map(f => <option key={f.key} value={f.key}>{f.label}만</option>)}
        </select>
        <button type="button" className="button" disabled={busy} onClick={ask}>{busy ? '요청하는 중…' : library.length ? '샘플 더 만들기' : '얼굴 샘플 만들기'}</button>
      </div>
      {library.length > 0 && (
        <details className="face-library">
          <summary>얼굴 보관함 {library.length}장 · 눌러서 바꾸기</summary>
          <SamplesView r={{ samples: library.map(f => ({ style: f.style as ModelSamplesResult['samples'][number]['style'], image: f.image })) }} current={current?.image ?? null} onChoose={onChoose} />
        </details>
      )}
    </section>
  );
}

function SamplesView({ r, current, onChoose }: { r: ModelSamplesResult; current: string | null; onChoose: (image: string, style: string) => void }) {
  return <ul className="face-samples">{r.samples.map(s => (
    <li key={s.image} data-current={current === s.image}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={imgUrl(s.image)} alt={faceLabel(s.style) + ' 얼굴 샘플'} loading="lazy" />
      <span>{faceLabel(s.style)}</span>
      {current === s.image ? <small>지금 매장 모델</small>
        : <button type="button" className="text-link" onClick={() => onChoose(s.image, s.style)}>이 얼굴로 정하기</button>}
    </li>
  ))}</ul>;
}

/** 새 요청: 코디 추천 요청. 기준 옷은 Styling room에 담아 둔 옷(브라우저 저장)을 쓴다 */
function OutfitRequest({ byId, onDone }: { byId: Map<number, Item>; onDone: (msg: string) => void }) {
  const [text, setText] = useState('');
  const [useBase, setUseBase] = useState(true);
  const [base, setBase] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- 마운트 후 브라우저에 담아 둔 옷을 읽는다
  useEffect(() => { setBase(readLS<number[]>(KEYS.selection, []).filter(id => byId.has(id))); }, [byId]);
  const baseItems = base.map(id => byId.get(id)).filter((x): x is Item => !!x);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await requestOutfit(text, useBase ? base : []);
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
          함께 맡김: Styling room에 담은 {baseItems.length}벌을 꼭 넣기 <span className="muted">({baseItems.map(it => it.name).join(', ').slice(0, 60)})</span>
        </label>
      )}
      <button className="button primary" type="submit" disabled={busy || (!text.trim() && !(useBase && baseItems.length))}>{busy ? '남기는 중…' : '요청 남기기'}</button>
    </form>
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

/** 컨시어지: AI 연결(컨시어지 응대) 상태, 새 요청, 받은 제안·진행 중인 요청 */
export function AiDesk({ status, jobs, items, face }: { status: AiStatus | null; jobs: JobView[]; items: Item[]; face: ModelFaceView }) {
  const router = useRouter();
  const peek = useItemPeek();
  const [msg, setMsg] = useState('');
  // 코디 추천 결과로 착샷을 만들 때는 룩북에 먼저 저장해 착샷을 그 코디에 붙인다
  const shot = useLookShot(m => { setMsg(m); router.refresh(); }, async t => {
    const r = await saveLook({ title: t.title, item_ids: t.item_ids, reason: '', mood: '' });
    return r.ok && 'id' in r && r.id ? r.id : null;
  });
  // 진행 중인 요청: 접수·준비 중·다시 요청 필요 / 받은 제안: 제안 도착
  // 얼굴 샘플 제안은 매장 모델의 얼굴 보관함에서 보므로 받은 제안에는 두지 않는다 (받은 제안은 코디 위주)
  const sent = jobs.filter(j => j.status !== 'done'), inbox = jobs.filter(j => j.status === 'done' && j.kind !== 'model_samples');
  // 폴더: 받은 제안 / 진행 중 / 매장 모델. 새 요청은 폴더가 아니라 창으로 연다
  const [tab, setTab] = useState<'inbox' | 'sent' | 'model'>(inbox.length || !sent.length ? 'inbox' : 'sent');
  // 메일함처럼 왼쪽 목록에서 고른 요청 하나를 오른쪽에 펼친다
  const [openId, setOpenId] = useState<number | null>(null);
  const compose = useRef<HTMLDialogElement>(null);
  const [kind, setKind] = useState<'outfit' | 'purchase'>('outfit');
  const [now, setNow] = useState(0);
  const byId = new Map(items.map(it => [it.id, it]));
  const busy = jobs.some(j => j.status === 'pending' || j.status === 'running') || (status?.inbox ?? 0) > 0;

  useEffect(() => { document.body.dataset.page = 'ai'; }, []);
  // Styling room의 「컨시어지에 코디 요청」으로 들어오면 새 요청 창을 바로 연다
  useEffect(() => {
    const want = new URLSearchParams(window.location.search).get('new');
    if (want !== 'outfit' && want !== 'purchase') return;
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
  const continueInWardrobe = (ids: number[]) => { writeLS(KEYS.selection, ids); router.push('/wardrobe'); };
  const choose = (image: string, style: string) => act(() => chooseModelFace(image, style), `${faceLabel(style)} 얼굴을 매장 모델로 정했어요.`);
  const sentDone = (m: string) => { setMsg(m); setTab('sent'); setOpenId(null); compose.current?.close(); router.refresh(); };

  // 요청 한 건의 공통 정보
  const describe = (job: JobView) => {
    const input = job.input as { name?: string; memo?: string; source_url?: string; request?: string; base_ids?: number[]; item_ids?: number[]; title?: string; model?: string; hair?: string };
    const baseItems = (input.base_ids ?? input.item_ids ?? []).map(id => byId.get(id)).filter((x): x is Item => !!x);
    // 입력 사진이 없는 요청은 기준 옷(착샷은 코디 옷) 사진을 붙인다
    const thumb = job.src || baseItems.find(it => it.src)?.src;
    const subject = job.kind === 'outfit' ? (input.request || '기준 옷으로 코디')
      : job.kind === 'look_image' ? `${input.title || '코디'} · ${LOOK_MODELS.find(m => m.key === input.model)?.label ?? ''} · ${HAIRS.find(h => h.key === input.hair)?.label ?? ''}`
      : job.kind === 'model_samples' ? `얼굴 샘플 ${FACE_STYLES.length}종 (${FACE_STYLES.map(f => f.label).join(' · ')})`
      : input.name || (job.result as PurchaseResult | null)?.name || '이름 없는 옷';
    return { input, baseItems, thumb, subject };
  };

  // 왼쪽 목록의 행택 한 줄
  const row = (job: JobView, active: boolean) => {
    const { thumb, subject } = describe(job);
    return (
      <li key={job.id}>
        <button type="button" className="tag-row" aria-current={active || undefined} data-status={job.status} onClick={() => setOpenId(job.id)}>
          <span className="hangtag is-mini" aria-hidden="true">
            <i className="hangtag-hole" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {thumb ? <img src={thumb} alt="" loading="lazy" /> : <span className="ai-thumb-empty" />}
          </span>
          <span className="tag-row-text">
            <small>{KIND_LABEL[job.kind]} · {tagNo(job.id)}</small>
            <b>{subject}</b>
            <em data-status={job.status}>{STATUS_LABEL[job.status]} · {ago(job.status === 'done' ? job.updated_at : job.created_at, now)}</em>
          </span>
        </button>
      </li>
    );
  };

  // 오른쪽에 펼친 요청: 행택(요청 내용)과 쇼핑백(제안)
  const opened = (job: JobView) => {
    const { input, baseItems, thumb, subject } = describe(job);
    const shotResult = job.kind === 'look_image' && job.status === 'done' ? job.result as LookImageResult | null : null;
    const band = (
      <p className="bag-band">
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M5 8h14l-1 12H6L5 8Zm4 0V6a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" /></svg>
        MAISON EUN · 제안 도착 · {ago(job.updated_at, now)}
      </p>
    );
    const tag = (
      <header className="pane-tag">
        <span className="hangtag" aria-hidden="true">
          <i className="hangtag-hole" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {thumb ? <img src={thumb} alt="" loading="lazy" /> : <span className="ai-thumb-empty" />}
          <b>{tagNo(job.id)}</b>
        </span>
        <div className="hangtag-body">
          <span className="eyebrow">{KIND_LABEL[job.kind]} · {tagNo(job.id)}</span>
          <h2 className="hangtag-subject">{subject}</h2>
          {/* 함께 맡긴 옷은 사진으로 보여 주고, 누르면 상세를 연다 */}
          {baseItems.length > 0 && <ul className="tag-items" aria-label="함께 맡긴 옷">{baseItems.slice(0, 10).map(it => (
            <li key={it.id}><button type="button" title={it.name} aria-label={it.name + ' 상세 보기'} onClick={() => peek.open(it)}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {it.src ? <img src={it.src} alt="" loading="lazy" /> : <span className="ai-thumb-empty" />}
            </button></li>
          ))}</ul>}
          {input.memo && <p className="muted">메모: {input.memo}</p>}
          {input.source_url && <a className="text-link" href={input.source_url} target="_blank" rel="noreferrer">상품 페이지</a>}
          {job.status === 'failed' && <p className="ai-status" data-state="error">다시 요청이 필요한 이유: {job.error}</p>}
          {status.owner && (
            <div className="pane-actions">
              {(job.status === 'failed' || job.status === 'running') && <button type="button" className="button" onClick={() => act(() => retryAiJob(job.id), '다시 요청했어요.')}>다시 요청</button>}
              {shotResult?.look_id && <Link className="button" href="/lookbook">룩북에서 보기</Link>}
              {job.status !== 'running' && <button type="button" className="quiet" onClick={() => act(() => deleteAiJob(job.id), '요청을 지웠어요.')}>요청 삭제</button>}
            </div>
          )}
        </div>
        <span className="tag-stamp" title={kst(job.created_at).full}>
          <small>{STATUS_STAMP[job.status]} · {postmark(job.created_at)}</small>{STATUS_LABEL[job.status]}
        </span>
      </header>
    );
    // 착샷은 사진을 줄이지 않도록 왼쪽에 세로로 크게, 행택은 오른쪽에 둔다
    if (shotResult) return (
      <article className="pane-letter is-shot" data-status={job.status} key={job.id}>
        <figure className="look-shot-result">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={imgUrl(shotResult.image)} alt={(input.title || '코디') + ' 착샷'} />
        </figure>
        <div className="pane-side">{tag}{band}</div>
      </article>
    );
    return (
      <article className="pane-letter" data-status={job.status} key={job.id}>
        {tag}
        {job.status === 'done' && job.result && (
          <section className="shopping-bag" aria-label="제안">
            {band}
            {job.kind === 'purchase' && <PurchaseView r={job.result as PurchaseResult} byId={byId} onOpen={peek.open} />}
            {job.kind === 'outfit' && <OutfitView r={job.result as OutfitResult} byId={byId} owner={status.owner} onSave={saveToLookbook} onOpen={peek.open} onContinue={continueInWardrobe} onShot={shot.open} />}
            {job.kind === 'model_samples' && <SamplesView r={job.result as ModelSamplesResult} current={face?.current?.image ?? null} onChoose={choose} />}
          </section>
        )}
        {(job.status === 'pending' || job.status === 'running') && <p className="pane-wait">컨시어지가 제안을 준비하고 있어요. 도착하면 「받은 제안」으로 옮겨져요.</p>}
      </article>
    );
  };

  const list = tab === 'sent' ? sent : tab === 'inbox' ? inbox : [];
  const current = list.find(j => j.id === openId) ?? list[0];
  const tabs: [typeof tab, string, number][] = [['inbox', '받은 제안', inbox.length], ['sent', '진행 중', sent.length]];
  if (status.owner) tabs.push(['model', '매장 모델', 0]);

  return <>
    <SiteHeader active="ai" />
    <main className="ai-desk concierge">
      {/* 제목 줄을 낮게 두어 요청 하나가 한 화면에 다 보이게 한다 */}
      <div className="concierge-head">
        <div><span className="eyebrow">AT YOUR SERVICE</span><h1>Concierge</h1></div>
        <AiConnection status={status} compact onMessage={setMsg} />
      </div>
      {msg && <p className="ai-status" role="status">{msg}</p>}

      <div className="concierge-layout">
        <aside className="concierge-list" aria-label="요청함">
          {status.owner && <button type="button" className="button primary post-compose" onClick={() => compose.current?.showModal()}>
            {/* 행택 아이콘 */}
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 12 12 4h7v7l-8 8-7-7Zm11.5-5.5h.01" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" /></svg>
            새 요청
          </button>}
          <nav className="concierge-tabs" role="tablist" aria-label="요청함 보기">
            {tabs.map(([k, label, n]) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => { setTab(k); setOpenId(null); }}>
                {label}{n > 0 && <small>{n}</small>}
              </button>
            ))}
          </nav>
          {tab !== 'model' && (list.length
            ? <ol className="tag-list">{list.map(job => row(job, job === current))}</ol>
            : <p className="concierge-empty">{tab === 'sent' ? '진행 중인 요청이 없어요.' : '아직 받은 제안이 없어요.'}</p>)}
          {tab === 'model' && <p className="concierge-empty">얼굴 있는 AI 모델 착샷에 쓰는 얼굴을 고르고 만들어요.</p>}
        </aside>

        <section className="concierge-pane" aria-label="펼친 요청">
          {tab === 'model' ? <ModelDesk face={face} onChoose={choose} onDone={sentDone} />
            : current ? opened(current)
              : <div className="concierge-blank"><p>{tab === 'sent' ? '「새 요청」으로 코디나 살까 말까를 부탁해 보세요.' : '제안이 도착하면 여기에서 펼쳐 볼 수 있어요.'}</p></div>}
        </section>
      </div>

      {status.owner && (
        <dialog ref={compose} className="compose-dialog" aria-label="새 요청" onClick={e => { if (e.target === e.currentTarget) compose.current?.close(); }}>
          <div className="dialog-top">
            {/* 요청 종류: 코디 추천 / 살까 말까. 착샷은 룩북·코디 제안에서 요청한다 */}
            <nav className="compose-kinds" role="tablist" aria-label="요청 종류">
              {([['outfit', '코디 추천'], ['purchase', '살까 말까']] as const).map(([k, label]) => (
                <button key={k} type="button" role="tab" aria-selected={kind === k} onClick={() => setKind(k)}>{label}</button>
              ))}
            </nav>
            <button type="button" className="close" aria-label="닫기" onClick={() => compose.current?.close()}>×</button>
          </div>
          {kind === 'outfit' ? <OutfitRequest byId={byId} onDone={sentDone} /> : <PurchaseRequest onDone={sentDone} />}
          <p className="muted post-hint">새 옷 등록은 옷장의 「새 옷 넣기」에서, 착샷은 룩북이나 코디 제안에서 요청해요.</p>
        </dialog>
      )}
      {peek.dialog}
      {shot.dialog}
    </main>
    <Footer />
  </>;
}
