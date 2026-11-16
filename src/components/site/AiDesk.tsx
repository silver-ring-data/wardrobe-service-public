'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { saveLook } from '@/app/actions';
import { askConcierge, deleteAiJob, retryAiJob, saveShotToLookbook, type AiStatus, type JobView } from '@/app/ai-job-actions';
import type { CompareResult, LookImageResult, OutfitResult, PurchaseResult, QuestionResult } from '@/lib/ai-jobs';
import { candidateItem, type Candidate, type CandidateLook } from '@/lib/candidate';
import { imgUrl } from '@/lib/img-url';
import { BACKGROUNDS, FACE_STYLES, HAIRS, LOOK_MODELS } from '@/lib/look-options';
import type { Item } from '@/lib/wardrobe';
import { KEYS, readLS, writeLS } from '@/components/wardrobe/storage';
import { aiPresence } from './AiConnection';
import { LookBoard, useItemPeek } from './LookBoard';
import { useLookShot } from './LookShot';
import { KindIcon, prepareShot, REQUEST_KINDS, useConciergeRequest } from './ConciergeRequest';
import { Footer } from './SiteHeader';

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
// 접수된 요청이 넘어가는 세 방. 방 이름·문구는 임시이며 톤은 GPT가 다듬는다
type Room = { key: string; ko: string; staff: Animal; kinds: JobView['kind'][] };
const ROOMS: Room[] = [
  { key: 'salon', ko: '스타일링 살롱', staff: 'fox', kinds: ['outfit'] },
  { key: 'studio', ko: '포토 스튜디오', staff: 'raccoon', kinds: ['look_image', 'model_samples'] },
  { key: 'private', ko: '프라이빗 상담실', staff: 'owl', kinds: ['purchase', 'compare'] },
];
/** 흐름에서의 순서 (접수 → 준비 → 끝) */
const STAGE: Record<string, number> = { pending: 0, running: 1, failed: 2, done: 2 };
/** 요약 표시의 접수 줄에 놓는 네모 수. 넘치면 「+n」 */
const TRAY_MAX = 14;
/** 방마다 처음 보여 주는 완료 수 (가장 최근 하나 + 작은 쇼핑백 두 줄) */
const SHELF_MAX = 9;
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
      onAsked(r.ok ? '질문을 잘 받았어요. 답변은 이 제안 아래에서 확인할 수 있어요.' : r.error);
    } finally { setBusy(false); }
  };
  return (
    <form className="ask-form" onSubmit={submit}>
      <input value={text} maxLength={300} onChange={e => setText(e.target.value)} placeholder="이 제안에 대해 물어보기 (예: 신발을 바꾸면 어때요?)" aria-label="컨시어지에게 질문" />
      <button type="submit" className="button" disabled={busy || !text.trim()}>{busy ? '남기는 중…' : '묻기'}</button>
    </form>
  );
}

/**
 * 자리를 지키는 직원: 데스크의 컨시어지(펭귄), 살롱의 스타일리스트(여우), 스튜디오의 사진가(너구리), 상담실의 조언자(부엉이).
 * 한 가지 색 선화로 대략 그린 것이며 그림은 GPT가 다듬는다. dot = 채운 점, soft = 옅게 채운 면
 */
