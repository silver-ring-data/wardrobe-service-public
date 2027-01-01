// 컨시어지 요청(ai_jobs)을 상담 대화로 바꾼다. 한 상담은 input.consult가 같은 의뢰들이고(첫 의뢰는 자기 번호),
// 이어 묻기(question)는 원래 의뢰(parent_id)의 상담에 들어간다. 대화 자체는 저장하지 않으므로 의뢰마다
// 「내 말 → 맡긴 의뢰서 → 준비 중 · 결과」를 입력과 결과에서 다시 만든다.
import { photoOf } from '@/lib/ref-photos';
import { josa } from '@/lib/josa';
import type { JobView } from '@/app/ai-job-actions';
import type { Appeal, Attempt, CompareResult, JobLog, PastRound, OutfitResult, PressingResult, PurchaseResult, QuestionResult, LookImageResult, ReviewFailedResult, VersusResult, VersusShot } from '@/lib/ai-jobs';
import { imgUrl } from '@/lib/img-url';
import { markedIds, plainMarks } from '@/lib/item-marks';
import type { CheckupSummary } from '@/lib/insights';
import { attrLabels } from '@/lib/styling-fields';
import { cat, ITEM_FLOORS, itemGroup, subtypeLabel, type Seg } from '@/lib/wardrobe';
import type { ConsultMessageRow, ConsultView } from '@/lib/consults';
import type { CardState } from '@/lib/customer-card';
import { readStylist } from '@/lib/stylist';
import { cleanExtras, fillLabel } from '@/lib/example-items';
import { paletteOf } from '@/lib/palettes';
import type { Fit } from '@/lib/fits';
import type { CritiqueAsk } from '@/lib/critique-ask';
import type { AskRow, Attach, Letter, Msg, Offer, Picks, StageMark, Talk } from './Consult';
import type { CheckupRow, CheckupTable, Dept, Result } from './ConsultParts';
import { shotRows, shotTabs, type ShotOpt } from '@/lib/shot-rows';

/** 상담에 보이지 않는 작업: 매장 모델 얼굴 샘플, 찜 준비(구매 상담 결과에서 이어지는 뒷일) */
const hidden = (j: JobView) => j.kind === 'model_samples' || (j.kind === 'purchase' && j.input.mode === 'hold');

const DEPT_OF: Partial<Record<JobView['kind'], Dept>> = { outfit: 'atelier', look_image: 'studio', purchase: 'private', compare: 'private', pressing: 'pressing' };

type ShotTabs = ReturnType<typeof shotTabs>;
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
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n) + '…' : s);
const OCCASIONS = ['출근', '면접', '주말', '저녁', '여행', '전시회', '결혼식', '데이트', '하객'];

type NameOf = (id: number) => string | undefined;

/** 상담 번호: 이어 묻기는 원래 의뢰의 상담, 그 밖은 input.consult(없으면 자기 번호) */
function consultOf(j: JobView, byId: Map<number, JobView>): number {
  const c = Number(j.input.consult);
  if (j.kind === 'question' && !(Number.isInteger(c) && c > 0)) {
    const parent = byId.get(Number(j.input.parent_id));
    return parent ? consultOf(parent, byId) : j.id;
  }
  return Number.isInteger(c) && c > 0 ? c : j.id;
}

/** 상담 제목: 다시 찾을 때 떠올릴 말 (첫 의뢰에서 짓는다) */
function titleOf(j: JobView): string {
  const i = j.input;
  switch (j.kind) {
    case 'outfit': {
      if (i.mode === 'review') return `${str(i.title) || '갤러리 코디'} 상담`;
      const req = str(i.request);
      const occ = OCCASIONS.find(o => req.includes(o));
      return occ ? `${occ} 코디 상담` : req ? clip(req, 16) : '코디 상담';
    }
    case 'look_image': return `${str(i.title) || '코디'} 착용컷`;
    case 'purchase': return i.held_from ? `${str(i.name) || '옷'} 다시 상담` : `${str(i.name) || '옷'} 구매 상담`;
    case 'compare': return `후보 ${Array.isArray(i.candidates) ? i.candidates.length : ''}개 구매 상담`.replace('  ', ' ');
    case 'pressing': return i.mode === 'repair' ? `${str(i.name) || '옷'} 수선` : `${str(i.name) || '옷'} 추가`;
    default: return i.mode === 'checkup' ? '옷장 점검' : i.mode === 'shots' ? '착용컷 비교' : '물어보기';
  }
}

