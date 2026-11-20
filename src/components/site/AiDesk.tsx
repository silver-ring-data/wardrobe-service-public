'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { saveLook } from '@/app/actions';
import { acceptAttemptJob, applyPressingJob, askConcierge, editPressingJob, renameShotJob, deleteAiJob, repressAiJob, retryAiJob, retryWithFixJob, saveShotToLookbook, type AiStatus, type JobView } from '@/app/ai-job-actions';
import type { CompareResult, LookImageResult, OutfitResult, PressingResult, PurchaseResult, QuestionResult, ReviewFailedResult } from '@/lib/ai-jobs';
import { candidateItem, type Candidate, type CandidateLook } from '@/lib/candidate';
import { imgUrl } from '@/lib/img-url';
import { BACKGROUNDS, FACE_STYLES, HAIRS, LOOK_MODELS } from '@/lib/look-options';
import { cat, type Item, type Seg } from '@/lib/wardrobe';
import { CategoryFields } from '@/components/wardrobe/CategoryFields';
import { AttrColumns, readAttrColumns } from '@/components/wardrobe/AttrFields';
import type { PressEdit } from '@/lib/ai-jobs';
import { attrLabels } from '@/lib/styling-fields';
import { AnalyzeDialog } from '@/components/wardrobe/AnalyzeDialog';
import { KEYS, readLS, writeLS } from '@/components/wardrobe/storage';
import { aiPresence } from './AiConnection';
import { askConfirm } from './ConfirmDialog';
import { announceJobs, SEEN_EVENT } from './ConciergeBell';
import { LookBoard, useItemPeek } from './LookBoard';
import { useLookShot } from './LookShot';
import { KindIcon, REQUEST_KINDS, useConciergeRequest, type RequestKind } from './ConciergeRequest';
import { Footer } from './SiteHeader';
import { NAV } from './PageFade';
import { flyToRoom } from './fly';

// 컨시어지: 요청은 옷에 다는 행택(번호·도장), 제안은 Maison Eun 쇼핑백으로 보인다. 상태는 행택에 찍힌 도장으로 표시한다.
const KIND_LABEL = { purchase: '살까 말까', outfit: '코디 추천', look_image: '착샷', model_samples: '매장 모델 얼굴', compare: '살까 말까', question: '질문', pressing: '옷 맡기기' } as const;
/** 제안이 도착하면 이어서 물을 수 있는 요청 */
const ASKABLE = ['outfit', 'look_image', 'purchase', 'compare'];
const STATUS_LABEL = { pending: '접수', running: '준비 중', done: '제안 도착', failed: '다시 요청 필요' } as const;
const STATUS_STAMP = { pending: 'RECEIVED', running: 'PREPARING', done: 'READY', failed: 'RETURNED' } as const;
// 프레싱 룸(옷 맡기기)은 제안이 아니라 맡긴 옷의 손질이라 상태 이름이 다르다
// 상품컷을 만들면 바로 진열하지 않고 「확인 대기」로 둔다. 주인이 보고 「진열에 걸기」를 누르면 진열 완료
const PRESS_LABEL = { pending: '맡김', running: '손질 중', done: '진열 완료', failed: '보류' } as const;
const PRESS_STAMP = { pending: 'RECEIVED', running: 'PRESSING', done: 'ON DISPLAY', failed: 'ON HOLD' } as const;
/** 프레싱 결과가 주인의 확인을 기다리는가 (applied가 없는 예전 결과는 진열 완료) */
const reviewing = (job: Pick<JobView, 'kind' | 'status' | 'result'>) => job.kind === 'pressing' && job.status === 'done' && (job.result as PressingResult | null)?.applied === false;
/** 검수에서 떨어졌지만 시도한 사진이 남아 있어 주인이 보고 고를 수 있는 요청 */
const attemptsOf = (job: Pick<JobView, 'status' | 'result'>) => job.status === 'failed' ? ((job.result as ReviewFailedResult | null)?.attempts ?? []) : [];
const statusLabel = (job: Pick<JobView, 'kind' | 'status' | 'result'>) => attemptsOf(job).length ? '확인 필요' : reviewing(job) ? '확인 대기' : (job.kind === 'pressing' ? PRESS_LABEL : STATUS_LABEL)[job.status];
const statusStamp = (job: Pick<JobView, 'kind' | 'status' | 'result'>) => attemptsOf(job).length || reviewing(job) ? 'TO REVIEW' : (job.kind === 'pressing' ? PRESS_STAMP : STATUS_STAMP)[job.status];
/** 진열된 층과 칸 이름. 예: 4F 스카프 · 레그웨어 */
const shelfOf = (seg: string) => { const c = cat(seg); return c ? `${c[2]}F ${c[1]}` : '진열장'; };

/** 확인 대기 결과 고치기: 정보 수정 창과 같은 칸. 저장하면 바꾼 칸이 「직접」이 된다 */
function PressEditForm({ r, toast, onSave, onCancel }: { r: PressingResult; toast: (m: string) => void; onSave: (e: PressEdit) => Promise<void>; onCancel: () => void }) {
  const [category, setCategory] = useState({ seg: r.seg as Seg, subtype: r.subtype ?? '' });
  const [busy, setBusy] = useState(false);
  const a = r.attrs ?? {};
  // 분류에 맞는 칸을 그리기 위한 임시 옷 (지금 값으로 칸을 채운다)
  const draft = { id: r.clothes_id, seg: category.seg, name: r.name, option: r.option ?? '', attrs: { ...a, subtype: category.subtype } } as unknown as Item;
  return (
    <form className="press-edit edit-3col" onSubmit={async e => {
      e.preventDefault();
      const d = new FormData(e.currentTarget);
      setBusy(true);
      await onSave({
        name: String(d.get('name') || ''), seg: String(d.get('seg') || ''), subtype: String(d.get('subtype') || ''), option: String(d.get('option') || ''),
        attrs: { ...a, ...readAttrColumns(d, draft), purchase_size: String(d.get('purchase_size') || '').trim() },
      });
      setBusy(false);
    }}>
      <div className="edit-col">
        <label className="field">이름<input name="name" defaultValue={r.name} required maxLength={100} /></label>
        <div className="detail-edit-categories"><CategoryFields initialSeg={r.seg as Seg} initialSubtype={r.subtype ?? ''} onChange={(seg, subtype) => setCategory({ seg, subtype })} /></div>
        <div className="edit-purchase">
          <label className="field">옵션<input name="option" defaultValue={r.option ?? ''} maxLength={100} /></label>
          <label className="field">구매 사이즈<input name="purchase_size" defaultValue={a.purchase_size ?? ''} maxLength={60} /></label>
        </div>
        <div className="edit-actions"><button type="submit" className="button primary" disabled={busy}>{busy ? '저장 중…' : '저장'}</button><button type="button" className="button" onClick={onCancel}>취소</button></div>
      </div>
      <AttrColumns it={draft} a={a} toast={toast} />
    </form>
  );
}

