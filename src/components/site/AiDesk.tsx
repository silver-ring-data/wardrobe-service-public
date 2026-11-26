'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { saveLook } from '@/app/actions';
import { acceptAttemptJob, applyPressingJob, askConcierge, holdCandidateJob, editPressingJob, renameShotJob, deleteAiJob, repressAiJob, retryAiJob, retryWithFixJob, saveShotToLookbook, type AiStatus, type JobView } from '@/app/ai-job-actions';
import type { CompareResult, JobLog, LookImageResult, OutfitResult, PressingResult, PurchaseResult, QuestionResult, ReviewFailedResult } from '@/lib/ai-jobs';
import { candidateItem, type Candidate, type CandidateLook } from '@/lib/candidate';
import { imgUrl } from '@/lib/img-url';
import { markedIds, plainMarks, splitMarks } from '@/lib/item-marks';
import { BACKGROUNDS, FACE_STYLES, HAIRS, LOOK_MODELS, SHOT_TIMES } from '@/lib/look-options';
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
const KIND_LABEL = { purchase: '구매 상담', outfit: '코디 추천', look_image: '착샷', model_samples: '매장 모델 얼굴', compare: '구매 상담', question: '질문', pressing: '옷 맡기기' } as const;
/** 제안이 도착하면 이어서 물을 수 있는 요청 */
const ASKABLE = ['outfit', 'look_image', 'purchase', 'compare'];

/**
 * 요청 기록(input.log, src/lib/ai-jobs.ts의 JobLog)을 쪽지 칸의 안내 메시지로 바꾼다.
 * 기록이 없는 예전 요청은 접수 시각 · 마지막으로 바뀐 시각과 지금 상태로 만든다
 */
type Notice = { at: string; ev: JobLog['ev']; note?: string };
function noticesOf(job: Pick<JobView, 'kind' | 'status' | 'input' | 'created_at' | 'updated_at' | 'error'>): Notice[] {
  const log = Array.isArray(job.input.log) ? job.input.log as JobLog[] : null;
  if (log?.length) return log;
  const out: Notice[] = [{ at: job.created_at, ev: 'received' }];
  if (job.status === 'running') out.push({ at: job.updated_at, ev: 'start' });
  if (job.status === 'done') out.push({ at: job.updated_at, ev: 'done' });
  if (job.status === 'failed') out.push({ at: job.updated_at, ev: 'failed', note: job.error });
  return out;
}
function noticeText(job: Pick<JobView, 'kind' | 'input'>, ev: JobLog['ev']): string {
  const k = job.kind, repair = job.input.mode === 'repair', hold = k === 'purchase' && job.input.mode === 'hold';
  switch (ev) {
    case 'received':
      return hold ? '고민 중인 옷을 받아 두었어요. 상품컷으로 정리해 Hold에 맡아 둘게요.'
        : k === 'pressing' ? (repair ? '수선 맡기신 옷을 잘 받아 두었어요. 앞의 일을 마치는 대로 바로 시작할게요.' : '맡기신 옷을 잘 받아 두었어요. 앞의 옷을 마치는 대로 손질을 시작할게요.')
        : '요청 잘 받았어요. 앞의 요청을 마치는 대로 바로 준비해 드릴게요.';
    case 'start':
      return hold ? '상품컷으로 정리하기 시작했어요.' : k === 'pressing' ? (repair ? '수선을 시작했어요.' : '손질을 시작했어요.')
        : k === 'look_image' ? '촬영을 시작했어요.' : k === 'outfit' ? '코디를 고르기 시작했어요.' : k === 'model_samples' ? '얼굴 샘플을 만들기 시작했어요.' : '상담을 준비하기 시작했어요.';
    case 'done':
      return hold ? '상품컷으로 정리했어요.' : k === 'pressing' ? '상품컷을 만들었어요. 보시고 마음에 드시면 진열에 걸어 주세요.'
        : k === 'look_image' ? '착샷이 나왔어요.' : k === 'outfit' ? '코디를 골라 두었어요.' : k === 'model_samples' ? '얼굴 샘플이 나왔어요.' : '상담을 마쳤어요.';
    case 'failed': return '준비를 마치지 못해 확인을 부탁드렸어요.';
    case 'retry': return '다시 맡아 두었어요.';
    case 'continue': return '고르신 사진을 바탕으로 다시 맡아 두었어요.';
    case 'accept': return '고르신 사진으로 마무리했어요.';
    case 'applied': return '진열장에 걸어 두었어요.';
    case 'held': return 'Hold에 맡아 두었어요. 옷장의 Hold에서 보실 수 있어요.';
  }
}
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
    {owned && <p className="press-legend"><span data-by="ai">AI</span> 표시는 프레싱 룸에서 사진을 보고 채워 둔 값이에요. 다른 부분이 있으면 「정보 고치기」로 바로잡은 뒤 진열해 주세요.</p>}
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
/**
 * 실패 사유를 응대 문구로 바꾼다. 시간 초과나 작업자 내부 오류(Codex 출력 등)는 원문 대신 안내를 보이고,
 * 주인이 고칠 수 있는 사유(메모를 적어 달라는 등)는 작업자가 쓴 문장을 그대로 보인다.
 */
const failNote = (error: string | null) =>
  !error ? '이번에는 준비를 마치지 못했어요. 다시 요청해 주시면 바로 준비해 드릴게요.'
  : /시간이 초과|시간 초과|timed? ?out/i.test(error) ? '준비가 예상보다 길어져 이번에는 마치지 못했어요. 다시 요청해 주시면 처음부터 정성껏 준비해 드릴게요.'
  : /Codex|작업이 멈춰|작업자가|경로를 돌려|처리하지 못했/.test(error) ? '준비하던 중 문제가 생겨 마치지 못했어요. 다시 요청해 주시면 바로 준비해 드릴게요.'
  : error;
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
/**
 * 리본에 거는 물건 (docs/adr/0014). 방마다 요청을 거는 방식이 다르고, 작업대를 떠나면 결과 포장으로 바뀐다.
 * 그림은 260×332, 맨 위 가운데가 리본에 닿는다. win은 사진 창의 [왼쪽, 위, 오른쪽, 아래] % (handoff/claude.md)
 */
const MOUNT_ART: Record<string, { wait: string; done: string }> = {
  pressing: { wait: 'press-hanger', done: 'press-hanger' }, atelier: { wait: 'atelier-order', done: 'atelier-bag' },
  studio: { wait: 'studio-polaroid', done: 'studio-print' }, private: { wait: 'private-card', done: 'private-card' },
};
const MOUNT_WIN: Record<string, [number, number, number, number]> = {
  'press-hanger': [8, 22, 92, 100], 'atelier-order': [26.2, 30.1, 56.2, 53.9], 'atelier-bag': [20, 34.9, 80, 90.1],
  'studio-polaroid': [16.2, 15.1, 83.8, 59.9], 'studio-print': [11.9, 12, 88.1, 78], 'private-card': [30, 22, 70, 55.1],
};
/**
 * 위에 달린 부분(갈고리 · 핀 머리 · 손잡이 · 집게 · 고리): [잘라 낼 폭 %, 잘라 낼 높이 %, 리본에 걸리는 점 %].
 * 걸리는 점은 그림 위에서 리본이 지나갈 높이다(갈고리 · 고리 · 손잡이의 굽은 안쪽 꼭대기, 집게의 물린 곳)
 */
const MOUNT_HOOK: Record<string, [number, number, number]> = {
  'press-hanger': [22, 13, 3.5], 'atelier-order': [10, 6, 2], 'atelier-bag': [48, 23, 4], 'studio-polaroid': [12, 15, 5], 'studio-print': [12, 12.5, 5], 'private-card': [26, 20, 4.5],
};
/** 요청이 놓이는 자리. 리본을 따라 이 순서로 내려간다 */
type Zone = 'wait' | 'work' | 'latest' | 'archive';
const ZONE_ORDER: Record<string, number> = { wait: 0, work: 1, latest: 2, archive: 3 };