/** 맡길 때 보낸 사진. 새 옷 맡기기의 원본은 의뢰의 image가 아니라 input.image에 있다 (inbox.ts의 addToInbox) */
const sentSrc = (j: JobView) => j.src ?? (j.kind === 'pressing' && typeof j.input.image === 'string' && j.input.image ? imgUrl(j.input.image) : undefined);
/** 내가 한 말: 의뢰의 요청 글. 글이 없는 의뢰는 무엇을 맡겼는지 한 문장으로 */
function saidOf(j: JobView, nameOf: NameOf): { text: string; attach?: Attach[] } {
  const i = j.input;
  const photo = (src: string | undefined, name: string): Attach[] | undefined => src ? [{ kind: 'photo', label: name || '사진', src }] : undefined;
  switch (j.kind) {
    case 'outfit':
      if (i.mode === 'review') return { text: `갤러리의 「${str(i.title)}」 코디를 봐 주세요.${str(i.request) ? `\n${str(i.request)}` : ''}` };
      return { text: str(i.request) || (names => `${names.join(', ')}${josa(names.at(-1) ?? '', '으로/로')} 코디를 추천해 주세요.`)(ids(i.base_ids).map(nameOf).filter((n): n is string => !!n)) };
    // 착용컷 수정(input.base + fix, 다시 맡긴 지난 결과 없이 처음부터 기준 사진이 있는 의뢰)은 고쳐 달라는 말로
    case 'look_image': return { text: i.base && i.fix && !Array.isArray(i.past) ? `「${str(i.title) || '코디'}」 착용컷을 고쳐 주세요.` : `「${str(i.title) || '코디'}」 착용컷 부탁드려요.`, attach: [{ kind: 'look', label: str(i.title) || '코디', ids: ids(i.item_ids) }] };
    case 'purchase': if (i.appeal) return { text: appealSaid(i.appeal as Appeal, nameOf, DEEP_SAID) };
      return { text: i.held_from ? `찜해 둔 「${str(i.name)}」${josa(str(i.name), '을/를')} 다시 봐 주세요.${str(i.memo) ? `
${str(i.memo)}` : ''}` : str(i.memo) || '이 옷 살까 고민돼요.', attach: str(i.source_url) ? [{ kind: 'link', label: str(i.name) || '상품 링크', src: j.src, site: hostOf(str(i.source_url)) }] : photo(j.src, str(i.name)) };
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
      if (i.mode === 'repair') return { text: `「${str(i.name)}」 상품컷을 다시 손질해 주세요.${str(i.memo) ? `\n${str(i.memo)}` : ''}`, attach: photo(sentSrc(j), '새 사진') };
      return { text: '새로 산 옷 옷장에 넣어 주세요.', attach: photo(sentSrc(j), '원본 사진') };
    default: return i.mode === 'critique'
      ? { text: '이 코디를 봐 주세요.', attach: [{ kind: 'look', label: '내 코디', ids: ids(i.item_ids), extras: cleanExtras(i.extras) }] }
      : i.mode === 'checkup' ? { text: CHECKUP_SAID } : i.mode === 'shots' ? { text: i.appeal ? appealSaid(i.appeal as Appeal, nameOf) : `착용컷 ${versusOf(i).length}장을 비교해 주세요.` } : { text: str(i.question) };
  }
}
/** 착용컷 비교에 맡긴 착용컷들 (input.shots, 사진은 같은 순서의 input.images) */
const versusOf = (i: JobView['input']) => (Array.isArray(i.shots) ? i.shots : []) as VersusShot[];
/** 옷장 점검을 맡기는 내 말 (리허설은 이 말로 예시 답을 고른다) */
export const CHECKUP_SAID = '옷장을 봐 주세요.';
/** 구매 상담의 심층 분석을 맡기는 말 */
export const DEEP_SAID = '이대로 심층 분석해 주세요.';
/** 판정에 이의를 내거나 심층 분석을 맡긴 말 (내 말풍선) */
export const appealSaid = (a: Pick<Appeal, 'text' | 'not_dup' | 'answers' | 'focus'>, nameOf: NameOf, head = '다시 봐 주세요.') => a.focus
  // 말풍선으로 하나씩 여쭤 모은 심층 분석: 앞의 답은 그 말풍선과 의뢰서에 있어 마지막 말만 적는다
  ? [a.text, head].filter(Boolean).join('\n')
  : [head, ...(a.answers ?? []).map(x => `${x.q}\n→ ${x.a}`), a.text, a.not_dup.length ? `겹치지 않는 옷: ${a.not_dup.map(nameOf).filter(Boolean).join(' · ')}` : ''].filter(Boolean).join('\n');
const hostOf = (u: string) => { try { return new URL(u).host; } catch { return u; } };
/** 참고 링크(input.refs)를 주소 이름만 모아 한 줄로 */
const refsLine = (v: unknown) => (Array.isArray(v) ? v.map(u => hostOf(String(u))).join(' · ') : '');
/** 비교 후보처럼 사진이 여러 장인 요청의 사진 주소 (목록이 채운 srcs, 없으면 input.images) */
/** 상담에서 파악한 옷 정보 (분류를 모르면 두지 않는다) */
const seedOf = (seg?: string, subtype?: string, option?: string, attrs?: Record<string, string | undefined>) => seg && subtype
  ? { info: { seg, subtype, ...(option ? { option } : {}), ...(attrs ? { attrs: Object.fromEntries(Object.entries(attrs).filter((e): e is [string, string] => !!e[1] && e[0] !== 'notes' && e[0] !== 'subtype')) } : {}) } } : {};
/** 구매 상담에 함께 올린 참고 사진의 주소 (input.photos) */
export const refPhotosOf = (j?: JobView): string[] => j && (j.kind === 'purchase' || j.kind === 'compare') && Array.isArray(j.input.photos) ? (j.input.photos as unknown[]).filter((x): x is string => typeof x === 'string').map(imgUrl) : [];
/** 참고 사진 가운데 k번째 후보의 것. k가 -1이면 상담 전체에 붙인 사진 (input.photo_of) */
export const candPhotosOf = (j: JobView | undefined, k: number): string[] => refPhotosOf(j).filter((_, i) => photoOf(j?.input.photo_of, i) === k);
const refPhotoRow = (j: JobView): AskRow => ['참고 사진', refPhotosOf(j).length ? `${refPhotosOf(j).length}장` : ''];
const srcsOf = (j: JobView) => j.srcs ?? (Array.isArray(j.input.images) ? (j.input.images as unknown[]).filter((x): x is string => typeof x === 'string').map(imgUrl) : []);

