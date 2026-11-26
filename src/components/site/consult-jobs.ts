// 컨시어지 요청(ai_jobs)을 상담 대화로 바꾼다. 한 상담은 input.consult가 같은 의뢰들이고(첫 의뢰는 자기 번호),
// 이어 묻기(question)는 원래 의뢰(parent_id)의 상담에 들어간다. 대화 자체는 저장하지 않으므로 의뢰마다
// 「내 말 → 맡긴 의뢰서 → 준비 중 · 결과」를 입력과 결과에서 다시 만든다.
import type { JobView } from '@/app/ai-job-actions';
import type { Attempt, CompareResult, JobLog, OutfitResult, PressingResult, PurchaseResult, QuestionResult, LookImageResult, ReviewFailedResult } from '@/lib/ai-jobs';
import { imgUrl } from '@/lib/img-url';
import { plainMarks } from '@/lib/item-marks';
import { BACKGROUNDS, HAIRS, LOOK_MODELS, SHOT_TIMES } from '@/lib/look-options';
import { attrLabels } from '@/lib/styling-fields';
import { cat } from '@/lib/wardrobe';
import type { AskRow, Attach, Msg, Talk } from './Consult';
import type { Dept, Result } from './ConsultParts';

/** 상담에 보이지 않는 작업: 매장 모델 얼굴 샘플, Hold 준비(구매 상담 결과에서 이어지는 뒷일) */
const hidden = (j: JobView) => j.kind === 'model_samples' || (j.kind === 'purchase' && j.input.mode === 'hold');

const DEPT_OF: Partial<Record<JobView['kind'], Dept>> = { outfit: 'atelier', look_image: 'studio', purchase: 'private', compare: 'private', pressing: 'pressing' };

const SEOUL = 'Asia/Seoul';
/** 말풍선 시각 (서버와 브라우저가 같은 값을 그리도록 시간대를 정해 둔다) */
const hm = (iso: string) => new Date(iso).toLocaleTimeString('ko-KR', { timeZone: SEOUL, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const day = (iso: string) => new Date(iso).toLocaleDateString('sv-SE', { timeZone: SEOUL });
/** 상담 목록의 마지막 시각: 방금 · n분 전 · n시간 전 · 어제 · M월 D일 */
function ago(iso: string, now: number) {
  const min = Math.floor((now - new Date(iso).getTime()) / 60_000);
  if (min < 2) return '방금';
  if (min < 60) return `${min}분 전`;
  if (day(iso) === day(new Date(now).toISOString())) return `${Math.floor(min / 60)}시간 전`;
  if (day(iso) === day(new Date(now - 86_400_000).toISOString())) return '어제';
  const d = new Date(iso).toLocaleDateString('ko-KR', { timeZone: SEOUL, month: 'long', day: 'numeric' });
  return d;
}

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const ids = (v: unknown) => (Array.isArray(v) ? v.map(Number).filter(n => Number.isInteger(n) && n !== 0) : []);
const label = <T extends { key: string; label: string }>(xs: readonly T[], k: unknown) => xs.find(x => x.key === k)?.label ?? '';
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n) + '…' : s);
const OCCASIONS = ['출근', '면접', '주말', '저녁', '여행', '전시회', '결혼식', '데이트', '하객'];

type NameOf = (id: number) => string | undefined;

/** 상담 번호: 이어 묻기는 원래 의뢰의 상담, 그 밖은 input.consult(없으면 자기 번호) */
function consultOf(j: JobView, byId: Map<number, JobView>): number {
  if (j.kind === 'question') {
    const parent = byId.get(Number(j.input.parent_id));
    return parent ? consultOf(parent, byId) : j.id;
  }
  const c = Number(j.input.consult);
  return Number.isInteger(c) && c > 0 ? c : j.id;
}