type StaffState = 'working' | 'idle' | 'away';
type Animal = 'penguin' | 'fox' | 'raccoon' | 'owl';
const ANIMALS: Record<Animal, React.ReactNode> = {
  penguin: <>
    <ellipse cx="24" cy="27" rx="13" ry="17" />
    <path className="soft" d="M24 15c-6 0-9 6-9 13s4 13 9 13 9-6 9-13-3-13-9-13z" />
    <path d="M11 24c-3 3-4 8-3 11M37 24c3 3 4 8 3 11" />
    <circle className="dot" cx="20" cy="18" r="1.3" /><circle className="dot" cx="28" cy="18" r="1.3" />
    <path className="dot" d="M22 21.5h4l-2 3z" />
    <path className="dot" d="M24 29l-4.5-2.5v5zM24 29l4.5-2.5v5z" />
  </>,
  fox: <>
    <path d="M8 6l4 15c0 10 6 18 12 21 6-3 12-11 12-21l4-15-11 8c-3-1-7-1-10 0z" />
    <path className="soft" d="M12 22c4 0 8 4 12 13 4-9 8-13 12-13 0 9-6 17-12 20-6-3-12-11-12-20z" />
    <circle className="dot" cx="18" cy="22" r="1.3" /><circle className="dot" cx="30" cy="22" r="1.3" />
    <circle className="dot" cx="24" cy="38" r="1.8" />
  </>,
  raccoon: <>
    <circle cx="12" cy="12" r="5" /><circle cx="36" cy="12" r="5" />
    <path className="base" d="M7 26c0-9 8-15 17-15s17 6 17 15-8 15-17 15S7 35 7 26z" />
    <path className="soft" d="M9 24c3-4 9-5 12-2l3 3 3-3c3-3 9-2 12 2-2 5-7 7-11 6l-4-3-4 3c-4 1-9-1-11-6z" />
    <circle className="dot" cx="17.5" cy="24.5" r="1.4" /><circle className="dot" cx="30.5" cy="24.5" r="1.4" />
    <path className="dot" d="M22 33h4l-2 2.5z" />
  </>,
  owl: <>
    <path d="M9 8l7 5c5-3 11-3 16 0l7-5c1 5 1 9-1 12 3 10-3 22-14 22S7 30 10 20c-2-3-2-7-1-12z" />
    <circle className="soft" cx="17.5" cy="21" r="6" /><circle className="soft" cx="30.5" cy="21" r="6" />
    <circle className="dot" cx="17.5" cy="21" r="1.7" /><circle className="dot" cx="30.5" cy="21" r="1.7" />
    <path className="dot" d="M22 26.5h4l-2 3.5z" />
    <path d="M16 35c2.5 2 5 2 8 0 3 2 5.5 2 8 0" />
  </>,
};
function Staff({ who, state, label }: { who: Animal; state: StaffState; label: string }) {
  return (
    <span className="svc-staff" data-state={state} data-who={who}>
      <svg viewBox="0 0 48 48" width="44" height="44" aria-hidden="true">{ANIMALS[who]}</svg>
      <small>{label}{state === 'working' && <i aria-hidden="true" />}</small>
    </span>
  );
}