/** 맡긴 조건 (의뢰서의 행) */
function askOf(j: JobView, nameOf: NameOf): AskRow[] {
  const i = j.input;
  const rows: AskRow[] = (() => {
    switch (j.kind) {
      case 'outfit': return i.mode === 'review'
        ? [['코디', str(i.title)], ['요청 사항', str(i.request)]]
        : [['넣을 옷', ids(i.base_ids).map(nameOf).filter(Boolean).join(' · ')], ['채우기', i.fill ? fillLabel(String(i.fill)) : ''], ['색 조합', paletteOf(i.palette)?.key ?? ''], ['요청 사항', str(i.request)]];
      case 'look_image': return [
        ['입힐 코디', str(i.title)], ['예시 옷', cleanExtras(i.extras).map(e => e.name).join(' · ')], ['채우기', i.fill ? fillLabel(String(i.fill)) : ''], ...shotRows(shotOptOf(i)), ['요청 사항', str(i.memo)],
        ...(i.base && i.fix && !Array.isArray(i.past) ? [['고칠 점', str(i.fix)] as AskRow] : []),
      ];
      case 'purchase': if (i.appeal) return [['이전 의견', (i.appeal as Appeal).headline], ['더 깊이 볼 점', (i.appeal as Appeal).focus?.join(', ') ?? ''], ['상담할 옷', str(i.name)],
        ...((i.appeal as Appeal).focus ? [['확인한 것', ((i.appeal as Appeal).answers ?? []).map(x => `${x.q} → ${x.a}`).join('\n')], ['겹치지 않는 옷', (i.appeal as Appeal).not_dup.map(nameOf).filter(Boolean).join(' · ')], refPhotoRow(j)] as AskRow[] : [])];
        return [['상담할 옷', str(i.name) || '보내 주신 옷'], ['요청 사항', str(i.memo)], ['참고 링크', refsLine(i.refs)], refPhotoRow(j)];
      case 'compare': {
        const cands = Array.isArray(i.candidates) ? (i.candidates as { name?: string }[]) : [];
        return [['후보', `${cands.length}개${cands.some(c => c.name) ? ' · ' + cands.map((c, k) => str(c.name) || `후보 ${k + 1}`).join(' · ') : ''}`], ['요청 사항', str(i.memo)], ['참고 링크', refsLine(i.refs)], refPhotoRow(j)];
      }
      case 'pressing': return i.mode === 'repair' ? [['고칠 옷', str(i.name)], ['고칠 점', str(i.memo)]] : [['옷 사진', str(i.name) || '보내 주신 옷'], ['요청 사항', str(i.memo)]];
      default: return i.mode === 'checkup'
        ? [['점검 목적', str(i.season) ? `${str(i.season)} 옷장` : str(i.use) || '옷장 전체'], ['요청 사항', str(i.question)]]
        : i.mode === 'critique' ? [['평가할 코디', ids(i.item_ids).map(nameOf).filter(Boolean).join(' · ')], ['궁금한 점', str(i.question).replace(/^궁금한 점: /, '')]]
        : i.mode === 'shots' ? [...(i.appeal ? [['이전 의견', `「${(i.appeal as Appeal).headline}」${josa((i.appeal as Appeal).headline, '을/를')} 권해 드렸어요`] as AskRow] : []), ['비교할 착용컷', versusOf(i).map(s => s.title).join(' · ')], ['요청 사항', str(i.question) || '없어요']] : [];
    }
  })();
  return rows.filter(([, v]) => v);
}

/** 전표 · 의뢰서에 보일 사진: 맡긴 사진(수선은 고치기 전 상품컷도)과 맡긴 내 옷의 번호. 착용컷은 촬영 조건을 탭별로 나눈 것도 */
function askPics(j: JobView): { pics?: string[]; picIds?: number[]; shot?: ShotTabs } {
  const i = j.input;
  // 착용컷 수정은 옷 대신 고칠 착용컷을 보인다. 저장소의 기준 사진은 일을 마치면 지우므로(dropBase) 그 전까지만, 앱에 든 예시 사진은 늘 보인다
  if (j.kind === 'look_image' && i.base && i.fix && !Array.isArray(i.past) && (j.status !== 'done' || str(i.base).startsWith('/'))) return { pics: [imgUrl(str(i.base))] };
  const before = j.kind === 'pressing' && i.mode === 'repair' ? str((j.result as PressingResult | null)?.before) || str(i.current) : '';
  const pics = [...(j.kind === 'compare' || i.mode === 'shots' ? srcsOf(j) : j.src && j.kind !== 'look_image' ? [j.src] : []), ...(before ? [imgUrl(before)] : [])];
  const picIds = j.kind === 'outfit' && i.mode !== 'review' ? ids(i.base_ids) : j.kind === 'look_image' || j.kind === 'outfit' || i.mode === 'critique' ? ids(i.item_ids) : [];
  return { ...(pics.length ? { pics } : {}), ...(picIds.length ? { picIds } : {}), ...(j.kind === 'look_image' ? { shot: shotTabs(shotOptOf(i)) } : {}) };
}
/** 저장된 대화에서 이 의뢰를 맡긴 확인 전표(마지막 전표)에 사진을 채운다 */
const withPics = (msgs: Msg[], j: JobView): Msg[] => {
  const at = msgs.findLastIndex(m => m.by === 'stylist' && m.step === 'confirm');
  return msgs.map((m, k) => (k === at ? { ...m, ...askPics(j) } as Msg : m));
};

/** 기록에서 그 일이 마지막으로 일어난 시각 */
const logAt = (j: JobView, ev: JobLog['ev']) => (Array.isArray(j.input.log) ? (j.input.log as JobLog[]) : []).findLast(l => l.ev === ev)?.at;
/** 끝난 시각: 기록의 done, 없으면(예전 요청) 마지막으로 바뀐 시각 */
const doneAt = (j: JobView) => (j.status === 'done' ? hm(logAt(j, 'done') ?? j.updated_at) : undefined);