/** 상담 제목: 다시 찾을 때 떠올릴 말 (첫 의뢰에서 짓는다) */
function titleOf(j: JobView): string {
  const i = j.input;
  switch (j.kind) {
    case 'outfit': {
      if (i.mode === 'review') return `${str(i.title) || '룩북 코디'} 상담`;
      const req = str(i.request);
      const occ = OCCASIONS.find(o => req.includes(o));
      return occ ? `${occ} 코디 상담` : req ? clip(req, 16) : '코디 상담';
    }
    case 'look_image': return `${str(i.title) || '코디'} 착샷`;
    case 'purchase': return `${str(i.name) || '옷'} 구매 상담`;
    case 'compare': return `후보 ${Array.isArray(i.candidates) ? i.candidates.length : ''}개 구매 상담`.replace('  ', ' ');
    case 'pressing': return i.mode === 'repair' ? `${str(i.name) || '옷'} 수선` : `${str(i.name) || '새 옷'} 맡기기`;
    default: return '물어보기';
  }
}

/** 내가 한 말: 의뢰의 요청 글. 글이 없는 의뢰는 무엇을 맡겼는지 한 문장으로 */
function saidOf(j: JobView, nameOf: NameOf): { text: string; attach?: Attach[] } {
  const i = j.input;
  const photo = (src: string | undefined, name: string): Attach[] | undefined => src ? [{ kind: 'photo', label: name || '사진', src }] : undefined;
  switch (j.kind) {
    case 'outfit':
      if (i.mode === 'review') return { text: `룩북의 「${str(i.title)}」 코디를 봐 주세요.${str(i.request) ? `\n${str(i.request)}` : ''}` };
      return { text: str(i.request) || `${ids(i.base_ids).map(nameOf).filter(Boolean).join(', ')}로 코디를 추천해 주세요.` };
    case 'look_image': return { text: `「${str(i.title) || '코디'}」 착샷 부탁드려요.`, attach: [{ kind: 'look', label: str(i.title) || '코디', ids: ids(i.item_ids) }] };
    case 'purchase': return { text: str(i.memo) || '이 옷 살까 고민돼요.', attach: str(i.source_url) ? [{ kind: 'link', label: str(i.name) || '상품 링크', src: j.src, site: hostOf(str(i.source_url)) }] : photo(j.src, str(i.name)) };
    case 'compare': {
      const cands = Array.isArray(i.candidates) ? (i.candidates as { name?: string; source_url?: string }[]) : [];
      return {
        text: str(i.memo) || `후보 ${cands.length}개 중에 골라 주세요.`,
        attach: cands.map((c, k): Attach => c.source_url
          ? { kind: 'link', label: str(c.name) || `후보 ${k + 1}`, src: srcsOf(j)[k], site: hostOf(c.source_url) }
          : { kind: 'photo', label: str(c.name) || `후보 ${k + 1}`, src: srcsOf(j)[k] }),
      };
    }
    case 'pressing':
      if (i.mode === 'repair') return { text: `「${str(i.name)}」 상품컷을 다시 손질해 주세요.${str(i.memo) ? `\n${str(i.memo)}` : ''}`, attach: photo(j.src, '새 사진') };
      return { text: '새로 산 옷 옷장에 넣어 주세요.', attach: photo(j.src, '원본 사진') };
    default: return { text: str(i.question) };
  }
}
const hostOf = (u: string) => { try { return new URL(u).host; } catch { return u; } };
/** 비교 후보처럼 사진이 여러 장인 요청의 사진 주소 (목록이 채운 srcs, 없으면 input.images) */
const srcsOf = (j: JobView) => j.srcs ?? (Array.isArray(j.input.images) ? (j.input.images as unknown[]).filter((x): x is string => typeof x === 'string').map(imgUrl) : []);