// 리본: 방마다 하나. 맡기기 버튼 왼쪽 끝 아래에서 내려와 작업실(대기 · 작업 중)을 → 로 지나고, 오른쪽으로 내려가 최신 결과를 ← 로 지난다. 모서리는 둥글게 꺾는다.
// 최신 결과에 도착하는 데서 끝나고, 끝은 V자로 자른 꼬리다. 지난 결과는 리본 없이 아래 격자에 놓는다. 줄 높이는 ai.css의 --rail-y와 맞춘다.
// 돌아가는 길: 다시 맡긴 요청(결과 → 대기)은 리본 끝 옆에서 왼쪽 가장자리를 타고 올라가 작업실 줄로 돌아간다.
// 처음 맡긴 길과 구분되도록 리본이 아니라 박음질처럼 끊긴 가는 선으로 그리고, 요청이 지나갈 때만 점이 따라 올라간다 (docs/adr/0014).
// 두 길이 작업실을 한 바퀴 두른다.
const RAIL_Y = 30, STEP = 3;
type Path = { d: string; total: number; pts: { x: number; y: number }[] };
type Ribbon = Path & { back: Path | null; join: number };
const sample = (el: SVGPathElement, d: string): Path => {
  el.setAttribute('d', d);
  const total = el.getTotalLength(), pts: Path['pts'] = [];
  for (let l = 0; l <= total; l += STEP) { const p = el.getPointAtLength(l); pts.push({ x: p.x, y: p.y }); }
  return { d, total, pts };
};
function buildRibbon(room: HTMLElement): Ribbon | null {
  const run = room.querySelector<HTMLElement>('.svc-run');
  const svg = run?.querySelector<SVGSVGElement>('.svc-ribbon');
  const band = svg?.querySelector<SVGPathElement>('.band');
  const tail = svg?.querySelector<SVGPathElement>('.tail');
  const ret = svg?.querySelector<SVGPathElement>('.return');
  if (!run || !svg || !band || !tail) return null;
  const top = (sel: string) => run.querySelector<HTMLElement>(sel)?.offsetTop ?? 0;
  const W = run.clientWidth, H = run.clientHeight, L = 22, R = W - 18, r = 20, end = 30;
  const yK = top('.svc-work') + RAIL_Y, yM = top('.svc-done') + RAIL_Y;
  const d = `M${L},-14 V${yK - r} A${r} ${r} 0 0 0 ${L + r},${yK} H${R - r} A${r} ${r} 0 0 1 ${R},${yK + r}`
    + ` V${yM - r} A${r} ${r} 0 0 1 ${R - r},${yM} H${end}`;
  svg.setAttribute('width', String(W)); svg.setAttribute('height', String(H));
  tail.setAttribute('transform', `translate(${end} ${yM}) rotate(158)`);
  const main = sample(band, d);
  // 돌아가는 길: 결과 줄의 리본 위(꼬리 바로 앞)에서 갈라져 왼쪽 가장자리로 올라가, 작업실 줄의 모서리에서 리본과 만난다.
  // 양 끝이 모두 리본 위에 있어 끊겨 보이지 않는다
  const fork = end + 34;
  const back = ret ? sample(ret, `M${fork},${yM} Q${L},${yM} ${L},${yM - r} V${yK + r} A${r} ${r} 0 0 1 ${L + r},${yK}`) : null;
  return { ...main, back, join: nearestOn(main, L + r, yK) };
}
const nearestOn = (rib: Path, x: number, y: number) => {
  let best = 0, dist = Infinity;
  rib.pts.forEach((p, i) => { const d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < dist) { dist = d; best = i; } });
  return best;
};
// 움직이는 동안 고리 주위만 리본을 굵게 그린다. 같은 중심에 짧고 굵은 구간부터 길고 가는 구간까지 겹쳐 끝으로 갈수록 가늘어진다 ([길이, 굵기])
const TAPER = [[14, 6], [26, 4.8], [40, 3.6], [56, 2.6], [74, 1.9]];
function sleeve(svg: SVGSVGElement, rib: Ribbon, i0: number, i1: number, ms: number) {
  const a = i0 * STEP, b = i1 * STEP, gap = rib.total + 200;
  for (const [len, w] of TAPER) {
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('class', 'live'); p.setAttribute('d', rib.d);
    Object.assign(p.style, { strokeWidth: String(w), strokeDasharray: `${len} ${gap}`, strokeDashoffset: String(-(a - len / 2)), opacity: '0' });
    svg.insertBefore(p, svg.querySelector('.tail'));
    const run = p.animate([{ strokeDashoffset: -(a - len / 2), opacity: 0 }, { opacity: 1, offset: .12 }, { opacity: 1, offset: .85 }, { strokeDashoffset: -(b - len / 2), opacity: 0 }],
      { duration: ms, easing: 'ease-in-out', fill: 'forwards' });
    run.onfinish = run.oncancel = () => p.remove();
  }
}
/** 돌아가는 길에서는 리본이 굵어지는 대신 작은 점들이 줄지어 따라 올라간다 */
function stitchRun(svg: SVGSVGElement, back: Path, ms: number) {
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('class', 'live-return'); p.setAttribute('d', back.d);
  const len = 46, gap = back.total + 200;
  Object.assign(p.style, { strokeDasharray: `0 7 ${Array(6).fill('0 7').join(' ')} ${gap}`, strokeDashoffset: String(len) });
  svg.insertBefore(p, svg.querySelector('.band'));
  // 다시 맡긴 요청이 길의 끝에 닿을 때 점들도 끝에 닿는다
  const run = p.animate([{ strokeDashoffset: len, opacity: 0 }, { opacity: 1, offset: .1 }, { opacity: 1, offset: .8 }, { strokeDashoffset: -back.total, opacity: 0 }],
    { duration: ms, easing: 'ease-in-out', fill: 'forwards' });
  run.onfinish = run.oncancel = () => p.remove();
}
/** 다시 맡긴 요청을 결과 자리(from)에서 돌아가는 길을 따라 작업실 줄로 옮긴다. 걸린 시간(ms)을 돌려준다 */
function flowBack(el: HTMLElement, from: DOMRect, room: HTMLElement, rib: Ribbon): number {
  const run = room.querySelector<HTMLElement>('.svc-run'), svg = room.querySelector<SVGSVGElement>('.svc-ribbon');
  const to = el.getBoundingClientRect();
  if (!run || !svg || !to.width || !rib.back) return 0;
  const f = run.getBoundingClientRect();
  const hx = to.left + to.width / 2 - f.left, hy = to.top - f.top;
  const i1 = Math.max(rib.join, nearestOn(rib, hx, hy));
  const offX = hx - rib.pts[i1].x, offY = hy - rib.pts[i1].y, s0 = from.width / to.width;
  // 결과 자리 → 돌아가는 길 → 작업실 줄 (리본 위) 순으로 지나는 점들
  const route = [...rib.back.pts, ...rib.pts.slice(rib.join, i1 + 1)];
  const at = (x: number, y: number, sc: number) => `translate(${f.left + x + offX - to.width * sc / 2 - to.left}px, ${f.top + y + offY - to.top}px) scale(${sc})`;
  const n = Math.max(10, Math.min(56, Math.round(route.length / 3))), frames: Keyframe[] = [
    { transform: `translate(${from.left + from.width / 2 - (to.left + to.width / 2)}px, ${from.top - to.top}px) scale(${s0})` },
  ];
  for (let k = 0; k <= n; k++) {
    const t = k / n, p = route[Math.round((route.length - 1) * t)];
    frames.push({ transform: at(p.x, p.y, s0 + (1 - s0) * t) });
  }
  const ms = Math.min(3000, 700 + route.length * STEP * 1.4);
  el.animate(frames, { duration: ms, easing: 'ease-in-out' });
  stitchRun(svg, rib.back, ms * rib.back.pts.length / route.length);
  return ms;
}
/** 요청을 리본을 따라 옛 자리(from)에서 지금 자리로 옮긴다. 걸린 시간(ms)을 돌려준다. 리본 위로 갈 수 없으면 0 */
function flowAlong(el: HTMLElement, from: DOMRect | null, room: HTMLElement, rib: Ribbon): number {
  const run = room.querySelector<HTMLElement>('.svc-run'), svg = room.querySelector<SVGSVGElement>('.svc-ribbon');
  const to = el.getBoundingClientRect();
  if (!run || !svg || !to.width) return 0;
  const f = run.getBoundingClientRect(), s0 = from ? from.width / to.width : 1;
  const hx = to.left + to.width / 2 - f.left, hy = to.top - f.top;
  const i1 = nearestOn(rib, hx, hy), i0 = from ? nearestOn(rib, from.left + from.width / 2 - f.left, from.top - f.top) : 0;
  if (i1 <= i0) return 0;
  const offX = hx - rib.pts[i1].x, offY = hy - rib.pts[i1].y;
  const n = Math.max(8, Math.min(48, Math.round((i1 - i0) / 3))), frames: Keyframe[] = [];
  for (let k = 0; k <= n; k++) {
    const t = k / n, p = rib.pts[Math.round(i0 + (i1 - i0) * t)], sc = s0 + (1 - s0) * t;
    frames.push({ transform: `translate(${f.left + p.x + offX - to.width * sc / 2 - to.left}px, ${f.top + p.y + offY - to.top}px) scale(${sc})`, opacity: !from && k === 0 ? 0 : 1 });
  }
  const ms = Math.min(2600, 500 + (i1 - i0) * STEP * 1.5);
  el.animate(frames, { duration: ms, easing: 'ease-in-out' });
  sleeve(svg, rib, i0, i1, ms);
  return ms;
}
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