/** 결과를 결과물 카드 모양으로. 아직 끝나지 않았거나 보일 결과가 없으면 undefined */
/** 착용컷 의뢰의 촬영 조건 (의뢰서 · 결과 · 다시 찍을 때 같은 값을 쓴다) */
const shotOptOf = (i: JobView['input']): ShotOpt => {
  const face = i.face as { image?: string; style?: string } | undefined;
  return { model: str(i.model) || 'face', ...(str(i.body) ? { body: str(i.body) } : {}), hair: str(i.hair) || 'auto', ...(str(i.bangs) ? { bangs: str(i.bangs) } : {}), ...(str(i.side) ? { side: str(i.side) } : {}), ...(str(i.expression) ? { expression: str(i.expression) } : {}), background: str(i.background) || 'studio', time: str(i.time) || 'auto', pose: str(i.pose) || 'stand',
    ...(str(i.background_note) ? { background_note: str(i.background_note) } : {}), ...(face?.image ? { face: face.image, faceStyle: face.style } : {}) };
};

/** 조건 확인: 까닭의 옷 표시를 이름으로 바꾼다 (예전 결과에는 없다) */
const fitsOf = (fits: Fit[] | undefined, nameOf: NameOf): { fits?: Fit[] } => (fits?.length ? { fits: fits.map(f => ({ ...f, why: plainMarks(f.why, nameOf) })) } : {});

/** 착용컷 비교의 결과 카드 */
function versusResult(j: JobView, nameOf: NameOf): Result | undefined {
  const r = j.result as VersusResult | null, shots = versusOf(j.input), srcs = srcsOf(j);
  if (j.status !== 'done' || !r?.shots || !shots.length) return undefined;
  return {
    type: 'shots', title: '착용컷 비교', comment: plainMarks(r.answer, nameOf), pick: Math.min(Math.max(r.shots.pick, 0), shots.length - 1),
    shots: shots.map((s, k) => ({ src: srcs[k] ?? '', title: s.title, note: plainMarks(r.shots.notes[k] ?? '', nameOf), ...fitsOf(r.shots.fits?.[k], nameOf), ids: ids(s.item_ids), job: s.job, look: s.look_id, ...(s.extras ? { extras: cleanExtras(s.extras) } : {}) })),
  };
}

function resultOf(j: JobView, nameOf: NameOf): Result | undefined {
  const i = j.input;
  if (j.status === 'failed') {
    const r = j.result as ReviewFailedResult | null;
    if (!r?.attempts?.length) return undefined;
    return {
      type: 'review', of: j.kind === 'look_image' ? 'photo' : 'product', title: j.kind === 'look_image' ? `${str(r.title) || str(i.title) || '코디'} 착용컷` : str(i.name) || r.analysis?.name || '상품컷',
      attempts: r.attempts.map((a: Attempt) => ({ src: imgUrl(a.image), problems: a.problems })),
    };
  }
  if (j.status !== 'done' || !j.result) return undefined;
  switch (j.kind) {
    case 'outfit': {
      const r = j.result as OutfitResult;
      if (!r.looks?.length) return undefined;
      return { type: 'look', looks: r.looks.map(l => ({ title: l.title, ids: l.item_ids, reason: plainMarks(l.reason, nameOf), ...(l.extras?.length ? { extras: l.extras } : {}), ...fitsOf(l.fits, nameOf), ...(l.best ? { best: true } : {}) })) };
    }
    case 'look_image': {
      const r = j.result as LookImageResult;
      // 작업자가 나머지를 채웠으면 결과의 옷 · 예시 옷, 아니면 맡긴 그대로
      const extras = cleanExtras(r.extras ?? i.extras);
      // 맡긴 촬영 조건 (다시 찍을 때 이 조건에서 시작한다). 메모는 그 착용컷에만 쓴 말이라 조건에 넣지 않고, 결과의 요청 사항으로만 보여 준다
      // 다듬으며 달라진 표정은 결과에 적힌 것을 따른다 (시연용 이야기)
      const opt = shotOptOf(r.expression ? { ...i, expression: r.expression } : i);
      return r.image ? { type: 'photo', opt, title: `${str(r.title) || str(i.title) || '코디'} 착용컷`, src: imgUrl(r.image), comment: r.comment ?? '', ids: r.item_ids?.length ? r.item_ids : ids(i.item_ids), saved: !!r.look_id, ...(str(i.memo) ? { memo: str(i.memo) } : {}), ...(extras.length ? { extras } : {}) } : undefined;
    }
    case 'purchase': {
      const r = j.result as PurchaseResult;
      return {
        type: 'verdict', name: r.name || str(i.name) || '보내 주신 옷', src: j.src ?? (r.candidate ? imgUrl(r.candidate.image) : ''), verdict: r.verdict,
        headline: r.headline, reason: plainMarks(r.reason, nameOf), dups: (r.duplicates ?? []).map(d => ({ id: d.id, why: d.why, level: d.level })),
        url: str(i.source_url) || undefined, ...seedOf(r.seg, r.subtype, r.option, r.attrs ?? r.candidate?.attrs), ...(r.checks?.length ? { checks: r.checks } : {}), ...(i.appeal ? { deep: true } : {}),
      };
    }
    case 'compare': {
      const r = j.result as CompareResult;
      return {
        type: 'compare', headline: r.headline, reason: plainMarks(r.reason, nameOf), pick: r.pick,
        options: r.options.map((o, k) => ({ name: o.name, src: srcsOf(j)[k] ?? '', verdict: o.verdict, why: plainMarks(o.why, nameOf), dups: (o.duplicates ?? []).map(d => d.id), dupWhy: (o.duplicates ?? []).map(d => d.why), dupLevel: (o.duplicates ?? []).map(d => d.level), ...seedOf(o.seg, o.subtype) })),
        ...(r.checks?.length ? { checks: r.checks } : {}),
      };
    }
    case 'pressing': {
      const r = j.result as PressingResult;
      if (!r.image) return undefined;
      const owner = r.owner_keys ? new Set(r.owner_keys) : null;
      const by = (k: string): 'ai' | 'me' => (owner && !owner.has(k) ? 'ai' : 'me');
      // 수선 결과에는 옷 정보가 없어, 맡길 때 담은 지금 옷 정보(input)로 보인다
      const attrs = r.attrs ?? (i.attrs as Record<string, string> | undefined) ?? {};
      const subtype = r.subtype ?? str(i.subtype), option = r.option ?? str(i.option);
      const shelf = cat(r.seg)?.[1] ?? '';
      const fix = str((i.feedback as { fix?: unknown } | undefined)?.fix);
      // 맡길 때 적은 말: 새 옷은 옷 정보 아래에 덧붙이고, 수선은 바뀐 것(고친 점)을 강조해 보인다
      const notes = ([[i.mode === 'repair' ? '고친 점' : '요청 사항', str(i.memo)], ['고칠 점', fix]] as [string, string][]).filter(([, v]) => v);
      const floor = cat(r.seg)?.[2];
      const it = { seg: r.seg as Seg, attrs: { subtype } };
      return {
        type: 'product', title: r.name, src: imgUrl(r.image), before: r.before ? imgUrl(r.before) : undefined, shelf, applied: r.applied !== false, id: r.held ? undefined : r.clothes_id,
        ...(r.held ? { held: true } : {}), ...(i.mode === 'repair' ? { repair: true } : {}),
        attrs: ([
          ['대분류', floor ? `${floor}F ${ITEM_FLOORS.find(([f]) => f === floor)?.[1] ?? ''}` : '', by('category')],
          ['중분류', floor ? itemGroup(it).label : '', by('category')],
          ['소분류', floor ? subtypeLabel(it) || '미분류' : '', by('category')],
          ['옵션', option, by('option')],
          ...attrLabels(r.seg, subtype).map(([k, l]): [string, string, 'ai' | 'me'] => [l, attrs[k] ?? '', by(k)]),
        ] as [string, string, 'ai' | 'me'][]).filter(([, v]) => v),
        ...(notes.length ? { notes } : {}),
        // 옷 정보는 맡길 때와 같은 옷 정보 서식으로 보인다 (ProductCard)
        ...(r.seg ? { form: {
          name: r.name, seg: r.seg, subtype, option, attrs: Object.fromEntries(Object.entries(attrs).map(([k, v]) => [k, String(v ?? '')])),
          ai: owner ? ['category', 'option', ...Object.keys(attrs)].filter(k => !owner.has(k)) : [],
        } } : {}),
      };
    }
  }
  return undefined;
}

