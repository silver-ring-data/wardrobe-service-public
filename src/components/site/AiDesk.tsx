'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { saveLook } from '@/app/actions';
import { chooseModelFace, deleteAiJob, requestModelSamples, requestOutfit, retryAiJob, setAiConnection, type AiStatus, type JobView, type ModelFaceView } from '@/app/ai-job-actions';
import type { LookImageResult, ModelSamplesResult, OutfitResult, PurchaseResult } from '@/lib/ai-jobs';
import { imgUrl } from '@/lib/img-url';
import { FACE_STYLES, HAIRS, LOOK_MODELS } from '@/lib/look-options';
import type { Item } from '@/lib/wardrobe';
import { KEYS, readLS, writeLS } from '@/components/wardrobe/storage';
import { LookBoard, useItemPeek } from './LookBoard';
import { useLookShot, type ShotTarget } from './LookShot';
import { Footer, SiteHeader } from './SiteHeader';

// 우편실은 우체국처럼 보인다: 요청은 「보낸 편지」, 결과는 「답장」, 상태는 우편 소인으로 표시한다.
const KIND_LABEL = { purchase: '살까 말까', outfit: '코디 추천', look_image: '착샷', model_samples: '매장 모델 얼굴' } as const;
const faceLabel = (key: string) => FACE_STYLES.find(f => f.key === key)?.label ?? key;
const STATUS_LABEL = { pending: '발송 대기', running: '배달 중', done: '답장 도착', failed: '반송' } as const;
const VERDICT_LABEL = { skip: '보류 권장', think: '한 번 더 생각', buy: '구매 추천' } as const;
/** PC 작업자는 켜져 있으면 15초, 꺼져 있으면 5분마다 확인한다 */
const ONLINE_MS = { on: 2 * 60_000, off: 7 * 60_000 };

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
        <button type="button" className="button" disabled={busy} onClick={ask}>{busy ? '부치는 중…' : library.length ? '샘플 더 만들기' : '얼굴 샘플 만들기'}</button>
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

/** 편지 쓰기: 코디 추천 요청. 기준 옷은 Styling room에 담아 둔 옷(브라우저 저장)을 쓴다 */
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
      onDone('편지를 부쳤어요. 답장이 준비되면 아래 우편함에 차곡차곡 놓아둘게요.');
    } finally { setBusy(false); }
  };
  return (
    <form className="letter-compose" onSubmit={submit}>
      <span className="eyebrow">WRITE A LETTER</span>
      <label className="field">스타일리스트에게 · 어떤 하루를 준비하고 있나요?
        <textarea rows={3} maxLength={300} value={text} onChange={e => setText(e.target.value)} placeholder="예: 주말 전시회에 갈 거예요. 단정하지만 편안한 코디를 부탁해요." />
      </label>
      {baseItems.length > 0 && (
        <label className="letter-enclosed">
          <input type="checkbox" checked={useBase} onChange={e => setUseBase(e.target.checked)} />
          동봉: Styling room에 담은 {baseItems.length}벌을 꼭 넣기 <span className="muted">({baseItems.map(it => it.name).join(', ').slice(0, 60)})</span>
        </label>
      )}
      <button className="button primary" type="submit" disabled={busy || (!text.trim() && !(useBase && baseItems.length))}>{busy ? '부치는 중…' : '편지 부치기'}</button>
    </form>
  );
}