/**
 * 컨시어지 글 속 옷 표시(`{{옷 id}}`, item-marks.ts)를 옷 칩(작은 사진 + 이름)으로 그린다. 누르면 그 옷 상세를 연다.
 * 옷장에 없는 옷이면 표시를 지운다
 */
function Marked({ text, byId, onOpen }: { text: string; byId: Map<number, Item>; onOpen: (it: Item) => void }) {
  return <>{splitMarks(text).map((part, i) => {
    if (typeof part === 'string') return <Fragment key={i}>{part}</Fragment>;
    const it = byId.get(part);
    if (!it) return null;
    return (
      <button key={i} type="button" className="item-chip" onClick={() => onOpen(it)} title={it.name} aria-label={it.name + ' 상세 보기'}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {it.src ? <img src={it.src} alt="" loading="lazy" /> : <span className="ai-thumb-empty" aria-hidden="true" />}
        <span>{it.name}</span>
      </button>
    );
  })}</>;
}

type Fact = { k: string; v: string; href?: string };
/**
 * 요청하신 내용: 맡길 때 고른 옵션과 적은 글(AiDesk의 describe가 만든다).
 * 왼쪽 칸은 자리가 넉넉해 펼쳐 두고, 아주 길 때(8항목 · 300자 넘게)만 접는다. folded: 결과 아래 줄처럼 자리가 좁은 곳은 늘 접어 둔다
 */
function RequestFacts({ facts, folded = false }: { facts: Fact[]; folded?: boolean }) {
  if (!facts.length) return null;
  const short = facts.length <= 8 && facts.reduce((n, f) => n + f.v.length, 0) <= 300;
  return (
    <details className="req-facts" open={!folded && short}>
      <summary>요청하신 내용</summary>
      <dl>{facts.map((f, k) => <div key={k}><dt>{f.k}</dt><dd>{f.href ? <a className="text-link" href={f.href} target="_blank" rel="noreferrer">{f.v}</a> : f.v}</dd></div>)}</dl>
    </details>
  );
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
      onAsked(r.ok ? '쪽지 잘 받았어요. 담당 스타일리스트가 확인하고 오른쪽 쪽지 칸으로 답장 드릴게요.' : r.error);
    } finally { setBusy(false); }
  };
  return (
    <form className="ask-form" onSubmit={submit}>
      <input value={text} maxLength={300} onChange={e => setText(e.target.value)} placeholder="예: 신발을 바꾸면 어때요?" aria-label="컨시어지에게 남길 쪽지" />
      <button type="submit" className="button" disabled={busy || !text.trim()}>{busy ? '남기는 중…' : '쪽지 남기기'}</button>
    </form>
  );
}

/**
 * 검수에서 떨어진 사진의 고칠 점: 검수 의견을 하나씩 고르거나 빼고, 아래 칸에 직접 적는다.
 * 고른 의견과 직접 적은 글을 줄마다 하나로 합쳐 맡긴다 (이 사진으로 이어서 · 처음부터 다시)
 */