/** 옷장 점검의 한 문장을 표의 한 줄로. 옷 이름은 따로 보이므로 문장 첫머리의 옷 표시와 조사를 뗀다 */
export function checkupRow(line: string, nameOf: NameOf, summary?: CheckupSummary): CheckupRow {
  const [id, ...withIds] = markedIds(line);
  if (id == null) return { note: line };
  const head = /^\{\{\s*-?\d+\s*\}\}(은|는|이|가|을|를)?[,:]?\s+/;
  return { id, note: plainMarks(line.replace(head, ''), nameOf), count: summary?.favorites?.find(f => f.id === id)?.count, ...(withIds.length ? { withIds } : {}) };
}
/** 저장된 지난 답 버튼 줄인지 (모양이 다르면 버리고 버튼 없이 보인다) */
const isPicks = (v: unknown): v is Picks => !!v && Array.isArray((v as Picks).opts) && Array.isArray((v as Picks).on);
/** 저장된 말 한 줄을 말풍선으로 */
function storedMsg(m: ConsultMessageRow): Msg {
  const d = m.data as Record<string, unknown>;
  const at = hm(m.created_at);
  if (m.by === 'card') return { by: 'card', at, changes: (d.changes ?? []) as Extract<Msg, { by: 'card' }>['changes'], undone: !!d.undone };
  if (m.by === 'stylist') return { by: 'stylist', at, text: m.text, points: d.points as string[] | undefined, rows: d.rows as AskRow[] | undefined, groups: Array.isArray(d.groups) ? d.groups as Extract<Msg, { by: 'stylist' }>['groups'] : undefined, kept: Array.isArray(d.kept) ? d.kept as [string, AskRow[]][] : undefined, step: d.step as 'confirm' | undefined, sentAt: d.sentAt as string | undefined, fromJob: typeof d.fromJob === 'number' ? d.fromJob : undefined, intent: d.intent === 'bought' || d.intent === 'hold' ? d.intent : undefined, menu: typeof d.menu === 'string' ? d.menu : undefined, picks: isPicks(d.picks) ? d.picks : undefined, stages: Array.isArray(d.stages) ? d.stages as StageMark[] : undefined };
  return { by: 'me', at, text: m.text, attach: d.attach as Attach[] | undefined };
}

/**
 * 의뢰 한 건의 말풍선들. 맡길 때 저장한 대화(said)가 있으면 다시 만든 「내 말」 대신 그 대화를 보이고,
 * 그 안의 올린 사진에는 의뢰에 저장된 사진을 차례로 채운다 (브라우저의 임시 주소는 저장하지 않는다)
 */
function msgsOf(j: JobView, nameOf: NameOf, saved: ConsultMessageRow[] = []): Msg[] {
  // 고객 카드(답과 함께 알게 된 치수 · 취향)는 답 뒤에 둔다
  const card = (j.result as { card?: CardState } | null)?.card;
  const cardMsg: Msg[] = card ? [{ by: 'card', at: hm(j.updated_at), changes: card.changes as Extract<Msg, { by: 'card' }>['changes'], job: j.id, state: card.state }] : [];
  return [...talkOf(j, nameOf, saved), ...cardMsg];
}
/**
 * 사진 주소 없이 저장된 첨부에 의뢰의 사진을 채운다. 2026-12-26부터 올린 사진은 대화에 함께 저장하므로(Consult.tsx의 storeMsgs),
 * 링크의 사진과 그 전의 대화에만 쓴다. 링크는 주소가 같은 후보의 사진을, 올린 사진은 차례대로(후보 다음에 참고 사진) 채운다.
 * 사진을 바꿔 올려 빈자리가 더 많으면 마지막에 올린 것이 맡긴 사진이다
 */