/**
 * 프레싱 룸이 정리한 이름·분류·속성. 주인이 등록할 때 넣은 값은 「직접」, 프레싱 룸이 채운 값은 「AI」로 나눠 보인다.
 * owner_keys가 없는 예전 결과는 나누지 않고 값만 보인다.
 */
function PressFacts({ r }: { r: PressingResult }) {
  const owned = r.owner_keys ? new Set(r.owner_keys) : null;
  const attrs = r.attrs ?? {};
  const rows: [string, string, string | null][] = [
    ['name', '이름', r.name],
    ['category', '분류', [shelfOf(r.seg), r.subtype].filter(Boolean).join(' / ')],
    ['option', '옵션', r.option ?? ''],
    ...attrLabels(r.seg, r.subtype).map(([key, label]): [string, string, string] => [key, label, attrs[key] ?? '']),
  ].filter(([, , v]) => v) as [string, string, string][];
  return <div className="press-facts">
    {owned && <p className="press-legend"><span data-by="ai">AI</span> 표시는 프레싱 룸이 사진을 보고 채운 값이에요. 다르면 「정보 고치기」로 고친 뒤 진열에 걸어 주세요.</p>}
    <dl>{rows.map(([key, label, value]) => {
      const by = owned ? (owned.has(key) ? 'owner' : 'ai') : undefined;
      return <div key={key} data-by={by}><dt>{label}</dt><dd>{value}</dd>{by && <span className="press-by" data-by={by}>{by === 'owner' ? '직접' : 'AI'}</span>}</div>;
    })}</dl>
  </div>;
}
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
/** 소인 날짜: 한국 시간 기준 「NOV 14 · 2026」 */
const stampDate = (iso: string) => {
  const d = new Date(new Date(iso).getTime() + 9 * 3_600_000);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()} · ${d.getUTCFullYear()}`;
};
const tagNo = (id: number) => 'No.' + String(id).padStart(3, '0');
/** 제안을 보낸 스타일리스트. 지금은 Maison Eun 컨시어지 한 명이고, 스타일리스트가 늘면 결과에 이름이 실린다 */
const stylistOf = (job: JobView) => String((job.result as { stylist?: unknown } | null)?.stylist || 'MAISON EUN');
// 네 방. 요청은 처음부터 방으로 갈라진다: 방마다 맡는 요청(ask)이 하나씩 있고, 그 방에서 대기 → 준비 → 완료 선반으로 내려간다.
// 왼쪽부터 쓰는 순서다: 100 프레싱 룸(옷 맡기기) → 101 코디 추천 → 102 착샷 → 103 살까 말까 (docs/adr/0011)
type Room = { key: string; no: number; ko: string; sub?: string; staff: Animal; ask: RequestKind | 'pressing'; kinds: JobView['kind'][] };
const ROOMS: Room[] = [
  { key: 'pressing', no: 100, ko: '프레싱 룸', sub: '옷 맡기기 · 다시 손질', staff: 'squirrel', ask: 'pressing', kinds: ['pressing'] },
  { key: 'atelier', no: 101, ko: '스타일링 아틀리에', staff: 'fox', ask: 'outfit', kinds: ['outfit'] },
  { key: 'studio', no: 102, ko: '포토 스튜디오', staff: 'raccoon', ask: 'look', kinds: ['look_image', 'model_samples'] },
  { key: 'private', no: 103, ko: '프라이빗 상담실', staff: 'owl', ask: 'purchase', kinds: ['purchase', 'compare'] },
];
/** 방마다 결과 진열의 실사 소품 (handoff/claude.md). 이름 앞에 /interiors/concierge-, 뒤에 -v1.webp */
const ROOM_ART: Record<string, { result: string }> = {
  pressing: { result: 'press-hanger' }, atelier: { result: 'atelier-bag' }, studio: { result: 'studio-print' }, private: { result: 'private-card' },
};
/** 실사 소품 중 파일이 있는 것. 받은 그림부터 바뀌고, 없는 구역은 지금 모양을 유지한다 */
function useRoomArt() {
  const [ready, setReady] = useState<string[]>([]);
  useEffect(() => {
    for (const name of Object.values(ROOM_ART).flatMap(a => Object.values(a))) {
      const img = new Image();
      img.onload = () => setReady(r => r.includes(name) ? r : [...r, name]);
      img.src = `/interiors/concierge-${name}-v1.webp`;
    }
  }, []);
  return (room: string, zone: 'result') => ready.includes(ROOM_ART[room]?.[zone]) || undefined;
}
/** 흐름에서의 순서 (접수 → 준비 → 끝) */
const STAGE: Record<string, number> = { pending: 0, running: 1, failed: 2, done: 2 };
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

/** 옷 목록: 한 줄에 한 벌(작은 사진 · 이름 · 덧붙이는 말). 펼친 창의 옷 목록은 모두 이 모양이다. 누르면 상세를 연다 */
function ItemList({ items, caption, onOpen, rows }: { items: Item[]; caption?: (it: Item) => string; onOpen: (it: Item) => void; rows?: boolean }) {
  // rows: 설명이 중요한 목록(겹치는 옷)은 바둑판 대신 사진 옆에 글을 크게 둔다
  return <ul className={rows ? 'look-items is-rows' : 'look-items'}>{items.map(it => (
    <li key={it.id}>
      <button type="button" aria-label={it.name + ' 상세 보기'} onClick={() => onOpen(it)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {it.src ? <img src={it.src} alt="" loading="lazy" /> : <span className="ai-thumb-empty" aria-hidden="true" />}
        <span>{it.name}{caption && <small>{caption(it)}</small>}</span>
      </button>
    </li>
  ))}</ul>;
}

/** 쪽지 남기기 칸. 쪽지(질문)는 원래 요청에 붙고, 답장이 오면 그 아래에 이어진다 */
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
      onAsked(r.ok ? '쪽지를 잘 받았어요. 답장은 제안 오른쪽 쪽지 칸에 도착해요.' : r.error);
    } finally { setBusy(false); }
  };
  return (
    <form className="ask-form" onSubmit={submit}>
      <input value={text} maxLength={300} onChange={e => setText(e.target.value)} placeholder="예: 신발을 바꾸면 어때요?" aria-label="컨시어지에게 남길 쪽지" />
      <button type="submit" className="button" disabled={busy || !text.trim()}>{busy ? '남기는 중…' : '쪽지 남기기'}</button>
    </form>
  );
}

/** 프레싱 룸 「다시 손질」: 고칠 점을 적어 다시 맡긴다. 처음에는 버튼만, 누르면 메모 칸이 열린다 */
/** initial: 처음 채울 고칠 점(검수 의견). 주인이 그대로 두거나 지우거나 고쳐서 맡긴다 */
/** 버튼을 누르면 한 줄 입력과 보내기 버튼으로 펼친다 (다시 손질·고쳐서 다시 만들기·이름 고치기) */
function RepressForm({ onSubmit, initial = '', label = '다시 손질', placeholder = '고칠 점 (예: 색은 차콜, 소재는 부클)', submit = '다시 맡기기', busyText = '맡기는 중…', max = 300 }: {
  onSubmit: (memo: string) => Promise<void>; initial?: string; label?: string; placeholder?: string; submit?: string; busyText?: string; max?: number;
}) {
  const [open, setOpen] = useState(false);
  const [memo, setMemo] = useState(initial);
  const [busy, setBusy] = useState(false);
  if (!open) return <button type="button" className="button" onClick={() => setOpen(true)}>{label}</button>;
  return (
    <form className="ask-form repress-form" onSubmit={async e => { e.preventDefault(); setBusy(true); await onSubmit(memo); setBusy(false); setOpen(false); setMemo(''); }}>
      <input value={memo} maxLength={max} autoFocus onChange={e => setMemo(e.target.value)} placeholder={placeholder} aria-label={label + ' ' + placeholder} />
      <button type="submit" className="button" disabled={busy}>{busy ? busyText : submit}</button>
    </form>
  );
}

/**
 * 작업실 장면: 방마다 직원과 작업대를 한 그림(320×240, 표시 160×120)으로 그린다 (`concierge-room-{방}-*`, handoff/claude.md).
 * 준비 중인 요청이 없으면 대기 자세(idle) 한 장, 있으면 작업 뒤 그림(work-back) → 요청 사진 → 앞 손·도구(work-front) 순으로 겹친다.
 * 사진 자리와 앞 그림 자리는 ai.css의 방별 변수(--photo-* · --front-*)가 정한다. 두 자세를 번갈아 재생하지 않는다
 */
type Animal = 'fox' | 'raccoon' | 'owl' | 'squirrel';
/** 앞 그림: 다리미판은 손과 다리미를 묶은 한 장, 아틀리에·상담실은 양손 두 장, 스튜디오는 없다 */
const SCENE_FRONT: Record<string, string[]> = { pressing: ['work-front'], atelier: ['front-paw-l', 'front-paw-r'], studio: [], private: ['front-paw-l', 'front-paw-r'] };
const sceneArt = (room: string, part: string) => `/interiors/concierge-room-${room}-${part}-v1.webp`;
function RoomScene({ room, photo, state, label, onOpen }: { room: string; photo?: string | null; state: 'working' | 'idle' | 'away'; label: string; onOpen?: () => void }) {
  const working = state === 'working';
  const body = <>
    {/* eslint-disable-next-line @next/next/no-img-element -- 레포의 작은 그림이라 next/image 최적화를 쓰지 않는다 */}
    <img className="svc-scene-art" src={sceneArt(room, working ? 'work-back' : 'idle')} alt="" width={160} height={120} />
    {working && <span className="svc-scene-photo">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {photo ? <img src={photo} alt="" /> : <span className="ai-thumb-empty" />}
    </span>}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {working && SCENE_FRONT[room].map(f => <img key={f} className="svc-scene-front" data-part={f} src={sceneArt(room, f)} alt="" />)}
  </>;
  return (
    <span className="svc-scene" data-state={state}>
      {onOpen ? <button type="button" className="svc-scene-stage" onClick={onOpen} aria-label={`${label}인 요청 펼치기`}>{body}</button> : <span className="svc-scene-stage" aria-hidden="true">{body}</span>}
      <small>{label}{working && <i aria-hidden="true" />}</small>
    </span>
  );
}

/** 컨시어지: 위에 데스크(요청 → 접수), 아래에 세 방(준비 → 완료 선반). 한 화면 안에 들어가고, 요청을 누르면 방 위에 창으로 펼친다 */
export function AiDesk({ status, jobs, items, dataMode = 'supabase', openRequest }: { status: AiStatus | null; jobs: JobView[]; items: Item[]; dataMode?: 'supabase' | 'local'; openRequest?: number }) {
  const router = useRouter();
  // 100 프레싱 룸의 「새 옷 맡기기」: 옷장과 같은 새 옷 넣기 창을 여기서 연다
  const pressRef = useRef<HTMLDialogElement>(null);
  const hasArt = useRoomArt();
  const peek = useItemPeek();
  const [msg, setMsg] = useState('');
  // 착샷은 완성돼도 룩북에 저절로 실리지 않는다. 완료 창에서 보고 「룩북에 저장」을 누른다
  const shot = useLookShot(m => { setMsg(m); router.refresh(); announceJobs(); });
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
  // 상단바 벨(이나 다른 탭)에서 확인하면 다시 읽는다
  useEffect(() => {
    const reread = () => setSeen(readLS<number[] | null>(KEYS.seen, null));
    window.addEventListener(SEEN_EVENT, reread);
    window.addEventListener('storage', reread);
    return () => { window.removeEventListener(SEEN_EVENT, reread); window.removeEventListener('storage', reread); };
  }, []);
  // ?open=<번호>로 들어오면 그 요청을 펼친다 (상단바 벨). 같은 번호로는 한 번만 연다. 확인 표시는 창을 닫을 때 한다
  const openedFromUrl = useRef<number | null>(null);
  useEffect(() => {
    if (!openRequest || openedFromUrl.current === openRequest || !requests.some(j => j.id === openRequest)) return;
    openedFromUrl.current = openRequest;
    setOpenId(openRequest); setLookIdx(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- 주소의 번호가 바뀔 때만
  }, [openRequest]);
  // 방마다 지난 제안을 다 펼쳤는지
  const [unfolded, setUnfolded] = useState<string[]>([]);
  // 확인 대기 결과를 고치는 중인 프레싱 요청 (창 본문이 수정 칸으로 바뀐다)
  const [pressEditing, setPressEditing] = useState<number | null>(null);
  const byId = new Map(items.map(it => [it.id, it]));
  // 맡기면 요청 창이 그 방의 대기 줄로 날아간다 (fly.ts)
  const request = useConciergeRequest(items, m => { setMsg(m); router.refresh(); announceJobs(); }, { fly: true });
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
    // 예전 주소의 compare(비교)는 살까 말까 창으로 연다
    const kind = want === 'compare' ? 'purchase' : want;
    if (kind !== 'outfit' && kind !== 'purchase' && kind !== 'look') return;
    request.open(kind);
    window.history.replaceState(null, '', '/ai');
  // eslint-disable-next-line react-hooks/exhaustive-deps -- 처음 들어올 때 한 번만 연다
  }, []);
  // 처리할 것이 남아 있으면 5초마다 새로 읽는다 (알림 벨과 같은 간격)
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 마운트 후 현재 시각으로 지난 시간을 계산한다
    setNow(Date.now());
    if (!busy) return;
    const t = setInterval(() => { router.refresh(); setNow(Date.now()); }, 5_000);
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
    announceJobs();
  };
  const saveToLookbook = async (look: OutfitResult['looks'][number]) => {
    const r = await saveLook({ title: look.title, item_ids: look.item_ids, reason: look.reason, mood: '' });
    setMsg(r.ok ? `「${look.title}」을 룩북에 저장했어요.` : ('error' in r && r.error) || '저장하지 못했어요.');
  };
  // 제안받은 코디를 Styling room에 담고 옷장으로 간다 (거기서 이어서 바꾸거나 룩북에 저장)
  const toStylingRoom = (ids: number[]) => { writeLS(KEYS.selection, ids); router.push('/wardrobe'); };
  // 답장(끝난 질문) 중 아직 보지 않은 것
  const unreadReplies = (parentId: number) => !seen ? [] : questionsOf(parentId).filter(q => (q.status === 'done' || q.status === 'failed') && !seen.includes(q.id));
  const markSeen = (id: number) => {
    if (!seen) return;
    const add = [id, ...unreadReplies(id).map(q => q.id)].filter(n => !seen.includes(n));
    if (!add.length) return;
    const next = [...seen, ...add].slice(-500);
    setSeen(next); writeLS(KEYS.seen, next);
    window.dispatchEvent(new Event(SEEN_EVENT));
  };
  // 확인 전: 아직 열어 보지 않은 완료 제안이거나, 답장이 도착해 있는 제안. 선반에서는 확인 전인 것을 앞에 놓는다
  const unconfirmed = (j: JobView) => reviewing(j) || (!!seen && ((j.status === 'done' && !seen.includes(j.id)) || unreadReplies(j.id).length > 0));
  const shelfOrder = (a: JobView, b: JobView) => Number(unconfirmed(b)) - Number(unconfirmed(a)) || b.updated_at.localeCompare(a.updated_at);
  const pickRow = (id: number) => {
    setOpenId(id); setLookIdx(0);
    markSeen(id);
  };

  const itemsOf = (ids: number[]) => ids.map(id => byId.get(id)).filter((x): x is Item => !!x);

  // 요청 한 건의 공통 정보
  const describe = (job: JobView) => {
    const input = job.input as { look_id?: string; clothes_id?: number; image?: string; name?: string; memo?: string; source_url?: string; request?: string; base_ids?: number[]; item_ids?: number[]; title?: string; model?: string; hair?: string; background?: string; background_note?: string; face?: { style?: string };
      candidates?: { name: string; source_url: string }[]; images?: string[]; mode?: string; current?: string; feedback?: { fix?: string; earlier?: string[] } };
    const baseItems = itemsOf(input.base_ids ?? input.item_ids ?? []);
    // 입력 사진이 없는 요청은 기준 옷(착샷은 코디 옷) 사진을 붙인다
    // 프레싱 룸은 맡긴 원본 사진(대기열 경로)을, 새 사진 없는 수선은 지금 상품컷을 붙인다
    const repair = job.kind === 'pressing' && input.mode === 'repair';
    const thumb = job.src || (job.kind === 'pressing' && input.image ? imgUrl(input.image) : repair && input.current ? imgUrl(input.current) : baseItems.find(it => it.src)?.src);
    const faceName = input.face?.style ? FACE_STYLES.find(f => f.key === input.face!.style)?.label : '';
    const subject = job.kind === 'outfit' ? (input.request || '기준 옷으로 코디')
      : job.kind === 'look_image' ? input.title || '코디'
      : job.kind === 'model_samples' ? `얼굴 샘플 ${FACE_STYLES.length}종`
      : repair ? input.title || `${input.name} 수선`
      : job.kind === 'pressing' ? (job.result as PressingResult | null)?.name || input.name || '맡긴 옷'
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
    const shot = job.status !== 'done' ? null
      : job.kind === 'look_image' ? (job.result as LookImageResult | null)?.image
      : job.kind === 'pressing' ? (job.result as PressingResult | null)?.image : null;
    return shot ? imgUrl(shot) : describe(job).thumb;
  };
  // 행택 = 아직 끝나지 않은 요청 (데스크에 접수된 것, 방에서 준비 중인 것)
  const tag = (job: JobView, queue?: number) => {
    const photo = photoOf(job);
    return (
      <li key={job.id}>
        <button type="button" className="svc-tag" data-job={job.id} data-status={job.status} data-kind={job.kind} onClick={() => pickRow(job.id)}
          aria-label={`${KIND_LABEL[job.kind]} ${tagNo(job.id)} ${describe(job).subject}, ${queue ? `대기 ${queue}번째` : statusLabel(job)}`}
          data-tip={`${KIND_LABEL[job.kind]} · ${describe(job).subject} · ${queue ? `대기 ${queue}번째` : statusLabel(job)}`}>
          <span className="svc-tag-kind" aria-hidden="true"><KindIcon kind={job.kind} /></span>
          <span className="svc-tag-photo" aria-hidden="true">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {photo ? <img src={photo} alt="" loading="lazy" /> : <span className="ai-thumb-empty" />}
          </span>
          <span className="svc-tag-text">
            <small className="kind-label"><KindIcon kind={job.kind} />{KIND_LABEL[job.kind]} · {tagNo(job.id)}</small>
            <b>{describe(job).subject}</b>
            <small>{queue ? `대기 ${queue}번째 · ` : ''}{statusLabel(job)} · {ago(job.status === 'pending' ? job.created_at : job.updated_at, now)}</small>
          </span>
          <span className="folder-stamp" data-status={job.status}>{statusStamp(job)}</span>
        </button>
      </li>
    );
  };
  // 쇼핑백 = 완료된 제안. 이어서 물은 질문이 아직 답을 기다리면 꼬리표를 단다
  // 방마다 가장 최근 제안 하나는 크게 놓고 제안의 첫마디를 함께 보여 준다
  const summaryOf = (job: JobView) => {
    const r = job.result as (Partial<OutfitResult> & { headline?: string; comment?: string; seg?: string }) | null;
    if (job.kind === 'pressing') return !r?.seg ? '' : reviewing(job) ? `확인 대기 · ${shelfOf(r.seg)}에 걸 예정` : `${shelfOf(r.seg)}에 진열`;
    return r?.headline || r?.comment || (r?.looks ?? []).map(l => l.title).join(' · ');
  };
  const bag = (job: JobView, featured = false) => {
    const photo = photoOf(job);
    const waiting = questionsOf(job.id).filter(q => q.status !== 'done').length;
    const failed = job.status === 'failed';
    // 상담실 카드에 찍는 판정 도장: 살까 말까는 그 판정, 비교는 고른 후보의 판정
    const judged = failed ? null : job.result as (Partial<PurchaseResult> & Partial<CompareResult>) | null;
    const verdict = job.kind === 'purchase' ? judged?.verdict : job.kind === 'compare' ? judged?.options?.[judged.pick ?? 0]?.verdict : undefined;
    const summary = !featured ? '' : failed ? job.error : summaryOf(job);
    const fresh = !!seen && !seen.includes(job.id);
    const replied = unreadReplies(job.id).length;
    return (
      <li key={job.id} data-featured={featured || undefined} data-fresh={(fresh && !failed) || undefined} data-replied={replied > 0 || undefined} data-failed={failed || undefined}>
        <button type="button" className="svc-bag" data-job={job.id} data-status={job.status} onClick={() => pickRow(job.id)} title={describe(job).subject}>
          <span className="svc-bag-body">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {photo ? <img src={photo} alt="" loading="lazy" /> : <span className="ai-thumb-empty" />}
            <small>MAISON EUN</small>
            {verdict && <em className="svc-card-verdict" data-verdict={verdict}>{VERDICT_LABEL[verdict]}</em>}
            {replied > 0 && !fresh ? <em className="svc-bag-note" data-reply>답장 도착</em> : waiting > 0 && <em className="svc-bag-note">쪽지 {waiting}</em>}
            {failed ? <em className="svc-bag-stamp">{statusStamp(job)}</em> : fresh && <em className="svc-bag-new">{job.kind === 'pressing' ? (reviewing(job) ? '확인 대기' : '새로 진열') : '새 제안'}</em>}
          </span>
          <span className="svc-bag-text">
            {featured && <small className="eyebrow">{failed ? statusStamp(job) : 'LATEST'} · {KIND_LABEL[job.kind]}</small>}
            <b>{describe(job).subject}</b>
            {summary && <span className="svc-bag-summary">{summary}</span>}
            <small>{failed && <strong>{statusLabel(job)} · </strong>}{tagNo(job.id)} · {ago(job.updated_at, now)}</small>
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

  // 쪽지: 받은 제안 오른쪽에 붙는 메모지 묶음. 내가 남긴 쪽지와 컨시어지의 답장이 번갈아 쌓이고, 맨 아래에서 새 쪽지를 남긴다
  const notes = (job: JobView) => {
    if (!status.owner || job.status !== 'done' || !ASKABLE.includes(job.kind)) return null;
    const asked = questionsOf(job.id);
    return (
      <aside className="pane-notes" aria-label="쪽지">
        <header>
          <span className="eyebrow">NOTES</span>
          <h3>쪽지</h3>
          <p>이 제안에 궁금한 점을 남기면 컨시어지가 답장을 드려요.</p>
        </header>
        {/* 쪽지와 답장은 넘치면 이 안에서만 스크롤하고, 남기기 칸은 늘 보이게 둔다 */}
        <div className="qa-list">
          {asked.length === 0 && <p className="qa-none">아직 주고받은 쪽지가 없어요.</p>}
          {asked.map(q => {
            const r = q.status === 'done' ? q.result as QuestionResult | null : null;
            return (
              <div key={q.id} className="qa">
                <p className="qa-q"><small>내 쪽지 · {ago(q.created_at, now)}</small>{String(q.input.question ?? '')}</p>
                {r ? <div className="qa-a">
                  <small>MAISON EUN 답장</small>
                  <p>{r.answer}</p>
                  {r.item_ids.length > 0 && <div className="qa-items">
                    <ItemList items={itemsOf(r.item_ids)} onOpen={peek.open} />
                    <button type="button" className="text-link" onClick={() => toStylingRoom(r.item_ids)}>Styling room에 담기</button>
                  </div>}
                </div> : q.status === 'failed'
                  ? <p className="qa-a" data-state="error">답장을 쓰지 못했어요: {q.error} <button type="button" className="text-link" onClick={() => act(() => retryAiJob(q.id), '쪽지를 다시 남겼어요.')}>다시 남기기</button></p>
                  : <p className="qa-a" data-state="wait">컨시어지가 답장을 쓰고 있어요.</p>}
              </div>
            );
          })}
        </div>
        <AskForm key={job.id} parentId={job.id} onAsked={m => { setMsg(m); router.refresh(); announceJobs(); }} />
      </aside>
    );
  };

  const opened = (job: JobView) => {
    const { input, baseItems, subject, detail, photos } = describe(job);
    const done = job.status === 'done' && job.result;
    const shotResult = done && job.kind === 'look_image' ? job.result as LookImageResult : null;
    const outfit = done && job.kind === 'outfit' ? (job.result as OutfitResult).looks : null;
    const look = outfit?.[Math.min(lookIdx, outfit.length - 1)];
    // 펼친 창은 세 칸이다: 왼쪽 = 결론(착샷·코디 배치·후보 옷), 가운데 = 근거와 재료(입힌 옷·옷 목록·판정), 오른쪽 = 쪽지
    // Styling room처럼 몸 위치대로 놓은 옷. 누르면 상세를 연다
    const board = (list: Item[]) => list.length ? <LookBoard items={list} onOpen={peek.open} full /> : null;

    // 위: 무엇을 맡겼는지(행택 내용)와 스타일리스트 한마디(제안의 결론), 상태 도장
    const verdictResult = done && (job.kind === 'purchase' || job.kind === 'compare') ? job.result as PurchaseResult | CompareResult : null;
    const comment = shotResult?.comment || look?.reason || verdictResult?.reason || '';
    const roomAt = ROOMS.findIndex(r => r.kinds.includes(job.kind));
    const head = (
      <header className="pane-head">
        <div>
          {/* 층의 명패와 같은 호실 번호 · 방 이름을 먼저 적어 어느 방의 제안인지 잇는다 */}
          <span className="eyebrow kind-label" data-kind={job.kind}>
            {roomAt >= 0 && <><b className="pane-room">{ROOMS[roomAt].no}</b>{ROOMS[roomAt].ko} · </>}
            <KindIcon kind={job.kind} />{KIND_LABEL[job.kind]} · {tagNo(job.id)}
          </span>
          <h2>{subject}</h2>
          {/* 한마디는 문장마다 줄을 바꾼다 */}
          {comment && <p className="pane-comment">{comment.split(/(?<=[.!?])\s+/).map((line, i) => <span key={i}>{line}</span>)}</p>}
        </div>
        {/* 우편 소인처럼 찍힌 상태 도장: 위에 매장 이름, 가운데 상태, 아래 날짜 (도착하면 도착일, 아니면 접수일) */}
        <span className="postmark" role="img" aria-label={`${statusLabel(job)} · ${kst(done ? job.updated_at : job.created_at).full}`} title={statusLabel(job)}>
          <small>MAISON EUN</small><b>{statusStamp(job)}</b><small>{stampDate(done ? job.updated_at : job.created_at)}</small>
        </span>
      </header>
    );

    let body: React.ReactNode = null;
    const tries = attemptsOf(job);
    if (tries.length) {
      // 검수에서 떨어진 사진들: n차 사진과 검수 의견. 괜찮으면 골라 쓰고, 아니면 고칠 점을 다듬어 다시 만든다
      body = <div className="pane-body is-waiting">
        <div className="compare-photos press-review try-list">
          {tries.map((t, i) => <figure key={t.image}>
            {/* eslint-disable-next-line @next/next/no-img-element -- 사진은 고정 주소(/img)라 next/image 최적화를 쓰지 않는다 */}
            <img src={imgUrl(t.image)} alt={`${i + 1}차 ${job.kind === 'look_image' ? '착샷' : '상품컷'}`} />
            <figcaption>{i + 1}차{status.owner && <button type="button" className="button" onClick={() => act(() => acceptAttemptJob(job.id, i), job.kind === 'look_image' ? '이 착샷을 쓰기로 했어요.' : '이 사진으로 정했어요. 정보를 확인하고 진열에 걸어 주세요.')}>이 사진 쓰기</button>}</figcaption>
            {t.problems.length > 0 && <ul className="try-problems">{t.problems.map((p, k) => <li key={k}>{p}</li>)}</ul>}
          </figure>)}
        </div>
        <div className="pane-note">
          <p className="pane-wait" data-state="error">검수에서 통과하지 못했어요. 사진을 보고 괜찮으면 「이 사진 쓰기」를, 아니면 고칠 점을 다듬어 다시 만들어 주세요.</p>
        </div>
      </div>;
    } else if (shotResult) {
      // 착샷이 결론이고, 입힌 옷은 그 옆에 설명처럼 둔다
      body = <div className="pane-body is-shot">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="pane-shot" src={imgUrl(shotResult.image)} alt={subject + ' 착샷'} />
        <div className="pane-worn">
          <h4>이 착샷에 입은 옷</h4>
          {board(baseItems)}
        </div>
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
            {/* 이 코디에 쓴 옷 목록 */}
            {list.length > 0 && <ItemList items={list} onOpen={peek.open} />}
          </div>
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
            {dups.length ? <ItemList rows items={dups.map(x => x.it)} onOpen={peek.open} caption={it => {
              const d = dups.find(x => x.it === it)!.d;
              return `${d.level === 'same' ? '거의 같음' : '비슷함'} · ${d.why}`;
            }} /> : <p className="muted">비슷한 옷이 없어요.</p>}
            {!pl && <>
              <h4>같이 입을 수 있는 옷 {pairs.length}벌</h4>
              {pairs.length > 0 && <ItemList items={pairs} onOpen={peek.open} />}
            </>}
          </div>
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
        </div>
      </div>;
    } else if (job.kind === 'pressing') {
      // 프레싱 룸: 맡긴 원본(손질 전) 또는 만든 상품컷과, 지금 어디까지 왔는지. 확인 대기면 전·후를 나란히 놓는다
      const pressed = done ? job.result as PressingResult : null;
      const review = reviewing(job);
      const repair = job.input.mode === 'repair';
      const before = repair && pressed?.before ? imgUrl(pressed.before) : describe(job).thumb;
      const photo = pressed ? imgUrl(pressed.image) : before;
      body = review && pressed && !repair && pressEditing === job.id ? <div className="pane-body press-edit-body">
        <PressEditForm key={job.updated_at} r={pressed} toast={setMsg} onCancel={() => setPressEditing(null)}
          onSave={async e => { await act(() => editPressingJob(job.id, e), '고친 정보를 저장했어요.'); setPressEditing(null); }} />
      </div> : <div className="pane-body is-waiting">
        {/* eslint-disable @next/next/no-img-element -- 사진은 고정 주소(/img)라 next/image 최적화를 쓰지 않는다 */}
        {review && before && pressed
          ? <div className="compare-photos press-review">
            <figure><img src={before} alt={subject + ' 맡긴 사진'} /><figcaption>{repair ? '지금 상품컷' : '맡긴 사진'}</figcaption></figure>
            <figure><img src={imgUrl(pressed.image)} alt={pressed.name + ' 상품컷'} /><figcaption>{repair ? '수선한 상품컷' : '만든 상품컷'}</figcaption></figure>
          </div>
          : photo ? <img className="pane-shot" src={photo} alt={subject} /> : null}
        {/* eslint-enable @next/next/no-img-element */}
        <div className="pane-note">
          {job.status === 'failed'
            ? <p className="pane-wait" data-state="error">보류한 이유: {job.error}</p>
            : <p className="pane-wait">{review && pressed && repair ? '상품컷을 고쳤어요. 보시고 마음에 들면 진열에 걸어 주세요. 지금 상품컷은 지우지 않아요.'
              : pressed && repair ? '수선한 상품컷을 진열에 걸었어요.'
              : repair && job.status === 'running' ? '맡기신 옷을 수선하고 있어요. 고친 상품컷을 만들면 여기서 보여 드려요.'
              : repair ? '수선을 맡기셨어요. 앞의 일을 마치면 수선을 시작할게요.'
              : review && pressed ? `상품컷을 만들었어요. 「${pressed.name}」 · ${shelfOf(pressed.seg)}에 걸 예정이에요. 보시고 마음에 들면 진열에 걸어 주세요.`
              : pressed ? `상품컷을 만들어 ${shelfOf(pressed.seg)}에 진열했어요.`
              : job.status === 'running' ? '맡기신 옷을 손질하고 있어요. 상품컷을 만들고 분류를 마치면 진열장에 걸어 드려요.'
              : status.enabled ? '맡기신 옷을 받았어요. 앞의 옷을 마치면 손질을 시작할게요.' : '맡기신 옷을 받았어요. 상단바에서 AI 연결을 켜면 손질을 시작할 수 있어요.'}</p>}
          {pressed && !repair && <PressFacts r={pressed} />}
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
            ? <p className="pane-wait" data-state="error">다시 요청이 필요한 이유: {job.error}</p>
            : <p className="pane-wait">{job.status === 'running'
              ? '맡기신 요청에 맞춰 제안을 준비하고 있어요. 준비를 마치면 이 방의 선반에 놓아드려요.'
              : status.enabled ? '요청을 잘 받았어요. 앞의 요청을 마치면 준비를 시작할게요.' : '요청을 잘 받았어요. 상단바에서 AI 연결을 켜면 준비를 시작할 수 있어요.'}</p>}
        </div>
      </div>;
    }

    // 아래: 누가 보냈는지(from)와 요청 조건, 할 일 버튼
    // 원래 요청(등록 메모)과 다시 손질하며 적은 고칠 점을 모두 보인다 (오래된 순)
    const fixes = [...(input.feedback?.earlier ?? []), input.feedback?.fix].filter(Boolean);
    const conditions = [detail, input.memo && `메모: ${input.memo}`, fixes.length && `고칠 점: ${fixes.join(' → ')}`].filter(Boolean).join(' · ');
    // 살까 말까·비교는 고른 코디의 내 옷만 담는다 (후보 옷은 아직 옷장에 없다)
    const candLook = verdictResult?.looks?.[Math.min(lookIdx, verdictResult.looks.length - 1)];
    const ids = shotResult ? baseItems.map(it => it.id) : look?.item_ids ?? candLook?.item_ids;
    const foot = (
      <footer className="pane-foot">
        <div className="pane-from">
          {/* 지금은 Maison Eun 컨시어지 한 명. 스타일리스트가 늘면 보낸 사람이 바뀐다 */}
          {done && <span className="eyebrow">FROM · {stylistOf(job)} · {ago(job.updated_at, now)}</span>}
          {(conditions || input.source_url) && <p className="pane-meta">
            요청 조건 · {conditions}{input.source_url && <> <a className="text-link" href={input.source_url} target="_blank" rel="noreferrer">상품 페이지</a></>}
          </p>}
        </div>
        {status.owner && (
          <div className="pane-actions">
            <div className="pane-actions-main">
              {ids && <button type="button" className="button" onClick={() => toStylingRoom(ids)}>{candLook ? '내 옷만 Styling room에 담기' : 'Styling room에 담기'}</button>}
              {shotResult && (shotResult.look_id
                ? <Link transitionTypes={NAV} className="button" href={`/lookbook?look=${shotResult.look_id}`}>룩북에서 보기</Link>
                : input.look_id
                  ? <button type="button" className="button primary" onClick={() => act(() => saveShotToLookbook(job.id), '룩북의 착샷을 바꿨어요.')}>룩북 착샷 바꾸기</button>
                  : <button type="button" className="button primary" onClick={() => act(() => saveShotToLookbook(job.id), '룩북에 저장했어요.')}>룩북에 저장</button>)}
              {shotResult && <RepressForm label="이름 고치기" initial={input.title ?? ''} placeholder="착샷 이름" submit="이름 저장" busyText="저장 중…" max={60}
                onSubmit={t => act(() => renameShotJob(job.id, t), shotResult.look_id || input.look_id ? '이름을 바꿨어요. 룩북의 이름도 바꿨어요.' : '이름을 바꿨어요.')} />}
              {look && <button type="button" className="button" onClick={() => saveToLookbook(look)}>룩북에 저장</button>}
              {look && <button type="button" className="button" onClick={() => shot.open({ title: look.title, item_ids: look.item_ids })}>착샷 만들기</button>}
              {job.kind === 'pressing' && done && !reviewing(job) && <Link transitionTypes={NAV} className="button" href="/wardrobe">진열장에서 보기</Link>}
              {reviewing(job) && <button type="button" className="button primary" onClick={() => act(() => applyPressingJob(job.id), '진열에 걸었어요.')}>진열에 걸기</button>}
              {reviewing(job) && job.input.mode !== 'repair' && pressEditing !== job.id && <button type="button" className="button" onClick={() => setPressEditing(job.id)}>정보 고치기</button>}
              {(reviewing(job) || (job.kind === 'pressing' && job.status === 'failed')) && <RepressForm initial={attemptsOf(job).at(-1)?.problems.join(' ') ?? ''} onSubmit={memo => act(() => repressAiJob(job.id, memo), '고칠 점을 적어 다시 맡겼어요.')} />}
              {job.kind === 'look_image' && attemptsOf(job).length > 0 && <RepressForm label="고쳐서 다시 만들기" initial={attemptsOf(job).at(-1)!.problems.join(' ')} onSubmit={fix => act(() => retryWithFixJob(job.id, fix), '고칠 점을 적어 다시 맡겼어요.')} />}
              {/* 검수 불통과로 사진이 남은 요청은 고칠 점 칸이 다시 맡기기를 겸한다 (비워 두면 그대로 다시) */}
              {(job.status === 'failed' || job.status === 'running') && !attemptsOf(job).length && (job.kind === 'pressing'
                ? <button type="button" className="button" onClick={() => act(() => retryAiJob(job.id), '다시 맡겼어요.')}>다시 맡기기</button>
                : <button type="button" className="button" onClick={() => act(() => retryAiJob(job.id), '다시 요청했어요.')}>다시 요청</button>)}
            </div>
            {job.status !== 'running' && (() => {
              // 지우기 전에 무엇이 지워지는지 묻는다 (사진·결과는 되돌릴 수 없다)
              const repair = job.input.mode === 'repair', record = job.kind === 'pressing' && done && !reviewing(job);
              const [label, title, body, msg] = job.kind !== 'pressing'
                ? ['요청 삭제', '이 요청을 지울까요?', '요청과 받은 제안·사진, 이어서 물은 질문이 함께 지워지고 되돌릴 수 없어요.', '요청을 지웠어요.']
                : record ? ['기록 지우기', '이 기록을 지울까요?', '진열한 옷은 그대로 두고 컨시어지의 이 기록만 지워요. 되돌릴 수 없어요.', '기록을 지웠어요.']
                : repair ? ['수선 취소', '수선을 취소할까요?', '만든 상품컷은 지워지고, 지금 진열된 상품컷은 그대로예요.', '수선을 취소했어요. 지금 상품컷은 그대로예요.']
                : ['맡김 취소', '맡김을 취소할까요?', '맡긴 사진과 만든 상품컷이 지워지고 옷은 목록에서 숨겨져요. 되돌릴 수 없어요.', '맡김을 취소했어요.'];
              return <button type="button" className="quiet" onClick={async () => {
                if (await askConfirm({ title, body, confirm: label })) act(() => deleteAiJob(job.id), msg);
              }}>{label}</button>;
            })()}
          </div>
        )}
      </footer>
    );
    return <article className="pane-letter" data-kind={job.kind} data-status={job.status} key={job.id}>
      <div className="pane-main">{head}{body}{foot}</div>
      {notes(job)}
    </article>;
  };

  // 누가 자리에 있는지: 컨시어지는 AI 연결과 PC 작업자 확인 시각, 실무자는 그 방에 준비 중인 요청이 있는지로 정한다
  const presence = aiPresence(status, now);
  const attending = status.enabled && presence.online;
  // 자리를 비웠을 때만 층 안내 줄에 알린다 (평소에는 방 명패의 표시등이 켜져 있다)
  const awayNote = attending ? '' : status.enabled ? presence.text : 'AI 연결이 꺼져 있어요. 상단바 전원 버튼에서 켤 수 있어요.';
  // 방에서 아직 끝나지 않은 요청: 준비 중인 것이 앞, 그 뒤에 대기 중인 것(전체 접수 순)
  const waitingIn = (room: Room) => received.filter(j => room.kinds.includes(j.kind));
  // 펼친 창에서 이전·다음: 같은 방의 요청끼리 넘긴다 (준비 중 → 대기 → 선반 순)
  const roomList = (job: JobView) => {
    const room = ROOMS.find(r => r.kinds.includes(job.kind)) ?? ROOMS[0];
    const list = inRoom(room);
    return [...list.filter(j => j.status === 'running'), ...waitingIn(room), ...list.filter(j => j.status !== 'running').sort(shelfOrder)];
  };
  const siblings = !current ? [] : roomList(current);
  const at = current ? siblings.indexOf(current) : -1;

  // 아직 확인하지 않은 것: 열어 보지 않은 완료 제안과 도착한 답장
  const unseenOf = (list: JobView[]) => list.filter(unconfirmed).length;
  // 매장 1층 복도에 방 네 개(100~103호)가 나란히 있다. 맨 위는 층 안내 줄, 방마다 위에서 아래로:
  // 접수 데스크(말풍선 요청 버튼 · 접수 직원) → 이름 띠(호실 번호 · 방 이름 · 표시등) → 작업 층(대기 · 커튼 · 작업실 장면) → 결과 진열
  const floor = (
      <div className="service-floor" ref={floorRef}>
        <header className="svc-floorline">
          <b>1F</b><span>Concierge</span>
          {/* 접수 데스크 명패 */}
          <span className="svc-desk-plate" aria-hidden="true">접수 데스크</span>
          {awayNote ? <p data-away title={awayNote}>{awayNote}</p> : !status.owner && <p>구경 모드에서는 도착한 제안을 둘러볼 수 있어요.</p>}
        </header>
        {ROOMS.map((room, i) => {
          const list = inRoom(room);
          const prep = list.filter(j => j.status === 'running');
          const waiting = waitingIn(room);
          const done = list.filter(j => j.status !== 'running').sort(shelfOrder);
          const working = prep.length > 0;
          const open = unfolded.includes(room.key);
          const ask = room.ask === 'pressing' ? { key: 'pressing' as const, label: '새 옷', icon: 'pressing' as const } : REQUEST_KINDS.find(k => k.key === room.ask)!;
          return <section key={room.key} className="svc-room" data-room={room.key} style={{ gridColumn: i + 1 }} aria-label={room.ko}>
            {/* 접수 데스크 칸: 말풍선 요청 버튼과 그 방의 접수 직원. 데스크 상판은 층 전체에 이어진다 */}
            <div className="svc-desk-cell">
              {status.owner
                ? <button type="button" className="svc-bubble" onClick={() => ask.key === 'pressing' ? pressRef.current?.showModal() : request.open(ask.key)}><KindIcon kind={ask.icon} />{ask.label} 맡기기</button>
                : <span className="svc-bubble" data-closed aria-hidden="true" />}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="svc-reception" src={`/interiors/concierge-reception-${room.staff}-idle-v1.webp`} alt="" width={96} height={80} />
            </div>
            {/* 이름 띠: 호실 번호 · 방 이름, 오른쪽 끝의 표시등은 응대 중일 때 켜진다 */}
            <header className="svc-room-plate">
              <small>{room.no}</small>
              <h2>{room.ko}</h2>
              <i className="svc-lamp" data-on={attending || undefined} role="img" aria-label={attending ? '응대 중' : '자리 비움'} />
            </header>
            {/* 작업 층: 왼쪽은 대기(차례를 기다리는 요청, 순번은 네 방을 합친 접수 순), 커튼 너머 오른쪽은 작업실 장면 */}
            <div className="svc-room-stage">
              <div className="svc-room-intake">
                <small className="svc-zone">대기 {waiting.length}</small>
                {waiting.length > 0 && <ol className="svc-tags" data-part="wait">{waiting.map(j => tag(j, received.indexOf(j) + 1))}</ol>}
              </div>
              <span className="svc-curtain" aria-hidden="true" />
              <RoomScene room={room.key} photo={prep[0] ? photoOf(prep[0]) : null} state={working ? 'working' : attending ? 'idle' : 'away'}
                label={working ? (room.key === 'pressing' ? '손질 중' : '준비 중') : attending ? '대기 중' : '자리 비움'} onOpen={prep[0] ? () => pickRow(prep[0].id) : undefined} />
            </div>
            {/* 결과 보관: 끝난 요청이 방마다 다른 모습(옷 레일 · 쇼핑백 선반 · 사진 줄 · 카드 상자)으로 쌓인다 */}
            <div className="svc-room-done" data-art={hasArt(room.key, 'result')}>
              <p className="svc-done-title"><b>결과 진열</b><small>{room.no} · {room.key.toUpperCase()}</small></p>
              {unseenOf(done) > 0 && <em className="svc-room-new">확인 전 {unseenOf(done)}</em>}
              <div className="svc-room-shelf">
              {done.length ? <>
                <ol className="svc-bags">{(open ? done : done.slice(0, SHELF_MAX)).map(j => bag(j))}</ol>
                {done.length > SHELF_MAX && <button type="button" className="svc-fold" aria-expanded={open}
                  onClick={() => setUnfolded(v => open ? v.filter(k => k !== room.key) : [...v, room.key])}>{open ? '지난 제안 접기' : `지난 제안 ${done.length - SHELF_MAX}건 더 보기`}</button>}
              </> : <div className="svc-shelf-empty"><span className="svc-shelf-art" aria-hidden="true" /><p>아직 도착한 제안이 없어요.</p></div>}
              </div>
            </div>
          </section>;
        })}
      </div>
  );

  return <>
    <main className="ai-desk concierge">
      {/* 제목 줄은 두지 않는다 (상단 메뉴와 데스크가 어디인지 알려 준다). 화면 낭독용 제목만 남긴다 */}
      <h1 className="sr-only">컨시어지</h1>
      {msg && <p className="ai-status" role="status">{msg}</p>}

      {floor}

      {/* 행택·쇼핑백을 누르면 방 위에 펼친다 */}
      <dialog ref={paneRef} className="svc-open" aria-label="펼친 요청" onClose={() => { if (openId != null) markSeen(openId); setOpenId(null); }}
        onClick={e => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
        <button type="button" className="close" aria-label="닫기" onClick={() => paneRef.current?.close()}>×</button>
        {/* 같은 방 요청끼리의 이전·다음 */}
        {siblings.length > 1 && <nav className="svc-open-nav" aria-label="다른 요청">
          <button type="button" aria-label="이전 요청" disabled={at <= 0} onClick={() => pickRow(siblings[at - 1].id)}>‹</button>
          <span>{at + 1} / {siblings.length}</span>
          <button type="button" aria-label="다음 요청" disabled={at >= siblings.length - 1} onClick={() => pickRow(siblings[at + 1].id)}>›</button>
        </nav>}
        <div className="concierge-pane">{current && opened(current)}</div>
      </dialog>
      {status.owner && request.dialog}
      {status.owner && <AnalyzeDialog ref={pressRef} dataMode={dataMode} toast={setMsg} onAdded={() => { router.refresh(); announceJobs(); }} onSent={from => flyToRoom(from, 'pressing')} />}
      {peek.dialog}
      {shot.dialog}
    </main>
    {/* 한 화면 안에서 쓰는 페이지라 바닥글을 두지 않는다 */}
  </>;
}