/** 맡긴 조건 (의뢰서의 행) */
function askOf(j: JobView, nameOf: NameOf): AskRow[] {
  const i = j.input;
  const rows: AskRow[] = (() => {
    switch (j.kind) {
      case 'outfit': return i.mode === 'review'
        ? [['코디', str(i.title)], ['요청', str(i.request)]]
        : [['요청', str(i.request)], ['기준 옷', ids(i.base_ids).map(nameOf).filter(Boolean).join(' · ')]];
      case 'look_image': return [
        ['코디', str(i.title)], ['모델', label(LOOK_MODELS, i.model)], ['헤어', i.hair === 'auto' ? '' : label(HAIRS, i.hair)],
        ['배경', i.background === 'custom' ? str(i.background_note) : label(BACKGROUNDS, i.background)], ['시간대', label(SHOT_TIMES, i.time)], ['메모', str(i.memo)],
      ];
      case 'purchase': return [['판정할 옷', str(i.name) || '보내 주신 옷'], ['메모', str(i.memo)]];
      case 'compare': {
        const cands = Array.isArray(i.candidates) ? (i.candidates as { name?: string }[]) : [];
        return [['후보', `${cands.length}개${cands.some(c => c.name) ? ' · ' + cands.map((c, k) => str(c.name) || `후보 ${k + 1}`).join(' · ') : ''}`], ['메모', str(i.memo)]];
      }
      case 'pressing': return i.mode === 'repair' ? [['맡길 옷', str(i.name)], ['고칠 점', str(i.memo)]] : [['전할 말', str(i.memo)]];
      default: return [];
    }
  })();
  return rows.filter(([, v]) => v);
}

/** 기록에서 그 일이 마지막으로 일어난 시각 */
const logAt = (j: JobView, ev: JobLog['ev']) => (Array.isArray(j.input.log) ? (j.input.log as JobLog[]) : []).findLast(l => l.ev === ev)?.at;

/** 결과를 결과물 카드 모양으로. 아직 끝나지 않았거나 보일 결과가 없으면 undefined */
function resultOf(j: JobView, nameOf: NameOf): Result | undefined {
  const i = j.input;
  if (j.status === 'failed') {
    const r = j.result as ReviewFailedResult | null;
    if (!r?.attempts?.length) return undefined;
    return {
      type: 'review', of: j.kind === 'look_image' ? 'photo' : 'product', title: j.kind === 'look_image' ? `${str(i.title) || '코디'} 착샷` : str(i.name) || r.analysis?.name || '상품컷',
      attempts: r.attempts.map((a: Attempt) => ({ src: imgUrl(a.image), problems: a.problems })),
    };
  }
  if (j.status !== 'done' || !j.result) return undefined;
  switch (j.kind) {
    case 'outfit': {
      const r = j.result as OutfitResult;
      if (!r.looks?.length) return undefined;
      return { type: 'look', looks: r.looks.map(l => ({ title: l.title, ids: l.item_ids, reason: plainMarks(l.reason, nameOf) })) };
    }
    case 'look_image': {
      const r = j.result as LookImageResult;
      return r.image ? { type: 'photo', title: `${str(i.title) || '코디'} 착샷`, src: imgUrl(r.image), comment: r.comment ?? '', ids: ids(i.item_ids), saved: !!r.look_id } : undefined;
    }
    case 'purchase': {
      const r = j.result as PurchaseResult;
      return {
        type: 'verdict', name: r.name || str(i.name) || '보내 주신 옷', src: j.src ?? (r.candidate ? imgUrl(r.candidate.image) : ''), verdict: r.verdict,
        headline: r.headline, reason: plainMarks(r.reason, nameOf), dups: (r.duplicates ?? []).map(d => ({ id: d.id, why: d.why })),
        url: str(i.source_url) || undefined,
      };
    }
    case 'compare': {
      const r = j.result as CompareResult;
      return {
        type: 'compare', headline: r.headline, reason: plainMarks(r.reason, nameOf), pick: r.pick,
        options: r.options.map((o, k) => ({ name: o.name, src: srcsOf(j)[k] ?? '', verdict: o.verdict, why: plainMarks(o.why, nameOf), dups: (o.duplicates ?? []).map(d => d.id) })),
      };
    }
    case 'pressing': {
      const r = j.result as PressingResult;
      if (!r.image) return undefined;
      const owner = r.owner_keys ? new Set(r.owner_keys) : null;
      const by = (k: string): 'ai' | 'me' => (owner && !owner.has(k) ? 'ai' : 'me');
      const attrs = r.attrs ?? {};
      const shelf = cat(r.seg)?.[1] ?? '';
      return {
        type: 'product', title: r.name, src: imgUrl(r.image), before: r.before ? imgUrl(r.before) : undefined, shelf, applied: r.applied !== false, id: r.clothes_id,
        attrs: ([
          ['분류', [shelf, r.subtype].filter(Boolean).join(' · '), by('category')],
          ['옵션', r.option ?? '', by('option')],
          ...attrLabels(r.seg, r.subtype).map(([k, l]): [string, string, 'ai' | 'me'] => [l, attrs[k] ?? '', by(k)]),
        ] as [string, string, 'ai' | 'me'][]).filter(([, v]) => v),
      };
    }
  }
  return undefined;
}