export function fillPhotos(msgs: Msg[], j: JobView): Msg[] {
  const sent = sentSrc(j), cands = j.kind === 'compare' ? srcsOf(j) : sent ? [sent] : [], refs = refPhotosOf(j);
  const urls = j.kind === 'compare' ? (Array.isArray(j.input.candidates) ? j.input.candidates as { source_url?: string }[] : []).map(c => c.source_url) : [j.input.source_url as string | undefined];
  const blank = msgs.flatMap(m => (m.by === 'me' ? m.attach ?? [] : []).filter(a => (a.kind === 'photo' || a.pic) && !a.src));
  const src = new Map<Attach, string | undefined>(), used = new Set<number>();
  for (const a of blank) if (a.pic && a.url) { const k = urls.indexOf(a.url); if (k >= 0 && cands[k]) { src.set(a, cands[k]); used.add(k); } }
  const free = cands.filter((_, k) => !used.has(k)), photos = blank.filter(a => !a.pic);
  // 후보를 링크로 준 상담은 사진이 빠진 자리가 참고 사진뿐이다
  const fromRefs = photos.length <= refs.length;
  const rest = blank.filter(a => !src.has(a) && (a.pic || !fromRefs)), pool = fromRefs ? free : [...free, ...refs];
  if (fromRefs) photos.forEach((a, k) => src.set(a, refs[refs.length - photos.length + k]));
  rest.slice(Math.max(0, rest.length - pool.length)).forEach((a, k) => src.set(a, pool[k]));
  return msgs.map(m => (m.by === 'me' && m.attach ? { ...m, attach: m.attach.map(a => (src.get(a) ? { ...a, src: src.get(a) } : a)) } : m));
}
/** 그래도 빈 첨부는 다른 말에 남은 같은 사진으로 채운다: 같은 링크, 또는 찍은 때가 이름에 든 같은 파일 (「image」 같은 이름은 다른 사진일 수 있어 뺀다) */
const photoKey = (a: Attach) => a.kind === 'link' ? a.url : a.kind === 'photo' && /\d{6}/.test(a.label) ? a.label : undefined;
export function sharePhotos(talks: Talk[]): Talk[] {
  const all = talks.flatMap(t => t.msgs).flatMap(m => (m.by === 'me' ? m.attach ?? [] : [])), found = new Map<string, string>();
  for (const a of all) { const k = photoKey(a); if (k && a.src) found.set(k, a.src); }
  const fill = (a: Attach): Attach => { const s = a.src ? undefined : found.get(photoKey(a) ?? ''); return s ? { ...a, src: s } : a; };
  return talks.map(t => ({ ...t, msgs: t.msgs.map(m => (m.by === 'me' && m.attach?.some(a => fill(a) !== a) ? { ...m, attach: m.attach.map(fill) } : m)) }));
}
function talkOf(j: JobView, nameOf: NameOf, saved: ConsultMessageRow[]): Msg[] {
  const said = saidOf(j, nameOf);
  const me: Msg = { by: 'me', at: hm(j.created_at), text: said.text, attach: said.attach };
  // 상담에 묻기: 묻기 전까지 저장한 대화가 있으면 다시 만든 「내 말」 대신 그 대화
  if (saved.length && j.kind === 'question') return [...withPics(saved.map(storedMsg), j), ...talkOf(j, nameOf, []).slice(1).map(m => (m.by === 'dept' ? { ...m, viaSlip: true } : m))];
  if (saved.length) {
    const talk = fillPhotos(saved.map(storedMsg), j);
    const [, dispatch] = talkOf(j, nameOf, []);
    return [...withPics(talk, j), { ...dispatch, viaSlip: true } as Msg];
  }
  if (j.kind === 'question') {
    // 내 코디 평가는 아틀리에, 옷장 점검은 상담실이 보고 그 직원이 답한다: 의뢰서(준비 중) 뒤에 답
    const letter: Letter | null = j.input.mode === 'checkup' || j.input.mode === 'critique' ? j.input.mode : j.input.mode === 'shots' ? 'versus' : null;
    const start = logAt(j, 'start');
    const order: Msg[] = letter ? [{
      by: 'dept', at: hm(j.status === 'pending' || j.status === 'running' ? j.created_at : j.updated_at), dept: letter === 'checkup' ? 'private' : 'atelier', job: j.id, ask: askOf(j, nameOf), ...askPics(j), letter,
      state: j.status === 'pending' ? 'sent' : j.status === 'running' ? 'working' : 'done', sentAt: hm(j.created_at), startAt: start ? hm(start) : undefined, doneAt: doneAt(j),
    }] : [];
    // 착용컷 비교는 답 말풍선 대신 비교 카드로 (결과도 실패도 의뢰서 자리에서 보인다)
    if (letter === 'versus') {
      const failed = j.status === 'failed' ? j.error || '일을 마치지 못했어요. 잠시 뒤에 다시 부탁드려요.' : undefined;
      return [me, { ...order[0], ...(j.input.appeal ? { fromJob: (j.input.appeal as Appeal).of } : {}), result: versusResult(j, nameOf), ...(failed ? { failed } : {}) } as Msg];
    }
    if (j.status === 'done' && j.result) {
      const r = j.result as QuestionResult & { handoff?: { error?: string } };
      // items: 답에 나온 내 옷 (다음 질문에서 「방금 그 옷」 버튼이 된다)
      // sections: 내 코디 평가의 잘된 점 · 개선할 점 · 그 외, checkup: 옷장 점검의 표
      // wants: 옷장 점검의 비어 있는 자리에 있으면 좋을 옷 (구매 상담 버튼이 된다), of: 이어 물은 원래 의뢰 (다음 말도 그 결과에 이어진다)
      const ck = r.checkup;
      const parts = r.review ? [['잘된 점', r.review.good], ['개선할 점', r.review.improve], ['그 외', r.review.etc]] as [string, string[]][]
        : undefined;
      // 옷장 점검은 글 대신 표로 보인다 (CheckupCard)
      const summary = j.input.summary as CheckupSummary | undefined;
      const checkup: CheckupTable | undefined = ck && {
        worn: ck.worn.map(p => checkupRow(p, nameOf, summary)), idle: ck.idle.map(p => checkupRow(p, nameOf)),
        gaps: ck.gaps.map(g => ({ want: g.want, why: plainMarks(g.why, nameOf) })), ...(summary?.categories ? { summary } : {}),
      };
      const sections = parts?.filter(([, xs]) => xs.length).map(([k, xs]): [string, string[]] => [k, xs.map(p => plainMarks(p, nameOf))]);
      const ask = j.input.ask as CritiqueAsk | undefined;
      const offer: Offer | undefined = r.picks?.length ? { picks: r.picks.map(p => ({ ...p, why: plainMarks(p.why, nameOf) })), ...(ask?.item_ids ? { asked: ask.item_ids } : {}), ...(ask?.slot ? { slot: ask.slot } : {}) } : undefined;
      const wants = ck?.gaps.map(g => g.want);
      const of = Number(j.input.parent_id) || undefined;
      // suggest: 새로 사기를 권한 옷 (답 아래 제안 카드, 이슈 #293)
      const suggest = r.suggest?.map(g => ({ ...g, why: plainMarks(g.why, nameOf) }));
      const answer: Msg = { by: 'stylist', at: hm(j.updated_at), text: plainMarks(r.answer, nameOf), points: r.points?.map(p => plainMarks(p, nameOf)), job: j.id, answer: true, items: r.item_ids, ...(sections?.length || j.input.mode === 'critique' ? { sections: sections ?? [] } : {}), ...(offer ? { offer } : {}), ...(checkup ? { checkup } : {}), ...(wants?.length ? { wants } : {}), ...(suggest?.length ? { suggest } : {}), ...(of ? { of } : {}) };
      // 대화 중 맡기기가 안 됐으면 까닭을 덧붙인다 (맡긴 의뢰는 같은 상담에 따로 보인다)
      const fail: Msg[] = r.handoff?.error ? [{ by: 'stylist', at: hm(j.updated_at), text: `맡기지 못했어요. ${r.handoff.error}`, answer: true, ...(of ? { of } : {}) }] : [];
      return [me, ...order, answer, ...fail];
    }
    if (j.status === 'failed') return [me, ...order, { by: 'stylist', at: hm(j.updated_at), text: '답장을 준비하지 못했어요.', failed: j.error || '일을 마치지 못했어요. 잠시 뒤에 다시 부탁드려요.', job: j.id }];
    return [me, ...(letter ? order : [{ by: 'typing', at: hm(j.created_at) } as Msg])];
  }
  const dept = DEPT_OF[j.kind]!;
  const result = resultOf(j, nameOf);
  const start = logAt(j, 'start');
  const dispatch: Msg = {
    by: 'dept', at: hm(j.status === 'pending' || j.status === 'running' ? j.created_at : j.updated_at), dept, job: j.id, ask: askOf(j, nameOf), ...askPics(j),
    state: j.status === 'pending' ? 'sent' : j.status === 'running' ? 'working' : 'done',
    sentAt: hm(j.created_at), startAt: start ? hm(start) : undefined, doneAt: doneAt(j), result, repair: j.kind === 'pressing' && j.input.mode === 'repair',
    ...(j.kind === 'purchase' && j.input.appeal ? { fromJob: (j.input.appeal as Appeal).of } : {}),
    // 결과 없이 실패한 의뢰: 까닭과 다시 맡기기
    failed: j.status === 'failed' && !result ? j.error || '일을 마치지 못했어요. 잠시 뒤에 다시 부탁드려요.' : undefined,
    // 수선 요청이 옷 정보와 부딪혀 멈춤: 「옷 정보도 고치고 다시 맡기기」를 함께 둔다
    ...(j.status === 'failed' && Array.isArray(j.input.conflict) && j.input.conflict.length ? { conflict: true } : {}),
  };
  return [me, dispatch];
}