/** 컨시어지: 위에 데스크(요청 → 접수), 아래에 세 방(준비 → 완료 선반). 한 화면 안에 들어가고, 요청을 누르면 방 위에 창으로 펼친다 */
export function AiDesk({ status, jobs, items }: { status: AiStatus | null; jobs: JobView[]; items: Item[] }) {
  const router = useRouter();
  const peek = useItemPeek();
  const [msg, setMsg] = useState('');
  // 룩북에 없는 코디로 착샷을 만들 때는 룩북에 먼저 저장해 착샷을 그 코디에 붙인다
  const shot = useLookShot(m => { setMsg(m); router.refresh(); }, prepareShot);
  // 흐름: 데스크에서 요청·접수(pending) → 종류별 방에서 준비(running) → 같은 방 선반에 완료(done). 다시 요청이 필요한 것(failed)도 선반에서 표시를 달아 함께 본다
  // 이어서 묻기의 질문은 따로 두지 않고 원래 요청에 붙인다. 얼굴 샘플 완료분은 설정의 매장 모델에서 본다
  const requests = jobs.filter(j => j.kind !== 'question');
  const questionsOf = (parentId: number) => jobs.filter(j => j.kind === 'question' && Number(j.input.parent_id) === parentId).sort((a, b) => a.id - b.id);
  const received = requests.filter(j => j.status === 'pending').sort((a, b) => a.id - b.id);
  const inRoom = (room: Room) => requests.filter(j => j.status !== 'pending' && room.kinds.includes(j.kind) && !(j.kind === 'model_samples' && j.status === 'done'));
  const [openId, setOpenId] = useState<number | null>(null);
  const [lookIdx, setLookIdx] = useState(0);
  const [now, setNow] = useState(0);
  // 열어 본 요청 id (이 브라우저에 기억). 아직 열어 보지 않은 완료 제안에 「새 제안」 띠를 단다
  const [seen, setSeen] = useState<number[] | null>(null);
  useEffect(() => {
    const saved = readLS<number[] | null>(KEYS.seen, null);
    const first = saved ?? jobs.filter(j => j.status === 'done' || j.status === 'failed').map(j => j.id);
    if (!saved) writeLS(KEYS.seen, first);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 마운트 후 저장값 복원
    setSeen(first);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- 처음 한 번만 읽는다
  }, []);
  // 방마다 지난 제안을 다 펼쳤는지
  const [unfolded, setUnfolded] = useState<string[]>([]);
  const byId = new Map(items.map(it => [it.id, it]));
  const request = useConciergeRequest(items, m => { setMsg(m); router.refresh(); });
  const busy = jobs.some(j => j.status === 'pending' || j.status === 'running') || (status?.inbox ?? 0) > 0;
  // 펼친 요청은 방 위에 창으로 연다
  const paneRef = useRef<HTMLDialogElement>(null);
  const current = requests.find(j => j.id === openId);
  useEffect(() => {
    const d = paneRef.current;
    if (!d) return;
    if (current && !d.open) d.showModal();
    if (!current && d.open) d.close();
  }, [current]);

  // 앞으로 나아간 요청은 예전 자리에서 새 자리로 옮겨 놓는다 (데스크 → 방, 행택 → 쇼핑백). 새로 생긴 요청은 위에서 내려놓는다
  const floorRef = useRef<HTMLDivElement>(null);
  const placed = useRef<Map<string, { status: string; x: number; y: number }> | null>(null);
  useLayoutEffect(() => {
    const root = floorRef.current;
    if (!root) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const before = placed.current;
    const after = new Map<string, { status: string; x: number; y: number }>();
    root.querySelectorAll<HTMLElement>('[data-job]').forEach(el => {
      const r = el.getBoundingClientRect();
      const at = { status: el.dataset.status ?? '', x: r.left, y: r.top };
      after.set(el.dataset.job!, at);
      const was = before?.get(el.dataset.job!);
      if (still || !before || (was && STAGE[was.status] >= STAGE[at.status])) return;
      if (was) el.animate([{ transform: `translate(${was.x - at.x}px, ${was.y - at.y}px)`, opacity: .5 }, { transform: 'none', opacity: 1 }], { duration: 900, easing: 'cubic-bezier(.3,.7,.2,1)' });
      else el.animate([{ transform: 'translateY(-16px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 500, easing: 'ease-out' });
    });
    placed.current = after;
  });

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
  const pickRow = (id: number) => {
    setOpenId(id); setLookIdx(0);
    if (seen && !seen.includes(id)) { const next = [...seen, id].slice(-500); setSeen(next); writeLS(KEYS.seen, next); }
  };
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

  // 요청 한 건의 사진 (완료된 착샷은 착샷, 아니면 맡긴 옷·사진)
  const photoOf = (job: JobView) => {
    const shot = job.kind === 'look_image' && job.status === 'done' ? (job.result as LookImageResult | null)?.image : null;
    return shot ? imgUrl(shot) : describe(job).thumb;
  };
  // 행택 = 아직 끝나지 않은 요청 (데스크에 접수된 것, 방에서 준비 중인 것)
  const tag = (job: JobView, queue?: number) => {
    const photo = photoOf(job);
    return (
      <li key={job.id}>
        <button type="button" className="svc-tag" data-job={job.id} data-status={job.status} data-kind={job.kind} onClick={() => pickRow(job.id)}
          aria-label={`${KIND_LABEL[job.kind]} ${tagNo(job.id)} ${describe(job).subject}, ${queue ? `대기 ${queue}번째` : STATUS_LABEL[job.status]}`}
          data-tip={`${KIND_LABEL[job.kind]} · ${describe(job).subject} · ${queue ? `대기 ${queue}번째` : STATUS_LABEL[job.status]}`}>
          <span className="svc-tag-kind" aria-hidden="true"><KindIcon kind={job.kind} /></span>
          <span className="svc-tag-photo" aria-hidden="true">
            <i className="svc-tag-hole" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {photo ? <img src={photo} alt="" loading="lazy" /> : <span className="ai-thumb-empty" />}
          </span>
          <span className="svc-tag-text">
            <small className="kind-label"><KindIcon kind={job.kind} />{KIND_LABEL[job.kind]} · {tagNo(job.id)}</small>
            <b>{describe(job).subject}</b>
            <small>{queue ? `대기 ${queue}번째 · ` : ''}{STATUS_LABEL[job.status]} · {ago(job.status === 'pending' ? job.created_at : job.updated_at, now)}</small>
          </span>
          <span className="folder-stamp" data-status={job.status}>{STATUS_STAMP[job.status]}</span>
        </button>
      </li>
    );
  };
  // 쇼핑백 = 완료된 제안. 이어서 물은 질문이 아직 답을 기다리면 꼬리표를 단다
  // 방마다 가장 최근 제안 하나는 크게 놓고 제안의 첫마디를 함께 보여 준다
  const summaryOf = (job: JobView) => {
    const r = job.result as (Partial<OutfitResult> & { headline?: string; comment?: string }) | null;
    return r?.headline || r?.comment || (r?.looks ?? []).map(l => l.title).join(' · ');
  };
  const bag = (job: JobView, featured = false) => {
    const photo = photoOf(job);
    const waiting = questionsOf(job.id).filter(q => q.status !== 'done').length;
    const failed = job.status === 'failed';
    const summary = !featured ? '' : failed ? job.error : summaryOf(job);
    const fresh = !!seen && !seen.includes(job.id);
    return (
      <li key={job.id} data-featured={featured || undefined} data-fresh={(fresh && !failed) || undefined} data-failed={failed || undefined}>
        <button type="button" className="svc-bag" data-job={job.id} data-status={job.status} onClick={() => pickRow(job.id)} title={describe(job).subject}>
          <span className="svc-bag-body">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {photo ? <img src={photo} alt="" loading="lazy" /> : <span className="ai-thumb-empty" />}
            <small>MAISON EUN</small>
            {waiting > 0 && <em className="svc-bag-note">질문 {waiting}</em>}
            {failed ? <em className="svc-bag-stamp">RETURNED</em> : fresh && <em className="svc-bag-new">새 제안</em>}
          </span>
          <span className="svc-bag-text">
            {featured && <small className="eyebrow">{failed ? 'RETURNED' : 'LATEST'} · {KIND_LABEL[job.kind]}</small>}
            <b>{describe(job).subject}</b>
            {summary && <span className="svc-bag-summary">{summary}</span>}
            <small>{failed && <strong>다시 요청 필요 · </strong>}{tagNo(job.id)} · {ago(job.updated_at, now)}</small>
          </span>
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
              ? '맡기신 요청에 맞춰 제안을 준비하고 있어요. 준비를 마치면 이 방의 선반에 놓아드려요.'
              : status.enabled ? '요청을 잘 받았어요. 앞의 요청을 마치면 준비를 시작할게요.' : '요청을 잘 받았어요. 설정에서 AI 연결을 켜면 준비를 시작할 수 있어요.'}</p>}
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

  // 누가 자리에 있는지: 컨시어지는 AI 연결과 PC 작업자 확인 시각, 실무자는 그 방에 준비 중인 요청이 있는지로 정한다
  const presence = aiPresence(status, now);
  const attending = status.enabled && presence.online;
  const deskLabel = attending ? '응대 중' : presence.text.replace('컨시어지 ', '') + (status.enabled ? '' : ' · AI 연결 꺼짐 (설정에서 켤 수 있어요)');
  // 펼친 창에서 이전·다음: 접수된 요청끼리, 또는 같은 방의 요청끼리 넘긴다
  const roomList = (job: JobView) => {
    const list = inRoom(ROOMS.find(r => r.kinds.includes(job.kind)) ?? ROOMS[0]);
    return [...list.filter(j => j.status === 'running'), ...list.filter(j => j.status !== 'running').sort((a, b) => b.updated_at.localeCompare(a.updated_at))];
  };
  const siblings = !current ? [] : current.status === 'pending' ? received : roomList(current);
  const at = current ? siblings.indexOf(current) : -1;

  const tiles = status.owner && (
    <div className="desk-asks" aria-label="새 요청">
      {REQUEST_KINDS.map(k => (
        <button key={k.key} type="button" className="button" onClick={() => request.open(k.key)}><KindIcon kind={k.icon} />{k.label}</button>
      ))}
    </div>
  );

  // 흐름은 위에서 아래로만 읽힌다: 01 데스크에서 요청 → 02 데스크에 접수 → 03 방에서 준비 → 04 같은 방 선반에 완료
  // 왼쪽 단계 줄이 세 방에 걸쳐 같은 높이로 이어져, 방이 옆으로 나란해도 순서가 보인다
  const floor = (
      <div className="service-floor" ref={floorRef}>
        <p className="svc-step" data-step="ask"><b>01</b>요청</p>
        <p className="svc-step" data-step="recv"><b>02</b>접수{received.length > 0 && <em>{received.length}</em>}</p>
        <section className="svc-desk" aria-label="컨시어지 데스크">
          <div className="svc-desk-ask">
            <span className="eyebrow">컨시어지에 부탁하기</span>
            {tiles || <p className="concierge-empty">구경 모드에서는 도착한 제안을 둘러볼 수 있어요.</p>}
          </div>
          {/* 접수는 데스크의 컨시어지가 받는다 */}
          <div className="svc-desk-tray">
            <div className="svc-post" title={presence.text}><Staff who="penguin" state={attending ? 'idle' : 'away'} label={deskLabel} /></div>
            {received.length
              ? <ol className="svc-tags is-row">{received.map((j, i) => tag(j, i + 1))}{received.length > TRAY_MAX && <li className="svc-more">+{received.length - TRAY_MAX}</li>}</ol>
              : <p className="concierge-empty">아직 맡기신 요청이 없어요.</p>}
          </div>
        </section>

        <p className="svc-step" data-step="prep"><b>03</b>준비</p>
        <p className="svc-step" data-step="done"><b>04</b>완료</p>
        {ROOMS.map((room, i) => {
          const list = inRoom(room);
          const prep = list.filter(j => j.status === 'running');
          const done = list.filter(j => j.status !== 'running').sort((a, b) => b.updated_at.localeCompare(a.updated_at));
          const working = prep.some(j => j.status === 'running');
          const open = unfolded.includes(room.key);
          return <section key={room.key} className="svc-room" data-room={room.key} style={{ gridColumn: i + 2 }} aria-label={room.ko}>
            <div className="svc-room-prep">
              <header className="svc-room-head"><h2>{room.ko}</h2></header>
              {/* 접수 줄과 같은 모양: 왼쪽에 이 방의 실무자, 오른쪽에 맡은 요청 */}
              <div className="svc-room-line">
                <div className="svc-post"><Staff who={room.staff} state={working ? 'working' : attending ? 'idle' : 'away'} label={working ? '준비 중' : attending ? '대기 중' : '자리 비움'} /></div>
                {prep.length ? <ol className="svc-tags">{prep.map(j => tag(j))}</ol> : <p className="concierge-empty">지금 준비 중인 제안은 없어요.</p>}
              </div>
            </div>
            <div className="svc-room-done">
              {done.length ? <>
                <ol className="svc-bags">{(open ? done : done.slice(0, SHELF_MAX)).map((j, n) => bag(j, n === 0))}</ol>
                {done.length > SHELF_MAX && <button type="button" className="svc-fold" aria-expanded={open}
                  onClick={() => setUnfolded(v => open ? v.filter(k => k !== room.key) : [...v, room.key])}>{open ? '지난 제안 접기' : `지난 제안 ${done.length - SHELF_MAX}건 더 보기`}</button>}
              </> : <div className="svc-shelf-empty"><span className="svc-bag-body" aria-hidden="true" /><p>아직 도착한 제안이 없어요.</p></div>}
            </div>
          </section>;
        })}
      </div>
  );

  return <>
    <main className="ai-desk concierge">
      <div className="concierge-head">
        <div><span className="eyebrow">AT YOUR SERVICE</span><h1>Concierge</h1></div>
      </div>
      {msg && <p className="ai-status" role="status">{msg}</p>}

      {floor}

      {/* 행택·쇼핑백을 누르면 방 위에 펼친다 */}
      <dialog ref={paneRef} className="svc-open" aria-label="펼친 요청" onClose={() => setOpenId(null)}
        onClick={e => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
        <button type="button" className="close" aria-label="닫기" onClick={() => paneRef.current?.close()}>×</button>
        <div className="concierge-pane">{current && opened(current)}</div>
        {siblings.length > 1 && <nav className="svc-open-nav" aria-label="다른 요청">
          <button type="button" disabled={at <= 0} onClick={() => pickRow(siblings[at - 1].id)}>‹ 이전</button>
          <span>{at + 1} / {siblings.length}</span>
          <button type="button" disabled={at >= siblings.length - 1} onClick={() => pickRow(siblings[at + 1].id)}>다음 ›</button>
        </nav>}
      </dialog>
      {status.owner && request.dialog}
      {peek.dialog}
      {shot.dialog}
    </main>
    {/* 한 화면 안에서 쓰는 페이지라 바닥글을 두지 않는다 */}
  </>;
}