/** 의뢰 한 건의 말풍선들 */
function msgsOf(j: JobView, nameOf: NameOf): Msg[] {
  const said = saidOf(j, nameOf);
  const me: Msg = { by: 'me', at: hm(j.created_at), text: said.text, attach: said.attach };
  if (j.kind === 'question') {
    if (j.status === 'done' && j.result) {
      const r = j.result as QuestionResult;
      return [me, { by: 'stylist', at: hm(j.updated_at), text: plainMarks(r.answer, nameOf), points: r.points?.map(p => plainMarks(p, nameOf)), job: j.id }];
    }
    if (j.status === 'failed') return [me, { by: 'stylist', at: hm(j.updated_at), text: '답장을 준비하지 못했어요.', failed: j.error || '처리하지 못했어요.', job: j.id }];
    return [me, { by: 'typing', at: hm(j.created_at) }];
  }
  const dept = DEPT_OF[j.kind]!;
  const result = resultOf(j, nameOf);
  const start = logAt(j, 'start');
  const dispatch: Msg = {
    by: 'dept', at: hm(j.status === 'pending' || j.status === 'running' ? j.created_at : j.updated_at), dept, job: j.id, ask: askOf(j, nameOf),
    state: j.status === 'pending' ? 'sent' : j.status === 'running' ? 'working' : 'done',
    sentAt: hm(j.created_at), startAt: start ? hm(start) : undefined, result,
    // 결과 없이 실패한 의뢰: 까닭과 다시 맡기기
    failed: j.status === 'failed' && !result ? j.error || '처리하지 못했어요.' : undefined,
  };
  return [me, dispatch];
}

/** 코디 추천의 차수: 한 상담 안에서 아틀리에에 맡긴 순서 */
function numberRounds(msgs: Msg[]) {
  let n = 0;
  return msgs.map(m => (m.by === 'dept' && m.dept === 'atelier' ? { ...m, round: ++n } : m));
}

/** 요청 목록을 상담 목록으로 (최근에 움직인 상담이 위) */
export function talksFromJobs(jobs: JobView[], nameOf: NameOf, now = Date.now()): Talk[] {
  const byId = new Map(jobs.map(j => [j.id, j]));
  const groups = new Map<number, JobView[]>();
  for (const j of [...jobs].sort((a, b) => a.id - b.id)) {
    if (hidden(j)) continue;
    const c = consultOf(j, byId);
    groups.set(c, [...(groups.get(c) ?? []), j]);
  }
  const talks = [...groups.entries()].map(([id, js]): Talk & { last: number } => {
    const first = js[0];
    const latest = js.reduce((a, b) => (a.updated_at > b.updated_at ? a : b));
    return {
      id, title: titleOf(first), updated: ago(latest.updated_at, now), started: day(first.created_at), live: true,
      msgs: numberRounds(js.flatMap(j => msgsOf(j, nameOf))), jobs: js.map(j => j.id),
      last: Math.max(...js.map(j => new Date(j.updated_at).getTime())),
    };
  });
  return talks.sort((a, b) => b.last - a.last).map(t => { const { last, ...talk } = t; void last; return talk; });
}