/** 상품컷 다시 작업의 고칠 사진: 처음부터(fresh)는 원본 사진, 이어서(continue)는 수선한 사진(수선) · 새로 만든 사진(새 옷) */
export const redoBase = (repair: boolean, how?: string) => how === 'continue' ? (repair ? '수선한 사진' : '새로 만든 사진') : '원본 사진';

/**
 * 의뢰 한 건이 대화에 놓이는 자리들. 다시 맡긴 의뢰(input.past)는 지난 결과를 그때 자리에 그대로 두고(redone),
 * 다시 맡긴 것은 그 시각에 새 의뢰서로 이어 보인다
 */
function entriesOf(j: JobView, nameOf: NameOf, saved: ConsultMessageRow[]): [number, Msg[]][] {
  const time = (iso: string) => new Date(iso).getTime();
  const past = Array.isArray(j.input.past) ? j.input.past as PastRound[] : [];
  if (!past.length) return [[time(j.created_at), msgsOf(j, nameOf, saved)]];
  const again = (r: PastRound): AskRow[] => r.error != null ? [r.fix ? ['요청 사항', r.fix] : ['방법', '다시 맡기기']]
    : ([j.kind === 'pressing' ? ['고칠 사진', redoBase(j.input.mode === 'repair', r.how)] : ['고칠 방법', r.how === 'continue' ? '지난 사진 다듬기' : '새로 찍기'], ['고칠 점', r.fix.replace(/\n/g, ' · ')]] as AskRow[]).filter(([, v]) => v);
  // 이어서 고치는 의뢰서에는 그 사진을 함께 보인다 (상품컷을 처음부터 다시 만들면 이름만)
  const againPics = (r: PastRound) => r.error == null && typeof r.result.image === 'string' && (j.kind !== 'pressing' || r.how === 'continue') ? [imgUrl(r.result.image)] : undefined;
  const round = (k: number): [number, Msg[]] => {
    const last = k === past.length;
    // 진행 시각은 그 차례에 남은 기록만 본다 (log는 다시 맡긴 것까지 한 줄로 쌓인다)
    const log = Array.isArray(j.input.log) ? (j.input.log as JobLog[]).filter(l => (!k || time(l.at) >= time(past[k - 1].again)) && (last || time(l.at) < time(past[k].again))) : undefined;
    const own = log ? { ...j, input: { ...j.input, log } } : j;
    const v: JobView = last ? own : { ...own, status: past[k].failed ? 'failed' : 'done', result: past[k].error != null ? null : past[k].result, error: past[k].error ?? '', updated_at: past[k].at };
    const msgs = msgsOf(v, nameOf, k === 0 ? saved : []).map((m): Msg => {
      if (m.by !== 'dept') return m;
      // 그대로 쓰기로 고른 확인 필요 결과(how: use)는 「다시 맡김」이 아니라 「이 사진으로 정함」으로 남긴다
      const used = !last && past[k].how === 'use' && m.result?.type === 'review';
      const result = !last && m.result && (m.result.type === 'review' || m.result.type === 'product' || m.result.type === 'photo') ? { ...m.result, redone: true, ...(used ? { used: true } : {}) } : m.result;
      // 다시 맡긴 실패에는 다시 맡기기 버튼을 두지 않는다
      const retried = !last && m.failed ? { retried: true } : {};
      if (k === 0) return { ...m, result, ...retried };
      // 고른 사진: 새 의뢰가 아니므로 의뢰서 · 진행 말풍선 없이 결과만 그 아래에 둔다
      if (past[k - 1].how === 'use') return { ...m, result, ...retried, viaSlip: true, picked: true, ask: [], sentAt: hm(past[k - 1].again) };
      return { ...m, result, ...retried, again: true, viaSlip: false, ask: again(past[k - 1]), pics: againPics(past[k - 1]), picIds: undefined, shot: undefined, sentAt: hm(past[k - 1].again) };
    });
    return [time(k === 0 ? j.created_at : past[k - 1].again), k === 0 ? msgs : msgs.filter(m => m.by !== 'me')];
  };
  return Array.from({ length: past.length + 1 }, (_, k) => round(k));
}