function FixForm({ problems, actions }: { problems: string[]; actions: { label: string; primary?: boolean; run: (fix: string) => Promise<void> }[] }) {
  const [picked, setPicked] = useState(() => problems.map(() => true));
  const [own, setOwn] = useState('');
  const [busy, setBusy] = useState(false);
  const fix = [...problems.filter((_, i) => picked[i]), ...own.split('\n').map(l => l.trim()).filter(Boolean)].join('\n');
  return (
    <form className="fix-form" onSubmit={e => e.preventDefault()}>
      {problems.length > 0 && <fieldset>
        <legend>매장 검수 의견 <small>고칠 점으로 전할 것만 골라 주세요</small></legend>
        {problems.map((p, i) => (
          <label key={i}>
            <input type="checkbox" checked={picked[i]} onChange={() => setPicked(v => v.map((x, k) => (k === i ? !x : x)))} />
            <span>{p}</span>
          </label>
        ))}
      </fieldset>}
      <label className="fix-own">
        <span>직접 적기 <small>(선택, 줄마다 하나씩)</small></span>
        <textarea value={own} rows={4} maxLength={400} placeholder={'예: 가방은 어깨에 메게 해 주세요\n배경을 조금 더 밝게'} onChange={e => setOwn(e.target.value)} />
      </label>
      <div className="fix-actions">
        {actions.map(a => (
          <button key={a.label} type="button" className={a.primary ? 'button primary' : 'button'} disabled={busy}
            onClick={async () => { setBusy(true); try { await a.run(fix); } finally { setBusy(false); } }}>{a.label}</button>
        ))}
      </div>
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
 * 준비 중인 요청이 없으면 쉬는 자세(idle), 있으면 일하는 자세(work-back). 요청은 작업대 위에 리본으로 매달린다
 */
type Animal = 'fox' | 'raccoon' | 'owl' | 'squirrel';
const sceneArt = (room: string, part: string) => `/interiors/concierge-room-${room}-${part}-v1.webp`;
/**
 * 작업실 장면. 일하는 중에는 work-back과 work-b(손 · 도구만 다른 두 번째 자세)를 0.7초마다 번갈아 보여 직원이 일하는 동작을 만든다.
 * work-b가 없는 방은 work-back에 멈춰 있다. 따로 컴포넌트로 두어 번갈아 그릴 때 컨시어지 전체가 다시 그려지지 않게 한다
 */
function SceneArt({ room, working }: { room: string; working: boolean }) {
  const [hasB, setHasB] = useState(false);
  const [alt, setAlt] = useState(false);
  useEffect(() => {
    if (!working) return;
    const img = new Image();
    img.onload = () => setHasB(true);
    img.src = sceneArt(room, 'work-b');
  }, [room, working]);
  useEffect(() => {
    if (!working || !hasB || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => setAlt(a => !a), 700);
    return () => clearInterval(t);
  }, [working, hasB]);
  // eslint-disable-next-line @next/next/no-img-element -- 레포의 작은 그림이라 next/image 최적화를 쓰지 않는다
  return <img className="svc-scene" src={sceneArt(room, !working ? 'idle' : alt && hasB ? 'work-b' : 'work-back')} alt="" width={160} height={120} />;
}

/** 컨시어지: 위에 데스크(요청 → 접수), 아래에 세 방(준비 → 완료 선반). 한 화면 안에 들어가고, 요청을 누르면 방 위에 창으로 펼친다 */
export function AiDesk({ status, jobs, items, dataMode = 'supabase', openRequest }: { status: AiStatus | null; jobs: JobView[]; items: Item[]; dataMode?: 'supabase' | 'local'; openRequest?: number }) {
  const router = useRouter();
  // 100 프레싱 룸의 「새 옷 맡기기」: 옷장과 같은 새 옷 넣기 창을 여기서 연다
  const pressRef = useRef<HTMLDialogElement>(null);
  const peek = useItemPeek();
  const [msg, setMsg] = useState('');
  // 착샷은 완성돼도 룩북에 저절로 실리지 않는다. 완료 창에서 보고 「룩북에 저장」을 누른다
  const shot = useLookShot(m => { setMsg(m); router.refresh(); announceJobs(); });
  // 흐름: 데스크에서 요청·접수(pending) → 종류별 방에서 준비(running) → 같은 방 선반에 완료(done). 다시 요청이 필요한 것(failed)도 선반에서 표시를 달아 함께 본다
  // 이어서 묻기의 질문은 따로 두지 않고 원래 요청에 붙인다. 얼굴 샘플 완료분은 설정의 매장 모델에서 본다
  const requests = jobs.filter(j => j.kind !== 'question');
  const questionsOf = (parentId: number) => jobs.filter(j => j.kind === 'question' && Number(j.input.parent_id) === parentId).sort((a, b) => a.id - b.id);
  // Hold 준비(purchase, input.mode = 'hold'): 상품컷이 없는 후보를 상품컷으로 만든 뒤 Hold에 담는 요청 (src/lib/holding.ts)
  const isHoldPrep = (j: Pick<JobView, 'kind' | 'input'>) => j.kind === 'purchase' && j.input.mode === 'hold';
  const heldOf = (jobId: number) => byId.has(candidateItem({ name: '', seg: 'top', subtype: '', image: '', bounds: null, attrs: {} }, jobId, '').id);
  /** 상담 결과의 후보(option번)가 Hold에 있는지: held(담김) · converting(상품컷 만드는 중) · none */
  const holdState = (job: JobView, option: number): 'held' | 'converting' | 'none' => {
    const pick = job.kind === 'compare' ? (job.result as CompareResult | null)?.pick ?? 0 : 0;
    if (option === pick && heldOf(job.id)) return 'held';
    const prep = jobs.find(j => isHoldPrep(j) && Number(j.input.from_job) === job.id && Number(j.input.from_option) === option && j.status !== 'failed');
    if (!prep) return 'none';
    return prep.status === 'done' ? (heldOf(prep.id) ? 'held' : 'none') : 'converting';
  };
  const holdButton = (job: JobView, option: number, small = false) => {
    const state = holdState(job, option), cls = small ? 'text-link' : 'button';
    if (state === 'held') return <Link transitionTypes={NAV} className={cls} href="/wardrobe#hold">Hold에서 보기</Link>;
    if (state === 'converting') return <span className={small ? 'hold-wait' : 'button'} aria-disabled="true">Hold 준비 중</span>;
    return <button type="button" className={cls} onClick={async () => {
      const r = await holdCandidateJob(job.id, option);
      setMsg(!r.ok ? r.error : r.converting ? '사진을 상품컷으로 정리한 뒤 Hold에 맡아 둘게요. 103 프라이빗 상담실에서 진행을 보실 수 있어요.'
        : 'Hold에 맡아 두었어요. 옷장의 Hold에서 착샷이나 코디 추천을 받아 보실 수 있어요.');
      router.refresh(); announceJobs();
    }}>Hold에 두기</button>;
  };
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

  // 리본을 그리고, 앞으로 나아간 요청을 옛 자리에서 리본을 따라 새 자리로 옮긴다.
  // 조명(접수·작업실 따로)은 요청이 도착할 때 켜고 끈다. 그래서 React가 아니라 여기서 data-lit-*를 붙인다
  const floorRef = useRef<HTMLDivElement>(null);
  const ribbons = useRef(new Map<string, Ribbon>());
  const placed = useRef<Map<string, { zone: string; rect: DOMRect }> | null>(null);
  useLayoutEffect(() => {
    const root = floorRef.current;
    if (!root) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const rooms = [...root.querySelectorAll<HTMLElement>('.svc-room')];
    for (const room of rooms) { const rib = buildRibbon(room); if (rib) ribbons.current.set(room.dataset.room!, rib); }
    const before = placed.current;
    const after = new Map<string, { zone: string; rect: DOMRect }>();
    const arrive = new Map<string, number>();
    root.querySelectorAll<HTMLElement>('[data-job]').forEach(el => {
      const zone = el.dataset.zone ?? '';
      // 움직이는 중에 다시 그려지면(5초마다 새로 읽는다) 움직이는 도중의 자리를 재게 된다. 그러면 남은 차이를 메우는 이동이 끼어들어
      // 리본 움직임이 끊긴다. 같은 자리에서 움직이는 중이면 처음에 잰 도착 자리를 그대로 두고 손대지 않는다
      const prev = before?.get(el.dataset.job!);
      if (prev && prev.zone === zone && el.getAnimations().some(a => a.playState === 'running')) { after.set(el.dataset.job!, prev); return; }
      const rect = el.getBoundingClientRect();
      after.set(el.dataset.job!, { zone, rect });
      if (still || !before) return;
      const room = el.closest<HTMLElement>('.svc-room'), rib = room && ribbons.current.get(room.dataset.room!);
      const was = before.get(el.dataset.job!);
      let ms = 0;
      if (room && rib && zone !== 'archive' && (!was ? zone === 'wait' : ZONE_ORDER[zone] > ZONE_ORDER[was.zone])) ms = flowAlong(el, was?.rect ?? null, room, rib);
      // 결과에서 다시 맡기면(결과 → 대기 · 작업 중) 돌아가는 길을 따라 작업실로 올라간다
      else if (room && rib && was && ZONE_ORDER[zone] < ZONE_ORDER[was.zone] && ZONE_ORDER[zone] <= ZONE_ORDER.work) ms = flowBack(el, was.rect, room, rib);
      else if (was && (Math.abs(was.rect.left - rect.left) > 1 || Math.abs(was.rect.top - rect.top) > 1)) {
        ms = 420;
        el.animate([{ transform: `translate(${was.rect.left - rect.left}px, ${was.rect.top - rect.top}px) scale(${was.rect.width / rect.width})` }, { transform: 'none' }], { duration: ms, easing: 'cubic-bezier(.45,.05,.3,1)', composite: 'replace' });
      } else if (!was) { ms = 400; el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms }); }
      if (room && zone === 'latest' && ms > 500) {
        const info = room.querySelector<HTMLElement>('.svc-latest-info');
        info?.setAttribute('data-arriving', '');
        setTimeout(() => info?.removeAttribute('data-arriving'), ms);
      }
      if (room) arrive.set(room.dataset.room!, Math.max(arrive.get(room.dataset.room!) ?? 0, ms));
    });
    placed.current = after;
    for (const room of rooms) {
      const lit = { wait: !!room.querySelector('[data-zone=wait]'), work: !!room.querySelector('[data-zone=work]') };
      const light = () => {
        room.toggleAttribute('data-lit-wait', lit.wait);
        room.toggleAttribute('data-lit-work', lit.work);
        room.toggleAttribute('data-idle', !lit.wait && !lit.work);
      };
      const ms = arrive.get(room.dataset.room!) ?? 0;
      if (ms) setTimeout(light, ms); else light();
    }
  });
  // 칸 크기가 바뀌면 리본을 다시 그린다
  useEffect(() => {
    const root = floorRef.current;
    if (!root) return;
    const ro = new ResizeObserver(() => root.querySelectorAll<HTMLElement>('.svc-room').forEach(room => {
      const rib = buildRibbon(room); if (rib) ribbons.current.set(room.dataset.room!, rib);
    }));
    ro.observe(root);
    return () => ro.disconnect();
  }, []);

  useEffect(() => { document.body.dataset.page = 'ai'; }, []);
  // 주소에 ?new=종류가 있으면 새 요청 창을 바로 연다
  useEffect(() => {
    const want = new URLSearchParams(window.location.search).get('new');
    // 예전 주소의 compare(비교)는 살까 말까 창으로 연다
    const kind = want === 'compare' ? 'purchase' : want;
    if (kind !== 'outfit' && kind !== 'purchase' && kind !== 'look') return;
    request.open(kind);
    window.history.replaceState(null, '', window.location.pathname);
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
    <main className="lookbook ai-desk"><div className="empty"><p>컨시어지는 옷장 DB(Supabase)에 연결했을 때만 이용하실 수 있어요.</p></div></main>
    <Footer />
  </>;

  const act = async (fn: () => Promise<{ ok: boolean; error?: string }>, done: string) => {
    const r = await fn();
    setMsg(r.ok ? done : r.error || '처리하지 못했어요. 잠시 후 다시 시도해 주세요.');
    router.refresh();
    announceJobs();
  };
  const saveToLookbook = async (look: OutfitResult['looks'][number]) => {
    // 룩북은 옷 칩을 그리지 않으므로 옷 표시를 이름으로 바꿔 저장한다
    const r = await saveLook({ title: look.title, item_ids: look.item_ids, reason: plainMarks(look.reason, id => byId.get(id)?.name), mood: '' });
    setMsg(r.ok ? `「${look.title}」을 룩북에 저장했어요.` : ('error' in r && r.error) || '저장하지 못했어요. 잠시 후 다시 시도해 주세요.');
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
    const input = job.input as { look_id?: string; clothes_id?: number; image?: string; name?: string; memo?: string; source_url?: string; request?: string; base_ids?: number[]; item_ids?: number[]; title?: string; model?: string; hair?: string; background?: string; background_note?: string; time?: string; face?: { style?: string };
      candidates?: { name: string; source_url: string; note?: string }[]; images?: string[]; mode?: string; current?: string; feedback?: { fix?: string; earlier?: string[] } };
    const baseItems = itemsOf(input.base_ids ?? input.item_ids ?? []);
    // 입력 사진이 없는 요청은 기준 옷(착샷은 코디 옷) 사진을 붙인다
    // 프레싱 룸은 맡긴 원본 사진(대기열 경로)을, 새 사진 없는 수선은 지금 상품컷을 붙인다
    const repair = job.kind === 'pressing' && input.mode === 'repair';
    const thumb = job.src || (job.kind === 'pressing' && input.image ? imgUrl(input.image) : repair && input.current ? imgUrl(input.current) : baseItems.find(it => it.src)?.src);
    const faceName = input.face?.style ? FACE_STYLES.find(f => f.key === input.face!.style)?.label : '';
    // 룩북 코디 상담(outfit, mode: 'review')은 원래 룩 이름으로 부른다
    const subject = job.kind === 'outfit' && input.mode === 'review' ? `「${input.title || '룩북 코디'}」 코디 상담`
      : job.kind === 'outfit' ? (input.request || '기준 옷으로 코디')
      : job.kind === 'look_image' ? input.title || '코디'
      : job.kind === 'model_samples' ? `얼굴 샘플 ${FACE_STYLES.length}종`
      : repair ? input.title || `${input.name} 수선`
      : job.kind === 'pressing' ? (job.result as PressingResult | null)?.name || input.name || '맡긴 옷'
      : job.kind === 'compare' ? (input.candidates ?? []).map((c, i) => c.name || (job.result as CompareResult | null)?.options[i]?.name || `후보 ${i + 1}`).join(' · ')
      : isHoldPrep(job) ? `「${input.name || '고민 중인 옷'}」 Hold 준비`
      : input.name || (job.result as PurchaseResult | null)?.name || '이름 없는 옷';
    // 비교 후보 사진 (후보 순서대로)
    const photos = job.kind === 'compare' ? (input.images ?? []).map(imgUrl) : [];
    // 요청하신 내용: 맡길 때 고른 옵션과 적은 글. 작업 중에는 왼쪽 칸에, 결과가 나오면 아래 줄에 둔다
    const facts: Fact[] = [];
    const add = (k: string, v: unknown, href?: string) => { if (v) facts.push({ k, v: String(v), ...(href ? { href } : {}) }); };
    if (job.kind === 'look_image') {
      add('코디', input.title); add('모델', LOOK_MODELS.find(m => m.key === input.model)?.label); add('얼굴', faceName);
      add('헤어', HAIRS.find(h => h.key === input.hair)?.label);
      add('배경', input.background === 'custom' ? input.background_note : BACKGROUNDS.find(b => b.key === input.background)?.label);
      add('시간대', input.time && SHOT_TIMES.find(t => t.key === input.time)?.label);
    } else if (job.kind === 'outfit' && input.mode === 'review') {
      add('룩북 코디', input.title); add('여쭤보신 점', input.request || '전체를 봐 주세요');
    } else if (job.kind === 'outfit') {
      add('요청', input.request); add('기준 옷', baseItems.map(it => it.name).join(', '));
    } else if (job.kind === 'compare') {
      (input.candidates ?? []).forEach((c, i) => add(`후보 ${i + 1}`, [c.name || `후보 ${i + 1}`, c.note].filter(Boolean).join(' · '), c.source_url || undefined));
    } else if (job.kind === 'purchase') {
      add('상품', input.name, input.source_url || undefined);
    } else if (repair) {
      add('수선 요청', input.memo);
    }
    if (!repair) add('메모', input.memo);
    // 기록이 생기기 전의 예전 요청은 다시 맡기며 적은 고칠 점도 여기에 둔다 (지금은 「다시 맡김」 기록에 붙는다)
    if (!Array.isArray(job.input.log)) add('고칠 점', [...(input.feedback?.earlier ?? []), input.feedback?.fix].filter(Boolean).join(' → '));
    return { input, baseItems, thumb, subject, photos, facts };
  };

  // 요청 한 건의 사진 (완료된 착샷은 착샷, 아니면 맡긴 옷·사진)
  const photoOf = (job: JobView) => {
    const shot = job.status !== 'done' ? null
      : job.kind === 'look_image' ? (job.result as LookImageResult | null)?.image
      : job.kind === 'pressing' ? (job.result as PressingResult | null)?.image : null;
    return shot ? imgUrl(shot) : describe(job).thumb;
  };
  // 리본에 건 요청 하나. 방마다 거는 그림(옷걸이 · 주문서 · 폴라로이드 · 상담 카드, 결과는 쇼핑백 · 인화 사진)에 건다.
  // 작은 자리(접수 · 작업실 · 지난 결과)는 그림 위에 달린 부분(갈고리 · 핀 · 집게 · 고리 · 손잡이)만 잘라 사진 네모 위에 붙이고 귀퉁이에 종류 아이콘을 단다.
  // 최신 결과는 그림 전체에 사진을 창에 끼워 크게 건다
  const mount = (job: JobView, room: Room, zone: Zone, queue?: number) => {
    const photo = photoOf(job);
    const finished = zone === 'latest' || zone === 'archive';
    // 사진 네모는 접수 · 작업실. 최신 결과와 지난 결과는 방의 결과 포장 그림에 사진을 끼운다.
    // 프레싱 룸은 포장이 없으므로 결과도 접수 · 작업과 같은 사진 네모로 끝까지 내려간다
    const square = zone === 'wait' || zone === 'work' || room.key === 'pressing';
    // 프라이빗 상담실 결과는 고리만 그림에서 잘라 쓰고(위 11.5%), 카드는 칸 폭 그대로 넓게 그려 사진을 크게 보인다 (그림의 사진 창이 폭의 40%라 작았다)
    const card = !square && room.key === 'private';
    const art = MOUNT_ART[room.key][finished ? 'done' : 'wait'];
    const [l, t, r, b] = MOUNT_WIN[art];
    const hook = MOUNT_HOOK[art];
    const failed = job.status === 'failed';
    // 상담 카드에 찍는 판정 도장: 살까 말까는 그 판정, 비교는 고른 후보의 판정
    const judged = failed ? null : job.result as (Partial<PurchaseResult> & Partial<CompareResult>) | null;
    const verdict = job.kind === 'purchase' ? judged?.verdict : job.kind === 'compare' ? judged?.options?.[judged.pick ?? 0]?.verdict : undefined;
    const fresh = finished && !failed && !!seen && !seen.includes(job.id);
    // 흐리게 두는 것은 「다시 요청」(사진 없이 실패)뿐이다. 「확인 필요」는 사진을 보고 골라야 하므로 어느 방이든 그대로 보인다
    const label = `${KIND_LABEL[job.kind]} ${tagNo(job.id)} ${describe(job).subject}, ${queue ? `대기 ${queue}번째` : statusLabel(job)}`;
    return (
      <li key={job.id} data-fresh={fresh || undefined} data-replied={unreadReplies(job.id).length > 0 || undefined} data-review={reviewing(job) || undefined} data-failed={(failed && !attemptsOf(job).length) || undefined}>
        <button type="button" className="svc-mount" data-job={job.id} data-status={job.status} data-zone={zone} data-shape={square ? 'square' : card ? 'card' : undefined} onClick={() => pickRow(job.id)} aria-label={label} title={label}
          style={{ '--wl': `${l}%`, '--wt': `${t}%`, '--ww': `${r - l}%`, '--wh': `${b - t}%`, '--cw': hook[0], '--ch': card ? 11.5 : hook[1], '--hp': hook[2] } as React.CSSProperties}>
          <span className="svc-mount-photo">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {photo ? <img src={photo} alt="" loading="lazy" /> : <span className="ai-thumb-empty" />}
          </span>
          {square || card
            // eslint-disable-next-line @next/next/no-img-element -- 레포의 작은 그림이라 next/image 최적화를 쓰지 않는다
            ? <><span className="svc-mount-hook" aria-hidden="true"><img src={`/interiors/concierge-mount-${art}-v1.webp`} alt="" width={260} height={332} /></span>
              {square && <span className="svc-mount-kind" aria-hidden="true"><KindIcon kind={job.kind} /></span>}</>
            // eslint-disable-next-line @next/next/no-img-element -- 레포의 작은 그림이라 next/image 최적화를 쓰지 않는다
            : <img className="svc-mount-art" src={`/interiors/concierge-mount-${art}-v1.webp`} alt="" width={260} height={332} />}
          {!square && room.key === 'private' && (verdict ? <em className="svc-card-verdict" data-verdict={verdict}>{VERDICT_LABEL[verdict]}</em> : !finished && <span className="svc-mount-q" aria-hidden="true">?</span>)}
          {/* 결과에 붙는 띠: 확인할 것(새 제안 · 확인 대기 · 답장 도착)은 초록, 다시 요청이 필요한 것은 빨강 (배포 화면의 띠와 같다) */}
          {finished && (() => {
            const text = failed ? (attemptsOf(job).length ? '확인 필요' : '다시 요청') : reviewing(job) ? '확인 대기' : unreadReplies(job.id).length > 0 ? '답장 도착' : fresh && job.kind !== 'pressing' ? '새 제안' : '';
            return text && <em className="svc-mount-badge" data-alert={failed || undefined}>{text}</em>;
          })()}
          <span className="svc-mount-tag" aria-hidden="true">{tagNo(job.id)}</span>
        </button>
        {/* 지난 결과: 그림 아래에 제목과 번호 · 시각, 답을 기다리는 쪽지가 있으면 「쪽지 n」. 확인 상태는 그림의 띠가 맡는다 */}
        {zone === 'archive' && <span className="svc-past-text">
          <b>{describe(job).subject}</b>
          <small>{questionsOf(job.id).some(q => q.status !== 'done') && <strong data-quiet>쪽지 {questionsOf(job.id).filter(q => q.status !== 'done').length} </strong>}{tagNo(job.id)} · {ago(job.updated_at, now)}</small>
        </span>}
      </li>
    );
  };
  // 제안의 첫마디 (최신 결과 정보 칸)
  const summaryOf = (job: JobView) => {
    const r = job.result as (Partial<OutfitResult> & { headline?: string; comment?: string; seg?: string }) | null;
    if (job.kind === 'pressing') return !r?.seg ? '' : reviewing(job) ? `${shelfOf(r.seg)}에 걸 예정` : `${shelfOf(r.seg)}에 진열`;
    return r?.headline || r?.comment || (r?.looks ?? []).map(l => l.title).join(' · ');
  };
  // 최신 결과의 정보 칸 (배포 화면의 Production 카드 자리): 무엇이 언제 끝났는지, 확인했는지, 무엇을 누르면 되는지
  const latestInfo = (job: JobView) => {
    const failed = job.status === 'failed';
    const waiting = questionsOf(job.id).filter(q => q.status !== 'done').length;
    const summary = failed ? job.error : summaryOf(job);
    return (
      <div className="svc-latest-info">
        {/* 상태(확인 필요 · 다시 요청)는 그림의 띠가 맡으므로 모든 방이 같은 LATEST를 쓴다 */}
        <small className="eyebrow">LATEST · {KIND_LABEL[job.kind]}</small>
        <b>{describe(job).subject}</b>
        {summary && <span className="svc-latest-summary">{summary}</span>}
        <small>{tagNo(job.id)} · {ago(job.updated_at, now)}</small>
        {/* 결과는 왼쪽 그림을 눌러 연다. 따로 여는 버튼은 두지 않는다 */}
        {waiting > 0 && <span className="svc-latest-act"><em className="svc-chip" data-quiet>쪽지 {waiting}</em></span>}
      </div>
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

  // 쪽지: 펼친 창 오른쪽 칸. 이 요청의 안내 메시지(접수 · 시작 · 도착 · 다시 맡김 …)와 내가 남긴 쪽지 · 답장을 시간순으로 쌓아
  // 이 요청의 기록을 한곳에서 본다. 쪽지 남기기는 끝난 제안에만 둔다
  const notes = (job: JobView) => {
    if (job.kind === 'question') return null;
    const asked = questionsOf(job.id);
    const canAsk = status.owner && job.status === 'done' && ASKABLE.includes(job.kind) && !isHoldPrep(job);
    type Entry = { at: string; notice?: Notice; q?: JobView };
    const timeline: Entry[] = [
      ...noticesOf(job).map(n => ({ at: n.at, notice: n })),
      ...asked.map(q => ({ at: q.created_at, q })),
    ].sort((a, b) => a.at.localeCompare(b.at));
    return (
      <aside className="pane-notes" aria-label="쪽지와 진행 기록">
        <header>
          <span className="eyebrow">NOTES</span>
          <h3>쪽지</h3>
          <p>{canAsk ? '이 제안에 궁금하신 점을 남겨 주시면 담당 스타일리스트가 답장 드려요.' : '맡기신 뒤로 어떻게 진행됐는지 이곳에 적어 드려요.'}</p>
        </header>
        {/* 쪽지와 답장은 넘치면 이 안에서만 스크롤하고, 남기기 칸은 늘 보이게 둔다 */}
        <div className="qa-list" data-job={job.id} ref={el => {
          // 창을 처음 열었을 때만 최신 쪽지가 보이게 맨 아래로 내린다 (새로 고칠 때마다 내리면 읽던 자리를 잃는다)
          // 창이 펼쳐지는 동안은 높이가 잡히지 않아, 펼쳐진 뒤에 내린다
          if (el && el.dataset.scrolled !== String(job.id)) {
            el.dataset.scrolled = String(job.id);
            const toEnd = () => { el.scrollTop = el.scrollHeight; };
            requestAnimationFrame(toEnd);
            setTimeout(toEnd, 450);
          }
        }}>
          {timeline.map(({ at, notice, q }, n) => notice
            // 안내 메시지: 매장이 남긴 진행 기록. 쪽지 · 답장과 달리 종이 없이 가운데 한 줄로 둔다
            ? <div key={'n' + n} className="qa-notice" data-ev={notice.ev}>
              <time dateTime={at}>{kst(at).full.slice(5)}</time>
              <span>{noticeText(job, notice.ev)}</span>
              {notice.note && <small>{notice.ev === 'failed' ? failNote(notice.note) : `고칠 점: ${notice.note.replace(/\n/g, ' · ')}`}</small>}
            </div>
            : q && (() => {
            const r = q.status === 'done' ? q.result as QuestionResult | null : null;
            return (
              <div key={q.id} className="qa">
                <p className="qa-q"><small>내 쪽지 · {ago(q.created_at, now)}</small>{String(q.input.question ?? '')}</p>
                {r ? <div className="qa-a">
                  <small>MAISON EUN 답장</small>
                  <p className="qa-lead"><Marked text={r.answer} byId={byId} onOpen={peek.open} /></p>
                  {r.points?.length ? <ul className="qa-points">{r.points.map((p, k) => <li key={k}><Marked text={p} byId={byId} onOpen={peek.open} /></li>)}</ul> : null}
                  {/* 예전 답장은 글에 옷 표시가 없으므로 추천한 옷을 칩으로 따로 보인다 */}
                  {r.item_ids.length > 0 && <div className="qa-items">
                    {!markedIds([r.answer, ...(r.points ?? [])].join(' ')).length && <p className="qa-chips"><Marked text={r.item_ids.map(id => `{{${id}}}`).join(' ')} byId={byId} onOpen={peek.open} /></p>}
                    <button type="button" className="text-link" onClick={() => toStylingRoom(r.item_ids)}>추천하신 옷 {itemsOf(r.item_ids).length}벌을 Styling room에 담기</button>
                  </div>}
                </div> : q.status === 'failed'
                  ? <p className="qa-a" data-state="error">{failNote(q.error)} <button type="button" className="text-link" onClick={() => act(() => retryAiJob(q.id), '쪽지를 다시 전해 드렸어요.')}>다시 남기기</button></p>
                  : <p className="qa-a" data-state="wait">담당 스타일리스트가 답장을 쓰고 있어요.</p>}
              </div>
            );
          })())}
        </div>
        {canAsk && <AskForm key={job.id} parentId={job.id} onAsked={m => { setMsg(m); router.refresh(); announceJobs(); }} />}
      </aside>
    );
  };

  const opened = (job: JobView) => {
    const { input, baseItems, subject, photos, facts } = describe(job);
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
          {comment && <p className="pane-comment">{comment.split(/(?<=[.!?])\s+/).map((line, i) => <span key={i}><Marked text={line} byId={byId} onOpen={peek.open} /></span>)}</p>}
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
      // 검수에서 떨어진 사진과 검수 의견. 괜찮으면 골라 쓰고, 착샷은 이 사진을 기준으로 이어서 고치거나 처음부터 다시 만든다.
      // 상품컷의 「다시 손질」은 고칠 점을 적으면 마지막 사진을 기준으로 이어서, 비우면 처음부터 만든다 (repressJob)
      body = <div className="pane-body is-waiting">
        <div className="compare-photos press-review try-list">
          {tries.map((t, i) => <figure key={t.image}>
            {/* eslint-disable-next-line @next/next/no-img-element -- 사진은 고정 주소(/img)라 next/image 최적화를 쓰지 않는다 */}
            <img src={imgUrl(t.image)} alt={`${i + 1}차 ${job.kind === 'look_image' ? '착샷' : '상품컷'}`} />
            <figcaption>{tries.length > 1 && `${i + 1}차`}{status.owner && <button type="button" className="button" onClick={() => act(() => acceptAttemptJob(job.id, i), job.kind === 'look_image' ? '이 착샷으로 준비해 둘게요.' : '이 사진으로 준비했어요. 정보를 확인하신 뒤 진열해 주세요.')}>이 사진 쓰기</button>}</figcaption>
            {/* 마지막 사진의 의견은 오른쪽 고칠 점 칸에서 고르므로, 예전 작업처럼 사진이 여러 장일 때 앞 사진의 의견만 적는다 */}
            {i < tries.length - 1 && t.problems.length > 0 && <ul className="try-problems">{t.problems.map((p, k) => <li key={k}>{p}</li>)}</ul>}
          </figure>)}
        </div>
        <div className="pane-note">
          <p className="pane-wait" data-state="error">매장 검수 기준에 조금 못 미쳤어요. 사진이 괜찮으시면 「이 사진 쓰기」를, 거의 마음에 드시면 고칠 점을 골라 「이 사진으로 이어서」를 눌러 주세요.</p>
          {status.owner && <FixForm key={job.updated_at} problems={tries.at(-1)!.problems} actions={job.kind === 'look_image' ? [
            { label: '이 사진으로 이어서', primary: true, run: fix => act(() => retryWithFixJob(job.id, fix, tries.length - 1), '이 사진을 바탕으로 말씀하신 점만 고쳐 드릴게요.') },
            { label: '처음부터 다시', run: fix => act(() => retryWithFixJob(job.id, fix), '말씀하신 점을 반영해 처음부터 다시 찍어 드릴게요.') },
          ] : [
            { label: '이 사진으로 이어서', primary: true, run: fix => act(() => repressAiJob(job.id, fix || '검수 의견대로 고쳐 주세요'), '이 사진을 바탕으로 말씀하신 점만 고쳐 드릴게요.') },
            { label: '처음부터 다시', run: fix => act(() => repressAiJob(job.id, fix, true), '처음부터 다시 손질해 드릴게요.') },
          ]} />}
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
    } else if (done && isHoldPrep(job)) {
      // Hold 준비: 만든 상품컷. Hold에 담았다는 안내는 쪽지 칸의 기록에 있다
      const c = (job.result as { candidate?: Candidate } | null)?.candidate;
      body = <div className="pane-body is-waiting">
        {c ? board([candidateItem(c, job.id, imgUrl(c.image))])
          // eslint-disable-next-line @next/next/no-img-element
          : job.src ? <img className="pane-shot" src={job.src} alt={subject} /> : null}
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
              <p className="look-reason"><b>{pl.title}</b> · <Marked text={pl.reason} byId={byId} onOpen={peek.open} /></p>
            </>}
            <h4>겹치는 옷 {dups.length}벌</h4>
            {dups.length ? <ItemList rows items={dups.map(x => x.it)} onOpen={peek.open} caption={it => {
              const d = dups.find(x => x.it === it)!.d;
              return `${d.level === 'same' ? '거의 같음' : '비슷함'} · ${d.why}`;
            }} /> : <p className="muted">옷장에 비슷한 옷이 없어요.</p>}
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
                  {i === r.pick && <span className="pick-mark">추천</span>}
                  <b>{o.name}</b>
                  {input.candidates?.[i]?.note && <small className="compare-note">{input.candidates[i].note}</small>}
                  <p>{o.why}</p>
                  {o.duplicates.length > 0 && <small>겹치는 옷: {itemsOf(o.duplicates.map(d => d.id)).map(it => it.name).join(', ')}</small>}
                  {status.owner && <div className="compare-hold">{holdButton(job, i, true)}</div>}
                </div>
              </li>
            ))}</ol>
            {pl && <>
              <h4>{r.options[r.pick]?.name}로 만든 코디</h4>
              {lookTabs(looks, pl)}
              <p className="look-reason"><b>{pl.title}</b> · <Marked text={pl.reason} byId={byId} onOpen={peek.open} /></p>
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
          onSave={async e => { await act(() => editPressingJob(job.id, e), '고치신 정보로 바꿔 두었어요.'); setPressEditing(null); }} />
      </div> : <div className="pane-body is-waiting">
        {/* eslint-disable @next/next/no-img-element -- 사진은 고정 주소(/img)라 next/image 최적화를 쓰지 않는다 */}
        {review && before && pressed
          ? <div className="compare-photos press-review">
            <figure><img src={before} alt={subject + ' 맡긴 사진'} /><figcaption>{repair ? '지금 상품컷' : '맡긴 사진'}</figcaption></figure>
            <figure><img src={imgUrl(pressed.image)} alt={pressed.name + ' 상품컷'} /><figcaption>{repair ? '수선한 상품컷' : '만든 상품컷'}</figcaption></figure>
          </div>
          : photo ? <img className="pane-shot" src={photo} alt={subject} /> : null}
        {/* eslint-enable @next/next/no-img-element */}
        {/* 진행 안내(접수 · 손질 중 · 확인 대기 · 진열 · 실패)는 오른쪽 쪽지 칸의 기록이 맡는다. 여기에는 분류 정보만 둔다 */}
        {pressed && !repair ? <div className="pane-note"><PressFacts r={pressed} /></div>
          : !pressed && facts.length > 0 && <div className="pane-note"><RequestFacts facts={facts} /></div>}
      </div>;
    } else {
      // 아직 준비 중이거나 다시 요청이 필요한 요청: 맡긴 옷(또는 사진). 진행 안내는 오른쪽 쪽지 칸의 기록에 있다
      body = <div className="pane-body is-waiting">
        {/* eslint-disable @next/next/no-img-element -- 사진은 고정 주소(/img)라 next/image 최적화를 쓰지 않는다 */}
        {baseItems.length ? board(baseItems)
          : photos.length > 1 ? <div className="compare-photos">{photos.map((src, i) => <img key={i} src={src} alt={`후보 ${i + 1}`} />)}</div>
          : job.src ? <img className="pane-shot" src={job.src} alt={subject} /> : null}
        {/* eslint-enable @next/next/no-img-element */}
        {/* 작업 중에는 맡긴 것 옆에 요청하신 내용을 둔다 (진행 안내는 쪽지 칸) */}
        {facts.length > 0 && <div className="pane-note"><RequestFacts facts={facts} /></div>}
      </div>;
    }

    // 아래: 누가 보냈는지(from), 결과가 나온 요청의 요청하신 내용, 할 일 버튼
    // 살까 말까·비교는 고른 코디의 내 옷만 담는다 (후보 옷은 아직 옷장에 없다)
    const candLook = verdictResult?.looks?.[Math.min(lookIdx, verdictResult.looks.length - 1)];
    const ids = shotResult ? baseItems.map(it => it.id) : look?.item_ids ?? candLook?.item_ids;
    const foot = (
      <footer className="pane-foot">
        <div className="pane-from">
          {/* 지금은 Maison Eun 컨시어지 한 명. 스타일리스트가 늘면 보낸 사람이 바뀐다 */}
          {done && <span className="eyebrow">FROM · {stylistOf(job)} · {ago(job.updated_at, now)}</span>}
          {/* 결과가 나왔거나 검수에서 떨어진 사진을 고르는 중이면 왼쪽 칸이 차 있으므로 아래에 둔다 */}
          {(done || tries.length > 0) && <RequestFacts facts={facts} folded />}
        </div>
        {status.owner && (
          <div className="pane-actions">
            <div className="pane-actions-main">
              {ids && <button type="button" className="button" onClick={() => toStylingRoom(ids)}>{candLook ? '내 옷만 Styling room에 담기' : 'Styling room에 담기'}</button>}
              {shotResult && (shotResult.look_id
                ? <Link transitionTypes={NAV} className="button" href={`/lookbook?look=${shotResult.look_id}`}>룩북에서 보기</Link>
                : input.look_id
                  ? <button type="button" className="button primary" onClick={() => act(() => saveShotToLookbook(job.id), '룩북의 착샷을 새것으로 바꿔 두었어요.')}>룩북 착샷 바꾸기</button>
                  : <button type="button" className="button primary" onClick={() => act(() => saveShotToLookbook(job.id), '룩북에 보관해 드렸어요.')}>룩북에 저장</button>)}
              {shotResult && <RepressForm label="이름 고치기" initial={input.title ?? ''} placeholder="착샷 이름" submit="이름 저장" busyText="저장 중…" max={60}
                onSubmit={t => act(() => renameShotJob(job.id, t), shotResult.look_id || input.look_id ? '이름을 바꿔 두었어요. 룩북의 이름도 함께 바꿨어요.' : '이름을 바꿔 두었어요.')} />}
              {look && <button type="button" className="button" onClick={() => saveToLookbook(look)}>룩북에 저장</button>}
              {/* 구매 상담 후보는 Hold에 맡아 두고 옷장에서 착샷 · 코디 추천에 쓸 수 있다 (src/lib/holding.ts) */}
              {/* 상품컷이 없는 후보는 상품컷을 만든 뒤 담는다. 비교 상담은 후보마다 버튼이 있다 */}
              {done && job.kind === 'purchase' && !isHoldPrep(job) && holdButton(job, 0)}
              {look && <button type="button" className="button" onClick={() => shot.open({ title: look.title, item_ids: look.item_ids })}>착샷 만들기</button>}
              {job.kind === 'pressing' && done && !reviewing(job) && <Link transitionTypes={NAV} className="button" href="/wardrobe">진열장에서 보기</Link>}
              {reviewing(job) && <button type="button" className="button primary" onClick={() => act(() => applyPressingJob(job.id), '진열장에 걸어 두었어요.')}>진열에 걸기</button>}
              {reviewing(job) && job.input.mode !== 'repair' && pressEditing !== job.id && <button type="button" className="button" onClick={() => setPressEditing(job.id)}>정보 고치기</button>}
              {(reviewing(job) || (job.kind === 'pressing' && job.status === 'failed' && !attemptsOf(job).length)) && <RepressForm initial={attemptsOf(job).at(-1)?.problems.join(' ') ?? ''} onSubmit={memo => act(() => repressAiJob(job.id, memo), '말씀하신 점을 반영해 다시 준비할게요.')} />}
              {/* 검수 불통과로 사진이 남은 요청은 고칠 점 칸이 다시 맡기기를 겸한다 (비워 두면 그대로 다시) */}
              {(job.status === 'failed' || job.status === 'running') && !attemptsOf(job).length && (job.kind === 'pressing'
                ? <button type="button" className="button" onClick={() => act(() => retryAiJob(job.id), '다시 맡아 두었어요.')}>다시 맡기기</button>
                : <button type="button" className="button" onClick={() => act(() => retryAiJob(job.id), '다시 요청해 두었어요.')}>다시 요청</button>)}
            </div>
            {job.status !== 'running' && (() => {
              // 지우기 전에 무엇이 지워지는지 묻는다 (사진·결과는 되돌릴 수 없다)
              const repair = job.input.mode === 'repair', record = job.kind === 'pressing' && done && !reviewing(job);
              const [label, title, body, msg] = job.kind !== 'pressing'
                ? ['요청 삭제', '이 요청을 지울까요?', '요청과 받은 제안·사진, 이어서 물은 질문이 함께 지워지고 되돌릴 수 없어요.', '요청을 지웠어요.']
                : record ? ['기록 지우기', '이 기록을 지울까요?', '진열한 옷은 그대로 두고 컨시어지의 이 기록만 지워요. 되돌릴 수 없어요.', '기록을 지웠어요.']
                : repair ? ['수선 취소', '수선을 취소할까요?', '만든 상품컷은 지워지고, 지금 진열된 상품컷은 그대로예요.', '수선을 취소했어요. 지금 상품컷은 그대로 두었어요.']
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
  const awayNote = attending ? '' : status.enabled ? presence.text : 'AI 연결이 꺼져 있어요. 상단바 전원 버튼으로 켜 주세요.';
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
  // 매장 1층에 방 네 개(100~103호)가 나란히 있다. 맨 위는 층 안내 줄, 방마다 위에서 아래로:
  // 명패(호실 번호 · 방 이름 · 표시등) → 맡기기 버튼 → 리본이 지나는 접수 · 작업실 · 최신 결과 · 지난 결과 (docs/adr/0014)
  const floor = (
      <div className="service-floor" ref={floorRef}>
        <header className="svc-floorline">
          <b>1F</b><span>Concierge</span>
          {awayNote ? <p data-away title={awayNote}>{awayNote}</p> : !status.owner && <p>구경 모드에서는 도착한 제안을 둘러보실 수 있어요.</p>}
        </header>
        {ROOMS.map((room, i) => {
          const list = inRoom(room);
          const prep = list.filter(j => j.status === 'running');
          const waiting = waitingIn(room);
          const done = list.filter(j => j.status !== 'running').sort(shelfOrder);
          const [latest, ...past] = done;
          const working = prep.length > 0;
          const ask = room.ask === 'pressing' ? { key: 'pressing' as const, label: '새 옷', cta: '새 옷 맡기기', icon: 'pressing' as const } : REQUEST_KINDS.find(k => k.key === room.ask)!;
          const workLabel = working ? (room.key === 'pressing' ? '손질 중' : '준비 중') : attending ? '쉬는 중' : '자리 비움';
          return <section key={room.key} className="svc-room" data-room={room.key} style={{ gridColumn: i + 1 }} aria-label={room.ko}>
            {/* 명패: 호실 번호 · 방 이름, 오른쪽 끝의 표시등은 응대 중일 때 켜진다 */}
            <header className="svc-room-plate">
              <small>{room.no}</small>
              <h2>{room.ko}</h2>
              <i className="svc-lamp" data-on={attending || undefined} role="img" aria-label={attending ? '응대 중' : '자리 비움'} />
            </header>
            {status.owner
              ? <button type="button" className="svc-ask" onClick={() => ask.key === 'pressing' ? pressRef.current?.showModal() : request.open(ask.key)}><KindIcon kind={ask.icon} />{ask.cta}</button>
              : <span className="svc-ask" data-closed aria-hidden="true" />}
            {/* 리본이 지나는 세 구역. 리본은 buildRibbon이 칸 위치에 맞춰 그린다 */}
            <div className="svc-run">
              <svg className="svc-ribbon" aria-hidden="true"><path className="return" /><path className="band" /><path className="tail" d="M-1 -3H24L17 0L24 3H-1Z" /></svg>
              {/* 작업실: 리본 왼쪽에 대기 요청이 서고, 오른쪽 직원 작업대 위에 지금 하는 요청이 걸린다 */}
              <div className="svc-work">
                {/* 상황은 조명 · 직원 동작 · 걸린 요청으로 보이므로 화면에 글자로 쓰지 않는다(화면 낭독기만 읽는다) */}
                <small className="svc-zone">대기 {waiting.length} · {workLabel}</small>
                <ol className="svc-line" data-part="wait">{waiting.map(j => mount(j, room, 'wait', received.indexOf(j) + 1))}</ol>
                {/* AI 연결이 꺼져 있고 하는 일도 없으면 직원 자리에 CLOSED 팻말을 리본에 걸어 둔다 */}
                {!working && !attending
                  ? <span className="svc-closed" role="img" aria-label="지금은 잠시 자리를 비웠어요">CLOSED</span>
                  : <SceneArt room={room.key} working={working} />}
                <ol className="svc-line">{prep.map(j => mount(j, room, 'work'))}</ol>
              </div>
              <div className="svc-done">
                <small className="svc-zone">최신 결과</small>
                {latest ? <>
                  <ol className="svc-line" data-part="latest">{mount(latest, room, 'latest')}</ol>
                  {latestInfo(latest)}
                </> : <p className="svc-done-empty">아직 준비된 제안이 없어요.</p>}
                <small className="svc-zone" data-part="archive">지난 결과 <b>{past.length}</b> · 확인 전 <b>{unseenOf(done)}</b></small>
                {/* 지난 결과는 모두 놓고, 넘치면 이 선반 안에서만 스크롤한다 (배포 화면의 선반과 같다) */}
                <ol className="svc-past">{past.map(j => mount(j, room, 'archive'))}</ol>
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