/** 우편실: AI 연결(우체부) 상태, 편지 쓰기, 우편함(보낸 편지와 답장) */
export function AiDesk({ status, jobs, items, face }: { status: AiStatus | null; jobs: JobView[]; items: Item[]; face: ModelFaceView }) {
  const router = useRouter();
  const peek = useItemPeek();
  const [msg, setMsg] = useState('');
  // 코디 추천 결과로 착샷을 만들 때는 룩북에 먼저 저장해 착샷을 그 코디에 붙인다
  const shot = useLookShot(m => { setMsg(m); router.refresh(); }, async t => {
    const r = await saveLook({ title: t.title, item_ids: t.item_ids, reason: '', mood: '' });
    return r.ok && 'id' in r && r.id ? r.id : null;
  });
  const [enabled, setEnabled] = useState(status?.enabled ?? false);
  // 보낸 우편: 발송 대기·배달 중·반송 / 받은 우편: 답장 도착
  // 얼굴 샘플 답장은 HOUSE MODEL의 얼굴 보관함에서 보므로 받은 우편에는 두지 않는다 (받은 우편은 코디 위주)
  const sent = jobs.filter(j => j.status !== 'done'), inbox = jobs.filter(j => j.status === 'done' && j.kind !== 'model_samples');
  // 폴더: 받은 우편 / 보낸 우편 / 매장 모델. 편지 쓰기는 폴더가 아니라 창으로 연다
  const [tab, setTab] = useState<'inbox' | 'sent' | 'model'>(inbox.length || !sent.length ? 'inbox' : 'sent');
  const compose = useRef<HTMLDialogElement>(null);
  const [now, setNow] = useState(0);
  const byId = new Map(items.map(it => [it.id, it]));
  const busy = jobs.some(j => j.status === 'pending' || j.status === 'running') || (status?.inbox ?? 0) > 0;

  useEffect(() => { document.body.dataset.page = 'ai'; }, []);
  // 처리할 것이 남아 있으면 20초마다 새로 읽는다
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 마운트 후 현재 시각으로 PC 상태를 계산한다
    setNow(Date.now());
    if (!busy) return;
    const t = setInterval(() => { router.refresh(); setNow(Date.now()); }, 20_000);
    return () => clearInterval(t);
  }, [busy, router]);

  if (!status) return <>
    <SiteHeader active="ai" />
    <main className="lookbook ai-desk"><div className="empty"><p>우편실은 옷장 DB(Supabase)에 연결했을 때만 쓸 수 있어요.</p></div></main>
    <Footer />
  </>;

  const seen = status.worker_seen_at ? new Date(status.worker_seen_at).getTime() : 0;
  const online = !!seen && now > 0 && now - seen < (status.enabled ? ONLINE_MS.on : ONLINE_MS.off);
  const pcText = !seen ? '아직 우체부(PC)가 온 적 없어요. PC에서 npm run auto-register를 실행해 주세요.'
    : online ? `우체부(PC) 근무 중 · ${ago(status.worker_seen_at!, now)} 들렀어요` : `우체부(PC)가 쉬고 있어요 · 마지막 방문 ${ago(status.worker_seen_at!, now)}`;

  const toggle = async () => {
    const next = !enabled;
    setEnabled(next);
    const r = await setAiConnection(next);
    if (!r.ok) { setEnabled(!next); return setMsg(r.error); }
    setMsg(next ? 'AI 연결을 켰어요. 우체부가 다음에 들를 때부터 배달해요.' : 'AI 연결을 껐어요. 지금 배달 중인 편지까지만 전하고 쉬어요.');
    router.refresh();
  };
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

  // 편지 한 통 (보낸 우편·받은 우편 공통)
  const letter = (job: JobView) => {
            const input = job.input as { name?: string; memo?: string; source_url?: string; request?: string; base_ids?: number[]; item_ids?: number[]; title?: string; model?: string; hair?: string };
            const baseItems = (input.base_ids ?? input.item_ids ?? []).map(id => byId.get(id)).filter((x): x is Item => !!x);
            // 입력 사진이 없는 요청은 기준 옷(착샷은 코디 옷) 사진을 붙인다
            const thumb = job.src || baseItems.find(it => it.src)?.src;
            const subject = job.kind === 'outfit' ? (input.request || '기준 옷으로 코디')
              : job.kind === 'look_image' ? `${input.title || '코디'} · ${LOOK_MODELS.find(m => m.key === input.model)?.label ?? ''} · ${HAIRS.find(h => h.key === input.hair)?.label ?? ''}`
              : job.kind === 'model_samples' ? `얼굴 샘플 ${FACE_STYLES.length}종 (${FACE_STYLES.map(f => f.label).join(' · ')})`
              : input.name || (job.result as PurchaseResult | null)?.name || '이름 없는 옷';
            return (
              <li className="envelope" key={job.id} data-status={job.status}>
                <div className="envelope-head">
                  <span className="stamp" aria-hidden="true">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {thumb ? <img src={thumb} alt="" loading="lazy" /> : <span className="ai-thumb-empty" />}
                  </span>
                  <div className="envelope-address">
                    <span className="eyebrow">{KIND_LABEL[job.kind]} · 받는 사람 AI 스타일리스트</span>
                    <p className="envelope-subject">{subject}</p>
                    {baseItems.length > 0 && <p className="muted">동봉: {baseItems.map(it => it.name).join(', ')}</p>}
                    {input.memo && <p className="muted">추신: {input.memo}</p>}
                    {input.source_url && <a className="text-link" href={input.source_url} target="_blank" rel="noreferrer">상품 페이지</a>}
                  </div>
                  <span className="postmark" title={kst(job.created_at).full}>
                    <small>{postmark(job.created_at)}</small>{STATUS_LABEL[job.status]}
                  </span>
                </div>
                {job.status === 'done' && job.result && (
                  <div className="letter">
                    <p className="letter-salutation">답장 · {ago(job.updated_at, now)}</p>
                    {job.kind === 'purchase' && <PurchaseView r={job.result as PurchaseResult} byId={byId} onOpen={peek.open} />}
                    {job.kind === 'outfit' && <OutfitView r={job.result as OutfitResult} byId={byId} owner={status.owner} onSave={saveToLookbook} onOpen={peek.open} onContinue={continueInWardrobe} onShot={shot.open} />}
                    {job.kind === 'look_image' && (
                      <figure className="look-shot-result">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={imgUrl((job.result as LookImageResult).image)} alt={(input.title || '코디') + ' 착샷'} loading="lazy" />
                        {(job.result as LookImageResult).look_id && <figcaption><Link className="text-link" href="/lookbook">룩북에서 보기</Link></figcaption>}
                      </figure>
                    )}
                    {job.kind === 'model_samples' && <SamplesView r={job.result as ModelSamplesResult} current={face?.current?.image ?? null} onChoose={choose} />}
                  </div>
                )}
                {job.status === 'failed' && <p className="ai-status" data-state="error">반송 사유: {job.error}</p>}
                {status.owner && (
                  <div className="button-row envelope-actions">
                    {(job.status === 'failed' || job.status === 'running') && <button className="text-link" onClick={() => act(() => retryAiJob(job.id), '다시 부쳤어요.')}>다시 부치기</button>}
                    {job.status !== 'running' && <button className="quiet" onClick={() => act(() => deleteAiJob(job.id), '편지를 정리했어요.')}>편지 삭제</button>}
                  </div>
                )}
              </li>
            );
  };

  return <>
    <SiteHeader active="ai" />
    <main className="lookbook ai-desk">
      <div className="page-head post-head">
        <div><span className="eyebrow">MAISON EUN · POST ROOM</span><h1>우편실</h1><p>입고 싶은 분위기와 하루의 계획을 적어 주세요. 내 옷장에서 찾은 코디를 답장에 담아드려요.</p></div>
        {/* 우체부(PC 작업자) 상태와 AI 연결 */}
        <section className="post-office" aria-label="AI 연결">
          <p className="ai-connection-state" data-online={online}>{pcText}</p>
          {status.owner && (
            <button type="button" className="ai-switch" aria-pressed={enabled} onClick={toggle}>
              <span className="ai-switch-track" aria-hidden="true"><span /></span>
              AI 연결 {enabled ? '켜짐' : '꺼짐'}
            </button>
          )}
        </section>
      </div>
      {msg && <p className="ai-status" role="status">{msg}</p>}

      <div className="post-layout">
        {/* 메일함처럼: 편지 쓰기는 따로 눈에 띄는 버튼, 아래는 보는 폴더 */}
        <aside className="post-side">
          {status.owner && <button type="button" className="button primary post-compose" onClick={() => compose.current?.showModal()}>
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4Zm10-14 4 4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /></svg>
            편지 쓰기
          </button>}
          <nav className="post-folders" aria-label="우편함">
            {([['inbox', '받은 우편', inbox.length], ['sent', '보낸 우편', sent.length]] as const).map(([k, label, n]) => (
              <button key={k} type="button" className="post-folder" aria-pressed={tab === k} onClick={() => setTab(k)}>
                <span>{label}</span>{n > 0 && <small>{n}</small>}
              </button>
            ))}
            {status.owner && <button type="button" className="post-folder is-sub" aria-pressed={tab === 'model'} onClick={() => setTab('model')}><span>매장 모델</span></button>}
          </nav>
        </aside>

        <section className="post-content" aria-label={tab === 'inbox' ? '받은 우편' : tab === 'sent' ? '보낸 우편' : '매장 모델'}>
          {tab === 'model' && <ModelDesk face={face} onChoose={choose} onDone={m => { setMsg(m); setTab('sent'); router.refresh(); }} />}
          {tab !== 'model' && ((tab === 'sent' ? sent : inbox).length
            ? <ol className="mailbox">{(tab === 'sent' ? sent : inbox).map(letter)}</ol>
            : <div className="empty"><p>{tab === 'sent' ? '보낸 우편이 없어요. 「편지 쓰기」로 코디 편지를 부쳐 보세요.' : '아직 받은 우편이 없어요.'}</p></div>)}
        </section>
      </div>

      {status.owner && (
        <dialog ref={compose} className="compose-dialog" aria-label="편지 쓰기" onClick={e => { if (e.target === e.currentTarget) compose.current?.close(); }}>
          <OutfitRequest byId={byId} onDone={m => { setMsg(m); setTab('sent'); compose.current?.close(); router.refresh(); }} />
          <p className="muted post-hint">새 옷을 살까 말까는 옷장의 「새 옷 넣기」에서 사진이나 링크로 부칠 수 있어요.</p>
          <div className="button-row"><button type="button" className="quiet" onClick={() => compose.current?.close()}>닫기</button></div>
        </dialog>
      )}
      {peek.dialog}
      {shot.dialog}
    </main>
    <Footer />
  </>;
}
