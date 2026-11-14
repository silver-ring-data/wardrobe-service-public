'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { deleteAiJob, retryAiJob, setAiConnection, type AiStatus, type JobView } from '@/app/ai-job-actions';
import type { PurchaseResult } from '@/lib/ai-jobs';
import type { Item } from '@/lib/wardrobe';
import { Footer, SiteHeader } from './SiteHeader';

const KIND_LABEL = { purchase: '살까 말까', outfit: '코디 추천', look_image: '코디 이미지' } as const;
const STATUS_LABEL = { pending: '대기', running: '처리 중', done: '완료', failed: '실패' } as const;
const VERDICT_LABEL = { skip: '보류 권장', think: '한 번 더 생각', buy: '구매 추천' } as const;
/** PC 작업자는 켜져 있으면 15초, 꺼져 있으면 5분마다 확인한다 */
const ONLINE_MS = { on: 2 * 60_000, off: 7 * 60_000 };

const ago = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  return m < 1 ? '방금' : m < 60 ? `${m}분 전` : m < 1440 ? `${Math.round(m / 60)}시간 전` : `${Math.round(m / 1440)}일 전`;
};

function Thumbs({ items, caption }: { items: Item[]; caption?: (it: Item) => string }) {
  return <ul className="ai-thumbs">{items.map(it => (
    <li key={it.id}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {it.src ? <img src={it.src} alt="" loading="lazy" /> : <span className="ai-thumb-empty" aria-hidden="true" />}
      <span>{it.name}</span>{caption && <small>{caption(it)}</small>}
    </li>
  ))}</ul>;
}

function PurchaseView({ r, byId }: { r: PurchaseResult; byId: Map<number, Item> }) {
  const dups = r.duplicates.map(d => ({ d, it: byId.get(d.id) })).filter((x): x is { d: PurchaseResult['duplicates'][number]; it: Item } => !!x.it);
  const pairs = r.pair_ids.map(id => byId.get(id)).filter((x): x is Item => !!x);
  return (
    <div className="ai-verdict" data-verdict={r.verdict}>
      <span className="ai-verdict-tag">{VERDICT_LABEL[r.verdict]}</span>
      <h3 className="ai-job-headline">{r.headline}</h3>
      <p className="look-reason">{r.reason}</p>
      <h4>겹치는 옷 {dups.length}벌</h4>
      {dups.length ? <Thumbs items={dups.map(x => x.it)} caption={it => {
        const d = dups.find(x => x.it === it)!.d;
        return `${d.level === 'same' ? '거의 같음' : '비슷함'} · ${d.why}`;
      }} /> : <p className="muted">비슷한 옷이 없어요.</p>}
      <h4>같이 입을 수 있는 옷 {pairs.length}벌</h4>
      {pairs.length > 0 && <Thumbs items={pairs} />}
    </div>
  );
}

/** AI 작업함: AI 연결 스위치, PC 상태, 넣어 둔 요청과 결과 */
export function AiDesk({ status, jobs, items }: { status: AiStatus | null; jobs: JobView[]; items: Item[] }) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(status?.enabled ?? false);
  const [msg, setMsg] = useState('');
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
    <main className="lookbook ai-desk"><div className="empty"><p>AI 작업함은 옷장 DB(Supabase)에 연결했을 때만 쓸 수 있어요.</p></div></main>
    <Footer />
  </>;

  const seen = status.worker_seen_at ? new Date(status.worker_seen_at).getTime() : 0;
  const online = !!seen && now > 0 && now - seen < (status.enabled ? ONLINE_MS.on : ONLINE_MS.off);
  const pcText = !seen ? 'PC가 아직 연결된 적 없어요. PC에서 npm run auto-register를 실행해 주세요.'
    : online ? `PC 연결됨 · ${ago(status.worker_seen_at!)} 확인` : `PC가 꺼져 있어요 · 마지막 확인 ${ago(status.worker_seen_at!)}`;

  const toggle = async () => {
    const next = !enabled;
    setEnabled(next);
    const r = await setAiConnection(next);
    if (!r.ok) { setEnabled(!next); return setMsg(r.error); }
    setMsg(next ? 'AI 연결을 켰어요. PC가 다음 확인 때부터 처리해요.' : 'AI 연결을 껐어요. 지금 하던 작업까지만 마치고 멈춰요.');
    router.refresh();
  };
  const act = async (fn: () => Promise<{ ok: boolean; error?: string }>, done: string) => {
    const r = await fn();
    setMsg(r.ok ? done : r.error || '처리하지 못했어요.');
    router.refresh();
  };

  return <>
    <SiteHeader active="ai" />
    <main className="lookbook ai-desk">
      <div className="page-head">
        <div><span className="eyebrow">AI ATELIER</span><h1>AI 작업함</h1><p>넣어 둔 요청을 PC의 ChatGPT(Codex)가 차례로 처리해요.</p></div>
      </div>

      <section className="ai-connection" aria-label="AI 연결">
        <div>
          <span className="eyebrow">AI CONNECTION</span>
          <p className="ai-connection-state" data-online={online}>{pcText}</p>
          <p className="muted">상품컷 대기 {status.inbox}벌 · 처리할 요청 {jobs.filter(j => j.status === 'pending').length}건</p>
        </div>
        {status.owner && (
          <button type="button" className="ai-switch" aria-pressed={enabled} onClick={toggle}>
            <span className="ai-switch-track" aria-hidden="true"><span /></span>
            AI 연결 {enabled ? '켜짐' : '꺼짐'}
          </button>
        )}
      </section>
      {msg && <p className="ai-status" role="status">{msg}</p>}

      {jobs.length ? (
        <ol className="ai-jobs">
          {jobs.map(job => {
            const input = job.input as { name?: string; memo?: string; source_url?: string };
            return (
              <li className="ai-job" key={job.id} data-status={job.status}>
                <div className="ai-job-head">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {job.src ? <img src={job.src} alt="" loading="lazy" /> : <span className="ai-thumb-empty" aria-hidden="true" />}
                  <div>
                    <span className="eyebrow">{KIND_LABEL[job.kind]} · {ago(job.created_at)}</span>
                    <p className="ai-job-title">{input.name || (job.result as PurchaseResult | null)?.name || '이름 없는 옷'}</p>
                    {input.memo && <p className="muted">메모: {input.memo}</p>}
                    {input.source_url && <a className="text-link" href={input.source_url} target="_blank" rel="noreferrer">상품 페이지</a>}
                  </div>
                  <span className="ai-job-status">{STATUS_LABEL[job.status]}</span>
                </div>
                {job.status === 'done' && job.kind === 'purchase' && job.result && <PurchaseView r={job.result as PurchaseResult} byId={byId} />}
                {job.status === 'failed' && <p className="ai-status" data-state="error">{job.error}</p>}
                {status.owner && (
                  <div className="button-row">
                    {(job.status === 'failed' || job.status === 'running') && <button className="text-link" onClick={() => act(() => retryAiJob(job.id), '다시 대기에 넣었어요.')}>다시 시도</button>}
                    {job.status !== 'running' && <button className="quiet" onClick={() => act(() => deleteAiJob(job.id), '요청을 지웠어요.')}>삭제</button>}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      ) : (
        <div className="empty">
          <p>아직 넣은 요청이 없어요. 옷장의 「새 옷 넣기」에서 사진이나 링크를 넣고 「살까 말까」를 눌러 보세요.</p>
          <Link className="button primary" href="/wardrobe">옷장으로</Link>
        </div>
      )}
    </main>
    <Footer />
  </>;
}