/** 코디 추천의 차수: 한 상담 안에서 아틀리에에 맡긴 순서 */
function numberRounds(msgs: Msg[]) {
  let n = 0;
  return msgs.map(m => (m.by === 'dept' && m.dept === 'atelier' && !m.letter ? { ...m, round: ++n } : m));
}

/** 요청 목록을 상담 목록으로 (최근에 움직인 상담이 위) */
/**
 * 요청 목록과 저장된 상담을 상담 목록으로 (최근에 움직인 상담이 위).
 * 상담 표가 없으면(consults가 비면) 1단계처럼 요청만으로 묶는다
 */
export function talksFromJobs(jobs: JobView[], nameOf: NameOf, consults: ConsultView[] = [], now = Date.now()): Talk[] {
  const byId = new Map(jobs.map(j => [j.id, j]));
  const groups = new Map<number, JobView[]>();
  for (const j of [...jobs].sort((a, b) => a.id - b.id)) {
    if (hidden(j)) continue;
    const c = consultOf(j, byId);
    groups.set(c, [...(groups.get(c) ?? []), j]);
  }
  const stored = new Map(consults.map(c => [c.id, c]));
  const ids = new Set([...groups.keys(), ...consults.filter(c => c.messages.length).map(c => c.id)]);
  const time = (iso: string) => new Date(iso).getTime();
  const talks = [...ids].map((id): Talk & { last: number } => {
    const js = groups.get(id) ?? [];
    const c = stored.get(id);
    const msgs = c?.messages ?? [];
    const jobIds = new Set(js.map(j => j.id));
    // 의뢰와 함께 맡긴 말은 그 의뢰 자리에, 나머지 말은 그 말의 시각에 놓는다
    const entries: [number, Msg[]][] = [
      ...js.flatMap(j => entriesOf(j, nameOf, msgs.filter(m => m.job_id === j.id))),
      ...msgs.filter(m => !m.job_id || !jobIds.has(m.job_id)).map((m): [number, Msg[]] => [time(m.created_at), [storedMsg(m)]]),
    ].sort((a, b) => a[0] - b[0]);
    const firstMe = msgs.find(m => m.by === 'me')?.text ?? '';
    const times = [...js.map(j => time(j.updated_at)), ...msgs.map(m => time(m.created_at)), ...(c ? [time(c.updated_at)] : [])];
    const last = Math.max(...times);
    const started = Math.min(...js.map(j => time(j.created_at)), ...msgs.map(m => time(m.created_at)));
    return {
      id, title: c?.title || (js[0] ? titleOf(js[0]) : firstMe ? clip(firstMe, 16) : '새 상담'),
      updated: ago(new Date(last).toISOString(), now), started: day(new Date(started).toISOString()), live: true,
      msgs: numberRounds(entries.flatMap(([, m]) => m)), jobs: js.map(j => j.id),
      stylist: c?.stylist ? readStylist(c.stylist) : undefined, saved: msgs.length ? Math.max(...msgs.map(m => m.id)) : 0, last,
    };
  });
  return sharePhotos(talks.sort((a, b) => b.last - a.last).map(t => { const { last, ...talk } = t; void last; return talk; }));
}
