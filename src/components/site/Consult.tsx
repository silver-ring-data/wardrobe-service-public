'use client';
// 컨시어지 상담 시안 (최종 방향). 담당 스타일리스트와 편하게 대화하고, 정해진 일은 부서에 의뢰해 받아 온다.
// 참고한 것: 카카오톡 채널(바로연결 버튼 · 하단 메뉴 · 캐러셀 · 상담 가능 시간), Apple Messages for Business(목록 고르기 · 링크 미리보기),
// Stitch Fix(옷마다 남기는 피드백), Intercom(한 번 답한 값을 기억), Amazon Rufus(답 뒤에 이어서 할 말 제안).
// 결과물 카드와 옵션 서식은 ConsultParts.tsx.
// live가 있으면 실제 요청(ai_jobs)을 상담으로 보이고(consult-jobs.ts) 맡기면 실제로 의뢰한다. 없으면 예시 상담만 쓰며 저장하지 않는다(/ai/letters).
import { useCallback, Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { useRouter } from 'next/navigation';
import type { Item } from '@/lib/wardrobe';
import { josa } from '@/lib/josa';
import { FitPhoto } from '@/components/wardrobe/ProductImage';
import { KindIcon, type KIND_ICON } from './KindIcon';
import { LookBoard } from './LookBoard';
import { KEYS, readLS, writeLS } from '@/components/wardrobe/storage';
import { STYLISTS, STYLIST_AXES, axisLabel, readMemory, readStylist, sameStylist, type Stylist } from '@/lib/stylist';
import { getLookDays, listLooks, saveLook, registerItem, setLookDay, updateItem, type Look } from '@/app/actions';
import { isDate, todayKst } from '@/lib/look-days';
import { readLink } from '@/app/ai-actions';
import { previewPlans, previewWeather } from '@/app/ai-job-actions';
import { holdPressingJob, rejudgeHeldItem } from '@/app/hold-actions';
import { isCandidate, isCandidateId, jobOfCandidate } from '@/lib/candidate';
import { PressEditForm } from './PressEditForm';
import { SAY_MAX } from '@/lib/say-limits';
import { sayDay, saySize, wantsLook } from '@/lib/say-read';
import { regionOf } from '@/lib/region';
import { ASKED, clearParked, parkConsult, peekParked, takeConciergeAsk, takeDayAsk, type ConciergeAsk, type DayAsk } from '@/lib/consult-return';
import type { PressEdit, PressingResult, Suggest } from '@/lib/ai-jobs';
import { CRITIQUE_LABEL, FIND_SLOTS, FIT_MAX, withCritiquePick, type CritiqueAsk, type CritiquePick } from '@/lib/critique-ask';
import { cat, CATS, colorOf, floorOf, isBagSeg, ITEM_FLOORS, itemGroup, subtypeLabel, type Seg } from '@/lib/wardrobe';
import { archiveConsultAction, createGroupAction, deleteConsultAction, deleteGroupAction, moveToGroupAction, renameGroupAction } from '@/app/ai-job-actions';
import { editPressingJob } from '@/app/ai-job-actions';
import { addSampleClothes } from '@/app/sample-actions';
import { SAMPLES, sampleKeyOf, type Sample } from '@/lib/samples';
import { TOUR, isTourShot, roomPath, tellTour, tourShot, type StoryStep } from '@/lib/tour';
import { tourAdd, tourHang } from './tour-story';
import { acceptAttemptJob, requestShotFix, requestShotVersus, appealPurchase, appealVersus, buyHeldItem, applyPressingJob, askConcierge, deleteAiJob, holdCandidateJob, repressAiJob, resolveConflictJob, requestCompare, requestLookImage, requestOutfit, requestPurchase, requestRepair, retryAiJob, retryWithFixJob, saveConsultMessages, saveConsultPhotos, saveShotToLookbook, setConsultStylistAction, settleCardAction, type AiStatus, type JobView } from '@/app/ai-job-actions';
import type { ConsultView, NewMessage } from '@/lib/consults';
import { announceJobs, SEEN_EVENT } from './ConciergeBell';
import { awaitClip, CLIP_TAB } from '@/lib/clip-relay';
import { isOwnPage, OWN_PAGE_MSG, type Clip } from '@/lib/clip';
import { attrLabels } from '@/lib/styling-fields';
import { measureFields } from '@/lib/measures';
import { askConfirm } from './ConfirmDialog';
import { FILLS, fillLabel, type Extra, type Fill } from '@/lib/example-items';
import { paletteOf } from '@/lib/palettes';
import { Tints, TintForm } from './TintForm';
import { appealSaid, CHECKUP_SAID, DEEP_SAID, redoBase, candPhotosOf, talksFromJobs } from './consult-jobs';
import { BUY_PHOTO_MAX, CAND_PHOTO_MAX, mergeable } from '@/lib/ref-photos';
import { handedIn, lastPast, type Handing } from './handing';
import { CHECKUP_FOCUS, checkupSummary, computeInsights, checkupFocusLabel, checkupFocusSaid, type CheckupFocus } from '@/lib/insights';
import { ConsultStage, type ShelfItem, type StageLog } from './ConsultStage';
import { ConsultTabs, type TabStep, type TaskTab } from './ConsultTabs';
import { ClientCard } from './ClientCard';
import type { CardProfile } from '@/lib/card-profile';
import type { DayPlans, Plan } from '@/lib/calendar';
import { AppealForm, bestLook, CheckupCard, DEEP_LABELS, deepChecks, OPINION, OVERLAP, type CheckupTable, DEPTS, ExtraChip, InfoForm, infoSum, infoTabRows, withInfoRows, Lines, ResultCard, SHORT, ShotForm, TabSummary, resultPic, resultSay, resultTitle, type CardActions, type Dept, type InfoSeed, type InfoValues, type Next, type ProductForm, type Chosen, type ProtoItem, type Result } from './ConsultParts';
import { shotRows, shotSum, shotTabs, type ShotOpt } from '@/lib/shot-rows';

export type { ProtoItem } from './ConsultParts';

/**
 * 첨부. 링크는 미리보기(제목 · 사진 · 주소)로, Styling room 코디는 작은 배치로 보인다.
 * 실제 의뢰에 쓰는 값: 내 옷 id(id · ids), 올린 사진(file), 상품 링크(url).
 * choices는 「옷장에 담기」가 가져온 사진 후보(보내기 전에 대표를 고른다), pic은 저장할 때 바깥 사진 주소를 빼고 의뢰의 사진으로 채운다는 표시
 */
export type Attach = { kind: 'photo' | 'link' | 'item' | 'look'; label: string; src?: string; site?: string; ids?: number[]; id?: number; file?: File; url?: string; extras?: Extra[]; choices?: string[]; pic?: boolean; note?: string; /** 구매 상담 후보의 다른 사진 (다른 각도 · 사이즈표 · 상품 정보 캡처) */ pics?: Attach[]; /** 몇 번째로 올린 후보인지. 함께 올린 사진은 번호가 같다 */ lot?: number };

type FlowKey = 'atelier' | 'studio' | 'shotfix' | 'critique' | 'versus' | 'private' | 'pressing' | 'repair' | 'details' | 'checkup';
type StepKind = 'scene' | 'base' | 'look' | 'source' | 'cand' | 'product' | 'shot' | 'info' | 'mine' | 'note' | 'fill' | 'ref' | 'purpose' | 'more' | 'add' | 'change' | 'etc' | 'combo' | 'pinfo' | 'buy' | 'focus' | 'pickshot' | 'shots' | 'tint';

/** 일마다 꼭 물을 것(need)과 원하면 더하는 것(opt). 꼭 물을 것만 하나씩 묻고, 더할 것은 확인할 때 버튼으로 권한다 */
/** 대화에서 결과 말풍선이 이만큼 보이면 열어 본 것으로 친다 (ms) */
const SEEN_MS = 2500;
/** 문 앞 상자로 보일 새 결과의 기한 (일). 확인 표시는 브라우저마다 따로라, 기한이 없으면 다른 브라우저에서 예전 결과가 모두 새것으로 쌓인다 */
const FRESH_DAYS = 7;
const FLOWS: Record<FlowKey, { label: string; dept: Dept; need: StepKind[]; opt: StepKind[]; ex: string }> = {
  // 먼저 구경용 샘플인지 실제로 입을 코디인지 묻는다. 샘플이면 입을 자리를 묻지 않는다.
  // 꼭 넣을 옷(여러 벌)과 나머지 자리 채우기는 한 물음에서 함께 정한다
  // 옷은 단계별로 정한다: 꼭 넣을 옷 → 나머지 자리 → 색 조합 → 요청 사항
  atelier: { label: '코디 추천', dept: 'atelier', need: ['purpose', 'scene', 'base', 'fill', 'tint', 'etc'], opt: [], ex: '토요일 데이트에 뭐 입을까요?' },
  // 착용컷은 옷 구성(입힐 코디)과 촬영 조건(배경 등)을 꼭 묻는다
  studio: { label: '착용컷', dept: 'studio', need: ['look', 'shot', 'etc'], opt: [], ex: '이 코디 입은 모습이 보고 싶어요' },
  // 받은 착용컷이나 갤러리 착용컷을 골라 고칠 점만 반영한다 (그 착용컷을 기준 사진으로, 촬영 조건 · 옷은 그 착용컷의 것을 이어 쓴다)
  shotfix: { label: '착용컷 수정', dept: 'studio', need: ['pickshot', 'note'], opt: [], ex: '지난 착용컷에서 가방 크기만 고쳐 주세요' },
  // 내가 정한 코디를 스타일링 아틀리에가 봐 준다 (추천이 아니라 평가. 답은 담당이 편지로 전한다)
  critique: { label: '코디 평가', dept: 'atelier', need: ['look', 'etc'], opt: [], ex: '이 코디 어때요? 봐 주세요' },
  // 이미 찍은 착용컷 2~3장을 골라 견준다 (새로 찍지 않는다). 코디를 보는 일이라 아틀리에가 맡는다 (2026-12-19 주인)
  versus: { label: '착용컷 비교', dept: 'atelier', need: ['shots', 'etc'], opt: [], ex: '이 착용컷들 중에 뭐가 나은지 봐 주세요' },
  // 옷을 받은 뒤 구매 목적 · 고민을 한 번만 묻는다. 고르는 목록은 두지 않고 「따로 없어요 · 직접 적을게요」로 받는다 (2026-12-25 주인).
  // 요청 사항도 같은 글에 적으므로 따로 묻지 않는다. 가격 · 참고 링크 · 후보는 확인 전표에서 더한다
  private: { label: '구매 상담', dept: 'private', need: ['source', 'buy'], opt: ['cand', 'product', 'ref'], ex: '이 재킷 살까 말까 고민돼요' },
  // 첫 사진으로 상품컷을 만들고, 더한 사진(사이즈표 · 다른 각도)은 정보를 채우는 데 참고한다
  // 프레싱 룸에 요청할 점은 마지막에 한 번만 묻는다
  pressing: { label: '옷 추가', dept: 'pressing', need: ['source', 'info', 'etc'], opt: ['more'], ex: '새로 산 옷 등록해 주세요' },
  repair: { label: '옷 수선', dept: 'pressing', need: ['mine', 'note'], opt: [], ex: '상품컷 색이 실제보다 어두워요' },
  // 옷의 정보(이름 · 분류 · 사이즈 · 색 · 소재)만 고친다. 상품컷의 모양을 바꾸는 수선과 달리 작업실에 맡기지 않고 바로 저장한다
  details: { label: '옷 정보 수정', dept: 'pressing', need: ['mine'], opt: [], ex: '이 바지 사이즈 정보 고쳐 주세요' },
  // 점검 목적(계절 · 쓰임 · 전체)에 맞게 옷장을 돌아보고 다음을 제안받는다. 프라이빗 상담실이 옷장 기록 숫자와 함께 보고 직접 답한다
  // (비어 있는 자리가 구매 상담으로 이어지므로 상담실 부엉이가 맡는다, 2026-12-19 주인. 예전에는 아틀리에)
  checkup: { label: '옷장 점검', dept: 'private', need: ['focus', 'etc'], opt: [], ex: '이번 계절 옷장 한번 봐 주세요' },
};
/** 매장 안내의 구매 상담에서 사진 대신 고르는 샘플 옷 */
const TOUR_CANDS = ['outer-trench-beige', 'top-knit-ivory'];
const NEXT_ASK = '다음엔 무엇을 도와드릴까요?';
/** 요청 사항 입력 칸의 연한 예시 글 (주인이 실제로 적었던 말을 다듬은 것) */
const NOTE_EXAMPLE: Partial<Record<FlowKey, string>> = {
  private: '예: 비슷한 코트가 있어서 고민돼요. 가격은 32만 원이에요',
  atelier: '예: 오래 걸어도 편한 신발로 맞춰 주세요', checkup: '예: 출근 옷이 늘 부족해요', versus: '예: 토요일 전시회에 입을 거예요. 어느 쪽이 더 단정해 보여요?',
  pressing: '예: 지금은 중청 느낌인데, 진청 느낌으로 바꿔 주세요', studio: '예: 가방은 어깨에 멘 모습으로 찍어 주세요',
};
/** 상담 목록 수첩의 칸: 상담 목록 · 모든 상담에서 받은 결과 */
const BOOK_TABS = [['talks', '상담 목록'], ['results', '받은 결과']] as const;
/** 처음 기능 메뉴: 맡을 작업실마다 한 열, 무대의 문 순서(프레싱 룸 · 아틀리에 · 스튜디오 · 상담실)대로. 옷 정보 수정은 작업실에 맡기지 않고 바로 저장하지만 옷을 다루는 프레싱 룸 열에 둔다 */
/** soon: 아직 맡을 수 없는 일의 이름. 누를 수 없는 버튼에 「준비 중」을 붙여 보인다 */
/** icon: 아치 카드에 다는 작업실 표식. 무대의 문에 그린 것과 같은 도안이다 */
const FLOW_GROUPS: { dept: Dept; icon: keyof typeof KIND_ICON; keys: FlowKey[]; soon?: string[] }[] = [
  { dept: 'pressing', icon: 'pressing', keys: ['pressing', 'repair', 'details'] },
  { dept: 'atelier', icon: 'outfit', keys: ['atelier', 'critique', 'versus'] },
  { dept: 'studio', icon: 'look_image', keys: ['studio', 'shotfix'] },
  { dept: 'private', icon: 'purchase', keys: ['private', 'checkup'], soon: ['상품 찾기'] },
];
/**
 * 기능 메뉴. 작업실마다 표식을 단 아치 카드 한 장에 할 일의 이름을 세로로 늘어놓는다. 첫 화면 · 대화 속 메뉴가 같은 모양이다.
 * chosen: 이미 고른 일. 그 이름에 밑줄을 긋고 나머지는 흐리게 둔다
 */
function FlowMenu({ pick, ask, chosen }: { pick: (k: FlowKey) => void; ask: () => void; chosen?: string }) {
  return (
    <div className="flow-menu" data-done={chosen ? true : undefined}>
      {FLOW_GROUPS.map(g => (
        <div key={g.dept} className="flow-group">
          <div className="board-dept"><KindIcon kind={g.icon} /><span>{DEPTS[g.dept].no}</span><b>{DEPTS[g.dept].ko}</b></div>
          {g.keys.map(k => <button key={k} type="button" title={`「${FLOWS[k].ex}」`} disabled={!!chosen} aria-pressed={chosen ? chosen === k : undefined} onClick={() => pick(k)}><span>{FLOWS[k].label}</span></button>)}
          {g.soon?.map(label => <button key={label} type="button" disabled>{label}<small>준비 중</small></button>)}
        </div>
      ))}
      {!chosen && <div className="flow-foot">
        <button type="button" className="flow-ask" onClick={ask}>그 밖의 것은 편하게 물어보세요</button>
      </div>}
    </div>
  );
}
/** 코디 추천의 채우기: 넣을 옷 말고 나머지를 무엇으로 채울지 */
/** 코디 추천의 조합 (변경 목록에서는 「옷 구성」 하나로 묶는다) */
const COMBO = new Set<StepKind>(['base', 'fill']);
/** 채우기를 고른 뒤의 선택지: 코디 추천은 안 입던 옷 살리기, 착용컷은 없는 옷으로만이 있다 */
const MORE_FILLS: Record<'atelier' | 'studio', Fill[]> = { atelier: ['wardrobe', 'fresh', 'mixed'], studio: ['wardrobe', 'example', 'mixed'] };
/** 예전 이름으로 남은 「채우기」 줄을 되살릴 때 쓴다 */
const OLD_FILLS: Record<string, Fill> = { '내 옷으로만': 'wardrobe', '안 쓰던 옷 살리기': 'fresh', '새 옷도 제안': 'mixed', '넣을 옷만': 'none' };
/** 구매 상담의 목적 · 고민: 손님이 적은 글 하나. 따로 없으면 빈 글이다 */
type BuyNeed = { said: string };
const BUY_ROW = '목적 · 고민', BUY_NONE = '따로 없음';
/** 예전 전표 · 의뢰의 항목 이름 (2026-12-25까지 목적과 걸리는 점을 목록에서 골랐다) */
const OLD_BUY_ROWS = ['구매 목적', '사려는 까닭', '지금 마음', '걸리는 점'];
/** 목적 · 고민 한 줄 (확인 전표 행과 작업자에게 보내는 메모에 같이 쓴다) */
const buyRows = (b?: BuyNeed): AskRow[] => (b ? [[BUY_ROW, b.said || BUY_NONE]] : []);
/** 확인 전표에 적힌 목적 · 고민을 되살린다 (같은 상담에서 후보를 더할 때 다시 묻지 않는다) */
const buyFrom = (rows: AskRow[]): BuyNeed | undefined => {
  const mine = rows.filter(([k]) => k === BUY_ROW || OLD_BUY_ROWS.includes(k));
  return mine.length ? { said: mine.map(([, v]) => v).filter(v => v !== BUY_NONE && !/^딱히 없/.test(v)).join(' / ') } : undefined;
};
/** 심층 분석에서 여러 개 고르는 줄. none이 있으면 고르지 않고 넘어가는 버튼 */
function DeepPick({ options, none, onDone }: { options: { label: string; img?: string }[]; none?: string; onDone: (at: number[]) => void }) {
  const [on, setOn] = useState<number[]>([]);
  return (
    <div className="quick" data-act="deep">
      {options.map((o, k) => <button key={k} type="button" aria-pressed={on.includes(k)} onClick={() => setOn(xs => xs.includes(k) ? xs.filter(x => x !== k) : [...xs, k])}>{o.img && <img src={o.img} alt="" />}{o.label}</button>)}
      {none && <button type="button" onClick={() => onDone([])}>{none}</button>}
      <button type="button" className="strong" disabled={!on.length} onClick={() => onDone([...on].sort((a, b) => a - b))}>다 골랐어요</button>
    </div>
  );
}
/** 후보마다 가격 · 특이사항 한 줄 (구매 상담의 후보 비교). 적어 둔 메모로 채워 열고, 비운 칸은 메모를 지운다 */
function CandNotes({ cands, onDone }: { cands: Attach[]; onDone: (notes: string[]) => void }) {
  const [v, setV] = useState(() => cands.map(c => c.note ?? ''));
  return (
    <div className="prod-quick cand-notes">
      {cands.map((c, k) => <label key={k} className="wide">후보 {k + 1} · {short(c.label)}<input value={v[k]} maxLength={100} onChange={e => setV(x => x.map((y, j) => (j === k ? e.target.value : y)))} placeholder="32만 원 · 세일이 오늘까지예요" /></label>)}
      <button type="button" className="strong" onClick={() => onDone(v.map(x => x.trim()))}>붙이기</button>
    </div>
  );
}
const QUESTION: Record<StepKind, string> = {
  add: '무엇을 추가할까요?',
  change: '무엇을 변경할까요?',
  purpose: '어떤 코디인가요? 그냥 구경하시면 날짜 · 자리를 묻지 않고 어울리는 조합만 보여 드려요.',
  scene: '어떤 자리에 입으세요? 여러 개 고르셔도 돼요.',
  more: '사이즈표나 다른 각도에서 찍은 사진을 붙여 주세요. 첫 사진으로 상품컷을 만들고, 나머지는 정보를 채우는 데 참고할게요. 4장까지 받을게요.',
  fill: '나머지 자리는 무엇으로 채울까요?',
  base: '꼭 입고 싶은 옷을 옷장에서 Styling room에 담아 오세요. 담아 오시면 이 상담에서 바로 보여 드려요.',
  tint: '원하시는 색 조합이 있으세요?',
  combo: '옷 구성에서 무엇을 바꿀까요?',
  buy: '구매 목적이나 고민되는 점이 있으세요? 적어 주시면 그 점을 중심으로 봐 드릴게요. 가격이나 입을 자리를 함께 적으셔도 되고, 사이즈표나 상품 정보를 캡처한 사진을 붙이셔도 돼요.',
  pinfo: '더 알려 주실 정보가 있으세요? 가격 · 예산 같은 추가 정보나 같은 옷의 후기 링크, 비교할 후보를 주시면 함께 봐 드려요.',
  etc: '스타일링 아틀리에에 요청하실 점이 있으세요?',
  look: '어떤 코디로 찍을까요? 저장한 코디나 Styling room의 옷을 쓰시거나 직접 맞추셔도 돼요. 아직 정한 코디가 없으면 코디 추천부터 받아 보세요.',
  source: '어떤 옷인지 사진이나 링크로 보여 주세요.',
  cand: '견줄 옷을 더하거나 빼 주세요. 10개까지 함께 봐 드릴게요.',
  product: '가격 · 예산 · 특이사항 같은 추가 정보를 적어 주세요.',
  ref: '같은 옷으로 보이는 다른 판매 글이나 후기가 있으면 링크로 보여 주세요. 후보로 세지 않고 실측 · 소재를 보는 근거로만 쓸게요.',
  shot: '어떻게 찍어 드릴까요? 지난번 조건으로 찍거나 새로 정하실 수 있어요.',
  info: '옷 정보를 넣을까요? 넣지 않으시면 프레싱 룸이 사진을 보고 채워 드려요.',
  mine: '어떤 옷을 손봐 드릴까요?',
  note: '어떤 점을 고쳐 드릴까요? 편하게 적어 주세요.',
  focus: '어떤 목적으로 점검할까요?',
  pickshot: '어떤 착용컷을 고쳐 드릴까요? 이 상담에서 받은 착용컷이나 갤러리의 착용컷에서 골라 주세요.',
  shots: '어떤 착용컷을 비교해 드릴까요? 두세 장 골라 주세요.',
};
/** 더할 것의 이름 (「무엇을 추가할까요?」 · 이미 적은 것은 「무엇을 변경할까요?」에도 나온다) */
const OPT_LABEL: Partial<Record<StepKind, string>> = { fill: '나머지 자리', base: '꼭 넣을 옷', shot: '촬영 조건', cand: '후보', product: '추가 정보', ref: '참고 링크', info: '옷 정보', more: '사진' };
/** 「변경」 안에서 더할 것의 버튼 이름 (바꿀 칸과 구별되게 「더 붙이기 · 추가」로 적는다) */
const ADD_LABEL: Partial<Record<StepKind, string>> = { cand: '후보 추가', product: '추가 정보 적기', ref: '참고 링크 추가' };
/** 다시 적으면 바뀌는 더할 것 (이미 적었으면 변경에 나온다) */
const OPT_CHANGE = new Set<StepKind>(['fill', 'shot', 'product', 'info']);
/** 「내용 추가 및 수정」에서 다시 고를 수 있는 꼭 물을 칸 (그 칸을 비우고 다시 묻는다) */
const EDIT_LABEL: Partial<Record<StepKind, string>> = { buy: '목적 · 고민', purpose: '용도', scene: '입을 자리', base: '넣을 옷', fill: '채우기', tint: '색 조합', etc: '요청 사항', shot: '촬영 조건', look: '입힐 코디', source: '옷 사진', info: '옷 정보', mine: '고칠 옷', note: '고칠 점', pickshot: '고칠 착용컷', shots: '비교할 착용컷', focus: '점검 목적' };
/** 더할 것 버튼을 눌렀을 때 내 말풍선에 남는 말 */
const OPT_SAY: Partial<Record<StepKind, string>> = { fill: '나머지 자리를 정할게요.', base: '꼭 넣고 싶은 옷이 있어요.', shot: '촬영 조건을 정할게요.', cand: '다른 후보도 있어요.', product: '추가 정보를 적을게요.', ref: '같은 옷으로 보이는 글이 있어요.', info: '정보를 적을게요.', more: '사진을 더 붙일게요.' };
/** 입을 자리: 대표 행사만 버튼으로, 나머지는 메모로 적는다. 날씨는 앱이 날짜 · 장소로 찾는다(src/lib/weather.ts) */
const EVENTS = ['출근', '데이트', '하객', '모임', '여행', '면접'];
/** 오늘부터 n일 뒤 (브라우저 날짜, YYYY-MM-DD) */
const isoDay = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE'); };
/** 이번 주말(토요일, 오늘이 토 · 일이면 오늘) */
const weekendDay = () => { const g = new Date().getDay(); return isoDay(g === 0 ? 0 : 6 - g); };
/** 착용컷을 걸 날: 상담 전표에서 읽은 입을 날, 옷을 맞춘 일정의 시작 시각, 메모 */
type WearDay = { date: string; plan?: string; memo?: string };
/** 버튼에 적는 짧은 날짜: 12월 19일 */
const shortDay = (iso: string) => `${Number(iso.slice(5, 7))}월 ${Number(iso.slice(8))}일`;
/** 11월 29일 (토) */
const dayLabel = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' });
type Scene = { events: string[]; date: string; place: string; memo: string; plans: string[] };
/** 달력 일정 한 줄: 「14:00 결혼식 · 서울 강남구」 */
const planLine = (p: Plan) => [`${p.time} ${p.title}`, p.place].filter(Boolean).join(' · ');
/** 확인 전표의 「일정」 한 칸에 여러 일정을 잇는 글자 */
const PLAN_SEP = ' / ';

/**
 * 입을 날 · 달력 일정 · 행사 · 장소. 날씨는 맡기기 전에 앱이 찾아 확인 전표에 보인다.
 * 메모 칸은 두지 않는다: 적을 말은 마지막 「요청 사항」에서 받는다 (2026-12-16 주인). 갤러리 달력에서 가져온 고른 이유(memo)는 그대로 넘겨 요청 사항에 잇는다
 */
function SceneForm({ day: asked, plan, memo = '', onDone }: { day?: string; plan?: Plan; memo?: string; onDone: (s: Scene) => void }) {
  const [s, setS] = useState<Scene>({ events: [], date: '', place: '', memo, plans: [] });
  // 고른 날의 달력 일정. 달력을 연결하지 않은 계정에는 줄을 보이지 않는다. 다른 날의 답이 늦게 와도 지금 날짜의 것만 보인다
  const [found, setFound] = useState<{ date: string; day: DayPlans } | null>(null);
  const pickDay = (date: string) => {
    setS(x => ({ ...x, date, plans: [] }));
    if (date) void previewPlans(date).catch((): DayPlans => ({ state: 'error' })).then(day => setFound({ date, day }));
  };
  const day = found?.date === s.date ? found.day : null;
  const pickPlan = (p: Plan) => setS(x => {
    const v = planLine(p), on = x.plans.includes(v);
    return { ...x, plans: on ? x.plans.filter(y => y !== v) : [...x.plans, v], place: !on && !x.place.trim() ? regionOf(p.place) : x.place };
  });
  // 갤러리 달력에서 날과 일정을 정해 왔으면 눌러 둔다
  // eslint-disable-next-line react-hooks/set-state-in-effect, react-hooks/exhaustive-deps -- 처음 열 때 한 번만 누른다
  useEffect(() => { if (!asked) return; pickDay(asked); if (plan) pickPlan(plan); }, []);
  const days: [string, string][] = [['오늘', isoDay(0)], ['내일', isoDay(1)], ['이번 주말', weekendDay()]];
  // 매장 안내의 카드가 날짜 → 일정 → 다 골랐어요 차례로 하나씩 말한다
  const hint = !s.date ? 'date' : day?.state === 'ok' && day.plans.length && !s.plans.length ? 'plan' : 'chosen';
  useEffect(() => { tellTour({ hint }); return () => tellTour({ hint: null }); }, [hint]);
  return (
    <div className="scene-quick">
      <div><span>날짜</span>
        {days.map(([l, v]) => <button key={l} type="button" aria-pressed={s.date === v} onClick={() => pickDay(s.date === v ? '' : v)}>{l}</button>)}
        <input type="date" aria-label="날짜 고르기" value={s.date} min={isoDay(0)} onChange={e => pickDay(e.target.value)} />
      </div>
      {day && day.state !== 'off' && <div className="scene-plans"><span>일정</span>
        {day.state === 'error' ? <small>달력을 읽지 못했어요. 아래에 직접 적어 주세요.</small> : !day.plans.length ? <small>이날은 달력에 일정이 없어요.</small>
          : day.plans.map((p, i) => <button key={i} type="button" aria-pressed={s.plans.includes(planLine(p))} title={planLine(p)} onClick={() => pickPlan(p)}><b>{p.time}</b> {p.title}</button>)}
      </div>}
      <div><span>행사</span>
        {EVENTS.map(v => <button key={v} type="button" aria-pressed={s.events.includes(v)} onClick={() => setS(x => ({ ...x, events: x.events.includes(v) ? x.events.filter(y => y !== v) : [...x.events, v] }))}>{v}</button>)}
      </div>
      <div><span>장소</span><input className="scene-text" value={s.place} maxLength={40} onChange={e => setS(x => ({ ...x, place: e.target.value }))} placeholder="비워 두시면 내 정보의 사는 곳 (예: 부산, 도쿄)" /></div>
      <div><span /><button type="button" className="strong" disabled={!s.events.length && !s.date && !s.place.trim()} onClick={() => onDone(s)}>다 골랐어요</button>
</div>
    </div>
  );
}

/**
 * 의뢰 초안. asking은 확인 단계에서 고른 「더할 것」. said는 처음 건넨 말(코디 요청 글 · 구매 메모가 된다),
 * photoSet은 상담한 사진을 옷 사진으로 이미 넣었는지 (처음 물음 앞에서 알린다)
 * infoSeed는 구매 상담에서 파악한 옷 정보 (옷 정보 물음에서 보여 주고 고치게 한다)
 * shotOpt · infoOpt는 촬영 조건 · 새 옷 정보의 실제 값(shot · info는 말풍선에 보일 요약)
 */
/** fill: 나머지 자리 채우기 (코디 추천 기본 옷장에서, 착용컷 기본 고른 옷으로만, src/lib/example-items.ts) */
/** date · plans · place · sceneMemo · weather: 입을 날 · 고른 달력 일정 · 장소 · 메모와 앱이 찾은 그날 날씨 (코디 추천) */
/** askDay · askPlan · askMemo: 갤러리 달력에서 정해 온 날 · 옷을 맞출 일정과 그 룩을 고른 이유. 「자리」 물음에 미리 채워 둔다 */
/** palette: 코디 추천에서 고른 색 조합의 key (src/lib/palettes.ts). 없으면 스타일리스트가 알아서 고른다. tintMore: 「예」를 눌러 견본을 보는 중 · tintDone: 색 조합 물음에 답함 */
/** want: 추천받은 찾는 옷의 이름(구매 상담), baseSkip: 꼭 넣을 옷 없이 알아서, baseDone: 꼭 넣을 옷 · 나머지 자리를 정함, purpose: 구경용 샘플(sample) · 실제로 입을 코디(real) */
type Draft = { flow: FlowKey; palette?: string; tintMore?: boolean; tintDone?: boolean; want?: string; scene: string[]; date?: string; askDay?: string; askPlan?: Plan; askMemo?: string; plans?: string[]; place?: string; sceneMemo?: string; weather?: string; sceneSkip?: boolean; baseSkip?: boolean; pick: Partial<Record<'look' | 'base' | 'mine', Attach>>; cands: Attach[]; product?: string; shot?: string; info?: string; note?: string; asking?: StepKind; said?: string; shotOpt?: ShotOpt; infoOpt?: InfoValues; fill?: Fill; fillMore?: boolean; refs?: Attach[]; baseDone?: boolean; purpose?: 'sample' | 'real'; fillNote?: string; extras?: Extra[]; sceneJob?: number; infoSkip?: boolean; from?: number; etcDone?: boolean; stepsTold?: boolean; lookVia?: 'book' | 'own' | 'make'; shotNew?: boolean; infoNew?: boolean; infoSeed?: InfoValues; photoSet?: boolean; pinfoDone?: boolean; intent?: 'bought' | 'hold'; heldPick?: boolean; heldOn?: number[]; ask?: CritiqueAsk; askOn?: string[]; buy?: BuyNeed; focus?: CheckupFocus; focusBy?: 'season' | 'use'; fixShot?: ShotPick; shots?: ShotPick[]; shotsDone?: boolean; pics?: (Attach & { at?: StepKind })[] };
/** 물음에 붙이는 참고 사진 수 (서버의 REF_PHOTO_MAX와 같다). Draft의 pics에 어느 물음(at)에서 붙였는지와 함께 둔다 */
const PICS_MAX = 4;
/** 후보마다 더한 사진 수의 합, 후보 k에 · 상담 전체에 더 붙일 수 있는 사진 수 (모두 합쳐 BUY_PHOTO_MAX) */
const candPicCount = (d: Draft) => d.cands.reduce((n, c) => n + (c.pics?.length ?? 0), 0);
const picsRoom = (d: Draft) => Math.max(0, Math.min(PICS_MAX - (d.pics?.length ?? 0), BUY_PHOTO_MAX - candPicCount(d) - (d.pics?.length ?? 0)));
const candPicsRoom = (d: Draft, k: number) => Math.max(0, Math.min(CAND_PHOTO_MAX - (d.cands[k]?.pics?.length ?? 0), BUY_PHOTO_MAX - candPicCount(d) - (d.pics?.length ?? 0)));
/** 한 벌로 묶을 수 있는 후보 수 (뒤에서부터 센다, 없으면 0): 첫 사진이 대표, 나머지는 그 옷의 다른 사진 */
const mergeCount = (d: Draft) => d.flow === 'private'
  ? mergeable(d.cands.map(c => ({ plain: !!c.file && !c.url && !c.pics?.length, lot: c.lot })), BUY_PHOTO_MAX - candPicCount(d) - (d.pics?.length ?? 0)) : 0;
const mergeCands = (d: Draft): Draft => {
  const at = d.cands.length - mergeCount(d);
  return at < d.cands.length ? { ...d, cands: [...d.cands.slice(0, at), { ...d.cands[at], pics: d.cands.slice(at + 1) }] } : d;
};
/** 확인 전표의 참고 사진: 후보마다 더한 수와 전체에 붙인 수 */
const picsLine = (d: Draft): string => {
  const own = d.cands.flatMap((c, k) => (c.pics?.length ? [`${d.cands.length > 1 ? `후보 ${k + 1}에 ` : ''}${c.pics.length}장`] : []));
  return [...own, d.pics?.length ? (own.length ? `그 밖에 ${d.pics.length}장` : `${d.pics.length}장`) : ''].filter(Boolean).join(' · ');
};
/** 고른 착용컷: 상담에서 받은 의뢰(job) 또는 갤러리의 코디(look) */
type ShotPick = { job?: number; look?: string; label: string; src?: string };
/** 한 번에 비교하는 착용컷 수 (서버 requestShotVersus와 같다) */
const VERSUS_MAX = 3;
const filled = (d: Draft, k: StepKind) =>
  k === 'buy' ? !!d.buy
  // 고른 옷만으로 코디하면 색을 고를 자리가 없어 묻지 않는다
  : k === 'tint' ? !!d.tintDone || d.fill === 'none'
  : k === 'focus' ? !!d.focus : k === 'pickshot' ? !!d.fixShot : k === 'shots' ? !!d.shotsDone
  : k === 'pinfo' ? !!d.pinfoDone : k === 'etc' ? !!d.etcDone : k === 'purpose' ? !!d.purpose : k === 'scene' ? d.purpose === 'sample' || d.scene.length > 0 || !!d.date || !!d.sceneMemo || !!d.sceneSkip : k === 'source' ? d.cands.length > 0 : k === 'cand' || k === 'more' ? false
  : k === 'product' ? !!d.product || d.cands.some(c => c.note) : k === 'shot' ? !!d.shot : k === 'info' ? !!d.info || !!d.infoSkip : k === 'note' ? !!d.note : k === 'fill' ? !!d.fill : k === 'ref' ? !!d.refs?.length
  : k === 'base' ? !!d.baseDone || !!d.baseSkip : k === 'add' || k === 'change' || k === 'combo' ? false : !!d.pick[k as 'look'];
/** 버튼에 보일 짧은 옷 이름 (전체 이름은 마우스를 올리면 보인다) */
const short = (name: string) => (name.length > 16 ? name.slice(0, 15) + '…' : name);
/** 착용컷에 입힐 옷이 두 벌보다 적으면 나머지를 채울 방식을 꼭 묻는다 */
const lookCount = (d: Draft) => (d.pick.look?.ids?.length ?? 0) + (d.pick.look?.extras?.length ?? 0);
/** 맡긴 조건 한 줄: [항목, 대답] */
export type AskRow = [string, string];
/** 확인 전표를 맡긴 뒤의 글: 바로 다음 부서 메시지의 작업실 이름으로 (편지로 답하는 일은 내 말 뒤에 의뢰서가 온다) */
const sentLine = (msgs: Msg[], i: number) => { const rest = msgs.slice(i + 1), end = rest.findIndex((x, k) => x.by === 'me' && rest[k + 1]?.by !== 'dept'); const d = rest.slice(0, end < 0 ? undefined : end).find(x => x.by === 'dept'); return d?.by === 'dept' ? `${DEPTS[d.dept].no} ${DEPTS[d.dept].ko}에 맡겼어요.` : '스타일리스트에게 전했어요.'; };
const PICK_LABEL: Record<string, string> = { look: '입힐 코디', base: '넣을 옷', mine: '고칠 옷' };
/** 전표에 적을 사진 · 링크 이름. 링크는 같은 가게의 다른 상품과 구별되게 주소의 끝을 덧붙인다 */
const candName = (c: Attach) => {
  const tail = c.url && c.label === c.site && URL.canParse(c.url) ? new URL(c.url).pathname.split('/').filter(Boolean).at(-1) : undefined;
  return tail ? `${c.label} · …/${tail.slice(0, 24)}` : c.label;
};
/** 초안에서 모은 행 (순서는 askRows가 정한다) */
const rawRows = (d: Draft): AskRow[] => ([
  ['용도', d.purpose === 'sample' ? '그냥 구경' : d.purpose === 'real' ? '입을 날 있음' : ''], ['날짜', d.date ? dayLabel(d.date) : ''], ['일정', d.plans?.join(PLAN_SEP) ?? ''], ['행사', d.scene.join(' · ')], ['장소', d.place ?? ''], ['날씨', d.weather ?? ''],
  // 넣을 옷은 이름 대신 벌 수만 (옷 사진은 전표의 사진 줄에 보인다)
  ...Object.entries(d.pick).map(([k, a]) => [k === 'look' && d.flow === 'critique' ? '평가할 코디' : PICK_LABEL[k] ?? k, k === 'base' && a?.ids?.length ? `Styling room ${a.ids.length}벌` : a?.label ?? ''] as AskRow),
  d.flow === 'pressing' && d.cands.length > 1 ? ['옷 사진', `${candName(d.cands[0])} · 참고 사진 ${d.cands.length - 1}장`] : d.cands.length > 1 ? ['후보', `${d.cands.length}개 · ${d.cands.map(candName).join(' · ')}`] : [d.flow === 'private' ? '상담할 옷' : d.flow === 'repair' ? '새 사진' : '옷 사진', d.cands[0] ? candName(d.cands[0]) : ''],
  ['예시 옷', d.pick.look?.extras?.map(e => e.name).join(' · ') ?? ''], ['채우기', d.fill ? fillLabel(d.fill) : ''], ['색 조합', d.fill === 'none' ? '' : d.palette || (d.flow === 'atelier' && d.tintDone ? '알아서' : '')], ['없는 옷', d.extras?.map(e => `${e.slot} ${e.name}`).join(' · ') ?? ''], ...etcRow(d), ['점검 목적', d.focus ? (d.focusBy ? `${FOCUS_BY[d.focusBy]} → ` : '') + checkupFocusLabel(d.focus) : ''],
  ...buyRows(d.buy),
  ...d.cands.map((c, i): AskRow => [d.cands.length > 1 ? `후보 ${i + 1} 메모` : '옷 메모', d.flow === 'private' ? c.note ?? '' : '']),
  ['고칠 착용컷', d.fixShot?.label ?? ''], ['비교할 착용컷', d.shots?.map(s => s.label).join(' · ') ?? ''],
  ['구매', d.intent === 'bought' ? '구매함 · 구매한 옷으로 진열' : d.intent === 'hold' ? '아직 안 삼 · 찜한 옷으로 진열' : ''], ['상품 정보', d.product ?? ''], ['참고 링크', d.refs?.map(a => a.site ?? a.label).join(' · ') ?? ''], ['참고 사진', picsLine(d)], ...(d.shotOpt ? shotRows(d.shotOpt) : [['촬영 조건', d.shot ?? ''] as AskRow]), ...infoRows(d), ['고칠 점', d.note ?? ''],
] as AskRow[]).filter(([, v]) => v);
/** 점검 목적의 첫 물음에서 고른 갈래 (확인 전표에 「계절 옷 정리 → 이번 계절 · 겨울」처럼 고른 순서대로 적는다) */
const FOCUS_BY = { season: '계절 옷 정리', use: '쓰임별 점검' } as const;
/** 마지막 물음(요청 사항 · 궁금한 점): 고른 버튼 → 덧붙인 글 순서로 적고, 없다고 답했으면 「없어요」 */
function etcRow(d: Draft): AskRow[] {
  if (d.flow === 'critique') return [['궁금한 점', d.fillNote ? d.fillNote : d.etcDone ? '전체적으로' : '']];
  // 새 옷 맡기기는 infoRows의 「요청 사항」 행이 적는다 (옷 정보를 글로 적은 것과 잇는다)
  if (d.flow === 'pressing') return [];
  // 코디 추천은 자리 물음에 글로 적은 말 · 갤러리 달력에서 가져온 고른 이유(sceneMemo)도 요청 사항에 잇는다
  const said = [d.sceneMemo, d.fillNote].filter(Boolean).join(' / ');
  return [['요청 사항', said || (d.etcDone && FLOWS[d.flow].need.includes('etc') ? '없어요' : '')]];
}
/** 행 이름이 어느 물음에서 나왔는지. 확인 전표는 물어본 단계 순서대로 늘어놓는다 (여기 없는 행은 바로 앞 행과 같은 자리) */
const ROW_STEP: Record<string, StepKind> = {
  용도: 'purpose', 날짜: 'scene', 일정: 'scene', 행사: 'scene', 장소: 'scene', 메모: 'scene', 날씨: 'scene', 코디: 'look', '입힐 코디': 'look', '평가할 코디': 'look', '예시 옷': 'look', '넣을 옷': 'base', '없는 옷': 'base', 채우기: 'fill', '색 조합': 'tint',
  '요청 사항': 'etc', '궁금한 점': 'etc', '점검 목적': 'focus', '옷 사진': 'source', '맡길 옷': 'source', '고칠 옷': 'mine', 후보: 'source', '상담할 옷': 'source', '판정할 옷': 'source', '새 사진': 'source', '목적 · 고민': 'buy', '구매 목적': 'buy',
  '지금 마음': 'buy', '걸리는 점': 'buy', '사려는 까닭': 'buy', '상품 정보': 'product', '옷 메모': 'product', '붙인 사진': 'note', '참고 링크': 'ref', '참고 사진': 'ref', '촬영 조건': 'shot', '옷 정보': 'info', 요청: 'note', '고칠 점': 'note', '고칠 착용컷': 'pickshot', '고칠 착샷': 'pickshot', '비교할 착용컷': 'shots',
  // 촬영 조건을 칸별로 적은 행 (shotRows)
  '촬영 배경': 'shot', 모델: 'shot', 얼굴: 'shot', 헤어: 'shot', 배경: 'shot', 포즈: 'shot', 시간대: 'shot',
};
/** 행 이름의 물음. 후보가 여럿일 때의 「후보 2 메모」는 추가 정보와 같은 자리다 */
const rowStep = (k: string): StepKind | undefined => ROW_STEP[k] ?? (/^후보 \d+ 메모$/.test(k) ? 'product' : undefined);
/** 여쭤 모은 칸을 물어본 순서대로 늘어놓고, 행마다 그 물음이 속한 단계(stagesOf)의 번호를 단다 */
const rankedRows = (d: Draft) => {
  const stages = stagesOf(d), order = stages.flatMap(st => st.steps);
  // 새 옷 정보를 서식으로 적은 행(이름 · 색상 · 마켓처럼 칸마다 나뉜 행)은 옷 정보 단계다
  const info = new Set(d.infoOpt?.rows.map(([k]) => k));
  // 여기 없는 행은 바로 앞 행에 붙어 다닌다
  let prev = 0;
  const ranked = rawRows(d).map((row, i) => { const k = order.indexOf(info.has(row[0]) ? 'info' : rowStep(row[0])!); prev = k < 0 ? prev : k; return { row, i, r: prev }; });
  return ranked.sort((a, b) => a.r - b.r || a.i - b.i).map(x => ({ row: x.row, stage: stages.findIndex(st => st.steps.includes(order[x.r])) }));
};
/** 여쭤 모은 칸을 물어본 순서대로 항목별 행으로 정리한다 */
const askRows = (d: Draft): AskRow[] => rankedRows(d).map(x => x.row);
/** 확인 전표에서 사진으로도 보이는 옷의 행 (그 행이 있는 단계 묶음에 사진을 둔다) */
const PIC_ROWS = new Set(['옷 사진', '맡길 옷', '고칠 옷', '상담할 옷', '판정할 옷', '후보', '새 사진', '넣을 옷', '입힐 코디', '평가할 코디', '코디', '고칠 착용컷', '비교할 착용컷', '고칠 착샷', '기준 옷', '고칠 사진', '고칠 방법']);  // 고칠 착샷 · 판정할 옷: 2026-12-18 착용컷 · 상담할 옷으로 바꾸기 전에 저장된 확인 전표
/** 확인 전표의 단계별 묶음: [단계 이름, 행]. 맡길 때의 단계(예: 옷 사진 · 옷 정보 · 요청 사항)대로 나눠 ①②로 번호를 단다 (2026-12-18 주인) */
type SlipGroup = [string, AskRow[], [string, AskRow[]][]?];
const askGroups = (d: Draft): SlipGroup[] => {
  const stages = stagesOf(d), groups: SlipGroup[] = [];
  for (const { row, stage } of rankedRows(d)) {
    const label = stages[stage]?.label ?? '';
    const last = groups.at(-1);
    if (last && last[0] === label) last[1].push(row); else groups.push([label, [row]]);
  }
  // 옷 정보를 서식으로 적었으면 그 단계는 서식의 탭별로 다시 나눈다
  const info = stages.find(st => st.steps.includes('info'))?.label, at = groups.findIndex(([label]) => label === info);
  if (d.infoOpt && at >= 0) groups[at] = [groups[at][0], groups[at][1], infoTabRows(d.infoOpt)];
  // 촬영 조건도 서식의 탭(촬영 배경 · 모델 · 헤어 · 포즈)별로 나눈다
  const shot = stages.find(st => st.steps.includes('shot'))?.label, sat = groups.findIndex(([label]) => label === shot);
  if (d.shotOpt && sat >= 0) groups[sat] = [groups[sat][0], groups[sat][1], shotTabs(d.shotOpt)];
  // 단계가 없는 행이 있으면 나누지 않는다 (행 이름으로 묶는 rowGroups를 쓴다)
  return groups.every(([label]) => label) ? groups : [];
};
/** 작업실 직원이 살펴보고 하는 답(코디 평가 · 옷장 점검)이면 그 의뢰. 답하지 못한 말도 그 직원이 한다 */
const staffOf = (msgs: Msg[], i: number) => {
  const m = msgs[i], x = msgs[i - 1];
  return m?.by === 'stylist' && (m.answer || m.failed) && x?.by === 'dept' && x.letter ? x : undefined;
};
/** 다시 작업의 확인 전표인지 (행이 고칠 사진 · 고칠 방법에서 시작한다) */
const isRedoRows = (rows?: AskRow[]) => /^고칠 (사진|방법)$/.test(rows?.[0]?.[0] ?? '');
/** 다시 작업도 맡기면 확인 전표가 그대로 의뢰서가 된다: 전표를 「맡겼어요」로 바꾸고, 같은 내용의 의뢰서를 따로 두지 않는다 (2026-12-19 주인) */
const foldRedo = (msgs: Msg[]): Msg[] => {
  const out = [...msgs];
  msgs.forEach((m, i) => {
    if (m.by !== 'dept' || m.viaSlip || !isRedoRows(m.ask)) return;
    let j = i - 1;
    while (out[j]?.by === 'me') j--;
    const slip = out[j];
    if (slip?.by !== 'stylist' || slip.step || !isRedoRows(slip.rows)) return;
    out[j] = { ...slip, sentAt: m.sentAt ?? m.at, pics: m.pics ?? slip.pics };
    out[i] = { ...m, viaSlip: true };
    // 전표가 「맡겼어요」로 바뀌므로 버튼을 누른 말은 보이지 않는다 (처음 맡길 때와 같다)
    for (let k = j + 1; k < i; k++) { const x = out[k]; if (x.by === 'me' && x.text === '맡길게요.') out[k] = { ...x, text: '' }; }
  });
  return out;
};
/** 물음별 단계 이름. 초안이 없는 의뢰서 · 묶음을 저장하지 않던 예전 전표의 행을 같은 서식으로 묶는다 */
const STEP_LABEL: Partial<Record<StepKind, string>> = {
  purpose: '조건', scene: '조건', look: '옷 구성', base: '옷 구성', fill: '옷 구성', tint: '색 조합', shot: '촬영 조건', source: '옷 사진', info: '옷 정보', mine: '고칠 옷', pickshot: '고칠 착용컷', shots: '비교할 착용컷', note: '고칠 점', focus: '점검 목적',
  buy: '목적 · 고민', etc: '요청 사항', product: '요청 사항', ref: '요청 사항',
};
/** 단계 이름이 물음과 다른 행 */
const ROW_LABEL: Record<string, string> = { '상담할 옷': '옷', '판정할 옷': '옷', 후보: '옷', '궁금한 점': '궁금한 점', '기준 옷': '옷 구성', 나머지: '옷 구성', 상황: '조건', 분위기: '조건', 메모: '요청 사항', 요청: '요청 사항' };
/** 행 이름만으로 나눈 단계별 묶음. 모르는 행은 옷 사진 다음이면 옷 정보의 칸(이름 · 색상 등)이고, 아니면 제 이름으로 한 단계다 */
const rowGroups = (rows: AskRow[]): SlipGroup[] => {
  const groups = new Map<string, AskRow[]>();
  const wear = rows.some(([k]) => ['용도', '행사', '상황'].includes(k));
  let prev = '';
  for (const row of rows) {
    const k = row[0], step = rowStep(k);
    prev = wear && k === '시간대' ? '조건' : ROW_LABEL[k] ?? (step && STEP_LABEL[step]) ?? (prev === '옷 사진' || prev === '옷 정보' ? '옷 정보' : k);
    groups.set(prev, [...(groups.get(prev) ?? []), row]);
  }
  return [...groups];
};
/**
 * 확인 전표 · 의뢰서의 서식: 결과 카드처럼 단계마다 한 줄로 나누고, 사진은 그 옷을 적은 단계에 둔다. 옷 정보 · 촬영 조건은 서식의 탭별로 세 열.
 * 이름이 단계와 같은 행은 값만 적는다 (2026-12-18 주인)
 */
function SlipLook({ groups: given, rows: all, pics, shot }: { groups?: SlipGroup[]; rows: AskRow[]; pics: string[]; shot?: [string, AskRow[]][] }) {
  const groups = given?.length ? given : rowGroups(all).map((g): SlipGroup => (shot && g[0] === '촬영 조건' ? [g[0], g[1], shot] : g));
  const at = groups.findIndex(([, rows]) => rows.some(([k]) => PIC_ROWS.has(k)));
  const photos = pics.length > 0 && <div className="slip-pics">{pics.map((src, n) => <img key={n} src={src} alt="" />)}</div>;
  return <>
    {at < 0 && photos}
    {groups.length > 0 && <div className="slip-look">{groups.map(([label, rows, tabs], k) => <section key={label} className="slip-step">
      <div className="shot-side-title">{label}</div>
      {k === at && photos}
      {tabs?.length ? <TabSummary tabs={tabs} />
        : rows.length === 1 && rows[0][0] === label ? <div className="slip-value">{label === '색 조합' ? <PaletteValue label={rows[0][1]} /> : rows[0][1]}</div> : <dl>{rows.map(([key, v]) => <div key={key}>{key !== label && <dt>{key}</dt>}<dd>{key === '색 조합' ? <PaletteValue label={v} /> : v}</dd></div>)}</dl>}
    </section>)}</div>}
  </>;
}
/** 전표의 색 조합 값: 견본만 보이고 색 이름은 읽어 주기에 둔다 (「알아서」는 글자 그대로) */
const PaletteValue = ({ label }: { label: string }) => {
  const p = paletteOf(label);
  return p ? <><Tints colors={p.colors} /><span className="sr-only">{label}</span></> : label;
};
/** 새 옷 맡기기에서 프레싱 룸에 전할 메모: 옷 정보를 글로 적은 것과 마지막 물음의 요청 사항을 잇는다 (서버가 300자까지 받는다) */
const pressMemo = (d: Draft) => [...new Set([d.infoOpt?.memo, d.fillNote].filter(Boolean))].join(' / ');
/** 새 옷 정보는 항목마다 한 행 (서식으로 적었으면 칸별로, 글로 적었으면 메모 한 행) */
function infoRows(d: Draft): AskRow[] {
  const memo: AskRow = ['요청 사항', d.flow === 'pressing' ? pressMemo(d) : d.infoOpt?.memo ?? ''];
  return d.infoOpt ? [...d.infoOpt.rows, memo] : [['옷 정보', d.info ?? (d.flow === 'pressing' && d.infoSkip ? '사진을 보고 채워 드려요' : '')], memo];
}
/**
 * 상담의 단계: 물음(StepKind)을 사람이 보는 단계로 묶는다. 맡기기 전에 안내 말풍선으로 미리 알리고,
 * 지금 묻는 물음 위의 단계 줄과 편지지 왼쪽 「작성 중」 탭 아래 단계 지도에 같은 단계를 보인다.
 * 해당하지 않는 단계(그냥 구경의 입을 자리 등)는 지나간 것으로 보인다. 마지막은 언제나 확인 전표다
 */
type Stage = { label: string; steps: StepKind[] };
/** 다시 작업의 단계: 수선과 같은 결로 고칠 사진(착용컷은 고칠 방법) → 고칠 점 → 확인. n은 지금 묻는 단계 */
const redoStages = (n: number, shot = false): StageMark[] => ([shot ? '고칠 방법' : '고칠 사진', '고칠 점', '확인'] as const).map((l, k): StageMark => [l, k < n ? 'done' : k === n ? 'now' : 'todo']);
/** 옷 정보 수정의 단계: 고칠 옷 → 고칠 정보 → 확인. n은 지금 묻는 단계 */
const detailStages = (n: number): StageMark[] => (['고칠 옷', '고칠 정보', '확인'] as const).map((l, k): StageMark => [l, k < n ? 'done' : k === n ? 'now' : 'todo']);
/** 착용컷 다시 작업의 방법 이름 (확인 전표 · 의뢰서에 같이 쓴다) */
const shotHow = (how?: string) => how === 'fresh' ? '새로 찍기 (배경 · 장소는 그대로)' : how === 'use' ? '이 사진으로 정하기' : '이 착용컷 다듬기';
const CONFIRM_STEPS: StepKind[] = ['add', 'change', 'combo'];
const stagesOf = (d: Draft): Stage[] => {
  const body: Record<FlowKey, Stage[]> = {
    // 코디 추천: 조건(용도 · 입을 자리) → 옷 구성(넣을 옷 · 나머지 채우기) → 색 조합 → 요청 사항 → 확인 (2026-12-16, 단계가 많아 묶었다)
    atelier: [{ label: '조건', steps: ['purpose', 'scene'] }, { label: '옷 구성', steps: ['base', 'fill'] }, { label: '색 조합', steps: ['tint'] }, { label: '요청 사항', steps: ['etc'] }],
    studio: [{ label: '옷 구성', steps: ['look', 'fill'] }, { label: '촬영 조건', steps: ['shot'] }, { label: '요청 사항', steps: ['etc'] }],
    critique: [{ label: '옷 구성', steps: ['look'] }, { label: '궁금한 점', steps: ['etc'] }],
    versus: [{ label: '비교할 착용컷', steps: ['shots'] }, { label: '요청 사항', steps: ['etc'] }],
    // 구매 상담: 옷(후보 더하기도 여기) → 목적 · 고민 → 확인. 가격 · 참고 링크는 확인 전표의 「변경」으로 더한다
    private: [{ label: '옷', steps: ['source', 'cand'] }, { label: '목적 · 고민', steps: ['buy', 'product', 'ref'] }],
    pressing: [{ label: '옷 사진', steps: ['source', 'more'] }, { label: '옷 정보', steps: ['info'] }, { label: '요청 사항', steps: ['etc'] }],
    repair: [{ label: '고칠 옷', steps: ['mine'] }, { label: '고칠 점', steps: ['note'] }],
    shotfix: [{ label: '고칠 착용컷', steps: ['pickshot'] }, { label: '고칠 점', steps: ['note'] }],
    // 옷 정보 수정은 맡기지 않고 서식에서 바로 저장한다: 고칠 옷을 고르면 고칠 정보 서식이 열리고, 저장하면 바뀐 칸을 확인받는다 (확인 전표 대신)
    details: [{ label: '고칠 옷', steps: ['mine'] }, { label: '고칠 정보', steps: [] }, { label: '확인', steps: [] }],
    checkup: [{ label: '점검 목적', steps: ['focus'] }, { label: '요청 사항', steps: ['etc'] }],
  };
  return d.flow === 'details' ? body.details : [...body[d.flow], { label: '확인', steps: CONFIRM_STEPS }];
};
/** 단계가 끝났는지: 꼭 물을 칸이 모두 채워졌으면 (더할 것은 세지 않는다) */
const stageDone = (d: Draft, st: Stage) => st.label !== '확인' && st.steps.filter(k => FLOWS[d.flow].need.includes(k)).every(k => filled(d, k));
const CIRCLED = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨'];
/** 앞 답 때문에 해당하지 않아 건너뛰는 단계와 그 까닭 (말풍선으로 알리고 넘어간다) */
/** 단계 안에서 건너뛰는 물음과 그 까닭 (구경용 코디의 입을 자리) */
const skipInside = (d: Draft): string | null => {
  if (d.flow === 'atelier' && d.purpose === 'sample') return '그냥 구경하시는 코디라 입을 자리는 묻지 않고 넘어갈게요. 어울리는 조합만 보여 드릴게요.';
  return null;
};
/** 지난 초안(prev)에 없던 건너뜀: 이번 답으로 새로 건너뛰게 된 단계 · 물음의 까닭 */
const newSkips = (prev: Draft | undefined, d: Draft) => {
  const was = (x?: Draft) => (x ? [skipInside(x)].filter((v): v is string => !!v) : []);
  const old = was(prev);
  return was(d).filter(v => !old.includes(v));
};
/** 「건너뛰기」로 답을 넘긴 단계 (옷 정보를 넣지 않음) */
const skippedByOwner = (d: Draft, st: Stage) => st.steps.includes('info') && !!d.infoSkip;
/** 각 단계의 상태: 지금 묻는 물음(cur)이 든 단계가 now, 처음으로 덜 채운 단계보다 앞은 done (앞 답에 따라 갈리는 단계가 미리 끝나 보이지 않게), 해당하지 않거나 건너뛴 단계는 skip */
const stageStates = (d: Draft, cur?: string) => {
  const sts = stagesOf(d);
  const at = cur === 'confirm' ? sts.length - 1 : sts.findIndex(st => st.steps.includes(cur as StepKind));
  const open = sts.findIndex(st => !stageDone(d, st));
  return sts.map((st, k) => ({ ...st, state: (k === at ? 'now' : skippedByOwner(d, st) ? 'skip' : k < open ? 'done' : 'todo') as StageMark[1] }));
};
/** 상담을 시작할 때 미리 알리는 단계 안내 */
const stageIntro = (d: Draft) => {
  const sts = stagesOf(d);
  return `${FLOWS[d.flow].label}${josa(FLOWS[d.flow].label, '은/는')} ${sts.length}단계로 여쭤볼게요.\n${sts.map((st, k) => `${CIRCLED[k]} ${st.label}`).join(' → ')} 순서예요.`;
};
const flowLabel = (d: Draft) => d.flow === 'private' && d.cands.length > 1 ? `구매 상담(후보 ${d.cands.length}개 비교)` : FLOWS[d.flow].label;

/** 결과 뒤 이어 묻는 말풍선: 옷 등록하기(구매함 · 구매 안 함) · 정보 수정(서식). at은 그 결과 말풍선의 자리, done이면 버튼을 거둔다 */
/** 답장 위치: 이번 차례의 시작을 대화 칸 위에서 이만큼 띄워 둔다 (px) */
const ANCHOR_GAP = 24;
/** 답장 위치의 기준이 되는 가장 새 말풍선과, 그 머리를 맞출 스크롤 자리 */
const anchorOf = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLElement>(':scope > li[data-i]:is(.msg-me, .msg-stylist, .msg-dept)')).at(-1);
/** 쓰는 중인 말풍선(사진 · 링크 · 글): 앞말과 함께 다 들어가는 가장 앞의 말(내 말 → 물음 → 쓰는 칸)을 위에 두고, 혼자서도 넘치면 「보내기」가 보이게 아래 끝에 맞춘다 */
const writeTop = (el: HTMLElement, w: HTMLElement) => {
  const end = w.offsetTop + w.offsetHeight + ANCHOR_GAP;
  const mine = Array.from(el.querySelectorAll<HTMLElement>(':scope > li[data-i].msg-me')).at(-1);
  const head = [mine, anchorOf(el), w].find(x => x && end - x.offsetTop + ANCHOR_GAP <= el.clientHeight);
  return Math.max(0, head ? head.offsetTop - el.offsetTop - ANCHOR_GAP : end - el.offsetTop - el.clientHeight);
};
/** 의뢰서 안에서 결과 말풍선이 시작하는 자리. 결과가 오면 진행 막대(work-say)는 위로 보내고 새로 열린 결과를 보인다. 결과가 없으면 0 */
const resultTop = (li: HTMLElement) => {
  let top = 0;
  const b = li.querySelector<HTMLElement>('.work-say[data-state="done"] ~ .reply-say');
  for (let x: HTMLElement | null = b; x && x !== li && li.contains(x); x = x.offsetParent as HTMLElement | null) top += x.offsetTop - (x.offsetParent === li.offsetParent ? li.offsetTop : 0);
  return top;
};
const anchorTop = (el: HTMLElement) => {
  const writing = el.querySelector<HTMLElement>(':scope > li.composing');
  if (writing) return writeTop(el, writing);
  const a = anchorOf(el);
  const max = el.scrollHeight - el.clientHeight;
  if (!a) return max;
  // 이번 차례의 내 말부터 새 말풍선 끝까지 한 화면에 들어가면 내 말을 위에 두어 함께 보인다
  const me = Array.from(el.querySelectorAll<HTMLElement>(':scope > li.msg-me[data-i]')).at(-1);
  const end = a.offsetTop + a.offsetHeight, fits = (top: number) => end - top + 2 * ANCHOR_GAP <= el.clientHeight;
  // 물음이 칸보다 조금 길면 머리 대신 아래 끝을 맞춰 선택지가 잘리지 않게 한다. 많이 길면(긴 확인 전표) 머리부터 읽게 둔다
  const over = a.offsetHeight + 2 * ANCHOR_GAP - el.clientHeight;
  if (over > 0 && over <= el.clientHeight * .4 && a.matches('.msg-stylist') && a.querySelector('.quick:not([data-past])')) return Math.max(0, Math.min(max, end + ANCHOR_GAP - el.offsetTop - el.clientHeight));
  const head = me && fits(me.offsetTop) ? me.offsetTop : fits(a.offsetTop) ? a.offsetTop : a.offsetTop + resultTop(a);
  return Math.max(0, Math.min(max, head - el.offsetTop - ANCHOR_GAP));
};
/** 깃털펜 펜촉이 따라가는 말풍선이 대화 칸 밖으로 나가도 펜촉이 머무는 자리: 대화 칸 위 · 아래 끝에서 이만큼 안쪽 (px) */
const PEN_EDGE = 16;
/** 작업 목차 탭의 표식과 이름 (프레싱 룸은 상품컷 · 수선으로 나눈다) */
const TAB_ICON: Record<Dept, TaskTab['icon']> = { pressing: 'pressing', atelier: 'outfit', studio: 'look_image', private: 'purchase' };
/** 작업 목차 탭의 상담 종류 (기능 메뉴의 이름) */
const tabKind = (m: Extract<Msg, { by: 'dept' }>) => m.letter ? FLOWS[m.letter].label : m.dept === 'pressing' ? FLOWS[m.repair ? 'repair' : 'pressing'].label : FLOWS[m.dept].label;
/** 상담 종류마다 탭 제목으로 먼저 쓸 조건 행 (없으면 첫 조건) */
const TAB_ROWS = ['점검 목적', '입힐 코디', '평가할 코디', '코디', '행사', '장소', '메모', '상담할 옷', '판정할 옷', '후보', '옷 사진', '고칠 옷', '맡길 옷', '요청 사항', '요청'];
/** 작업 목차 탭의 제목: 나중에 찾기 쉽게 결과 이름(코디 · 착용컷 · 옷 이름)을, 결과 전에는 맡긴 조건에서 짓는다. 「고른 갈래 → 답」은 답만 */
const tabTitle = (m: Extract<Msg, { by: 'dept' }>) => {
  if (m.result) return m.result.type === 'look' ? bestLook(m.result.looks).title : resultTitle(m.result);
  const row = TAB_ROWS.map(k => m.ask.find(([n, v]) => n === k && v)).find(Boolean) ?? m.ask.find(([, v]) => v);
  return row ? row[1].split(' → ').at(-1)! : DEPTS[m.dept].ko;
};
/** 대화 처음 · 끝으로 가는 화살표. 끝은 아래 빈 자리(45vh)가 아니라 마지막 말이 칸 아래에 닿는 자리다. 이미 그 자리면 그 버튼을 흐리게 둔다 */
function FeedJump({ feed, onJump }: { feed: RefObject<HTMLOListElement | null>; onJump: () => void }) {
  const [at, setAt] = useState({ top: true, end: true });
  const endOf = (el: HTMLElement) => {
    const last = el.lastElementChild as HTMLElement | null;
    return last ? Math.max(0, last.offsetTop - el.offsetTop + last.offsetHeight + 24 - el.clientHeight) : 0;
  };
  useEffect(() => {
    const el = feed.current;
    if (!el) return;
    const read = () => { const top = el.scrollTop < 8, end = el.scrollTop > endOf(el) - 8; setAt(x => (x.top === top && x.end === end ? x : { top, end })); };
    read();
    const size = new ResizeObserver(read);
    const watch = () => { size.disconnect(); size.observe(el); Array.from(el.children).forEach(c => size.observe(c)); };
    watch();
    const kids = new MutationObserver(watch);
    kids.observe(el, { childList: true });
    el.addEventListener('scroll', read, { passive: true });
    return () => { size.disconnect(); kids.disconnect(); el.removeEventListener('scroll', read); };
  }, [feed]);
  const go = (end: boolean) => {
    const el = feed.current;
    if (!el) return;
    onJump();
    el.scrollTo({ top: end ? endOf(el) : 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  if (at.top && at.end) return null;
  return (
    <div className="feed-jump">
      <button type="button" disabled={at.top} onClick={() => go(false)} aria-label="대화 처음으로" title="대화 처음으로"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 10 8 5.5l4.5 4.5" /></svg></button>
      <button type="button" disabled={at.end} onClick={() => go(true)} aria-label="대화 끝으로" title="대화 끝으로"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 6 8 10.5 12.5 6" /></svg></button>
    </div>
  );
}
/** 깃털 세 토막(펜촉 쪽 → 끝)이 마디에서 꺾이는 정도. 마디마다 더해지므로 끝으로 갈수록 많이 휜다 */
const QUILL_BEND = [.5, .8, 1.1];
/** 깃털펜이 움직일 때 깃대는 그대로 두고 깃털이 휘청였다가 잦아든다. 끝 토막일수록 많이, 조금씩 늦게 흔들린다.
 *  더 큰 흔들림이 들어오면 새로 시작하고, 작으면 지금 흔들림을 둔다 */
const swaying = new WeakMap<HTMLElement, { anims: Animation[]; amp: number }>();
function swayQuill(pen: HTMLElement | null | undefined, amp: number) {
  if (!pen || Math.abs(amp) < .4 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const now = swaying.get(pen);
  if (now && now.anims.some(x => x.playState === 'running') && Math.abs(amp) <= now.amp) return;
  now?.anims.forEach(x => x.cancel());
  const a = Math.max(-3, Math.min(3, amp));
  const segs = Array.from(pen.querySelectorAll<HTMLElement>('.quill-seg')).slice(1);
  const anims = segs.map((seg, i) => seg.animate([0, a, -a * .6, a * .35, -a * .15, 0].map(d => ({ rotate: `${(d * QUILL_BEND[i]).toFixed(2)}deg` })), { duration: 1200, delay: i * 45, easing: 'ease-in-out' }));
  swaying.set(pen, { anims, amp: Math.abs(a) });
}
/** 결과 뒤 이어 묻는 일. redo: 다시 작업의 기준 사진 고르기, fix: 그 고칠 점을 글로 받기(how = 기준), redoOk: 다시 맡기기 전 확인(fix = 고칠 점) */
/** resume: 받은 결과를 대화 끝으로 다시 꺼내 이어 말하기 (카드와 다음 일 버튼을 그대로 보인다) */
/** item: 정보 수정 서식(edit가 있으면 그 값으로 다시 연다), itemOk: 바꿀 정보 확인 */
/** 심층 분석을 여쭤 모은 것 (kind가 deep인 말풍선). ask는 지금 묻는 것이고, 말풍선 하나에 하나씩 묻는다. k는 확인할 것을 몇 번째까지 물었는지 */
type DeepDraft = { ask: 'topic' | 'check' | 'dups' | 'more'; topics: string[]; k: number; q?: string; answers: { q: string; a: string }[]; not_dup: number[]; dupsAsked?: boolean; pics: Attach[] };
type DeepAsk = Pick<DeepDraft, 'topics' | 'answers' | 'not_dup' | 'pics'> & { text: string };
/** 코디 평가가 코디에 넣자고 권한 내 옷. asked는 어울리는지 물은 옷(같은 자리면 이 옷과 바꾼다), slot은 찾아 달라고 한 자리 */
export type Offer = { picks: CritiquePick[]; asked?: number[]; slot?: string };
type ResultAct = { deep?: DeepDraft; kind: 'register' | 'edit' | 'again' | 'redo' | 'fix' | 'redoOk' | 'item' | 'itemOk' | 'resume' | 'appeal' | 'deep' | 'hold'; option?: number; job?: number; item?: number; edit?: PressEdit; at: number; done?: boolean; how?: 'fresh' | 'continue'; fix?: string; /** 고칠 점에 붙인 사진 */ shown?: Attach[] };
export type Msg =
  | { by: 'me'; at: string; text: string; attach?: Attach[] }
  /**
   * step이 있으면 그 칸을 묻는 말이고, 대화의 마지막 물음이면 아래에 바로 답하기 버튼이 붙는다.
   * answer는 물음에 대한 담당의 답(아래에 이어 말할 선택지가 붙는다), of는 그 물음이 이어진 원래 의뢰, sections는 내 코디 평가 · 옷장 점검의 항목, wants는 옷장 점검이 권한 있으면 좋을 옷(구매 상담 버튼).
   * offer는 코디 평가가 권한 내 옷(고르면 그 옷을 넣은 코디로 잇는다).
   * job은 이 말이 답한 요청(이어 묻기), failed는 답하지 못한 까닭(다시 맡기기 버튼이 붙는다).
   * picks는 지난 물음의 답 버튼(opts)과 그중 고른 것(on): 답한 뒤에도 버튼 줄을 흐리게 남기고 고른 것만 진하게 보인다.
   * groups는 확인 전표의 단계별 묶음, picIds는 전표에 사진으로 보일 내 옷 번호(저장된 대화에서 의뢰의 옷으로 채운다).
   * stages는 물을 때의 상담 단계 줄: 답한 뒤에도 그 물음 위에 그때의 단계를 남긴다
   */
  | { by: 'stylist'; at: string; text: string; points?: string[]; rows?: AskRow[]; kept?: [string, AskRow[]][]; groups?: SlipGroup[]; picIds?: number[]; shot?: [string, AskRow[]][]; step?: StepKind | 'confirm'; sentAt?: string; job?: number; failed?: string; items?: number[]; pics?: string[]; act?: ResultAct; fromJob?: number; intent?: 'bought' | 'hold'; menu?: string; answer?: boolean; of?: number; checkup?: CheckupTable; sections?: [string, string[]][]; offer?: Offer; wants?: string[]; suggest?: Suggest[]; picks?: Picks; stages?: StageMark[] }
  /** job은 실제 요청 번호, failed는 결과 없이 실패한 까닭 */
  | { by: 'dept'; at: string; dept: Dept; state: 'sent' | 'working' | 'done'; ask: AskRow[]; viaSlip?: boolean; picked?: boolean; /** 다시 맡겨 받은 차례 */ again?: boolean; result?: Result; round?: number; sentAt?: string; startAt?: string; doneAt?: string; job?: number; failed?: string; retried?: boolean; repair?: boolean; conflict?: boolean; from?: number; fromJob?: number; letter?: Letter; pics?: string[]; picIds?: number[]; shot?: [string, AskRow[]][] }
  | { by: 'typing'; at: string }
  /** 고객 카드 메모: 대화에서 알게 된 치수 · 취향. 동의를 받은 뒤 바뀌는 값을 보여 주고 적어 둘지 묻는다 */
  /** 대화 사이의 안내 한 줄 (예: 고객 카드에 적었어요) */
  /** 고객 카드에 적은 것: 스타일리스트가 짧게 알리고, 잘못 알아들었으면 되돌린다 */
  /** 실제 연결: job은 이 카드가 붙은 의뢰, state는 물어보는 중(ask) · 적음(applied) · 적지 않음(declined) · 되돌림(undone) */
  | { by: 'card'; at: string; changes: Change[]; undone?: boolean; job?: number; state?: 'ask' | 'applied' | 'declined' | 'undone' };

/** 아틀리에가 보고 담당이 편지로 답하는 일 (내 코디 평가 · 옷장 점검). 결과 카드 없이 작업실 의뢰서 뒤에 편지 답장이 온다 */
/** versus(착용컷 비교)는 편지 대신 비교 카드로 답한다. 코디 추천의 「n차」에 세지 않는다 */
export type Letter = 'critique' | 'checkup' | 'versus';
/** 지난 물음의 답 버튼 줄: 보인 버튼 글자(opts)와 고른 것(on) */
export type Picks = { opts: string[]; on: string[] };
/** 단계 줄의 한 칸: 단계 이름과 상태 (skip은 해당하지 않아 건너뛴 단계) */
export type StageMark = [string, 'done' | 'now' | 'todo' | 'skip'];
/**
 * 답 버튼을 누른 순간 그 줄의 버튼과 고른 것을 읽는다. 여러 개 고르는 칩은 「다 골랐어요」를 누를 때 눌린 칩을 고른 것으로 본다.
 * 입력 칸이 있는 서식(날짜 · 촬영 조건 · 옷 정보 · 가격 등)은 남기지 않는다(내 답 말풍선에 적은 값이 남는다)
 */
function readPicks(row: HTMLElement, target: EventTarget): Picks | null {
  const b = (target as Element).closest?.('button');
  if (!b || b.disabled) return null;
  if (row.querySelector('input, textarea, select, .base-form, .book-pick')) return null;
  // 줄 밖의 버튼(작업 그만두기): 고른 것 없이 버튼 줄만 남긴다
  if (!row.contains(b)) return { opts: [...row.querySelectorAll('button:not(.strong, .cand-one button)')].map(x => x.textContent?.trim() ?? '').filter(Boolean), on: [] };
  const chips = row.querySelector('button[aria-pressed]');
  if (chips && b.hasAttribute('aria-pressed')) return null;
  const say = (x: Element) => x.textContent?.trim() ?? '';
  const all = [...row.querySelectorAll('button')].filter(x => !x.closest('.cand-now'));
  const opts = (chips ? all.filter(x => !x.classList.contains('strong')) : all).map(say).filter(Boolean);
  // 칩 줄의 「다 골랐어요」는 눌린 칩이 고른 것이고, 칩 옆의 다른 버튼(딱히 없어요 · 다른 요청)은 그 버튼이 고른 것이다
  const on = chips && b.classList.contains('strong') ? all.filter(x => x.getAttribute('aria-pressed') === 'true').map(say) : [say(b)];
  if (!on.length) on.push(say(b));
  for (const x of on) if (!opts.includes(x)) opts.push(x);
  return { opts, on };
}

/** 부서가 준비하는 동안 하는 일 */
/** 내 코디 평가(아틀리에) · 옷장 점검(상담실)을 맡긴 의뢰서 (확인 전표가 곧 의뢰서다) */
const letterSent = (letter: Letter, at: string, ask: AskRow[]): Msg => ({ by: 'dept', at, sentAt: at, viaSlip: true, dept: FLOWS[letter].dept, state: 'sent', ask, letter });
/** 작업실 직원 얼굴 그림 이름 (결과 말풍선 왼쪽 동그라미) */
const STAFF_FACE: Record<Dept, string> = { pressing: 'squirrel', atelier: 'fox', studio: 'raccoon', private: 'owl' };
/** 편지로 답하는 일의 준비 중 한 줄 */
const LETTER_DOING: Record<Letter, string> = { critique: '코디를 살펴보고 있어요', checkup: '옷장을 살펴보고 있어요', versus: '착용컷을 견주어 보고 있어요' };
const DOING: Record<Dept, string> = { atelier: '코디를 고르고 있어요', studio: '착용컷을 찍고 있어요', private: '꼼꼼히 살펴보고 있어요', pressing: '상품컷을 만들고 있어요' };
/** live: 실제 요청에서 만든 상담(id = 상담 번호), jobs: 그 상담의 요청 번호들, saved: 저장된 말 중 가장 늦은 번호 (맡긴 직후 붙여 둔 말을 언제 지울지 정한다) */
export type Talk = { id: number; title: string; updated: string; unread?: boolean; msgs: Msg[]; draft?: Draft; started?: string; stylist?: Stylist; live?: boolean; jobs?: number[]; saved?: number };
/** n일 전 날짜(YYYY-MM-DD). 시안의 예시 상담 시작일에 쓴다 */
const daysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toLocaleDateString('sv-SE'); };
/** 상담 시작일 안내: 2026년 11월 27일 목요일 */
const dayLine = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' });

/** 고객 카드: 「내 정보」에 있는 칸 (customer-card.ts의 CARD_KEYS). 상담 메모(memos)는 주인이 직접 한 말 한 줄이다 */
type ProfileKey = 'height' | 'weight' | 'top_size' | 'waist' | 'shoe' | 'moods' | 'avoid' | 'personal_color' | 'interest' | 'memos';
const PROFILE_LABEL: Record<ProfileKey, string> = { height: '키', weight: '몸무게', top_size: '상의 사이즈', waist: '허리', shoe: '신발', moods: '좋아하는 것', avoid: '피하고 싶은 것', personal_color: '퍼스널 컬러', interest: '요즘 관심사', memos: '상담 메모' };
const PROFILE_UNIT: Partial<Record<ProfileKey, string>> = { height: 'cm', weight: 'kg', waist: 'inch', shoe: 'mm' };
type Profile = Record<ProfileKey, string | string[]>;
const PROFILE_DEMO: Profile = { height: '163', weight: '55', top_size: 'S', waist: '26', shoe: '230', moods: ['단정한', '여리여리한'], avoid: ['짧은 기장', '핑크'], personal_color: '여름 쿨', interest: ['정장룩'], memos: ['회사에 셔츠를 자주 입어요', '초록은 아직 없어서 한 벌 들이고 싶어요'] };
/** 바뀌는 값 하나. 목록 칸(좋아하는 것 · 피하는 것)은 더한다 */
type Change = { key: ProfileKey; from?: string; to: string; add?: boolean };

/** 글에서 치수 · 취향을 낱말 규칙으로 찾는다. 실제로는 작업자가 답장과 함께 찾아 보내고, 앱은 적어 둘지만 묻는다 */
function findChanges(text: string, prof: Profile): Change[] {
  const out: Change[] = [];
  const num = (k: ProfileKey, v: number | string) => { const from = String(prof[k] ?? ''); const to = String(v); if (from !== to) out.push({ key: k, from: from || undefined, to }); };
  const rel = text.match(/(\d+(?:\.\d+)?)\s*(?:kg|킬로)\s*(?:정도\s*)?(빠졌|빠져|쪘|쪄|늘었)/);
  const abs = text.match(/몸무게\s*(?:는|가)?\s*(\d{2,3})/) ?? text.match(/(\d{2,3})\s*(?:kg|킬로)(?!\s*(?:정도\s*)?(?:빠|쪘|쪄|늘))/);
  if (rel) num('weight', Number(prof.weight) + (/(빠)/.test(rel[2]) ? -1 : 1) * Number(rel[1]));
  else if (abs) num('weight', abs[1]);
  const h = text.match(/키\s*(?:는|가)?\s*(\d{3})/); if (h) num('height', h[1]);
  const w = text.match(/허리\s*(?:는|가)?\s*(\d{2}(?:\.5)?)/); if (w) num('waist', w[1]);
  const sh = text.match(/(?:신발|발)\s*(?:은|는|이|가)?\s*(\d{3})/); if (sh) num('shoe', sh[1]);
  const top = text.match(/상의\s*(?:는|가)?\s*(XS|S|M|L|XL)\b/); if (top) num('top_size', top[1]);
  for (const m of text.matchAll(/([가-힣A-Za-z]{1,8}?)(?:은|는|이|가)?\s*(?:저한테\s*|제게\s*)?(?:안 어울려|안 어울리|싫어|별로|피하고)/g))
    if (!(prof.avoid as string[]).includes(m[1])) out.push({ key: 'avoid', to: m[1], add: true });
  for (const m of text.matchAll(/([가-힣A-Za-z]{1,8}?)(?:이|가|은|는)?\s*(?:잘 어울려|좋아해|좋더라)/g))
    if (!(prof.moods as string[]).includes(m[1])) out.push({ key: 'moods', to: m[1], add: true });
  return out;
}
const showValue = (k: ProfileKey, v?: string) => v ? `${v}${PROFILE_UNIT[k] ?? ''}` : '';

/** 반말 담당일 때 해요체 문장을 반말로 바꾼다. 시안용 규칙이며, 실제 답장은 작업자가 처음부터 그 말투로 쓴다 */
const CASUAL_PHRASES: [string, string][] = [
  ['어서 오세요.', '어서 와.'], ['무엇을 도와드릴까요?', '뭘 도와줄까?'], ['말씀해 주시면', '말해 주면'], ['말씀해 주세요', '말해 줘'], ['말씀해 주신', '말해 준'],
  ['여쭤볼게요', '물어볼게'], ['괜찮으시면', '괜찮으면'], ['마음에 드시면', '마음에 들면'], ['아시는', '아는'], ['비워 두시면', '비워 두면'],
  ['고르셔도', '골라도'], ['고르신', '고른'], ['맡기신', '맡긴'], ['맡기시기', '맡기기'], ['맡기실', '맡길'], ['쓰시거나', '쓰거나'], ['하신', '한'], ['보실 수', '볼 수'], ['찾으시는', '찾는'], ['원하시는', '원하는'], ['느껴지셨나요?', '느껴졌어?'], ['정도세요?', '정도야?'], ['고민되세요?', '고민돼?'], ['찾으세요?', '찾아?'], ['좋으세요?', '좋아?'], ['정하실 수', '정할 수'], ['입으세요?', '입어?'], ['있으세요?', '있어?'], ['괜찮으세요?', '괜찮아?'],
  ['보세요', '봐'], ['오세요', '와'], ['쓰세요', '써'], ['하세요', '해'], ['제가', '내가'], ['저한테', '나한테'],
];
const CASUAL_ENDINGS: [RegExp, string][] = [
  [/드릴게요/g, '줄게'], [/드릴까요/g, '줄까'], [/드렸어요/g, '줬어'], [/드려요/g, '줘'], [/주세요/g, '줘'], [/주시면/g, '주면'],
  [/이에요/g, '이야'], [/예요/g, '야'], [/에요/g, '야'], [/했어요/g, '했어'], [/해요/g, '해'], [/돼요/g, '돼'], [/까요/g, '까'],
  [/([가-힣])요([.?!,]|$|\s)/g, '$1$2'],
];
const casual = (t: string) => CASUAL_ENDINGS.reduce((x, [a, b]) => x.replace(a, b), CASUAL_PHRASES.reduce((x, [a, b]) => x.split(a).join(b), t));

const GREETING = '어서 오세요. 오늘은 무엇을 도와드릴까요? 편하게 말씀해 주시면 필요한 것은 제가 다시 여쭤볼게요.';
const JACKETS = { wool: '/local-assets/demo/jacket-wool.jpg', leather: '/local-assets/demo/jacket-leather.jpg', cotton: '/local-assets/demo/jacket-cotton.jpg' };

const TALKS: Talk[] = [
  { id: 6, title: '새 상담', updated: '방금', msgs: [] },
  {
    id: 11, started: daysAgo(1), title: '겨울 코디 착용컷 비교', updated: '어제',
    msgs: [
      { by: 'stylist', at: '19:02', text: GREETING },
      { by: 'me', at: '19:03', text: '듀플 코트 코디랑 아이보리 재킷 코디, 착용컷으로 비교해 주세요. 주말에 둘 중 하나 입으려고요.' },
      { by: 'stylist', at: '19:03', text: '착용컷 비교로 102 포토 스튜디오에 맡겨 드릴게요. 이대로 괜찮으세요?', rows: [['입힐 코디', '듀플 코트 · 아이보리 재킷'], ['배경', '주말 거리'], ['요청', '둘 중 하나 고르기']], step: 'confirm', sentAt: '19:04' },
      { by: 'dept', at: '19:20', sentAt: '19:04', startAt: '19:06', viaSlip: true, dept: 'studio', state: 'done', ask: [['입힐 코디', '듀플 코트 · 아이보리 재킷'], ['배경', '주말 거리'], ['요청', '둘 중 하나 고르기']], result: {
        type: 'shots', title: '겨울 코디', pick: 0, comment: '눈 오는 낮 거리와 저녁 거리에서 한 벌씩 찍었어요. 오래 걷는 주말이면 더플 코트가 더 따뜻하고 편해 보여요.',
        shots: [
          { src: '/local-assets/demo/recent-duffle.jpg', title: '더플 코트 코디', note: '하늘색 코트와 레그워머가 눈 오는 거리에 잘 어울려요. 오래 걸어도 따뜻해요.' },
          { src: '/local-assets/demo/recent-khaki.jpg', title: '카키 재킷 코디', note: '프릴 스커트와 브라운 톤이 차분해요. 저녁 약속이 있으면 이쪽이 더 단정해요.' },
        ],
      } },
    ],
  },
  {
    id: 10, started: daysAgo(0), title: '주말 코디 상담', updated: '방금',
    msgs: [
      { by: 'stylist', at: '16:02', text: GREETING },
      { by: 'me', at: '16:03', text: '이번 주말에 전시회 가요. 오래 걸어도 편한 코디로 골라 주세요.' },
      { by: 'stylist', at: '16:03', text: '코디 추천으로 101 스타일링 아틀리에에 맡겨 드릴게요. 이대로 괜찮으세요?', rows: [['상황', '주말 · 전시회'], ['요청', '오래 걸어도 편하게']], step: 'confirm', sentAt: '16:04' },
      { by: 'dept', at: '16:04', sentAt: '16:04', startAt: '16:05', viaSlip: true, dept: 'atelier', state: 'working', ask: [['상황', '주말 · 전시회'], ['요청', '오래 걸어도 편하게']], round: 1 },
    ],
  },
  {
    id: 9, started: daysAgo(0), title: '출근 코디 상담', updated: '방금',
    msgs: [
      { by: 'stylist', at: '15:20', text: GREETING },
      { by: 'me', at: '15:21', text: '요즘 3kg 빠져서 바지가 헐렁해요. 허리 25로 맞춰서 출근 코디 추천해 주세요. 그리고 핑크는 저한테 안 어울려요.' },
      { by: 'card', at: '15:21', changes: [{ key: 'weight', from: '55', to: '52' }, { key: 'waist', from: '26', to: '25' }, { key: 'avoid', to: '핑크', add: true }] },
      { by: 'stylist', at: '15:21', text: '코디 추천으로 101 스타일링 아틀리에에 맡겨 드릴게요. 이대로 괜찮으세요?', rows: [['상황', '출근']], step: 'confirm' },
    ],
    draft: { flow: 'atelier', scene: ['출근'], pick: {}, cands: [] },
  },
  {
    id: 1, started: daysAgo(0), title: '면접 코디 상담', updated: '방금', unread: true,
    msgs: [
      { by: 'stylist', at: '13:57', text: GREETING },
      { by: 'me', at: '13:58', text: '내일 오전에 면접이 있어요. 단정한데 너무 딱딱해 보이지는 않았으면 좋겠어요.' },
      { by: 'stylist', at: '13:58', text: '코디 추천으로 101 스타일링 아틀리에에 맡겨 드릴게요. 이대로 괜찮으세요?', rows: [['시간대', '오전'], ['상황', '면접'], ['장소', '실내'], ['분위기', '단정하게']], step: 'confirm', sentAt: '13:59' },
      { by: 'dept', at: '14:09', sentAt: '13:59', startAt: '14:01', viaSlip: true, dept: 'atelier', state: 'done', ask: [['시간대', '오전'], ['상황', '면접'], ['장소', '실내'], ['분위기', '단정하게']], round: 1, result: { type: 'look', looks: [
        { title: '단정한 첫인상', ids: [13, 1, 3, 8], reason: '라운드 티와 블랙 롱스커트로 선을 정리하고, 하트 귀걸이로 표정을 부드럽게 했어요.' },
        { title: '부드러운 첫인상', ids: [2, 1, 3, 8], reason: '아이보리 골지 니트로 인상을 한결 부드럽게 했어요. 하의와 구두는 같아 단정함은 그대로예요.' },
        { title: '또렷한 첫인상', ids: [29, 1, 3, 8], reason: '체크 리본 블라우스로 얼굴 주변에 포인트를 줬어요. 리본이 작아 면접 자리에도 과하지 않아요.' },
      ] } },
      { by: 'me', at: '14:20', text: '「메리제인 펌프스 7cm」 다른 걸로 바꿔 주세요 (굽 · 기장이 아쉬워요)' },
      { by: 'dept', at: '14:21', dept: 'atelier', state: 'done', ask: [['고칠 점', '구두만 낮은 굽으로']], round: 2, result: { type: 'look', looks: [
        { title: '편안한 첫인상', ids: [13, 1, 33, 8], base: [13, 1, 3, 8], reason: '플랫 메리제인으로 바꿨어요. 스커트 길이와 둥근 앞코가 잘 어울려 단정함은 그대로예요.' },
        { title: '부드럽고 편안하게', ids: [2, 1, 33, 8], base: [2, 1, 3, 8], reason: '니트 코디도 같은 플랫으로 맞췄어요. 오래 서 계셔도 편해요.' },
        { title: '또렷하고 편안하게', ids: [29, 1, 33, 8], base: [29, 1, 3, 8], reason: '블라우스 코디도 플랫으로 바꿨어요. 리본 포인트는 그대로 살렸어요.' },
      ] } },
      { by: 'me', at: '14:30', text: '이 재킷 같이 걸치면 어때요? 살까 고민돼요.', attach: [{ kind: 'link', label: '브라운 레더 퍼 재킷', src: JACKETS.leather, site: 'shop.example.com' }] },
      { by: 'dept', at: '14:31', dept: 'private', state: 'done', ask: [['상담할 옷', '브라운 레더 퍼 재킷'], ['상황', '면접 코디에 걸칠지']], result: {
        type: 'verdict', name: '브라운 레더 퍼 재킷', src: JACKETS.leather, verdict: 'think', price: '32만 원', material: '양가죽 · 안감 무톤', headline: '예쁘지만 지금은 겹쳐요',
        reason: '면접에는 겉옷 없이도 충분해요. 주말용으로는 잘 어울리지만 비슷한 레더 재킷이 이미 있어요.',
        dups: [{ id: 106, why: '같은 크롭 길이의 레더 재킷이라 쓰임이 겹쳐요.' }],
      } },
      { by: 'me', at: '14:41', text: '편안한 첫인상으로 착용컷도 부탁드려요.' },
      { by: 'dept', at: '14:50', dept: 'studio', state: 'done', ask: [['입힐 코디', '편안한 첫인상'], ['모델', '얼굴 있는 AI 모델'], ['배경', '아이보리 스튜디오']], result: {
        type: 'photo', title: '편안한 첫인상 착용컷', src: '/local-assets/demo/recent-boutique.jpg', ids: [13, 1, 33, 8], comment: '실내 조명 아래에서 단정하게 찍었어요. 플랫 슈즈라 걷는 자세도 자연스러워요.',
      } },
    ],
  },
  {
    id: 7, started: daysAgo(0), title: '재킷 구매 상담', updated: '2시간 전',
    msgs: [
      { by: 'me', at: '11:10', text: '재킷 셋 중에 하나만 사려고요. 어떤 게 좋을까요?', attach: [
        { kind: 'photo', label: '카키 울 벨트 재킷', src: JACKETS.wool }, { kind: 'link', label: '브라운 레더 퍼 재킷', src: JACKETS.leather, site: 'shop.example.com' }, { kind: 'photo', label: '카키 코튼 필드 재킷', src: JACKETS.cotton }] },
      { by: 'dept', at: '11:24', dept: 'private', state: 'done', ask: [['후보', '3개'], ['요청', '출근용으로 하나만']], result: {
        type: 'compare', headline: '브라운 레더 퍼 재킷을 추천해요', reason: '카키 계열 겉옷은 이미 있어 브라운 레더가 새 조합을 만들어요.', pick: 1,
        options: [
          { name: '카키 울 벨트 재킷', src: JACKETS.wool, verdict: 'think', why: '단정하지만 가진 코트와 쓰임이 겹쳐요.', price: '18만 원', material: '울 60 · 폴리 40', dups: [106] },
          { name: '브라운 레더 퍼 재킷', src: JACKETS.leather, verdict: 'buy', why: '소재가 달라 겨울 코디의 폭이 넓어져요.', price: '32만 원', material: '양가죽 · 안감 무톤', note: '시즌오프 30% 할인 중', dups: [] },
          { name: '카키 코튼 필드 재킷', src: JACKETS.cotton, verdict: 'skip', why: '두께가 얇아 입을 수 있는 기간이 짧아요.', price: '9만 원', material: '면 100', dups: [] },
        ],
      } },
    ],
  },
  {
    id: 8, started: daysAgo(0), title: '레그워머 착용컷', updated: '3시간 전',
    msgs: [
      { by: 'me', at: '10:00', text: '레그워머 넣은 겨울 코디로 착용컷 부탁드려요.' },
      { by: 'dept', at: '10:15', dept: 'studio', state: 'done', ask: [['입힐 코디', '레그워머 겨울 코디'], ['배경', '카페'], ['시간', '노을']], result: {
        type: 'review', of: 'photo', title: '레그워머 겨울 착용컷',
        attempts: [{ src: '/local-assets/demo/recent-legwarmer.jpg', problems: ['레그워머가 상품컷의 골지 니트 대신 부클 소재처럼 보여요.', '반바지 자수가 상품컷보다 크게 들어갔어요.'] }],
      } },
    ],
  },
  {
    id: 2, started: daysAgo(1), title: '레그워머 맡기기', updated: '어제',
    msgs: [
      { by: 'me', at: '12:40', text: '새로 산 레그워머 등록해 주세요. 아이보리 한 쌍만요.', attach: [{ kind: 'photo', label: '원본 사진', src: '/local-assets/originals/legwarmer-ivory-support.webp' }] },
      { by: 'dept', at: '12:52', dept: 'pressing', state: 'done', ask: [['색', '아이보리'], ['사이즈', 'FREE'], ['메모', '한 쌍만']], result: {
        type: 'product', title: '도톰 부클 레그워머', src: '/local-assets/products/scarfleg-00000000-37-v1.png', shelf: '4F 스카프 · 레그웨어',
        attrs: [['분류', '레그웨어 · 레그워머', 'ai'], ['색', '아이보리', 'me'], ['사이즈', 'FREE', 'me'], ['소재', '울', 'ai'], ['계절', '가을 · 겨울', 'ai'], ['분위기', '캐주얼', 'ai'], ['착용 높이', '종아리', 'ai']],
      } },
    ],
  },
  {
    id: 3, started: daysAgo(1), title: '니트 관리 상담', updated: '어제',
    msgs: [
      { by: 'me', at: '어제', text: '이 니트에 보풀이 자꾸 생겨요. 어떻게 관리하면 좋아요?', attach: [{ kind: 'item', label: SHORT[2], src: '/local-assets/products/top-ivory-v1.png' }] },
      { by: 'stylist', at: '어제', text: '골지 니트는 마찰이 많은 옆구리와 소매에 보풀이 잘 생겨요.', points: ['뒤집어서 세탁망에 넣어 울 코스로 세탁해요', '보풀은 당기지 말고 제거기로 결대로 밀어요', '가방 끈이 닿는 쪽은 번갈아 메 주세요'] },
    ],
  },
];

/** 글을 낱말 규칙으로 가른다. 앱 안에서는 AI를 부르지 않는다(adr/0001). 어디에도 안 걸리면 말로 답한다 */
function guessFlow(text: string, attach: Attach[]): FlowKey | null {
  // 옷장을 돌아봐 달라는 말. 「옷장에 있는 옷으로 코디」처럼 옷장만 나오는 말은 받지 않는다
  if (/옷장.*(점검|진단|돌아봐|정리해)|옷장\s*(전체\s*)?(을|를|좀|한번|\s)*\s*(봐|살펴)/.test(text)) return 'checkup';
  if (/정보.*(수정|고쳐|고치|바꿔)|사이즈.*(수정|고쳐|고치|바꿔)|이름.*(바꿔|고쳐)/.test(text)) return 'details';
  if (/수선|다시 손질|손봐|색이 .*(어둡|밝)|상품컷.*(이상|다르|어둡)/.test(text)) return 'repair';
  if (/착용컷|착샷/.test(text) && /고쳐|고치|수정/.test(text)) return 'shotfix';
  // 「착용컷 비교」는 구매 비교가 아니라 이미 찍은 착용컷끼리 견주는 일
  if (/착용컷|착샷|입은 모습/.test(text) && /비교|견줘|나란히/.test(text)) return 'versus';
  // 새 옷을 권해 달라는 말은 옷 추가가 아니다: 담당이 대화로 답하며 제안한다
  if (/새 옷|없는 옷/.test(text) && /제안|추천|권해/.test(text)) return /코디/.test(text) ? 'atelier' : null;
  // 「맡겨 줘」만으로는 새 옷 맡기기로 보지 않는다 (다른 일을 맡기라는 말일 때가 많다)
  if (/등록|새 옷|새로 (산|샀)|샀어|옷장에 (넣|맡|걸)|진열해/.test(text)) return 'pressing';
  if (/살까|사도 될|살지|구매|사려고|고민돼|비교/.test(text) || attach.some(a => a.kind === 'link')) return 'private';
  if (/착용컷|착샷|입은 모습|입혀|사진으로 보여/.test(text)) return 'studio';
  if (wantsLook(text)) return 'atelier';
  return null;
}
/** 글로 적은 점검 목적. 목적이 드러나지 않으면 옷장 전체를 본다 */
const focusOf = (text: string): CheckupFocus => /다음 (계절|철|시즌)/.test(text) ? 'next' : /이번|지금|계절/.test(text) ? 'now' : /출근|회사|일할/.test(text) ? 'work' : /주말|나들이/.test(text) ? 'weekend' : /모임|행사|결혼식|약속/.test(text) ? 'event' : 'all';
/** 글에서 뽑을 수 있는 값은 미리 채워 다시 묻지 않는다 */
function draftFrom(flow: FlowKey, text: string, attach: Attach[]): Draft {
  const words = EVENTS.filter(v => text.includes(v));
  if (/결혼식|웨딩/.test(text) && !words.includes('하객')) words.push('하객');
  // 글에 날이 있으면 그 날짜로 (날씨를 찾는다)
  const date = sayDay(text, isoDay(0));
  const size = saySize(text);
  const price = text.match(/(\d+(?:\.\d+)?\s*만\s*원)/)?.[1];
  const color = ['블랙', '화이트', '아이보리', '베이지', '브라운', '네이비', '그레이', '카키', '핑크'].find(c => text.includes(c));
  const look = attach.find(a => a.kind === 'look');
  const opt = [color, size, price].filter(Boolean).join(' · ');
  return {
    flow, scene: [...new Set(words)], ...(date ? { date } : {}), pick: look ? { look } : {},
    ...(flow === 'atelier' && (date || words.length) ? { purpose: 'real' as const } : {}),
    cands: attach.filter(a => a.kind === 'photo' || a.kind === 'link'),
    product: flow === 'private' && opt ? opt : undefined,
    info: flow === 'pressing' && opt ? opt : undefined,
    note: flow === 'repair' && /어둡|밝|다르|이상/.test(text) ? text : undefined,
  };
}

/** 사진 · 링크 예시 (후보를 더할 때마다 다음 것을 쓴다) */
/** 시연용 계정에서 막는 버튼: 기능 메뉴 · 물음의 답 · 결과 아래의 다음 일 */
const GUEST_LOCKED = ':is(.flow-menu, .quick, .quick-links, .compose-bubble) :is(button, input), .keep-btn, .next-chip';
/** 한 번에 보낼 수 있는 사진 · 링크 · 옷의 수 */
const ATTACH_MAX = 5;
/** 구매 상담 한 번에 견주는 옷 수 (서버 requestCompare와 같다) */
const CAND_MAX = 10;
/** 받은 옷을 초안에 더한다. 후보를 더하는 중이면 그 물음에 머문다 */
/** 처음에 사진을 여러 장 주면 여러 벌인지 한 벌의 여러 사진인지 알 수 없으므로 후보 물음에서 확인한다 */
const addCands = (d: Draft, more: Attach[], step?: string): Draft => ({ ...d, cands: d.flow === 'private' ? [...d.cands, ...more.map(a => ({ ...a, lot: 1 + Math.max(0, ...d.cands.map(c => c.lot ?? 0)) }))].slice(0, CAND_MAX) : [...d.cands, ...more], ...(step === 'cand' || (d.flow === 'private' && step === 'source' && more.filter(a => a.file).length > 1) ? { asking: 'cand' as StepKind } : {}) });
/** 심층 분석에 더할 수 있는 참고 사진 (서버의 REF_PHOTO_MAX와 같다) */
const DEEP_PHOTOS = 4;
const SOURCES: Attach[] = [
  { kind: 'photo', label: '카키 울 벨트 재킷', src: JACKETS.wool },
  { kind: 'link', label: '브라운 레더 퍼 재킷', src: JACKETS.leather, site: 'shop.example.com' },
  { kind: 'photo', label: '카키 코튼 필드 재킷', src: JACKETS.cotton },
];

/** 첨부 종류 딱지 (이슈 #294): 올린 사진 · 상품 링크 · 옷장의 상품컷 · 코디를 대화에서 구분해 보인다 */
const ATTACH_KIND: Record<Attach['kind'], string> = { photo: '사진', link: '링크', item: '상품컷', look: '코디' };

function AttachView({ a, onRemove, wardrobe }: { a: Attach; onRemove?: () => void; wardrobe?: Item[] }) {
  const x = onRemove && <button type="button" className="x" aria-label="첨부 빼기" onClick={onRemove}>×</button>;
  // Styling room에서 맞춰 보낸 코디: 무슨 옷을 넘겼는지 보이게 한 벌씩 가로로 늘어놓는다 (전신 배치는 빈 곳이 많아 높이에 비해 옷이 작았다)
  const look = a.kind === 'look' && a.ids && wardrobe ? a.ids.map(id => wardrobe.find(w => w.id === id)).filter((w): w is Item => !!w) : [];
  if (look.length) return <span className="look-attach"><em className="attach-kind">{ATTACH_KIND.look}</em><span className="look-attach-row">{look.map(it => <span key={it.id} title={it.name}><FitPhoto it={it} trim="top" /></span>)}</span><small>{a.label}</small>{a.extras?.map((e, k) => <ExtraChip key={k} e={e} />)}{x}</span>;
  // 사진이 있는 첨부(사진 · 내 옷 · 상품 링크)는 사진을 크게, 이름은 그 아래 작게
  if (a.src && a.kind !== 'look') return <span className="attach-card" data-kind={a.kind}><em className="attach-kind">{ATTACH_KIND[a.kind]}</em><img src={a.src} alt="" referrerPolicy="no-referrer" /><span className="attach-name">{a.label}</span>{a.kind === 'link' && <small>↗ {a.site ?? a.label}</small>}{x}</span>;
  if (a.kind === 'link') return <span className="rich-link"><span><b>{a.label}</b><small>↗ {a.site ?? a.label}</small></span>{x}</span>;
  return <span className={`tag tag-${a.kind}`}>{a.src && <img src={a.src} alt="" />}{a.label}{a.kind === 'photo' && !a.src && ' · 사진이 남아 있지 않아요'}{x}</span>;
}

/** 결과 없이 실패한 의뢰를 다시 맡긴다. 까닭에 답하는 메모를 함께 적을 수 있다 (비우면 그대로 다시). others는 같은 줄에 이어 놓는 다른 선택지 */
function RetryForm({ onRetry, others = [] }: { onRetry: (memo: string) => Promise<unknown>; others?: { label: string; run: () => void }[] }) {
  const [memo, setMemo] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <form className="retry-form" onSubmit={async e => { e.preventDefault(); setBusy(true); await onRetry(memo.trim()); setBusy(false); }}>
      <textarea rows={2} maxLength={300} value={memo} onChange={e => setMemo(e.target.value)} aria-label="다시 맡기며 전할 메모" placeholder="전할 메모 (예: 갈색 꽃 세 개가 달린 목걸이 하나만)" />
      <div className="quick" data-act={others.length ? 'retry' : undefined}>
        <button type="submit" className="slip-primary" disabled={busy}>{busy ? '맡기는 중…' : '다시 맡기기'}</button>
        {others.map(o => <button type="button" key={o.label} onClick={o.run}>{o.label}</button>)}
      </div>
    </form>
  );
}

/** 내 옷에서 고르기: 종류 탭과 사진 목록 (Apple Messages의 목록 고르기를 참고) */
const PICK_TABS: [string, string[]][] = [['상의', ['top']], ['하의', ['bottom']], ['원피스', ['dress']], ['아우터', ['outer']], ['신발', ['heels', 'casual']], ['가방', ['bigbag']], ['소품', ['jewel', 'belthat', 'eyewatch', 'scarfleg']]];
function ListPicker({ wardrobe, items, onPick, onClose, multi }: {
  wardrobe: Item[]; items: Record<number, ProtoItem>; onPick: (it: Item) => void; onClose: () => void;
  /** 여러 벌 담기(Styling room): 고른 옷을 표시하고, 다 고르면 담는다 */
  multi?: { selected: number[]; onDone: (ids: number[]) => void };
}) {
  const [tab, setTab] = useState(0);
  const [sel, setSel] = useState<number[]>(multi?.selected ?? []);
  // 진열 중인 옷만 (상품컷을 기다리거나 숨긴 옷은 고르지 않는다)
  const list = wardrobe.filter(w => PICK_TABS[tab][1].includes(w.seg) && items[w.id] && w.prepared !== false && !w.hidden).slice(0, 60);
  const pick = (w: Item) => multi ? setSel(xs => xs.includes(w.id) ? xs.filter(x => x !== w.id) : [...xs, w.id]) : onPick(w);
  return (
    <div className="picker" role="dialog" aria-label="내 옷에서 고르기">
      <div className="picker-head"><b>{multi ? 'Styling room에 담을 옷' : '내 옷에서 고르기'}</b>
        <span>{multi && <button type="button" className="button primary" onClick={() => multi.onDone(sel)}>{sel.length}벌 담기</button>}<button type="button" className="quiet" onClick={onClose}>닫기</button></span>
      </div>
      <div className="picker-tabs">{PICK_TABS.map(([name], i) => <button key={name} type="button" aria-pressed={i === tab} onClick={() => setTab(i)}>{name}</button>)}</div>
      <ul className="picker-grid">
        {list.map(w => <li key={w.id}><button type="button" aria-pressed={multi ? sel.includes(w.id) : undefined} onClick={() => pick(w)}><img src={items[w.id].img} alt="" /><span>{items[w.id].name}</span></button></li>)}
      </ul>
    </div>
  );
}

/** 샘플 옷에서 고르기: 종류 탭을 오가며 여러 벌을 골라 한 번에 옷장에 건다. 이미 걸어 둔 샘플은 고르지 않는다. 빈 층에서 왔으면(floor) 그 층의 종류부터 보인다 */
function SamplePicker({ base, floor, owned, onDone, onClose }: { base: string; floor?: number; owned: Set<string | undefined>; onDone: (picked: Sample[]) => Promise<unknown>; onClose: () => void }) {
  const [tab, setTab] = useState(() => Math.max(0, PICK_TABS.findIndex(([, segs]) => segs.some(seg => floorOf({ seg: seg as Seg }) === floor))));
  const [sel, setSel] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const done = async () => { setBusy(true); await onDone(SAMPLES.filter(s => sel.includes(s.key))); setBusy(false); };
  return (
    <div className="picker" role="dialog" aria-label="샘플 옷에서 고르기">
      <div className="picker-head"><b>샘플 옷에서 고르기</b>
        <span><button type="button" className="button primary" disabled={!sel.length || busy} onClick={() => void done()}>{busy ? '거는 중…' : sel.length ? `${sel.length}점 옷장에 걸기` : '옷장에 걸기'}</button><button type="button" className="quiet" disabled={busy} onClick={onClose}>닫기</button></span>
      </div>
      <div className="picker-tabs">{PICK_TABS.map(([name], i) => <button key={name} type="button" aria-pressed={i === tab} onClick={() => setTab(i)}>{name}</button>)}</div>
      <ul className="picker-grid">
        {SAMPLES.filter(s => PICK_TABS[tab][1].includes(s.seg)).map(s => <li key={s.key}><button type="button" title={s.name} disabled={busy || owned.has(s.key)} aria-pressed={sel.includes(s.key)} onClick={() => setSel(xs => xs.includes(s.key) ? xs.filter(x => x !== s.key) : [...xs, s.key])}>
          <img src={`${base}${s.key}.webp`} alt="" /><span>{owned.has(s.key) ? '옷장에 있어요' : s.name}</span></button></li>)}
      </ul>
    </div>
  );
}

/** 실제 연결: 요청 목록 · AI 연결 상태 · 처음 열 요청 번호(상단바 알림의 ?open=) · 저장된 상담과 대화 */
/** 상담 그룹: 주인이 만드는 폴더. 상담 하나는 그룹 하나에만 든다 */
export type ConsultGroup = { id: string; name: string; ids: number[] };
/** 보관한 상담과 상담 그룹 (이슈 #155, account_state의 concierge_shelf) */
export type ConsultShelf = { archived: number[]; groups: ConsultGroup[] };
/** 그룹 이름 길이 한도 (src/lib/consult-shelf.ts의 GROUP_NAME_MAX와 같다) */
const GROUP_NAME_MAX = 20;

/** 그룹 이름 적는 칸: Enter나 다른 곳을 누르면 저장하고, Esc면 그만둔다 */
function GroupName({ initial, onDone }: { initial: string; onDone: (name: string | null) => void }) {
  const [v, setV] = useState(initial);
  const done = useRef(false);
  const finish = (name: string | null) => { if (done.current) return; done.current = true; onDone(name); };
  return (
    <form className="group-name" onSubmit={e => { e.preventDefault(); finish(v); }}>
      <input autoFocus value={v} maxLength={GROUP_NAME_MAX} placeholder="그룹 이름" aria-label="그룹 이름" onChange={e => setV(e.target.value)}
        onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); finish(null); } }} onBlur={() => finish(v)} />
    </form>
  );
}
export type ConsultLive = { jobs: JobView[]; status: AiStatus | null; open?: number; consults?: ConsultView[]; shelf?: ConsultShelf };
/** 열린 상담이 없음을 뜻하는 번호(열리면 곧 빈 새 상담으로 바뀐다). 저장된 상담은 양수, 맡기기 전 새 상담은 음수다 */
const HOME = 0;
/** 아직 저장하지 않은 대화(묻는 말 · 확인 전표)와 맡긴 직후의 말. 실제 상담 뒤에 붙여 보이고, wait 요청 · waitSaved 말이 목록에 나타나면 지운다 */
type Overlay = { msgs: Msg[]; draft?: Draft; title?: string; started?: string; stylist?: Stylist; wait?: number; waitSaved?: number };
type Res = { ok: boolean; error?: string; id?: number };
/** 앱 안에서 AI를 부르지 않으므로(adr/0001) 맡길 결과가 없는 자유 대화는 아직 받을 곳이 없다 (2단계에서 대화 저장과 함께) */
const NO_FREE = '지금은 코디 추천 · 착용컷 · 구매 상담 · 옷 추가 · 수선을 부서에 맡겨 드릴 수 있어요. 결과가 도착한 뒤에는 그 결과에 대해 편하게 물어보셔도 돼요.';
/** 상품이 도착했을 때 탭 제목 앞에 붙이는 말 */
const CLIP_TITLE = '상품이 도착했어요 · ';
/** 결과 아래 「작업 그만두기」를 누르면 남는 내 말 */
const QUIT_SAID = '이 작업은 여기까지 할게요.';
const NO_BUY_SAID = '이번에는 안 살게요.';
/** 착용컷 비교에서 한 장으로 정한 말. 새로 고쳐도 마친 비교로 남게 이 모양으로 가린다 (endSaid) */
const pickSaid = (title: string) => `「${title}」, 이 착용컷으로 할게요.`;
const isPickSaid = (text: string) => /^「.+」, 이 착용컷으로 할게요\.$/.test(text);
const DEFAULT_SHOT_OPT: ShotOpt = { model: 'face', hair: 'auto', background: 'studio', time: 'auto', pose: 'stand' };
const DEFAULT_SHOT: { sum: string; opt: ShotOpt } = { sum: shotSum(DEFAULT_SHOT_OPT), opt: DEFAULT_SHOT_OPT };
const isOutside = (u?: string): u is string => !!u && /^https:\/\//.test(u);
/** 첨부의 사진 파일: 올린 사진, 또는 앞 결과에 쓰인 앱 안의 사진(/img/…)을 다시 읽은 것 */
const photoFile = async (c: Attach): Promise<File | undefined> => {
  if (c.file || !c.src?.startsWith('/')) return c.file;
  try { const b = await (await fetch(c.src)).blob(); return b.type.startsWith('image/') ? new File([b], 'photo', { type: b.type }) : undefined; } catch { return undefined; }
};
/** 앞 의뢰의 참고 사진을 다시 맡길 수 있게 붙인다 (k번째 후보의 것, -1이면 전체에 붙인 것) */
const jobPics = (j: Parameters<typeof candPhotosOf>[0], k: number): Attach[] => candPhotosOf(j, k).map((src, n) => ({ kind: 'photo', label: `참고 사진 ${n + 1}`, src }));
/** 주소의 끝부분: 같은 사이트의 링크를 견줄 때 가른다 */
const linkTail = (u: string) => { try { const { pathname, search } = new URL(u); const t = pathname + search; return t.length > 13 ? `…${t.slice(-12)}` : t; } catch { return ''; } };
const hostOf = (u: string) => { try { return new URL(u).host; } catch { return u; } };
/** 사진은 긴 변 2048px로 줄여 보낸다(서버 액션 본문 한도 4MB). 비교 후보가 많으면 더 줄인다 */
const shrink = async (f: File, side = 2048) => (await import('@/components/wardrobe/shrink')).shrinkPhoto(f, side);

/** 사진 여러 장을 서버 액션 한도(4MB) 안에 담는다. 모두 합쳐 넘치면 긴 변을 함께 줄여 다시 담는다 (사이즈표 글자가 읽히도록 처음부터 작게 줄이지 않는다) */
const packPhotos = async (form: FormData, list: { key: string; file: File; side: number }[]) => {
  for (const scale of [1, .8, .64, .5, .4]) {
    let total = 0;
    for (const x of list) { const f = await shrink(x.file, Math.round(x.side * scale)); total += f.size; form.set(x.key, f); }
    if (total < 3.6e6) return;
  }
};
/** 올린 사진을 photo_1 … photo_4로 담는다. 없으면 undefined */
const photoForm = async (as: Attach[]): Promise<FormData | undefined> => {
  const files = as.flatMap(a => (a.file ? [a.file] : [])).slice(0, PICS_MAX), form = new FormData();
  for (const [k, f] of files.entries()) form.set(`photo_${k + 1}`, await shrink(f, 1024));
  return files.length ? form : undefined;
};
/** 묻는 말에 붙인 것을 담당에게 함께 넘긴다: 사진은 파일로, 링크는 주소와 상품 사진으로, 옷장 옷 · 코디는 번호로 */
const attachForm = async (as: Attach[]): Promise<FormData | undefined> => {
  if (!as.length) return undefined;
  const form = await photoForm(as) ?? new FormData();
  form.set('links', JSON.stringify(as.filter(a => a.url).map(a => ({ url: a.url, src: a.src ?? '', name: a.label }))));
  form.set('attached', as.filter(a => a.kind === 'item' || a.kind === 'look').map(a => a.kind === 'item' ? `옷장의 옷 「${a.label}」${a.id ? ` (id ${a.id})` : ''}`
    : `코디 「${a.label}」 (옷 id ${(a.ids ?? []).join(', ')}${a.extras?.length ? `, 옷장에 없는 옷 ${a.extras.map(e => e.name).join(' · ')}` : ''})`).join('\n'));
  return form;
};

/**
 * rehearsal: 리허설 (/ai/rehearsal). 예시 상담 없이 빈 상담에서 시작하고, 맡기면 몇 초 뒤 예시 결과가 도착해 다음 단계로 넘어갈 수 있다.
 * 저장 · 이미지 생성 · 작업자 호출을 하지 않는다 (live가 없을 때와 같다)
 */
/** tour: 매장 안내(/tour)의 리허설에서 갤러리로 쓸 예시 룩. 예시 결과를 「예시」로 부르고 진행을 안내 카드에 알린다. fresh: 안내에서 새로 산 옷(옷 추가에서 사진 대신 고른다). cardDemo: 고객 카드에 예시 값을 쓴다 (로컬 모드 예시 화면). sampleBase: 샘플 옷 사진이 있는 주소 */
export function Consult({ items, wardrobe, live, rehearsal = false, tour, fresh, cardDemo = false, phone = false, sampleBase = '/local-assets/samples/' }: { phone?: boolean; sampleBase?: string; items: Record<number, ProtoItem>; wardrobe: Item[]; live?: ConsultLive; rehearsal?: boolean; tour?: Look[]; fresh?: Item; cardDemo?: boolean }) {
  const router = useRouter();
  const nm = (id: number) => items[id]?.name ?? '';
  const liveJobs = live?.jobs;
  // 요청 목록이 바뀔 때만 다시 만든다 (items는 같은 화면에서 바뀌지 않는다)
  const liveConsults = live?.consults;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const serverTalks = useMemo(() => liveJobs ? talksFromJobs(liveJobs, id => items[id]?.name, liveConsults) : [], [liveJobs, liveConsults]);
  // 옷장에 옷을 고르러 다녀오면 맡겨 둔 상태(연 상담 · 맡기기 전 대화)로 다시 시작한다 (consult-return.ts)
  const [overlay, setOverlay] = useState<Record<number, Overlay>>(() => (peekParked()?.overlay as Record<number, Overlay> | undefined) ?? {});
  const [demoTalks, setDemoTalks] = useState(() => (peekParked()?.demo as typeof TALKS | undefined) ?? (live || rehearsal ? [] : TALKS));
  const merged = (t: Talk, o?: Overlay): Talk => o ? { ...t, msgs: [...t.msgs, ...o.msgs], draft: o.draft, title: o.title ?? t.title, stylist: o.stylist ?? t.stylist } : t;
  // 맡긴 요청과 저장한 말이 목록에 나타난 상담의 붙여 둔 말은 그리지 않는다 (같은 말이 잠깐 두 번 보이지 않게). 지우는 것은 아래 effect가 한다
  const landed = (id: number, o: Overlay) => !!liveJobs && !!(o.wait || o.waitSaved) && !o.draft
    && (!o.wait || liveJobs.some(j => j.id === o.wait)) && (!o.waitSaved || (serverTalks.find(t => t.id === id)?.saved ?? 0) >= o.waitSaved);
  const shown = Object.fromEntries(Object.entries(overlay).filter(([id, o]) => !landed(Number(id), o))) as Record<number, Overlay>;
  const talks: Talk[] = !live ? demoTalks : [
    // 아직 맡기지 않은 새 상담 (번호가 음수이거나, 맡겼지만 목록에 아직 없는 것)
    ...Object.entries(shown).filter(([id]) => !serverTalks.some(t => t.id === Number(id))).sort(([a], [b]) => Math.abs(Number(b)) - Math.abs(Number(a)))
      .map(([id, o]) => ({ id: Number(id), title: o.title ?? '새 상담', updated: '방금', msgs: o.msgs, draft: o.draft, started: o.started, stylist: o.stylist })),
    ...serverTalks.map(t => merged(t, shown[t.id])),
  ];
  // 고객 카드와 저장 동의. 동의 전에는 처음 한 번 묻고, 동의하지 않으면 그 상담 안에서만 참고한다
  const [profile, setProfile] = useState<Profile>(PROFILE_DEMO);
  // 「내 정보」의 「상담에서 알게 된 정보 저장」 설정. 꺼져 있으면 적지도 묻지도 않는다
  const [consent, setConsent] = useState(true);
  // 고객 카드 고치기 (카드 ⋯ 메뉴의 「바로 고치기」)
  const [cardEdit, setCardEdit] = useState(false);
  // 예시 화면의 고객 카드 값: 예시 대화에서 알아들은 값이 바로 보이게 profile에서 만든다
  const demoCard = useMemo<CardProfile>(() => ({
    interest: profile.interest as string[], interest_at: daysAgo(12), moods: profile.moods as string[], avoid: profile.avoid as string[],
    memos: (profile.memos as string[]).map((text, i) => ({ text, at: daysAgo(30 - i * 9) })),
  }), [profile]);
  // 기본 담당은 「내 정보」에서 정하고, 상담마다 바꿀 수 있다
  // 기본 담당은 「내 정보」에서 정한다(profile의 stylist). 상담마다 머리에서 바꿀 수 있다
  const [baseStylist, setBaseStylist] = useState<Stylist>(STYLISTS[0]);
  useEffect(() => { const p = readLS<{ stylist?: unknown; consult_memory?: unknown }>(KEYS.profile, {}); setBaseStylist(readStylist(p.stylist)); setConsent(readMemory(p.consult_memory) !== 'off'); }, []);
  const [stylistOpen, setStylistOpen] = useState(false);
  /** 상담 목록에서 ⋯ 메뉴를 연 줄: 상담 번호(보관 · 그룹 · 지우기) 또는 그룹 번호(이름 바꾸기 · 그룹 지우기) */
  const [rowMenu, setRowMenu] = useState<number | string | null>(null);
  useEffect(() => {
    if (rowMenu == null) return;
    const close = (e: MouseEvent) => { if (!(e.target as Element).closest?.('.row-menu')) setRowMenu(null); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [rowMenu]);
  const [openId, setOpenId] = useState(() => {
    const back = peekParked();
    if (back) return back.openId;
    if (!live) return rehearsal ? HOME : 9;
    const asked = live.open ? serverTalks.find(t => t.jobs?.includes(live.open!)) : undefined;
    return asked?.id ?? HOME;
  });
  const [notice, setNotice] = useState('');
  // 이미 열린 화면에서 상단바 알림으로 다른 요청을 고르면(?open=) 그 요청이 든 상담으로 옮긴다
  const askedOpen = live?.open;
  useEffect(() => {
    const t = askedOpen ? serverTalks.find(x => x.jobs?.includes(askedOpen)) : undefined;
    if (t) setOpenId(t.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 주소의 요청 번호가 바뀔 때만 옮긴다. 상담 목록이 새로 와도 사용자가 연 상담을 바꾸지 않는다
  }, [askedOpen]);
  const [sending, setSending] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  // 사진 고르기를 연 자리: 묻는 중인 칸의 답(answer)이거나 입력 칸 첨부(attach)
  const fileFor = useRef<'answer' | 'attach' | number>('attach');
  const [linkHint, setLinkHint] = useState(false);
  // Styling room은 옷장의 것 하나다. 컨시어지에서는 담긴 옷을 보기만 하고, 담고 빼는 것은 옷장에서 한다
  const [room, setRoom] = useState<number[]>(live ? [] : [13, 1, 33, 8]);
  // 실제 연결에서는 옷장의 Styling room에 담아 둔 옷을 읽는다. 맡겨 둔 상태는 다 읽은 뒤 지운다
  useEffect(() => {
    const sel = readLS<number[]>(KEYS.selection, []).filter(id => items[id]);
    if (live || sel.length) setRoom(sel);
    clearParked();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 처음 열 때 한 번만 옷장 Styling room을 읽는다
  }, []);
  // 자료 서랍: 평소에는 닫혀 있고, 답장 속 사진이나 머리의 「자료」를 누르면 오른쪽에 펼친다. 숫자는 펼쳐 보일 결과의 대화 위치
  /** 결과의 다음 일 버튼으로 시작한 일이면 그 결과의 자리 (흐름 지도의 갈래) */
  const origin = useRef<number | undefined>(undefined);
  const [picker, setPicker] = useState<'mine' | 'attach' | 'sample' | null>(null);
  const [sampleFloor, setSampleFloor] = useState<number>();
  const [text, setText] = useState('');
  const [attach, setAttach] = useState<Attach[]>([]);
  const [memo, setMemo] = useState({ price: '', note: '' });
  /** 룩북에서 고르기로 불러온 코디 (undefined 아직 안 불러옴) */
  const [savedLooks, setSavedLooks] = useState<Look[] | null | undefined>(tour);
  // 직접 말하기: 누르면 대화 끝에 내 말풍선이 미리 떠서 그 안에 쓴다 (아래 입력 칸 대신)
  const [chatOpen, setChatOpen] = useState(false);
  // 새 옷 정보 서식 펼침 (「옷 정보를 넣을까요?」의 정보 넣기)
  // 한 번 정한 촬영 조건은 기억해 두었다가 다음에 「지난번처럼」으로 권한다 (Intercom의 속성 저장을 참고)
  // 브라우저에 남겨 두어 새로 열어도 이어지고(2026-12-18 주인: 아이보리 스튜디오로 찍지 않았는데 지난 조건으로 보였다), 남은 것이 없으면 이 상담의 마지막 착용컷 조건을 쓴다.
  // 둘 다 없으면 지난 조건을 보이지 않고 촬영 조건 서식부터 연다(기본값을 지난 조건처럼 보이지 않는다)
  const [savedShot, setSavedShot] = useState<{ sum: string; opt: ShotOpt } | null>(null);
  useEffect(() => { const o = readLS<ShotOpt | null>(KEYS.lastShot, null); if (o?.background) setSavedShot({ sum: shotSum(o), opt: o }); }, []);
  const feed = useRef<HTMLOListElement>(null);
  const talk: Talk = talks.find(t => t.id === openId) ?? { id: openId, title: '새 상담', updated: '방금', msgs: [] };
  const talkShot = talk.msgs.findLast(m => m.by === 'dept' && m.result?.type === 'photo' && !!m.result.opt);
  const pastShot = savedShot ?? (talkShot?.by === 'dept' && talkShot.result?.type === 'photo' && talkShot.result.opt ? { sum: shotSum(talkShot.result.opt), opt: talkShot.result.opt } : null);
  const lastShot = pastShot ?? DEFAULT_SHOT;
  const setLastShot = (o: { sum: string; opt: ShotOpt }) => { setSavedShot(o); writeLS(KEYS.lastShot, o.opt); };

  // 맡긴 요청과 저장한 말이 목록에 나타나면 브라우저에 붙여 둔 말을 지운다 (실제 상담이 같은 말을 다시 그린다)
  useEffect(() => {
    if (!liveJobs) return;
    setOverlay(o => {
      const gone = Object.entries(o).filter(([k, v]) => landed(Number(k), v)).map(([k]) => k);
      if (!gone.length) return o;
      const n = { ...o };
      for (const k of gone) delete n[Number(k)];
      return n;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- landed는 liveJobs · serverTalks만 본다
  }, [liveJobs, serverTalks]);
  // 결과에서 바로 맡긴 일(다시 맡기기 · 이 사진으로 할게요 · 제 의견은 달라요 · 옷별 피드백)이 목록에 나타날 때까지는 「다음엔 무엇을 도와드릴까요?」를 띄우지 않는다.
  // 그 사이에는 내 말이 마지막이고 앞 결과가 끝난 것으로 남아 있어 메뉴가 잠깐 떴다가 사라졌다. 1분 안에 보이지 않으면 기다리지 않는다
  const [handing, setHanding] = useState<Handing>();
  useEffect(() => { if (handing && liveJobs && handedIn(handing, liveJobs)) setHanding(undefined); }, [handing, liveJobs]);
  useEffect(() => {
    if (!handing) return;
    const t = setTimeout(() => setHanding(undefined), 60_000);
    return () => clearTimeout(t);
  }, [handing]);
  // 준비 중인 요청이 있으면 5초마다, 없으면 30초마다 새로 읽는다
  const waiting = !!liveJobs?.some(j => j.status === 'pending' || j.status === 'running') || Object.values(overlay).some(o => o.wait || o.waitSaved) || !!handing;
  const isLive = !!live;
  useEffect(() => {
    if (!isLive) return;
    const t = setInterval(() => { if (document.visibilityState === 'visible') router.refresh(); }, waiting ? 5_000 : 30_000);
    return () => clearInterval(t);
  }, [isLive, waiting, router]);
  /**
   * 서버 액션 결과를 알리고 목록을 새로 읽는다. 맡긴 뒤 대화를 이어 저장하는 곳은 later로 두고 저장한 다음 reread를 부른다
   * (먼저 읽으면 저장 전의 대화가 와서 내 말이 두 번 보인다)
   */
  const reread = () => { router.refresh(); announceJobs(); };
  const call = async (p: Promise<Res>, done?: string, later = false) => {
    const r = await p.catch((): Res => ({ ok: false, error: '일을 마치지 못했어요. 잠시 뒤에 다시 부탁드려요.' }));
    if (!r.ok) setNotice(r.error || '일을 마치지 못했어요. 잠시 뒤에 다시 부탁드려요.');
    else { if (done) setNotice(done); if (!later) reread(); }
    return r;
  };
  const st = talk.stylist ?? baseStylist;
  /** 담당의 말투로 말한다 */
  const speak = (t: string) => st.tone === 'casual' ? casual(t) : t;
  const setTalkStylist = (x: Stylist) => {
    const s: Stylist = { mark: x.mark, tone: x.tone, field: x.field, fit: x.fit, tries: x.tries, budget: x.budget };
    patch(t => ({ ...t, stylist: s }));
    // 저장된 상담이면 담당도 저장한다 (새 상담은 처음 저장할 때 함께)
    if (live && openId > 0) void call(setConsultStylistAction(openId, s));
  };
  const roomItems = room.map(id => wardrobe.find(w => w.id === id)).filter((x): x is Item => !!x);
  const roomLook: Attach | undefined = roomItems.length ? { kind: 'look', label: `Styling room 코디 ${roomItems.length}벌`, ids: roomItems.map(it => it.id) } : undefined;

  // 답장 위치: 가장 새 말풍선(내 말 · 스타일리스트의 말 · 의뢰서와 결과)이 보이게 한다.
  // 내 마지막 말부터 한 화면에 들어가면 내 말을, 들어가지 않으면 새 말풍선의 머리를(결과가 온 의뢰서는 진행 막대 아래의 결과 말풍선을) 대화 칸 위에서 ANCHOR_GAP 자리에 둔다 (anchorTop).
  // 「답장을 쓰고 있어요」와 번호(data-i)가 없는 다음 일 메뉴는 기준으로 삼지 않는다. 쓰는 칸을 열어 두었으면 그 칸이 기준이다 (writeTop).
  // 사진이 늦게 떠 높이가 늘어도 사용자가 직접 움직이기 전까지는 그 자리에 붙여 둔다
  const pinned = useRef(true);
  /** 마지막으로 맞춘 자리와, 부드럽게 옮기는 중인 시각의 끝. 자리가 그대로면 다시 맞추지 않아 옮기는 움직임이 끊기지 않는다 */
  const goal = useRef(0);
  const slideEnd = useRef(0);
  const slideTo = useCallback((el: HTMLElement, top: number) => {
    goal.current = top;
    el.scrollTo({ top, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, []);
  const showLatest = useCallback(() => {
    const el = feed.current;
    if (!el) return;
    pinned.current = true;
    slideEnd.current = performance.now() + 700;
    slideTo(el, anchorTop(el));
  }, [slideTo]);
  /** 입력 칸을 펼치고 바로 쓸 수 있게 한다 (버튼 대신 직접 말할 때) */
  const openChat = useCallback(() => { setChatOpen(true); setTimeout(() => { textRef.current?.focus({ preventScroll: true }); showLatest(); }, 0); }, [showLatest]);
  /** 받은 결과에서 다른 상담의 결과를 눌렀을 때, 그 상담을 연 뒤 내려앉을 말 번호 */
  const landAt = useRef<number | null>(null);
  /** 시연용으로 보는 상담은 새 답장이 오지 않으므로, 맡기는 과정을 처음부터 읽게 첫 말에서 연다 */
  const fromTop = !!live && !live.status?.owner;
  /** 시연용 계정: 상담을 보기만 한다. 일을 시작하거나 답하는 버튼(GUEST_LOCKED)은 누르면 매장 안내를 권한다 */
  const guest = !!live?.status && !live.status.owner;
  const stopGuest = (e: React.MouseEvent) => {
    if (!guest || !(e.target as Element).closest(GUEST_LOCKED)) return;
    e.preventDefault(); e.stopPropagation();
    void askConfirm({ title: '구경 모드에서는 맡기실 수 없어요', body: '상담 목록에서 지난 상담과 결과를 보실 수 있어요. 직접 해 보고 싶으시면 매장 안내에서 예시 옷으로 체험해 보세요.', confirm: '매장 안내 받기', cancel: '계속 구경하기', go: true })
      // 앞서 하던 안내가 남지 않게 새로 연다
      .then(ok => { if (ok) location.assign(TOUR + '/ai'); });
  };
  useLayoutEffect(() => {
    const el = feed.current;
    if (!el) return;
    pinned.current = !fromTop;
    el.scrollTop = goal.current = fromTop ? 0 : anchorTop(el);
    slideEnd.current = 0;
    const land = landAt.current;
    landAt.current = null;
    const at = land === null ? null : el.querySelector<HTMLElement>(`:scope > [data-i="${land}"]`);
    if (at) { pinned.current = false; el.scrollTop = at.offsetTop - el.offsetTop - ANCHOR_GAP; }
    // 마지막 말풍선 안을 누른 뒤 그 자리에서 내용이 늘거나 대화 칸이 줄면, 가려진 만큼만 따라 내린다. 누른 자리는 화면에 남긴다
    let tap: { at: number; li: HTMLElement; on: HTMLElement; h: number; ch: number } | null = null;
    const lastLi = () => Array.from(el.querySelectorAll<HTMLElement>(':scope > li:is([data-i], .composing)')).at(-1);
    const follow = () => {
      if (!tap || performance.now() - tap.at > 1200 || lastLi() !== tap.li) return;
      const grew = tap.li.offsetHeight - tap.h + (tap.ch - el.clientHeight);
      if (grew <= 0) return;
      const box = el.getBoundingClientRect(), over = tap.li.getBoundingClientRect().bottom + ANCHOR_GAP - box.bottom;
      const room = tap.on.isConnected ? tap.on.getBoundingClientRect().top - box.top - ANCHOR_GAP : over;
      const by = Math.min(grew, over, room);
      if (by < 1) return;
      tap = { ...tap, h: tap.li.offsetHeight, ch: el.clientHeight };
      slideTo(el, el.scrollTop + by);
    };
    const stick = () => {
      if (!pinned.current) return follow();
      const top = anchorTop(el);
      if (Math.abs(top - goal.current) < 1) return;
      if (performance.now() < slideEnd.current) slideTo(el, top);
      else el.scrollTop = goal.current = top;
    };
    // 사용자가 직접 움직이면(휠 · 터치 · 스크롤바 · 키, 위아래 모두) 풀고, 맨 아래까지 내려오면 다시 붙인다.
    // 답장 자리 근처에서 다시 붙이면 아래로 내려 보던 중에 사진이 떠 그 자리로 끌려 올라가므로 맨 아래만 본다.
    // scroll 이벤트만으로 풀지 않는 것은 높이가 늘어난 직후의 이벤트에 잘못 풀리기 때문이다
    const onScroll = () => { if (el.scrollHeight - el.scrollTop - el.clientHeight < 40) pinned.current = !fromTop; };
    const unpin = () => { pinned.current = false; tap = null; };
    const onPress = (e: PointerEvent) => {
      unpin();
      const on = e.target as HTMLElement, li = on.closest<HTMLElement>('.chat-feed > li');
      if (li && li === lastLi()) tap = { at: performance.now(), li, on, h: li.offsetHeight, ch: el.clientHeight };
    };
    const onWheel = (e: WheelEvent) => { if (e.deltaY !== 0) unpin(); };
    const onKey = (e: KeyboardEvent) => { if (!(e.target as HTMLElement).closest('input, textarea, select') && ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key)) unpin(); };
    // 사진이 뜨거나 버튼 줄이 늦게 그려져 말 높이가 바뀌어도 그 자리에 붙여 둔다. 상담을 연 뒤에 붙은 말도 함께 본다
    const ro = new ResizeObserver(stick);
    const watch = () => Array.from(el.children).forEach(c => ro.observe(c));
    ro.observe(el);
    watch();
    const kids = new MutationObserver(watch);
    kids.observe(el, { childList: true });
    el.addEventListener('load', stick, true);
    el.addEventListener('scroll', onScroll);
    el.addEventListener('wheel', onWheel, { passive: true });
    el.addEventListener('keydown', onKey);
    el.addEventListener('touchmove', unpin, { passive: true });
    // 말풍선 안의 버튼 · 서식을 누르면 길이가 바뀔 수 있다. 보던 자리를 두고, 마지막 말풍선에서 새로 가려진 만큼만 따라간다 (새 말이 붙으면 다시 맞춘다)
    el.addEventListener('pointerdown', onPress);
    return () => {
      ro.disconnect(); kids.disconnect(); el.removeEventListener('load', stick, true); el.removeEventListener('scroll', onScroll); el.removeEventListener('wheel', onWheel);
      el.removeEventListener('keydown', onKey); el.removeEventListener('touchmove', unpin); el.removeEventListener('pointerdown', onPress);
    };
  }, [openId, slideTo, fromTop]);
  // 같은 상담에 새 말이 붙으면 부드럽게 옮긴다 (상담을 바꾼 것은 위에서 바로 맞춘다).
  // 「답장을 쓰고 있어요」가 답장으로, 의뢰서가 결과로 그 자리에서 바뀌면 말 수는 그대로이므로 마지막 말의 모양도 함께 본다.
  // 이때는 그 말풍선이 보이는 동안만 옮긴다 (위로 올려 지난 말을 읽는 중이면 끌어내리지 않는다)
  const lastSaid = talk.msgs.at(-1);
  const tailKey = lastSaid ? `${lastSaid.by}:${lastSaid.by === 'dept' ? lastSaid.state : ''}` : '';
  const seen = useRef({ id: openId, n: talk.msgs.length, tail: tailKey });
  useLayoutEffect(() => {
    const was = seen.current, el = feed.current;
    seen.current = { id: openId, n: talk.msgs.length, tail: tailKey };
    if (!el || was.id !== openId) return;
    const grew = talk.msgs.length > was.n;
    if (!grew && (talk.msgs.length < was.n || was.tail === tailKey)) return;
    if (!grew && !pinned.current) {
      const a = anchorOf(el)?.getBoundingClientRect(), f = el.getBoundingClientRect();
      if (!a || a.top >= f.bottom || a.bottom <= f.top) return;
    }
    showLatest();
  }, [openId, talk.msgs.length, tailKey, showLatest]);
  // 쓰는 칸이 열리거나 사진 · 링크가 붙으면 그 말풍선이 보이게 옮긴다. 떼어 낼 때는 움직이지 않는다
  const wrote = useRef({ open: chatOpen, n: attach.length, hint: linkHint });
  useLayoutEffect(() => {
    const was = wrote.current;
    wrote.current = { open: chatOpen, n: attach.length, hint: linkHint };
    if (chatOpen && (!was.open || attach.length > was.n || (linkHint && !was.hint))) showLatest();
  }, [chatOpen, attach.length, linkHint, showLatest]);
  // 깃털펜: 쓰기 시작하면 집어 들고(data-writing, CSS), 내 말이 하나 붙으면 짧게 한 획 긋고 그 말풍선 글자가 왼쪽부터 번지듯 나타난다.
  // 타자마다 움직이지 않는다. 상담을 바꾼 것은 새 말로 치지 않고, 움직임 줄이기 설정이면 움직이지 않는다
  const penRef = useRef<HTMLSpanElement>(null);
  const penWriting = chatOpen && !!text.trim();
  // 펜촉은 위를 향하고, 내 마지막 말풍선의 아래 끝 높이(--pen-y)를 따라간다. 쓰는 중이면 입력칸 아래 끝이다.
  // 대화를 스크롤하거나 말 높이가 바뀌면 다시 재고, 말풍선이 편지지 밖으로 나가면 편지지 위 · 아래 끝에 머문다
  useLayoutEffect(() => {
    const pen = penRef.current, el = feed.current;
    if (!pen || !el) { pen?.style.removeProperty('--pen-y'); return; }
    let raf = 0, last: number | null = null;
    const place = () => {
      raf = 0;
      const host = pen.offsetParent;
      const box = el.querySelector<HTMLElement>(':scope > li.composing textarea') ?? Array.from(el.querySelectorAll<HTMLElement>(':scope > li.msg-me .bubble')).at(-1);
      if (!box || el.hidden || !(host instanceof HTMLElement)) { pen.style.removeProperty('--pen-y'); return; }
      const f = el.getBoundingClientRect(), o = host.getBoundingClientRect();
      const y = Math.min(Math.max(box.getBoundingClientRect().bottom, f.top + PEN_EDGE), f.bottom - PEN_EDGE);
      const top = Math.round(y - o.top);
      // 펜이 위아래로 옮겨 가면 깃털이 따라오며 흔들린다 (처음 자리를 잡을 때는 흔들지 않는다)
      if (last !== null) swayQuill(pen, (top - last) * .06);
      last = top;
      pen.style.setProperty('--pen-y', `${top}px`);
    };
    const later = () => { if (!raf) raf = requestAnimationFrame(place); };
    place();
    const ro = new ResizeObserver(later);
    ro.observe(el);
    Array.from(el.children).forEach(c => ro.observe(c));
    el.addEventListener('scroll', later, { passive: true });
    window.addEventListener('resize', later);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); el.removeEventListener('scroll', later); window.removeEventListener('resize', later); };
  }, [openId, talk.msgs.length, chatOpen]);
  // 집어 들거나 내려놓아 기울기가 바뀔 때도 깃털이 흔들린다
  const wasWriting = useRef(penWriting);
  useEffect(() => {
    if (wasWriting.current === penWriting) return;
    wasWriting.current = penWriting;
    swayQuill(penRef.current, penWriting ? -2 : 2);
  }, [penWriting]);
  const meN = talk.msgs.filter(m => m.by === 'me').length;
  const seenMe = useRef({ id: openId, n: meN });
  useEffect(() => {
    const said = seenMe.current.id === openId && meN > seenMe.current.n;
    seenMe.current = { id: openId, n: meN };
    if (!said || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    penRef.current?.animate([{ translate: '0 0' }, { translate: '-22px 9px', offset: .35 }, { translate: '-4px 12px', offset: .6 }, { translate: '0 0' }], { duration: 650, easing: 'ease-in-out' });
    const bubble = Array.from(feed.current?.querySelectorAll<HTMLElement>(':scope > li.msg-me:not(.composing) .bubble') ?? []).at(-1);
    bubble?.animate([{ clipPath: 'inset(0 100% 0 0)', opacity: .4 }, { clipPath: 'inset(0 0 0 0)', opacity: 1 }], { duration: 450, easing: 'ease-out' });
  }, [openId, meN]);

  const now = () => new Date().toTimeString().slice(0, 5);
  /**
   * 지금 상담을 고친다. 예시는 상담 목록을 그대로 고치고, 실제 연결은 실제 상담 뒤에 붙인 말(overlay)만 고친다
   * (f가 돌려준 말 중 실제 상담에 없는 뒷부분이 overlay가 된다)
   */
  const patch = (f: (t: Talk) => Talk) => {
    if (!live) return setDemoTalks(ts => ts.map(t => t.id === openId ? f(t) : t));
    setOverlay(o => {
      const base = serverTalks.find(t => t.id === openId);
      const mine = o[openId];
      const cur = base ? merged(base, mine) : { id: openId, title: mine?.title ?? '새 상담', updated: '방금', msgs: mine?.msgs ?? [], draft: mine?.draft, started: mine?.started, stylist: mine?.stylist };
      const next = f(cur);
      return { ...o, [openId]: { msgs: next.msgs.slice(base?.msgs.length ?? 0), draft: next.draft, title: next.title, started: next.started, stylist: next.stylist, wait: mine?.wait, waitSaved: mine?.waitSaved } };
    });
  };
  /**
   * 맡긴 요청(job) · 저장한 말(saved)이 목록에 나타날 때까지 붙여 둔 말을 남긴다.
   * 새 상담(음수 번호)이면 받은 상담 번호(consult)로 옮겨 연다. 상담 표가 없으면 1단계처럼 첫 요청 번호가 상담 번호다
   */
  const settle = (consult: number, wait: { job?: number; saved?: number }) => {
    const from = openId;
    setOverlay(o => {
      const cur = o[from];
      if (!cur) return o;
      const next = { ...cur, wait: wait.job ?? cur.wait, waitSaved: wait.saved ?? cur.waitSaved };
      if (from === consult) return { ...o, [from]: next };
      const { [from]: _moved, ...rest } = o;
      void _moved;
      return { ...rest, [consult]: next };
    });
    if (from !== consult) {
      setOpenId(consult);
      const s = overlay[from]?.stylist;
      if (s) void setConsultStylistAction(consult, s);
    }
  };
  const awaitJob = (id: number) => settle(openId > 0 ? openId : id, { job: id });
  /** 방금 누른 버튼 줄: 누른 자리에서 바로 저장하면 아직 대화에 붙지 않았으므로 toStore가 여기서 채운다 */
  const justPicked = useRef<{ i: number; of: number; picks: Picks } | null>(null);
  /** 말풍선의 답 버튼 줄을 누르면 버튼과 고른 것을 남긴다 (작업 그만두기는 고른 것 없이 줄만). 결과 카드 · 서식의 버튼은 빼고 본다 */
  const keepPicks = (e: React.MouseEvent<HTMLElement>, i: number) => {
    const b = (e.target as Element).closest('button');
    if (!b || b.closest('form, .resume-card, .suggest-cards, .cand-now')) return;
    const row = b.classList.contains('quit') ? b.closest('.quick-links')?.previousElementSibling : b.closest('.quick');
    if (!(row instanceof HTMLElement) || !row.matches('.quick:not([data-past])')) return;
    const picks = readPicks(row, b);
    if (!picks) return;
    justPicked.current = { i, of: openId, picks };
    patch(t => ({ ...t, msgs: t.msgs.map((x, j) => (j === i && x.by === 'stylist' ? { ...x, picks } : x)) }));
  };
  /** 화면에 붙여 둔 말(아직 저장 안 한 말)을 저장할 모양으로. 올린 사진의 파일 · 임시 주소는 저장하지 않는다 (storeMsgs가 저장한 주소로 바꿔 넘긴다) */
  const toStore = (msgs: Msg[]): NewMessage[] => msgs.flatMap((m): NewMessage[] => {
    if (m.by === 'me') return [{ by: 'me', text: m.text, data: m.attach?.length ? { attach: m.attach.map(a => ({ kind: a.kind, label: a.label, ...(a.src?.startsWith('https://') ? { pic: true } : a.src && !a.src.startsWith('blob:') ? { src: a.src } : {}), ...(a.extras?.length ? { extras: a.extras } : {}), ...(a.site ? { site: a.site } : {}), ...(a.ids ? { ids: a.ids } : {}), ...(a.id ? { id: a.id } : {}), ...(a.url ? { url: a.url } : {}) })) } : {} }];
    const just = justPicked.current, picks = m.by === 'stylist' ? (just?.of === openId && talk.msgs[just.i] === m ? just.picks : m.picks) : undefined;
    if (m.by === 'stylist') return [{ by: 'stylist', text: m.text, data: { ...(m.rows ? { rows: m.rows } : {}), ...(m.groups?.length ? { groups: m.groups } : {}), ...(m.kept ? { kept: m.kept } : {}), ...(m.points ? { points: m.points } : {}), ...(m.step === 'confirm' ? { step: 'confirm' } : {}), ...(m.sentAt ? { sentAt: m.sentAt } : {}), ...(m.fromJob ? { fromJob: m.fromJob } : {}), ...(m.intent ? { intent: m.intent } : {}), ...(m.menu ? { menu: m.menu } : {}), ...(picks ? { picks } : {}), ...(m.stages ? { stages: m.stages } : {}) } }];
    if (m.by === 'card') return [{ by: 'card', text: '', data: { changes: m.changes, ...(m.undone ? { undone: true } : {}) } }];
    return [];
  });
  /** 대화에 이미 저장한 사진 (파일 → 주소). 같은 사진을 두 번 올리지 않는다 */
  const keptPhotos = useRef(new WeakMap<File, string>());
  /** 말을 저장한다. 올린 사진은 먼저 저장해, 새로 고쳐도 이름만 남지 않고 사진이 보이게 한다 (2026-12-26 주인) */
  const storeMsgs = async (consult: number | null, msgs: Msg[], jobId?: number) => {
    const kept = keptPhotos.current;
    const files = [...new Set(msgs.flatMap(m => (m.by === 'me' ? m.attach ?? [] : []).flatMap(a => (a.kind === 'photo' && a.file && !kept.has(a.file) ? [a.file] : []))))];
    try {
      for (let n = 0; n < files.length; n += 4) {
        const part = files.slice(n, n + 4), form = new FormData();
        for (const [k, f] of part.entries()) form.set(`photo_${k + 1}`, await shrink(f, 1024));
        const r = await saveConsultPhotos(form);
        if (!r.ok) throw new Error(r.error);
        r.srcs.forEach((src, k) => kept.set(part[k], src));
      }
    } catch { setNotice('올리신 사진을 대화에 남기지 못했어요. 새로 고치시면 사진 대신 이름만 보일 수 있어요.'); }
    const mine = msgs.map(m => (m.by === 'me' && m.attach?.some(a => a.file && kept.has(a.file)) ? { ...m, attach: m.attach.map(a => (a.file && kept.has(a.file) ? { ...a, src: kept.get(a.file) } : a)) } : m));
    return saveConsultMessages(consult, toStore(mine), jobId);
  };
  /** 상담 번호: 저장된 상담이면 그 번호, 새 상담이면 지금 만든다 (표가 없으면 undefined) */
  const consultId = async () => {
    if (openId > 0) return openId;
    const c = await saveConsultMessages(null, []).catch(() => null);
    return c?.ok ? c.consult : undefined;
  };
  /** 새 상담에서 맡기지 못했으면 방금 만든 빈 상담을 지운다 (목록에 빈 상담이 남지 않게, 이슈 #290) */
  const dropMade = (consult?: number) => { if (openId <= 0 && consult) void deleteConsultAction(consult).catch(() => null); };
  // 다른 상담으로 옮기면 쓰던 말풍선 · 메모도 닫는다 (새 상담에 따라오지 않게, 이슈 #290)
  const open = (id: number) => { setOpenId(id); setListOpen(false); setStylistOpen(false); setPicker(null); setText(''); setAttach([]); setNotice(''); setChatOpen(false); setMemo({ price: '', note: '' }); if (!live) setDemoTalks(ts => ts.map(t => t.id === id ? { ...t, unread: false } : t)); };
  /** 방금 만든 빈 새 상담. 그 상담이 열리기 전에 한 번 더 불려도 하나만 만든다 (열리면 비운다) */
  const madeBlank = useRef<number | null>(null);
  const newTalk = () => {
    const blank = talks.find(t => (live ? t.id < 0 : t.id !== HOME) && !t.msgs.length && !t.draft);
    if (blank) return open(blank.id);
    if (madeBlank.current !== null) return open(madeBlank.current);
    if (!live) { const id = madeBlank.current = Math.max(0, ...talks.map(t => t.id)) + 1; setDemoTalks(ts => [{ id, title: '새 상담', updated: '방금', msgs: [] }, ...ts]); return open(id); }
    // 실제 연결의 새 상담은 맡기기 전까지 음수 번호로 브라우저에만 둔다
    const id = madeBlank.current = -Date.now();
    setOverlay(o => ({ ...o, [id]: { msgs: [] } }));
    open(id);
  };
  /** 첫 인사. menu가 있으면 처음 메뉴에서 그 일을 골랐다는 표시를 남긴다 */
  /** 기능 메뉴: 말과 카드를 한 말풍선에 담는다. 첫 인사는 가운데에 큰 명조로 앞의 두 마디만 적는다 (나머지는 메뉴 아래 「그 밖의 것은 편하게 물어보세요」와 겹친다) */
  const menuSaid = (text: string, menu: React.ReactNode) => {
    const [hello, ask] = speak(text).match(/[^.?!]+[.?!]/g) ?? [];
    return (
      <div className="bubble menu-bubble">
        {text === GREETING ? <header className="welcome-head"><span>{hello}</span><h2>{ask?.trim()}</h2></header> : <Lines text={speak(text)} />}
        {menu}
      </div>
    );
  };
  const greet = (t: Talk, at: string, menu?: string): Msg[] => t.msgs.length ? [] : [{ by: 'stylist', at, text: GREETING, ...(menu ? { menu } : {}) }];
  /** 「다음엔 무엇을 도와드릴까요?」 메뉴에서 고른 일 (begin이 그 말풍선을 대화에 남긴다) */
  const menuPick = useRef<string | undefined>(undefined);
  /** 첫 말을 건넨 날을 상담 시작일로 둔다 */
  const since = (t: Talk) => t.started ?? daysAgo(0);
  /** 첫 말로 짓는 제목: 길면 낱말이 끊기지 않는 자리에서 줄인다 */
  const cutTitle = (s: string) => { if (s.length <= 18) return s; const at = s.lastIndexOf(' ', 18); return `${s.slice(0, at > 6 ? at : 18)}…`; };
  const titled = (t: Talk, s: string) => t.title === '새 상담' && s ? cutTitle(s) : t.title;
  /** 상담 제목은 다시 찾을 때 떠올릴 말로 짓는다 (예: 출근 코디 상담). 첫 문장은 대화에 그대로 남는다 */
  const OCCASIONS = ['출근', '면접', '데이트', '하객', '모임', '여행', '주말', '저녁', '전시회', '결혼식'];
  const topic = (d: Draft) => d.flow === 'atelier' ? `${d.scene.find(x => OCCASIONS.includes(x)) ?? ''} 코디 상담`.trim()
    : d.flow === 'studio' ? '착용컷 상담' : d.flow === 'critique' ? '코디 평가' : d.flow === 'versus' ? '착용컷 비교' : d.flow === 'private' ? `${d.cands[0]?.label ?? ''} 구매 상담`.trim()
    : d.flow === 'pressing' ? '옷 추가' : d.flow === 'details' ? '옷 정보 수정' : d.flow === 'checkup' ? '옷장 점검' : d.flow === 'shotfix' ? '착용컷 수정' : '옷 수선';
  const autoTitle = (t: Talk, d: Draft) => t.title === '새 상담' || /^(코디 상담|구매 상담)$/.test(t.title) ? topic(d) : t.title;

  /** 초안의 다음 물음: 고른 「더할 것」 → 꼭 필요한 빈 칸 → 확인 */
  const nextAsk = (d: Draft, at: string): Msg => {
    // 상담에서 파악한 옷 정보 · 지난 촬영 조건은 말풍선에 붙여, 답한 뒤에도 그대로 보인다
    const keptOf = (k: StepKind) => k === 'info' && d.infoSeed && !d.infoNew ? { kept: infoTabRows(d.infoSeed) } : k === 'shot' && pastShot && !d.shotNew ? { kept: shotTabs(pastShot.opt) } : {};
    if (d.asking) return { by: 'stylist', at, text: askText(d, d.asking) ?? QUESTION[d.asking], step: d.asking, ...keptOf(d.asking) };
    // 착용컷의 나머지 자리는 「옷 구성」 단계이므로 입힐 코디 바로 다음에 묻는다 (촬영 조건보다 먼저)
    const fillFirst = d.flow === 'studio' && filled(d, 'look') && !d.fill && lookCount(d) < 2;
    const miss = fillFirst ? undefined : FLOWS[d.flow].need.find(k => !filled(d, k));
    if (miss) return { by: 'stylist', at, text: askText(d, miss) ?? QUESTION[miss], step: miss, ...keptOf(miss) };
    // 정보 수정: 옷을 고르면 다음 말풍선에서 바로 정보 서식을 연다
    if (d.flow === 'details' && d.pick.mine?.id) return { by: 'stylist', at, text: `「${d.pick.mine.label}」의 정보를 고쳐 주세요. 고치신 내용을 한 번 보여 드린 뒤에 옷장에 반영할게요.`, act: { kind: 'item', item: d.pick.mine.id, at: -1 }, stages: detailStages(1) };
    if (fillFirst) return { by: 'stylist', at, text: '입힐 옷이 한 벌이에요. 나머지 자리는 무엇으로 채울까요? 「없는 옷」은 옷장에 없는 옷을 예시로 입혀 드려요.', step: 'fill' };
    const dept = DEPTS[FLOWS[d.flow].dept];
    const label = d.flow === 'private' && d.cands.length > 1 ? `후보 ${d.cands.length}개 비교` : flowLabel(d);
    // 맡길 옷 · 상담할 옷 · 기준 옷 · 입힐 코디 · 고칠 착용컷은 글자 대신 사진으로도 보인다
    const pics = [...d.cands.flatMap(c => [c.src, ...(c.pics ?? []).map(p => p.src)]), ...(d.pick.base?.ids ?? []).map(id => items[id]?.img), ...(d.pick.look?.ids ?? []).map(id => items[id]?.img), d.pick.mine?.src, d.fixShot?.src, ...(d.shots ?? []).map(s => s.src)].filter((x): x is string => !!x).slice(0, 8);
    return { by: 'stylist', at, text: `${dept.no} ${dept.ko}에 ${label}${josa(label, '을/를')} 맡겨 드릴게요. 이대로 괜찮으세요?`, rows: askRows(d), groups: askGroups(d), step: 'confirm', ...(pics.length ? { pics } : {}) };
  };
  /**
   * 코디 추천의 그날 날씨를 찾아 초안과 확인 전표에 붙인다 (찾지 못하면 붙이지 않고, 작업자가 계절로 판단한다).
   * 지금 묻는 상담에만 붙인다
   */
  const weatherFor = (d: Pick<Draft, 'flow' | 'date' | 'place'>) => {
    if (!live || d.flow !== 'atelier' || !d.date) return;
    const talkId = openId;
    void previewWeather(d.date, d.place ?? '').then(w => {
      if (!w) return;
      setOverlay(o => {
        const cur = o[talkId];
        if (!cur?.draft || cur.draft.date !== d.date) return o;
        const draft = { ...cur.draft, weather: w.text };
        const msgs = cur.msgs.map((m, j) => j === cur.msgs.length - 1 && m.by === 'stylist' && m.step === 'confirm' ? { ...m, rows: askRows(draft), groups: askGroups(draft) } : m);
        return { ...o, [talkId]: { ...cur, draft, msgs } };
      });
    }).catch(() => {});
  };
  const begin = (flow: FlowKey, said: string, att: Attach[], seed?: Partial<Draft>, memo: Msg[] = []) => {
    const at = now();
    const d = { ...draftFrom(flow, said, att), said, ...(origin.current != null ? { from: origin.current } : {}), ...seed };
    origin.current = undefined;
    const picked = menuPick.current;
    menuPick.current = undefined;
    weatherFor(d);
    patch(t => ({ ...t, updated: '방금', title: autoTitle(t, d), draft: d.flow === 'details' && d.pick.mine?.id ? undefined : told(d),
      started: since(t), msgs: [...greet(t, at, flow), ...t.msgs.filter(m => m.by !== 'typing'), ...(picked && t.msgs.length ? [{ by: 'stylist' as const, at, text: NEXT_ASK, menu: picked }] : []), { by: 'me', at, text: said, attach: att.length ? att : undefined }, ...memo, ...asks(d, at)] }));
  };
  /** 흐름 · 고른 방법에 따라 달라지는 물음 글 (없으면 QUESTION) */
  const askText = (d: Draft, k: StepKind): string | undefined => {
    if (d.flow === 'details' && k === 'mine') return '어떤 옷의 정보를 고칠까요?';
    if (k === 'shot' && !pastShot) return '어떻게 찍어 드릴까요? 촬영 배경과 모델을 골라 주세요.';
    if ((k === 'change' || k === 'add') && addable(d).some(x => x !== 'more')) return '무엇을 바꾸거나 더할까요?';
    if (k === 'fill') {
      const what = d.flow === 'atelier' ? '넣을 옷' : '입힐 옷';
      if (fillNone(d) && !d.fillMore) return `${what} 말고 나머지 자리도 채워 드릴까요?`;
      return d.flow === 'atelier'
        ? '나머지 자리는 무엇으로 채울까요? 「안 입던 옷」은 갤러리에도 최근 추천에도 없던 옷부터 골라 드리고, 「없는 옷」은 옷장에 없는 옷을 글자로 제안해 드려요.'
        : '나머지 자리는 무엇으로 채울까요? 「없는 옷」은 옷장에 없는 옷을 예시로 입혀 드려요.';
    }
    if (k === 'tint' && d.tintMore) return '색을 넘겨 보시고 마음에 드는 조합을 하나 골라 주세요.';
    if (d.flow === 'shotfix' && k === 'note') return '어떤 점을 고쳐 드릴까요? 고칠 점만 반영하고 자세 · 배경 · 옷은 그대로 둘게요.';
    if (k === 'pinfo' && (d.product || d.refs?.length || d.cands.length > 1)) return '더 넣으실 정보가 있으세요?';
    if (k === 'focus' && d.focusBy) return d.focusBy === 'season' ? '어느 계절에 입을 옷을 살펴볼까요?' : '어떤 자리에 입을 옷을 살펴볼까요?';
    if (k === 'base' && (baseIds(d).length || room.length)) return '담아 두신 옷이 Styling room에 있어요. 이 옷을 꼭 넣으시려면 「이대로 정할게요」를 눌러 주세요. 다른 옷은 옷장에서 더 담거나 빼실 수 있어요.';
    if (k === 'source' && d.want) return `「${d.want}」 같은 옷을 찾으셨나요? 그 상품의 사진이나 링크를 보내 주시면 구매할지 말지 함께 봐 드릴게요.`;
    if (k === 'look' && d.lookVia === 'book') return '갤러리에서 코디를 골라 주세요.';
    if (k === 'look' && d.lookVia === 'make') return '코디를 어떻게 만들까요? 직접 맞추시거나 스타일리스트에게 추천받으실 수 있어요.';
    if ((k === 'source' || k === 'cand') && d.heldPick) return '찜해 두신 것 중에 상담받고 싶은 것을 골라 주세요. 여러 벌을 고르셔도 돼요.';
    if (k === 'look' && d.lookVia === 'own') return '옷장에서 Styling room에 옷을 담아 오시면 이 상담에서 바로 보여 드려요. 다 맞추시면 아래 버튼을 눌러 주세요.';
    if (k === 'look' && d.flow === 'critique') return '어떤 코디를 봐 드릴까요? 저장한 코디나 Styling room의 옷을 쓰시거나 직접 맞추셔도 돼요.';
    if (k === 'cand' && mergeCount(d)) return `${mergeCount(d) < d.cands.length ? '방금 ' : ''}사진 ${mergeCount(d)}장을 받았어요. 서로 다른 옷이면 이대로 비교해 드리고, 한 벌을 여러 장 찍으신 거라면 한 벌로 묶어 드릴게요.`;
    if (k === 'cand' && d.cands.length === 1 && d.cands[0].pics?.length) return '이 옷은 사진을 모두 함께 볼게요. 견줄 옷이 있으시면 더해 주세요.';
    if (k === 'info' && d.flow === 'pressing' && !d.infoSeed && !d.infoNew) return '옷 정보를 알려 주시겠어요? 사이즈표나 상품 정보를 캡처한 사진을 주시면 프레싱 룸이 읽어서 채워 드려요.';
    if (k === 'source' && d.flow === 'pressing') return '어떤 옷을 옷장에 걸어 드릴까요?';
    if (k === 'etc' && d.flow === 'pressing') return '프레싱 룸에 요청하실 점이 있으세요?';
    if (k === 'etc' && d.flow === 'studio') return '포토 스튜디오에 요청하실 점이 있으세요?';
    if (k === 'etc' && d.flow === 'checkup') return '프라이빗 상담실에 요청하실 점이 있으세요?';
    if (k === 'source' && d.flow === 'private') return '어떤 옷인지 사진이나 링크로 보여 주세요. 여러 벌을 견주시거나 한 벌을 여러 장 찍으셨으면 한 번에 붙이셔도 돼요.';
    if (k === 'etc' && d.flow === 'critique') return d.ask?.kind === 'fit' ? `어떤 옷이 고민되세요? ${FIT_MAX}개까지 고르실 수 있어요.`
      : d.ask?.kind === 'find' ? '어느 자리의 아이템을 찾아 드릴까요? 지금 코디는 그대로 두고 옷장에서 골라 드릴게요.'
      : d.ask?.kind === 'scene' ? '언제, 어디에 입으시나요?' : '어떤 점이 궁금하세요?';
    if (k === 'etc' && d.flow === 'versus') return '더 전하실 말씀이 있으세요? 입으실 자리나 궁금한 점을 알려 주시면 그것부터 봐 드려요.';
    if (k === 'shot' && d.shotNew) return '촬영 조건을 정해 주세요.';
    if (k === 'info' && d.infoNew) return d.infoSeed ? '고칠 칸만 바꿔 주세요.' : '옷 정보를 적어 주세요.';
    if (k === 'info' && d.infoSeed) return d.asking === 'info' ? '지금 적어 둔 옷 정보예요. 고치실 곳이 있으세요?' : '상담하며 살펴본 옷 정보예요. 고치실 곳이 있으세요?';
    return undefined;
  };
  /**
   * 다음 물음들: 상담을 시작해 처음 물을 때는 단계 안내 말풍선을 먼저 띄운다 (단계가 둘 이상 남았을 때만).
   * 이번 답(prev → d)으로 건너뛰게 된 단계가 있으면 그 까닭을 먼저 말하고, 물음에는 그때의 단계 줄을 붙인다
   */
  const asks = (d: Draft, at: string, prev?: Draft): Msg[] => {
    const m = nextAsk(d, at);
    const left = stagesOf(d).filter(st => !stageDone(d, st)).length;
    const q: Msg = m.by === 'stylist' && m.step ? { ...m, stages: stageStates(d, m.step).map(st => [st.label, st.state]) } : m;
    const skips: Msg[] = prev ? newSkips(prev, d).map(text => ({ by: 'stylist', at, text })) : [];
    return [...(!d.stepsTold && m.by === 'stylist' && m.step && m.step !== 'confirm' && left > 2 ? [{ by: 'stylist' as const, at, text: stageIntro(d) }, ...(d.photoSet ? [{ by: 'stylist' as const, at, text: '옷 사진은 상담하신 사진으로 등록해 두었어요.', stages: stageStates(d, 'source').map((st): StageMark => [st.label, st.state]) }] : [])] : []), ...skips, q];
  };
  const told = (d: Draft): Draft => ({ ...d, stepsTold: true });
  /** 물음에 답한다: 내 말풍선으로 답을 남기고 다음 물음으로 */
  const answer = (said: string, change: (d: Draft) => Draft, att?: Attach[]) => {
    const at = now();
    patch(t => {
      if (!t.draft) return t;
      // 답하면 고른 「더할 것」은 끝난다. 이번 답이 새로 「더할 것」을 고른 경우만 남는다
      const d = change({ ...t.draft, asking: undefined });
      const ended = d.flow === 'details' && !!d.pick.mine?.id;
      return { ...t, draft: ended ? undefined : told(d), title: autoTitle(t, d), msgs: [...t.msgs, { by: 'me', at, text: said, attach: att }, ...asks(d, at, t.draft)] };
    });
    setPicker(null);
  };
  /** 확인 전표를 맡김으로 바꾼다. dispatch면 부서 의뢰(준비 중)를 붙인다 */
  const markSent = (t: Talk, at: string, d: Draft, dispatch: boolean): Talk => {
    const f = FLOWS[d.flow];
    const letter = d.flow === 'versus' ? d.flow : undefined;
    const round = f.dept === 'atelier' && !letter ? t.msgs.filter(m => m.by === 'dept' && m.dept === 'atelier' && !m.letter).length + 1 : undefined;
    const fromJob = d.from != null ? (p => p?.by === 'dept' ? p.job : undefined)(t.msgs[d.from]) : undefined;
    const msgs = t.msgs.map((x, j) => j === t.msgs.length - 1 && x.by === 'stylist' && x.step === 'confirm' ? { ...x, sentAt: at, ...(fromJob ? { fromJob } : {}), ...(d.intent ? { intent: d.intent } : {}) } : x);
    return { ...t, draft: undefined, msgs: dispatch ? [...msgs, { by: 'dept', at, viaSlip: true, dept: f.dept, state: 'sent', ask: askRows(d).length ? askRows(d) : [['맡긴 일', f.label]], round, from: d.from, ...(letter ? { letter } : {}) }] : msgs };
  };
  /** 초안을 실제 의뢰로 보낸다. 돌려받은 요청 번호(id)를 기다려 같은 상담에 붙인다 */
  const dispatchDraft = async (d: Draft, consult?: number): Promise<Res> => {
    const withConsult = (f: FormData) => { if (consult) f.set('consult', String(consult)); return f; };
    switch (d.flow) {
      case 'atelier': {
        const base = d.pick.base ? d.pick.base.ids ?? (d.pick.base.id ? [d.pick.base.id] : []) : [];
        // 결과 버튼이 만든 말(「…」으로 코디 추천해 주세요)은 기준 옷이 대신 전하므로 빼고, 기준 옷을 바꿨을 때 엇갈리지 않게 한다
        const said = /^「.+」(으로|로) 코디 추천해 주세요\.$/.test(d.said ?? '') ? '' : d.said;
        const request = [said, d.purpose === 'sample' ? '구경용 샘플 (입을 날 · 자리 없이 어울리는 조합)' : '', d.extras?.length ? `꼭 넣을 없는 옷(예시 옷으로): ${d.extras.map(e => `${e.slot} ${e.name}`).join(', ')}` : '', d.extras?.length && (d.fill ?? defaultFill(d)) === 'wardrobe' ? '나머지 자리는 내 옷장에서만' : '', d.extras?.length && d.fill === 'fresh' ? '나머지 자리는 내 옷장의 안 쓰던 옷으로' : '', d.fill === 'none' ? '넣을 옷 외에는 더하지 않기 (고른 옷만으로 코디)' : '', [d.sceneMemo, d.fillNote?.trim()].some(Boolean) ? `요청 사항: ${[d.sceneMemo, d.fillNote?.trim()].filter(Boolean).join(' / ')}` : '', d.scene.length ? `행사: ${d.scene.join(', ')}` : ''].filter(Boolean).join(' / ') || '어울리는 코디를 추천해 주세요.';
        const fillNow = d.fill ?? defaultFill(d);
        return requestOutfit(request, base, consult, d.extras?.length && (fillNow === 'wardrobe' || fillNow === 'fresh') ? 'mixed' : fillNow, { date: d.date, place: d.place, weather: d.weather, plans: d.plans, palette: d.fill === 'none' ? undefined : d.palette });
      }
      case 'studio': {
        const look = d.pick.look;
        if (!look?.ids?.length && !look?.extras?.length && !(d.fill && d.fill !== 'none')) return { ok: false, error: '착용컷에 입힐 코디를 골라 주세요.' };
        const label = (look?.label ?? '예시 코디 착용컷').replace(/^받은 코디 · \d*차 /, '').replace(/^Styling room 코디 \d+벌$/, 'Styling room 코디');
        // 옷 이름을 이어 붙인 꼬리표는 이름이 아니므로 「코디」로 넘겨 작업자가 이름을 짓게 한다 (look-options의 UNNAMED_SHOTS)
        const names = new Set([...(look?.ids ?? []).map(nm), ...(look?.extras ?? []).map(e => e.name)].filter(Boolean));
        const title = label.split(' · ').every(x => names.has(x)) ? '코디' : label;
        return requestLookImage({ title, item_ids: look?.ids ?? [], extras: look?.extras, fill: d.fill ?? 'none', ...(d.shotOpt ?? DEFAULT_SHOT.opt), memo: d.fillNote || undefined, consult, ...(d.sceneJob ? { scene_job: d.sceneJob } : {}) });
      }
      case 'private': {
        // 버튼이 만든 첫마디는 까닭이 아니므로 메모에 넣지 않는다 (작업자가 메모를 가장 우선한다)
        const said = /^(구매 상담 부탁드려요|이 옷이에요|다른 후보와 비교해 주세요|구매 상담을 다시 받고 싶어요)\.?$/.test(d.said ?? '') ? '' : d.said;
        // 목적 · 고민은 작업자가 그 점부터 보도록 메모 앞에 둔다
        const memo = [buyRows(d.buy).map(([k, v]) => `${k}: ${v}`).join(' / '), said, d.cands.length === 1 ? d.cands[0].note : '', d.product, d.fillNote?.trim() && `요청 사항: ${d.fillNote.trim()}`].filter(Boolean).join(' / ');
        if (!d.cands.length) return { ok: false, error: '사진이나 링크를 넣어 주세요.' };
        const f = withConsult(new FormData());
        f.set('memo', memo);
        if (d.refs?.length) f.set('refs', JSON.stringify(d.refs.map(a => a.url).filter(Boolean)));
        // 후보마다 더한 사진(photo_of에 후보 번호)을 먼저, 목적 · 고민에 붙인 참고 사진을 뒤에 photo_1 …로 담는다
        const pack: { key: string; file: File; side: number }[] = [];
        for (const [i, p] of [...d.cands.flatMap((c, of) => (c.pics ?? []).map(a => ({ a, of }))), ...(d.pics ?? []).map(a => ({ a, of: -1 }))].slice(0, BUY_PHOTO_MAX).entries()) {
          const file = await photoFile(p.a);
          if (!file) return { ok: false, error: `「${p.a.label}」 사진을 읽지 못했어요. 사진을 다시 붙여 주세요.` };
          pack.push({ key: `photo_${i + 1}`, file, side: 1600 });
          if (p.of >= 0) f.set(`photo_of_${i + 1}`, String(p.of));
        }
        if (d.cands.length === 1) {
          const c = d.cands[0];
          // 찜해 둔 옷 하나면 그 옷의 판정을 지금 상담에서 다시 맡긴다 (찜한 옷의 메모 · 참고 링크를 함께 본다)
          if (c.id && isCandidateId(c.id)) { await packPhotos(f, pack); return rejudgeHeldItem(jobOfCandidate(c.id), consult, memo, f); }
          const file = await photoFile(c);
          if (file) pack.push({ key: 'image', file, side: 2048 }); else if (isOutside(c.src)) f.set('image_url', c.src); else if (!c.url) return { ok: false, error: '사진이나 링크를 넣어 주세요.' };
          if (c.url) f.set('source_url', c.url);
          if (!c.file && c.src) f.set('name', c.label);
          await packPhotos(f, pack);
          return requestPurchase(f);
        }
        const side = d.cands.length > 6 ? 1024 : 1280;
        for (const [i, c] of d.cands.entries()) {
          // 후보마다 적은 말 · 가격은 그 후보의 메모로 보낸다 (작업자가 후보 줄에 함께 읽는다)
          if (c.note) f.set(`note_${i}`, c.note);
          if (c.id && isCandidateId(c.id)) { f.set(`held_${i}`, String(jobOfCandidate(c.id))); continue; }
          const file = await photoFile(c);
          if (file) pack.push({ key: `image_${i}`, file, side }); else if (isOutside(c.src)) f.set(`src_${i}`, c.src);
          if (c.url) f.set(`link_${i}`, c.url);
          if (!c.file && c.src) f.set(`name_${i}`, c.label);
        }
        await packPhotos(f, pack);
        return requestCompare(f);
      }
      // 정보 수정 · 내 코디 평가는 작업실에 맡기지 않는다 (서식에서 바로 저장 · 스타일리스트에게 묻는 말)
      case 'critique': case 'checkup': return { ok: false, error: '스타일리스트에게 바로 물어요.' };
      case 'versus': return requestShotVersus({ shots: (d.shots ?? []).map(s => ({ job: s.job, look_id: s.look })), note: d.fillNote ?? '', consult });
      case 'details': return { ok: false, error: '정보 수정은 서식에서 바로 저장해요.' };
      case 'shotfix': {
        const s = d.fixShot;
        if (!s?.job && !s?.look) return { ok: false, error: '고칠 착용컷을 골라 주세요.' };
        return requestShotFix({ job: s.job, look_id: s.look, fix: d.note ?? '', consult }, await photoForm(d.cands));
      }
      case 'repair': {
        const it = d.pick.mine;
        if (!it?.id) return { ok: false, error: '손볼 옷을 골라 주세요.' };
        const f = withConsult(new FormData());
        f.set('clothes_id', String(it.id)); f.set('memo', d.note ?? '');
        const c = d.cands[0];
        if (c?.file) f.set('photo', await shrink(c.file)); else if (isOutside(c?.src)) f.set('link', c!.src!); else if (c?.url) f.set('link', c.url);
        return requestRepair(f);
      }
      case 'pressing': {
        const c = d.cands[0], v = d.infoOpt;
        const f = new FormData();
        const file = c && await photoFile(c), pack: { key: string; file: File; side: number }[] = [];
        if (c && (file || isOutside(c.src))) {
          if (file) pack.push({ key: 'image', file, side: 2048 }); else f.set('image_url', c.src!);
          if (c.url) f.set('source_url', c.url);
          if (!c.file && c.src) f.set('name', c.label);
        } else if (c?.url) {
          const r = await readLink(c.url);
          if (!r.ok) return { ok: false, error: r.error };
          if (!r.info.image_url) return { ok: false, error: '링크에서 상품 사진을 찾지 못했어요. 사진을 직접 올려 주세요.' };
          f.set('image_url', r.info.image_url); f.set('source_url', r.info.source_url); f.set('name', r.info.name);
        } else return { ok: false, error: '사진이나 링크를 넣어 주세요.' };
        if (v) {
          if (v.name) f.set('name', v.name);
          if (v.seg) { f.set('seg', v.seg); f.set('subtype', v.subtype); }
          f.set('option', v.option); f.set('shop', v.shop); f.set('bought_at', v.bought);
          f.set('attrs', JSON.stringify(v.attrs));
        }
        f.set('memo', pressMemo(d));
        // 더한 사진(사이즈표 · 다른 각도)은 photo_1 … photo_4
        for (const [i, x] of d.cands.slice(1, 5).entries()) if (x.file) pack.push({ key: `photo_${i + 1}`, file: x.file, side: 2048 });
        await packPhotos(f, pack);
        if (consult) f.set('consult', String(consult));
        const r = await registerItem(f);
        return r.ok ? { ok: true, id: r.job } : { ok: false, error: ('error' in r && r.error) || '의뢰를 전하지 못했어요. 잠시 뒤에 다시 부탁드려요.' };
      }
    }
  };
  const submit = async () => {
    const d = talk.draft;
    if (!d || sending) return;
    const at = now();
    if (d.shot && d.shotOpt) setLastShot({ sum: d.shot, opt: d.shotOpt });
    if (d.flow === 'critique') {
      const look = d.pick.look;
      const question = d.fillNote || '전체적으로 봐 주세요.';
      patch(t => ({ ...t, draft: undefined, msgs: t.msgs.map((x, j) => j === t.msgs.length - 1 && x.by === 'stylist' && x.step === 'confirm' ? { ...x, sentAt: at } : x) }));
      if (live) return void freeTalk('이 코디를 봐 주세요.', look ? [look] : [], question, { item_ids: look?.ids ?? [], extras: look?.extras, ask: d.ask }, askRows(d));
      return patch(t => ({ ...t, msgs: [...t.msgs, { by: 'me', at, text: '이 코디를 봐 주세요.', attach: look ? [look] : undefined }, letterSent('critique', at, askRows(d))] }));
    }
    if (d.flow === 'checkup') {
      const question = d.fillNote || '따로 바라는 점은 없어요.';
      patch(t => ({ ...t, draft: undefined, msgs: t.msgs.map((x, j) => j === t.msgs.length - 1 && x.by === 'stylist' && x.step === 'confirm' ? { ...x, sentAt: at } : x) }));
      if (live) return void freeTalk(CHECKUP_SAID, [], question, { checkup: d.focus ?? 'now' }, askRows(d));
      return patch(t => ({ ...t, msgs: [...t.msgs, { by: 'me', at, text: CHECKUP_SAID }, letterSent('checkup', at, askRows(d))] }));
    }
    if (!live) { simDrafts.current[openId] = d; return patch(t => markSent(t, at, d, true)); }
    setSending(true);
    const consult = await consultId();
    const r = await dispatchDraft(d, consult).catch((): Res => ({ ok: false, error: '의뢰를 전하지 못했어요. 잠시 뒤에 다시 부탁드려요.' }));
    // 맡김과 함께 그때까지의 대화(묻는 말 · 답 · 확인 전표)를 저장한다
    let saved: number | undefined;
    if (r.ok && r.id && consult) {
      const base = serverTalks.find(t => t.id === openId);
      const mine = markSent({ ...talk, msgs: talk.msgs.slice(base?.msgs.length ?? 0) }, at, d, false).msgs;
      const s = await storeMsgs(consult, mine, r.id).catch(() => null);
      saved = s?.ok ? s.last : undefined;
    }
    setSending(false);
    // 맡기지 못했으면 까닭을 말하고 확인 전표를 다시 내민다
    if (!r.ok) { dropMade(consult); return patch(t => ({ ...t, msgs: [...t.msgs, { by: 'stylist', at, text: r.error || '맡기지 못했어요.' }, nextAsk(d, at)] })); }
    if (r.id == null) {
      // 요청 번호를 돌려받지 못한 경우: 맡김만 알린다 (진행은 목록을 다시 읽으면 보인다)
      patch(t => { const s = markSent(t, at, d, false); return { ...s, msgs: [...s.msgs, { by: 'stylist', at, text: `${DEPTS[FLOWS[d.flow].dept].no} ${DEPTS[FLOWS[d.flow].dept].ko}에 맡겼어요.` }] }; });
    } else {
      patch(t => markSent(t, at, d, true));
      settle(consult ?? (openId > 0 ? openId : r.id), { job: r.id, saved });
    }
    router.refresh(); announceJobs();
  };
  /**
   * 부서에 맡기지 않는 말. 실제 연결에서는 이 상담에 도착한 결과(코디 · 착용컷 · 판정 · 비교)에 이어 묻고,
   * 물을 결과가 없으면 아직 받을 곳이 없다고 답한다
   */
  /** 이 말이 이어지는 결과: 다시 꺼낸 결과 → 방금 답이 이어진 결과 → 마지막으로 도착한 결과 (결과와 상관없는 답이면 없음) */
  const topicJob = (): number | null => {
    for (const m of [...talk.msgs].reverse()) {
      if (m.by === 'stylist' && (m.act?.kind === 'resume' || m.act?.kind === 'deep') && !m.act.done) return canAsk(m.act.job) ? m.act.job! : null;
      if (m.by === 'stylist' && m.answer) return m.of ?? null;
      // 착용컷 비교에는 이어 물을 원래 의뢰가 없다 (상담의 대화로 묻고, 작업자는 비교 결과를 앞선 답으로 함께 본다)
      if (m.by === 'dept' && m.result?.type === 'shots') return null;
      if (m.by === 'dept' && m.result && m.job && canAsk(m.job)) return m.job;
    }
    return null;
  };
  /** 이어 물을 수 있는 결과인지 (검수 불통과 · 다시 맡긴 것은 아직 물을 수 없다) */
  const canAsk = (job?: number) => !!job && talk.msgs.some(m => m.by === 'dept' && m.job === job && m.state === 'done' && !!m.result && m.result.type !== 'review' && !(m.result.type === 'product' && m.result.redone));
  /** ask: 내 코디 평가 · 옷장 점검의 확인 전표 행. 답을 기다리는 동안 「입력 중」 대신 작업실 의뢰서가 보인다 */
  const freeTalk = async (said: string, att: Attach[] = [], question = said, critique?: { item_ids: number[]; extras?: Extra[]; ask?: CritiqueAsk } | { checkup: CheckupFocus }, ask: AskRow[] = []) => {
    const at = now();
    const me: Msg = { by: 'me', at, text: said, attach: att.length ? att : undefined };
    const wait: Msg = critique ? letterSent('checkup' in critique ? 'checkup' : 'critique', at, ask) : { by: 'typing', at };
    // 도착한 결과가 있으면 그 결과에 이어 묻는다 (작업자가 원래 요청과 결과를 함께 본다)
    const parent = critique ? null : topicJob();
    const base = serverTalks.find(t => t.id === openId);
    const before = [...talk.msgs.slice(base?.msgs.length ?? 0).filter(m => m.by !== 'typing').map((m, k, xs) => critique && k === xs.length - 1 && m.by === 'stylist' && m.step === 'confirm' ? { ...m, sentAt: at } : m), ...greet(talk, at), me];
    patch(t => ({ ...t, draft: undefined, updated: '방금', title: titled(t, said), started: since(t), msgs: [...t.msgs.filter(m => m.by !== 'typing'), ...greet(t, at), me, wait] }));
    const consult = await consultId();
    // 상담 표가 없고 이어 물을 결과도 없으면 아직 받을 곳이 없다
    if (!consult && !parent) return patch(t => ({ ...t, msgs: [...t.msgs.filter(m => m.by !== 'typing' && m !== wait), { by: 'stylist', at, text: NO_FREE }] }));
    const r = await call(attachForm(critique ? [] : att).then(f => askConcierge(parent, question, consult, critique, f)), undefined, true);
    if (!r.ok || !r.id) { dropMade(consult ?? undefined); return patch(t => ({ ...t, msgs: t.msgs.filter(m => m.by !== 'typing' && m !== wait) })); }
    // 묻기 전까지의 대화를 그 질문과 함께 저장한다 (새로고침해도 남는다)
    const s = consult ? await storeMsgs(consult, before, r.id).catch(() => null) : null;
    settle(consult ?? (openId > 0 ? openId : r.id), { job: r.id, saved: s?.ok ? s.last : undefined });
    reread();
  };
  /** 지금 답을 기다리는 칸: 마지막 말이 스타일리스트의 물음이면 그 칸 */
  const lastMsg = talk.msgs.at(-1);
  const step = talk.draft && lastMsg?.by === 'stylist' ? lastMsg.step : undefined;
  // 착용컷 수정에서 고칠 착용컷을 물으면 갤러리 코디를 불러온다 (갤러리 착용컷도 고를 수 있게)
  useEffect(() => {
    if ((step === 'pickshot' || step === 'shots') && savedLooks === undefined) void listLooks().then(ls => setSavedLooks(ls ?? [])).catch(() => setSavedLooks([]));
  }, [step, savedLooks]);
  /** 코디 추천의 Styling room 곁칸: 꼭 넣을 옷을 묻는 때부터 맡길 때까지 연다 (접으면 말풍선에서 다시 연다) */
  // Styling room 서랍: 손잡이는 늘 보이고, 옷을 고르는 단계에 들어서면 열린다
  const [dockOpen, setDockOpen] = useState(false);
  /** 핸드폰: 상담 목록 · 받은 결과 화면을 열었는지 */
  const [listOpen, setListOpen] = useState(false);
  /** 수첩에 펼친 칸 */
  const [bookTab, setBookTab] = useState<'talks' | 'results'>('talks');
  const dockReady = (talk.draft?.flow === 'atelier' && (step === 'base' || !!talk.draft.baseDone)) || ((talk.draft?.flow === 'studio' || talk.draft?.flow === 'critique') && talk.draft.lookVia === 'own' && step === 'look');
  const dockOn = dockOpen;
  useEffect(() => {
    // 핸드폰에서는 서랍이 물음을 가리므로 저절로 열지 않는다
    setDockOpen(dockReady && !phone);
  }, [dockReady, phone]);
  // 넣을 옷 · 입힐 코디는 늘 옷장 Styling room에 담긴 옷이다(곁칸은 보기만 한다). 곁칸을 쓰는 동안 담긴 옷을 그대로 옮겨 둔다
  useEffect(() => {
    const d = talk.draft;
    if (!dockReady || !d || (d.flow === 'atelier' && d.baseDone)) return;
    if (dockIds(d).join() !== room.join()) setDockIds(room);
  }, [dockReady, openId, room.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  /** 옷장에 옷을 고르러 간다: 지금 상담 화면을 맡겨 두고, 옷장에서 「상담으로 돌아가기」로 이 자리에 돌아온다 */
  const goWardrobe = () => { parkConsult({ openId, overlay, demo: demoTalks }); router.push(roomPath('/wardrobe')); };
  /** 다시 작업의 고칠 점을 묻는 중인 말풍선 */
  const fixAt = lastMsg?.by === 'stylist' && lastMsg.act?.kind === 'fix' && !lastMsg.act.done ? talk.msgs.length - 1 : -1;
  /** 버튼 없이 글로만 받는 물음: 입력 말풍선을 처음부터 펼쳐 둔다 */
  const textOnly = step === 'note' || fixAt >= 0;
  /** 맡기기 전 마지막에 요청 사항을 묻는 물음 (궁금한 점을 고르는 코디 평가 말고는 모두 ① 있어요 ② 없어요) */
  const noteAsk = step === 'etc' && !!talk.draft && talk.draft.flow !== 'critique';
  /** 마지막에 「요청 사항」을 묻는 일: 그 앞 물음에는 다른 요청을 두지 않는다 (구매 상담은 목적 · 고민에 함께 적고, 코디 평가는 궁금한 점에서 다른 요청을 쓴다) */
  const etcLater = !!talk.draft && talk.draft.flow !== 'critique' && (talk.draft.flow === 'private' || FLOWS[talk.draft.flow].need.includes('etc'));
  /** 답 버튼 줄 끝의 「다른 요청」: 확인 전표와 그 추가 · 변경에는 두지 않고, 코디 평가는 궁금한 점에서만 둔다 */
  const otherAsk = !!step && !CONFIRM_STEPS.includes(step as StepKind) && step !== 'confirm' && !etcLater && !noteAsk && (talk.draft?.flow !== 'critique' || step === 'etc');
  useEffect(() => { if (textOnly) openChat(); }, [textOnly, openId, openChat]);

  /** 입력 칸에서 보내기. 묻는 중인 칸이 글로 답할 수 있는 칸이면 답으로 받는다 */
  /** 묻는 중인 의뢰를 그만둔다 */
  const cancel = (said: string) => {
    const at = now();
    patch(t => ({ ...t, draft: undefined, msgs: [...t.msgs.filter(m => m.by !== 'typing'), { by: 'me', at, text: said }, { by: 'stylist', at, text: '알겠어요. 맡기지 않을게요. 다른 도움이 필요하시면 편하게 말씀해 주세요.' }] }));
  };
  /** 심층 분석에서 볼 점을 아직 고르지 않았다: 쓰던 글과 사진을 두고 먼저 고르게 한다 */
  const deepTopic = lastMsg?.by === 'stylist' && lastMsg.act?.kind === 'deep' && !lastMsg.act.done && lastMsg.act.deep?.ask === 'topic';
  const sendText = () => {
    if (deepTopic) return setNotice('심층 분석에서 살펴볼 점을 먼저 골라 주세요. 쓰시던 글과 사진은 그대로 두었어요.');
    let said = text.trim();
    let att = attach;
    // 상품 링크만 붙여 넣으면 링크 첨부로 받는다. 옷 · 후보 · 참고 링크를 묻는 중이면 링크와 함께 적은 말은 메모로 남긴다
    const url = said.match(step === 'source' || step === 'cand' || step === 'ref' ? /https?:\/\/\S+/ : /^https?:\/\/\S+$/)?.[0];
    if (url) { att = [...att, { kind: 'link', label: hostOf(url), url, site: hostOf(url) }]; said = said.replace(url, '').trim(); }
    if (!said && !att.length) return;
    // 고칠 점은 글이 있어야 맡길 수 있다. 붙인 사진은 그대로 두고 글을 청한다
    if (fixAt >= 0 && !said) return setNotice('사진에서 어떤 점을 고칠지 글로도 적어 주세요. 붙이신 사진은 그대로 두었어요.');
    setText(''); setAttach([]); setLinkHint(false); setChatOpen(false);
    // 다시 작업의 고칠 점: 고른 기준 사진으로 다시 맡긴다
    if (fixAt >= 0 && said) {
      const a = (lastMsg as Extract<Msg, { by: 'stylist' }>).act!;
      // 올린 사진만 함께 맡긴다. 링크 · 옷장 옷은 받을 자리가 없어 알린다
      const shown = att.filter(x => x.file).slice(0, PICS_MAX);
      setNotice('');
      if (shown.length < att.length) setNotice(`고칠 점에는 올리신 사진만 ${PICS_MAX}장까지 함께 전해 드려요. 나머지는 빼 두었어요.`);
      closeAct(fixAt, said, shown.length ? shown : undefined);
      const res = talk.msgs[resAt(a)], r = res?.by === 'dept' ? res.result : undefined, shot = r?.type === 'photo';
      // 이어서 고치면 그 사진(지금 결과)을 함께 보인다. 상품컷을 처음부터 고치면 결과 카드에 없는 사진이 기준이라 이름만 적고, 착용컷은 어느 쪽이든 그 착용컷이 기준이다
      const src = r?.type === 'photo' || (r?.type === 'product' && a.how === 'continue') ? r.src : undefined;
      return askAfter({ kind: 'redoOk', job: a.job, at: a.at, how: a.how, fix: said, ...(shown.length ? { shown } : {}) }, '이대로 다시 맡길까요?', undefined, redoStages(2, shot),
        { rows: [shot ? ['고칠 방법', shotHow(a.how)] : ['고칠 사진', redoBase(r?.type === 'product' && !!r.repair, a.how)], ['고칠 점', said], ...(shown.length ? [['붙인 사진', `${shown.length}장`] as AskRow] : [])], ...(src ? { pics: [src] } : {}) });
    }
    // 묻는 중에 「아니야 · 그만 · 취소 · 처음으로」라고 하면 답으로 받지 않고 그만둔다
    if (step && said && /^(취소|그만|됐어|안 ?할래)|처음(으로| 대화)|취소해|그만둘|그만할/.test(said)) return cancel(said);
    // 구매 상담의 목적 · 고민에 붙인 사진과 링크는 참고 사진 · 참고 링크로 함께 맡긴다. 글 없이 붙이기만 하면 담아 두고 같은 물음을 다시 한다
    const buyAsk = talk.draft?.flow === 'private' && !!step && ['buy', 'etc', 'product'].includes(step);
    const keep = (d: Draft): Draft => {
      if (!att.length) return d;
      if (buyAsk) {
        const pics = att.filter(a => !a.url).map(a => ({ ...a, src: a.src ?? (a.id ? items[a.id]?.img : undefined), at: step as StepKind }));
        return { ...d, pics: [...(d.pics ?? []), ...pics.slice(0, picsRoom(d))], refs: [...(d.refs ?? []), ...att.filter(a => a.url)] };
      }
      return d.flow === 'pressing' ? { ...d, cands: [...d.cands, ...att].slice(0, 5) } : d;
    };
    if (buyAsk && talk.draft && att.filter(a => !a.url).length > picsRoom(talk.draft)) setNotice(`참고 사진은 ${PICS_MAX}장, 옷마다 더하신 사진까지 모두 ${BUY_PHOTO_MAX}장까지 함께 봐 드려요. 넘치는 사진은 빼 두었어요.`);
    if (buyAsk && !said && att.length) return answer('이것도 함께 봐 주세요.', keep, att);
    // 붙인 것을 받을 자리가 없는 물음이면 말없이 버리지 않고 알린다
    // 새 옷의 정보는 글 대신 사진(사이즈표 · 상품 정보 캡처)으로도 받는다. 링크 · 옷장 옷은 읽을 사진이 아니라 받지 않는다
    if (step === 'info' && talk.draft?.flow === 'pressing' && att.some(a => a.file)) {
      if (att.some(a => !a.file)) setNotice('옷 정보에는 올리신 사진과 글만 함께 전해 드려요. 링크 · 옷장의 옷은 빼 두었어요.');
      return infoPhotos(att.filter(a => a.file), said);
    }
    const kept = buyAsk || (talk.draft?.flow === 'pressing' && step === 'etc') ? (att.length ? att : undefined) : undefined;
    if (att.length && !kept && said && ['etc', 'focus', 'scene', 'product', 'info'].includes(step ?? '')) setNotice('이 물음에는 사진 · 링크를 함께 받지 못해 글만 전해 드려요.');
    if (step === 'note' && talk.draft?.flow === 'shotfix' && att.some(a => !a.file)) setNotice('고칠 점에는 올리신 사진만 함께 전해 드려요. 링크 · 옷장의 옷은 글로 적어 주세요.');
    if (step === 'note' && talk.draft?.flow === 'repair' && att.length > 1) setNotice('수선에는 사진을 한 장만 함께 맡길 수 있어요. 첫 사진만 전해 드릴게요.');
    if (step === 'note' && said) return answer(said, d => ({ ...d, note: said, cands: att.length ? att : d.cands }), att.length ? att : undefined);
    // 코디 평가에서 물음을 고른 뒤 글로 적으면 그 물음의 답으로 잇는다
    if (step === 'etc' && said) return answer(said, d => ({ ...keep(d), fillNote: d.ask ? `${CRITIQUE_LABEL[d.ask.kind]}: ${said}` : said, etcDone: true }), kept);
    // 점검 목적에 글로 답하면 낱말로 목적을 정하고 적은 말은 요청 사항으로 전한다 (담당에게 넘기면 상담실이 아니라 담당이 답하게 된다)
    if (step === 'focus' && said) return answer(said, d => ({ ...d, focus: focusOf(said), fillNote: said, etcDone: true }));
    // 입을 자리를 글로 적으면 메모로 받는다 (행사 버튼에 없는 자리 · 「아무거나」 같은 말)
    if (step === 'scene' && said) return answer(said, d => ({ ...d, sceneMemo: said }));
    if (step === 'product' && said) return answer(said, d => ({ ...keep(d), product: said }), kept);
    if (step === 'buy' && said) return answer(said, d => ({ ...keep(d), buy: { said } }), kept);
    if (step === 'info' && said) return answer(said, d => ({ ...d, info: said, infoOpt: d.infoSeed ? { ...d.infoSeed, memo: said } : { name: '', option: '', shop: '', bought: '', memo: said, seg: '', subtype: '', attrs: {}, rows: [] } }));
    if (step === 'ref' && att.some(a => a.url)) return answer(said || '이 글도 함께 봐 주세요.', d => ({ ...d, refs: [...(d.refs ?? []), ...att.filter(a => a.url)] }), att);
    // 사진 · 링크와 함께 적은 말은 그 옷의 메모로 받는다 (구매 상담은 후보마다 따로 보낸다)
    // 사진 · 링크에는 글을 함께 받지 않는다. 전할 말은 맡기기 전 마지막 물음에서 받는다 (2026-12-16 주인)
    if (step === 'cand' && att.length > CAND_MAX - (talk.draft?.cands.length ?? 0)) setNotice(`후보는 ${CAND_MAX}개까지 비교할 수 있어요. 넘치는 옷은 빼 두었어요.`);
    if ((step === 'source' || step === 'cand') && att.length) return answer(step === 'cand' ? '이 옷도 견줘 주세요.' : '이 옷이에요.', d => addCands(d, att, step), att);
    // 「더 넣으실 정보가 있으세요?」에 글로 답하면 추가 정보로 받고 다시 묻는다
    if (step === 'pinfo' && said && !att.length) return answer(said, d => ({ ...d, product: [d.product, said].filter(Boolean).join(' · ') }));
    // 심층 분석을 여쭤 보는 중이면 글과 사진을 그 물음의 답으로 받는다
    if (lastMsg?.by === 'stylist' && lastMsg.act?.kind === 'deep' && !lastMsg.act.done && ['check', 'more'].includes(lastMsg.act.deep?.ask ?? '') && (said || att.length)) return void deepSay(talk.msgs.length - 1, lastMsg.act, said, att);
    // 고객 카드 자동 기록은 2단계(작업자가 답장과 함께 찾는다)라 실제 연결에서는 하지 않는다
    const changes = consent && !live ? findChanges(said, profile) : [];
    if (changes.length) saveProfile(changes);
    const memo: Msg[] = changes.length ? [{ by: 'card', at: now(), changes }] : [];
    // 묻는 중에 버튼 대신 글로 말하면(답으로 받을 수 없는 말) 낱말 규칙으로 새 일을 고르지 않고 담당에게 넘긴다.
    // 담당이 지금까지의 조건과 함께 읽고 대화로 답하거나 바로 맡긴다
    if (live && step && talk.draft) {
      const d = talk.draft;
      const rows = askRows(d).map(([k, v]) => `${k} ${v}`).join(', ');
      return void freeTalk(said || '이것 좀 봐 주세요.', att, `${said || '이것 좀 봐 주세요.'}\n(지금 「${flowLabel(d)}」${josa(flowLabel(d), '을/를')} 맡기려고 조건을 묻는 중이었다. 처음 말: ${d.said ?? ''}. 정한 조건: ${rows || '아직 없음'})`);
    }
    // 결과를 다시 꺼내 놓고 하는 말은 낱말 규칙으로 새 일을 고르지 않고 그 결과에 이어 묻는다
    if (live && said && !att.length && lastMsg?.by === 'stylist' && (lastMsg.act?.kind === 'resume' || lastMsg.act?.kind === 'deep') && !lastMsg.act.done) return void freeTalk(said);
    const flow = guessFlow(said, att);
    if (flow) return begin(flow, said || '이 옷이에요.', att, undefined, memo);
    if (live) return void freeTalk(said || '이것 좀 봐 주세요.', att);
    const at = now();
    patch(t => ({ ...t, updated: '방금', title: titled(t, said), draft: undefined, started: since(t), msgs: [...greet(t, at), ...t.msgs.filter(m => m.by !== 'typing'), { by: 'me', at, text: said, attach: att.length ? att : undefined }, ...memo, { by: 'typing', at }] }));
  };
  /** 입력 칸에 붙인다. 한 번에 보낼 수 있는 만큼만 담고, 넘치면 알린다 */
  const addAttach = (as: Attach[], asked = as.length) => {
    if (attach.length + asked > ATTACH_MAX) setNotice(`사진 · 링크 · 옷은 한 번에 ${ATTACH_MAX}개까지 담으실 수 있어요.`);
    setAttach(xs => [...xs, ...as].slice(0, ATTACH_MAX));
  };
  /** 옷 정보를 사진으로 받는다: 참고 사진(cands의 둘째부터)으로 담고, 프레싱 룸이 읽어 채운다. 함께 적은 글은 메모로 전한다 */
  const infoPhotos = (as: Attach[], said = '') => {
    const take = as.slice(0, Math.max(0, 5 - (talk.draft?.cands.length ?? 0)));
    if (take.length < as.length) setNotice(`옷 사진과 정보 사진은 모두 5장까지 받아요. ${as.length}장 가운데 앞의 ${take.length}장만 담았어요.`);
    if (!take.length && !said) return;
    return answer(said || '이 사진에서 읽어 주세요.', d => ({ ...d, cands: [...d.cands, ...take], infoNew: false,
      ...(said ? { info: said, infoOpt: d.infoSeed ? { ...d.infoSeed, memo: said } : { name: '', option: '', shop: '', bought: '', memo: said, seg: '', subtype: '', attrs: {}, rows: [] } }
        : d.infoSeed ? { info: infoSum(d.infoSeed), infoOpt: d.infoSeed } : { info: '올리신 사진에서 읽어 채워 드려요' }) }), take.length ? take : undefined);
  };
  /** 고른 사진: 묻는 중인 칸(판정할 옷 · 후보)의 답이거나 입력 칸 첨부 */
  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])];
    e.target.value = '';
    if (!files.length) return;
    // 올린 사진은 파일 이름으로 보인다
    const as = files.slice(0, 5).map((f): Attach => ({ kind: 'photo', label: f.name.replace(/\.[a-z0-9]+$/i, '') || '올린 사진', src: URL.createObjectURL(f), file: f }));
    if (fileFor.current === 'answer' && step === 'info') return infoPhotos(files.map((f, k) => as[k] ?? { kind: 'photo', label: f.name }));
    if (typeof fileFor.current === 'number') {
      const k = fileFor.current, d = talk.draft, take = d && step === 'cand' ? as.slice(0, candPicsRoom(d, k)) : [];
      if (take.length < files.length) setNotice(`${files.length}장 가운데 앞의 ${take.length}장만 담았어요. 사진은 옷마다 ${CAND_PHOTO_MAX}장, 모두 ${BUY_PHOTO_MAX}장까지 더하실 수 있어요.`);
      return take.length ? answer(d!.cands.length > 1 ? `후보 ${k + 1}의 사진이에요.` : '이 옷의 다른 사진이에요.', x => ({ ...x, asking: 'cand', cands: x.cands.map((c, j) => (j === k ? { ...c, pics: [...(c.pics ?? []), ...take] } : c)) }), take) : undefined;
    }
    if (fileFor.current === 'answer' && (step === 'source' || step === 'cand' || step === 'more')) {
      // 구매 상담은 여러 장이면 후보 비교가 된다. 새 옷 맡기기는 첫 장 + 참고 사진
      const take = as.slice(0, Math.max(0, (step === 'cand' ? CAND_MAX : 5) - (talk.draft?.cands.length ?? 0)));
      if (take.length < files.length) setNotice(`${files.length}장 가운데 앞의 ${take.length}장만 담았어요. ${step === 'cand' && take.length < 5 ? `후보는 ${CAND_MAX}개까지 비교할 수 있어요. 다른 옷을 넣으시려면 ×로 빼 주세요.` : '사진은 한 번에 5장까지 담으실 수 있어요.'}`);
      return take.length ? answer(step === 'more' ? '참고 사진이에요.' : '', x => addCands(x, take, step), take) : undefined;
    }
    addAttach(as, files.length);
    openChat();
  };
  /** forAnswer가 숫자면 그 번호의 후보에 더할 사진 */
  const pickPhoto = (forAnswer: boolean | number) => { fileFor.current = typeof forAnswer === 'number' ? forAnswer : forAnswer ? 'answer' : 'attach'; fileRef.current?.click(); };
  // 「옷장에 담기」로 가져온 상품을 상담에서 받는다: 링크를 기다리거나 글을 쓰는 중일 때만 (src/lib/clip-relay.ts)
  const waitsClip = openId !== HOME && (chatOpen || linkHint || step === 'source' || step === 'cand' || step === 'ref');
  useEffect(() => { if (window.name === CLIP_TAB) window.name = ''; }, []); // 버튼이 쓰던 탭에서 상담하면 다음 버튼이 이 탭을 덮어쓰지 않게
  useEffect(() => {
    if (!waitsClip) return;
    return awaitClip((c: Clip) => {
      // 상담 화면에서 버튼을 누른 것은 상품이 아니다: 담지 않고 어디서 누르는지 알린다
      if (isOwnPage(c, location.origin)) return setNotice(OWN_PAGE_MSG);
      setNotice('');
      const choices = c.images.map(x => x.src);
      const got: Attach = { kind: 'link', label: c.title || hostOf(c.url), url: c.url, site: c.shop || hostOf(c.url), src: choices[0], choices };
      setAttach(xs => [...xs, got].slice(-ATTACH_MAX));
      setLinkHint(false); setChatOpen(true);
      if (document.hidden) document.title = CLIP_TITLE + document.title.replace(CLIP_TITLE, '');
    });
  }, [waitsClip]);
  // 다른 탭을 보는 동안 도착했으면 탭 제목으로 알리고, 돌아오면 되돌린다
  useEffect(() => {
    const back = () => { if (!document.hidden && document.title.startsWith(CLIP_TITLE)) document.title = document.title.slice(CLIP_TITLE.length); };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, []);
  const askLink = () => { setLinkHint(true); openChat(); };
  const saveProfile = (cs: Change[]) => {
    setProfile(p => { const n = { ...p }; for (const c of cs) n[c.key] = c.add ? [...(p[c.key] as string[]), c.to] : c.to; return n; });
  };
  /** 잘못 알아들었을 때: 적은 값을 이전 값으로 되돌린다 */
  const undoNote = (i: number) => {
    const m = talk.msgs[i];
    if (m?.by !== 'card') return;
    const cs = m.changes;
    setProfile(p => { const n = { ...p }; for (const c of cs) n[c.key] = c.add ? (p[c.key] as string[]).filter(v => v !== c.to) : c.from ?? ''; return n; });
    patch(t => ({ ...t, msgs: t.msgs.map((x, j) => j === i && x.by === 'card' ? { ...x, undone: true } : x) }));
  };

  /** 결과의 코디를 직접 고쳐 보기: 옷장 Styling room에 그 옷을 담고 옷장으로 간다. 담긴 옷이 바뀌면 먼저 묻는다 */
  const editInRoom = async (ids: number[]) => {
    const keep = room.filter(id => !ids.includes(id)).length;
    if (keep && !(await askConfirm({ title: 'Styling room을 이 코디로 바꿀까요?', body: `지금 Styling room에 담긴 옷 중 ${keep}벌이 빠져요. 빠진 옷은 옷장에서 다시 담으실 수 있어요.`, confirm: '바꾸고 옷장으로' }))) return;
    writeLS(KEYS.selection, ids);
    setRoom(ids);
    goWardrobe();
  };
  /** 받은 코디를 Styling room에 담아 두고 상담에 남는다. 다른 옷이 담겨 있으면 먼저 묻는다 */
  const keepInRoom = async (look: { title: string; ids: number[]; extras?: Extra[] }) => {
    const keep = room.filter(id => !look.ids.includes(id)).length;
    if (keep && !(await askConfirm({ title: 'Styling room을 이 코디로 바꿀까요?', body: `지금 Styling room에 담긴 옷 중 ${keep}벌이 빠져요. 빠진 옷은 옷장에서 다시 담으실 수 있어요.`, confirm: '이 코디로 바꾸기' }))) return;
    writeLS(KEYS.selection, look.ids);
    setRoom(look.ids);
    setDockOpen(!phone);
    patch(t => ({ ...t, msgs: [...t.msgs, { by: 'me', at: now(), text: `「${look.title}」${josa(look.title, '을/를')} Styling room에 담아 주세요.` }, { by: 'stylist', at: now(), text: `Styling room에 담아 두었어요. 옷장에서 옷을 바꿔 가며 맞춰 보세요.${look.extras?.length ? ' 옷장에 없는 옷은 담지 못했어요.' : ''}` }] }));
  };
  const stylistSays = (s: string) => patch(t => ({ ...t, msgs: [...t.msgs, { by: 'stylist', at: now(), text: s }] }));
  /** 샘플 옷을 옷장에 건다. 상품컷이 이미 있어 맡길 일이 없으므로 여기서 옷 추가를 마친다. 로컬 모드와 리허설은 저장하지 않고 대화만 보인다 */
  const addSamples = async (picked: Sample[]) => {
    const r = rehearsal ? { ok: false as const, local: true, error: undefined } : await addSampleClothes(picked.map(s => s.key)).catch(() => ({ ok: false as const, local: false, error: '샘플 옷을 걸지 못했어요. 잠시 뒤에 다시 부탁드려요.' }));
    if (!r.ok && !r.local) return setNotice(r.error || '샘플 옷을 걸지 못했어요. 잠시 뒤에 다시 부탁드려요.');
    const got = r.ok ? picked.filter(s => r.added.includes(s.key)) : picked;
    const left = picked.length - got.length;
    const at = now();
    const said: Msg[] = [
      { by: 'me', at, text: `샘플 옷 ${got.length}점을 골랐어요.`, attach: got.map(s => ({ kind: 'item', label: s.name, src: `${sampleBase}${s.key}.webp` })) },
      { by: 'stylist', at, text: `${got.length}점을 옷장에 걸어 두었어요. 지금부터 코디에도 함께 쓰실 수 있어요.${left ? `\n${left}점은 걸지 못했어요. 잠시 뒤에 다시 골라 주세요.` : ''}` },
    ];
    const base = serverTalks.find(t => t.id === openId);
    const mine = [...talk.msgs.slice(base?.msgs.length ?? 0).filter(m => m.by !== 'typing'), ...said];
    setPicker(null);
    patch(t => ({ ...t, draft: undefined, msgs: [...t.msgs, ...said] }));
    if (!r.ok) return;
    const s = await storeMsgs(openId > 0 ? openId : null, mine).catch(() => null);
    if (s?.ok && s.consult) settle(s.consult, { saved: s.last });
    router.refresh();
  };
  const redoSaid = (how: 'continue' | 'fresh', fix: string, of: 'photo' | 'product') => (how === 'continue' ? '고칠 점만 다듬어 주세요.' : of === 'photo' ? '새로 찍어 주세요.' : '새로 만들어 주세요.') + (fix ? `\n${fix}` : '');
  /**
   * 같은 의뢰를 다시 맡긴다. 지난 결과는 서버가 남기고(input.past) 다시 맡긴 것은 새 의뢰서로 아래에 이어진다.
   * 그때까지의 대화가 새 의뢰서보다 앞에 오도록 먼저 저장한다
   */
  const redoJob = async (run: () => Promise<Res>, said: string, job: number, use = false) => {
    const at = now(), me: Msg = { by: 'me', at, text: said };
    const was = liveJobs?.find(j => j.id === job);
    setHanding({ job, was: was && lastPast(was), use });
    const base = serverTalks.find(t => t.id === openId);
    const mine = [...talk.msgs.slice(base?.msgs.length ?? 0).filter(m => m.by !== 'typing'), me];
    patch(t => ({ ...t, draft: undefined, msgs: [...t.msgs, me] }));
    const s = openId > 0 ? await storeMsgs(openId, mine).catch(() => null) : null;
    const r = await call(run(), undefined, true);
    if (!r.ok) setHanding(undefined);
    if (s?.ok) settle(s.consult ?? openId, { saved: s.last });
    if (r.ok || s?.ok) reread();
  };
  /**
   * 구매 의견의 심층 분석(deep) · 착용컷 비교의 이의(글만)를 맡긴다. 앞 의견은 그대로 두고 새 의견이 아래에 온다 (저장되는 내 말은 새 의뢰가 다시 만든다).
   * option은 비교에서 고른 후보, added는 이 말풍선에 함께 보일 첨부. 맡기지 못하면 false
   */
  const sendAppeal = async (i: number, at: number, job: number | undefined, ask: string | DeepAsk, option?: number, added?: Attach[]): Promise<boolean> => {
    const deep = typeof ask === 'string' ? undefined : ask, text = typeof ask === 'string' ? ask : ask.text;
    const focus = deep?.topics.filter(t => t !== OPINION);
    const said = appealSaid({ text, not_dup: [], focus }, id => items[id]?.name, deep && DEEP_SAID), time = now();
    const attach = added?.length ? added : undefined;
    const res = talk.msgs[at], versus = res?.by === 'dept' && res.result?.type === 'shots' ? res.result : undefined;
    if (!live || !job) {
      closeAct(i, said, attach);
      patch(t => ({ ...t, msgs: [...t.msgs, versus
        ? { by: 'dept', at: time, dept: 'atelier', letter: 'versus', state: 'sent', from: at, ask: [['이전 의견', `「${versus.shots[versus.pick].title}」${josa(versus.shots[versus.pick].title, '을/를')} 권해 드렸어요`], ['비교할 착용컷', versus.shots.map(s => s.title).join(' · ')]], pics: versus.shots.map(s => s.src) }
        : { by: 'dept', at: time, dept: 'private', state: 'sent', from: at, ask: [['이전 의견', '앞서 드린 구매 의견'], ...(focus?.length ? [['더 깊이 볼 점', focus.join(', ')] as AskRow] : [])] }] }));
      return true;
    }
    const consult = openId > 0 ? openId : undefined;
    const base = serverTalks.find(t => t.id === openId);
    const mine = talk.msgs.slice(base?.msgs.length ?? 0).filter(m => m.by !== 'typing');
    setHanding({});
    const photos = new FormData();
    for (const [k, a] of (deep?.pics ?? []).entries()) if (a.file) photos.set(`photo_${k + 1}`, await shrink(a.file, 1024));
    const r = await call(versus || !deep ? appealVersus(job, text, consult) : appealPurchase(job, { text, focus: focus ?? [], not_dup: deep.not_dup, answers: deep.answers, option }, consult, photos), undefined, true);
    // 맡기지 못했으면 서식을 그대로 두어 다시 보낼 수 있게 한다 (까닭은 위쪽 알림)
    if (!r.ok || !r.id) { setHanding(undefined); return false; }
    setHanding({ job: r.id });
    closeAct(i, said, attach);
    // 그때까지의 말과 이의를 새 의뢰와 함께 저장한다 (다시 만든 내 말 대신 이 말이 보인다)
    const s = consult ? await storeMsgs(consult, [...mine, { by: 'me', at: time, text: said, attach }], r.id).catch(() => null) : null;
    settle(consult ?? r.id, { job: r.id, saved: s?.ok ? s.last : undefined });
    reread();
    return true;
  };
  /** 심층 분석이 가리키는 옷: 살까 말까의 그 옷, 비교면 고른 후보. 비교의 확인할 것은 권한 후보에 관한 것이다 */
  const deepOf = (a: ResultAct) => {
    const m = talk.msgs[resAt(a)], r = m?.by === 'dept' ? m.result : undefined;
    if (r?.type === 'verdict') return { name: r.name, src: r.src, url: r.url, dups: r.dups.map(d => d.id), checks: r.checks, single: true };
    if (r?.type !== 'compare') return undefined;
    const o = r.options[a.option ?? r.pick];
    return { name: o.name, src: o.src, url: undefined, dups: o.dups, checks: a.option == null || a.option === r.pick ? r.checks : undefined, single: false };
  };
  /** 심층 분석의 답을 내 말풍선으로 남기고 다음 물음을 새 말풍선으로 잇는다: 볼 점 → 확인할 것(하나씩) → 겹치지 않는 옷 → 더 알려 주실 점 */
  const deepGo = (i: number, a: ResultAct, d: DeepDraft, said: string, attach?: Attach[]) => {
    const v = deepOf(a);
    if (!v) return;
    closeAct(i, said, attach);
    const q = deepChecks(d.topics, v.checks)[d.k];
    const next: DeepDraft = q ? { ...d, ask: 'check', q } : d.topics.includes(OVERLAP) && !d.dupsAsked && v.dups.some(id => items[id]) ? { ...d, ask: 'dups' } : { ...d, ask: 'more' };
    askAfter({ kind: 'deep', job: a.job, at: a.at, option: a.option, deep: next },
      next.ask === 'check' ? `${d.k ? '이것도 여쭤볼게요.' : '구매 전에 확인하신 것이 있으면 알려 주세요.'} ${q}`
        : next.ask === 'dups' ? '이 중에서 쓰임이 다르다고 생각하시는 옷이 있으세요?'
        : d.topics.includes(OPINION) ? '어떤 점이 다르게 느껴지셨어요? 참고할 사진을 함께 붙이셔도 돼요.' : '더 알려 주실 점이 있으세요? 참고할 사진을 붙이셔도 돼요.');
  };
  /** 심층 분석의 물음에 글 · 사진으로 답한 것. 마지막 물음이면 바로 맡기고, 맡기지 못하면 쓰던 말을 되돌려 둔다 */
  const deepSay = async (i: number, a: ResultAct, said: string, att: Attach[] = []) => {
    const d = a.deep!, links = att.flatMap(x => (x.url ? [x.url] : []));
    const pics = [...d.pics, ...att.filter(x => x.file)];
    // 넘친 사진을 말없이 빼지 않는다. 쓰던 말을 되돌려 두고 줄여 달라고 한다
    if (pics.length > DEEP_PHOTOS) {
      setNotice(d.pics.length ? `참고 사진은 모두 ${DEEP_PHOTOS}장까지 볼 수 있어요. 앞서 ${d.pics.length}장을 주셔서 ${DEEP_PHOTOS - d.pics.length}장까지 더 붙이실 수 있어요.` : `참고 사진은 ${DEEP_PHOTOS}장까지 볼 수 있어요. 몇 장만 골라 주세요.`);
      setText(said); setAttach(att); return openChat();
    }
    const text = [said, ...links].filter(Boolean).join('\n');
    if (d.ask === 'check') return deepGo(i, a, { ...d, k: d.k + 1, answers: text ? [...d.answers, { q: d.q!, a: text }] : d.answers, pics }, said || '이 사진을 봐 주세요.', att.length ? att : undefined);
    if (await sendAppeal(i, resAt(a), a.job, { ...d, pics, text }, a.option, att)) return;
    setText(said); setAttach(att); openChat();
  };
  // 결과물 카드에서 하는 일
  const act: CardActions = {
    // 옷마다 남긴 피드백은 아틀리에에 다음 차수로 바로 전한다 (Stitch Fix의 옷별 피드백을 참고)
    feedback: (id, how, why) => {
      const at = now();
      const said = `「${nm(id)}」 ${how === 'swap' ? '다른 걸로 바꿔 주세요' : '빼 주세요'}${why ? ` (${why}${josa(why, '이/가')} 아쉬워요)` : ''}`;
      patch(t => ({ ...t, msgs: [...t.msgs, { by: 'me', at, text: said }, { by: 'dept', at, dept: 'atelier', state: 'sent', ask: [['고칠 점', said]], round: t.msgs.filter(m => m.by === 'dept' && m.dept === 'atelier' && !m.letter).length + 1 }] }));
    },
    edit: ids => void editInRoom(ids),
    reshoot: ids => reshootWith(ids),
    say: stylistSays,
    redo: (how, fix, of, word) => {
      const at = now();
      const dept: Dept = of === 'photo' ? 'studio' : 'pressing';
      const from = origin.current;
      // 그대로 쓰기: 확인 필요 결과는 「그대로 씀」으로 남기고, 고른 사진을 내 말 아래 새 결과로 둔다 (실제 연결의 input.past와 같은 모양)
      if (how === 'use') return patch(t => {
        const x = from != null ? t.msgs[from] : undefined;
        if (x?.by !== 'dept' || x.result?.type !== 'review') return t;
        const r = x.result, src = r.attempts.at(-1)?.src ?? '';
        const result: Result = of === 'photo' ? { type: 'photo', title: r.title, src, comment: '고르신 사진으로 정리했어요. 갤러리에 저장하실 수 있어요.' } : { type: 'product', title: r.title, src, shelf: '옷장', attrs: [] };
        return { ...t, msgs: [...t.msgs.map((y, j): Msg => (j === from && y.by === 'dept' && y.result?.type === 'review' ? { ...y, result: { ...y.result, redone: true, used: true } } : y)),
          { by: 'me', at, text: '이 사진으로 할게요.' }, { ...x, at, sentAt: at, viaSlip: true, picked: true, ask: [], result }] };
      });
      const said = word ?? redoSaid(how, fix, of);
      const was = from != null ? talk.msgs[from] : undefined;
      // 이어서 고치는 사진은 의뢰서에도 보인다 (확인 전표와 같게)
      const base = was?.by === 'dept' && (was.result?.type === 'photo' || (was.result?.type === 'product' && how === 'continue')) ? was.result.src : undefined;
      // 지난 결과는 「다시 맡김」으로 남기고 새 의뢰를 아래에 붙인다
      patch(t => ({ ...t, msgs: [...t.msgs.map((x, j): Msg => (j === from && x.by === 'dept' && (x.result?.type === 'review' || x.result?.type === 'product' || x.result?.type === 'photo') ? { ...x, result: { ...x.result, redone: true } } : x)), { by: 'me', at, text: said }, { by: 'dept', at, dept, state: 'sent', from, repair: (x => x?.by === 'dept' && x.result?.type === 'product' && !!x.result.repair)(from != null ? t.msgs[from] : undefined), ask: [of === 'photo' ? ['고칠 방법', shotHow(how)] : ['고칠 사진', redoBase((x => x?.by === 'dept' && x.result?.type === 'product' && !!x.result.repair)(from != null ? t.msgs[from] : undefined), how)], ...(fix ? [['고칠 점', fix.replace(/\n/g, ' · ')] as AskRow] : [])], ...(base ? { pics: [base] } : {}) }] }));
    },
  };
  /** 결과에서 아쉬운 옷이 들어 있는 마지막 코디 */
  const lookWith = (id: number) => talk.msgs.flatMap(m => m.by === 'dept' && m.result?.type === 'look' ? m.result.looks : []).findLast(l => l.ids.includes(id));
  /** 결과 한 건(job)의 카드에서 하는 일. 실제 연결에서는 서버 액션을 부른다 */
  /**
   * 새 옷 맡김 · 수선의 「작업 그만두기」: 의뢰를 지운다. 맡김을 그만두면 대기 중인 옷은 목록에서 숨겨진다
   */
  const discardOf = (m?: Msg) => {
    if (!live || m?.by !== 'dept' || m.dept !== 'pressing' || !m.job || !live.status?.owner) return undefined;
    const job = m.job;
    const [body, msg] = m.repair
      ? ['만든 상품컷은 지워지고, 지금 진열된 상품컷은 그대로예요.', '수선을 취소했어요. 지금 상품컷은 그대로 두었어요.']
      : ['맡긴 사진과 만든 상품컷이 지워지고 옷은 목록에서 숨겨져요. 되돌릴 수 없어요.', '맡김을 취소했어요.'];
    // 의뢰를 지우면 그 의뢰서 · 결과도 대화에서 사라지므로, 그만둔 말을 대화에 남기고 저장한다 (확인 전표에서 대화가 끊기지 않게)
    return { run: async () => {
      if (!(await askConfirm({ title: '작업을 그만둘까요?', body, confirm: '작업 그만두기' }))) return;
      const r = await call(deleteAiJob(job));
      if (!r.ok) return;
      const at = now(), said: Msg[] = [{ by: 'me', at, text: '작업을 그만둘게요.' }, { by: 'stylist', at, text: msg }];
      const base = serverTalks.find(t => t.id === openId);
      const mine = [...talk.msgs.slice(base?.msgs.length ?? 0).filter(x => x.by !== 'typing'), ...said];
      patch(t => ({ ...t, msgs: [...t.msgs, ...said] }));
      const s = openId > 0 ? await storeMsgs(openId, mine).catch(() => null) : null;
      if (s?.ok) { settle(s.consult ?? openId, { saved: s.last }); router.refresh(); }
    } };
  };
  const actFor = (job?: number, m?: Msg): CardActions => !live ? act : {
    ...act,
    reshoot: ids => reshootWith(ids, undefined, job, m?.by === 'dept' && m.result?.type === 'photo' ? m.result.opt : undefined),
    feedback: async (id, how, why) => {
      const said = `「${nm(id)}」 ${how === 'swap' ? '다른 걸로 바꿔 주세요' : '빼 주세요'}${why ? ` (${why}${josa(why, '이/가')} 아쉬워요)` : ''}`;
      const look = lookWith(id);
      setHanding({});
      patch(t => ({ ...t, msgs: [...t.msgs, { by: 'me', at: now(), text: said }] }));
      const r = await call(requestOutfit(said, look ? look.ids.filter(x => x !== id) : [], await consultId()));
      setHanding(r.ok && r.id ? { job: r.id } : undefined);
      if (r.ok && r.id) awaitJob(r.id);
    },
    redo: (how, fix, of, said, shown) => {
      if (!job) return;
      const m = talk.msgs.findLast(x => x.by === 'dept' && x.job === job);
      // 검수에서 떨어진 사진은 마지막 시도, 확인 대기인 착용컷은 그 착용컷이 기준이다 (서버가 index를 그 착용컷으로 읽는다)
      const last = m?.by === 'dept' && m.result?.type === 'review' ? m.result.attempts.length - 1 : 0;
      // 그대로 쓰기: 내 말을 먼저 저장하고 고른다. 확인 필요 말풍선은 그 자리에 남고, 고른 사진이 내 말 아래 새 결과로 온다 (consult-jobs.ts의 entriesOf).
      if (how === 'use') return void redoJob(() => acceptAttemptJob(job, last), '이 사진으로 할게요.', job, true);
      void redoJob(async () => { const f = await photoForm(shown ?? []); return of === 'photo' ? retryWithFixJob(job, fix, how === 'continue' ? last : undefined, f) : repressAiJob(job, fix || '검수 의견대로 고쳐 주세요', how === 'fresh', f); }, said ?? redoSaid(how, fix, of), job);
    },
  };
  /** 서버 액션의 결과 모양을 맞춘다 (saveLook은 id가 글자다) */
  const plainRes = (p: Promise<{ ok: boolean }>) => p.then((x): Res => ({ ok: x.ok, error: (x as { error?: string }).error }));

  /** 꼭 물을 칸을 비운다: 다시 묻기 전에 (보드 · 사진은 담긴 채로 다시 보여 고칠 수 있게 둔다) */
  const clearStep = (was: Draft, k: StepKind): Draft => {
    // 그 물음에서 붙인 참고 사진도 함께 비운다 (다시 답하면 두 번 담기지 않게)
    const x = was.pics?.some(p => p.at === k) ? { ...was, pics: was.pics.filter(p => p.at !== k) } : was;
    // 찜한 옷 목록에서 돌아가면 목록만 닫고 사진 · 링크 고르기로 간다 (받아 둔 후보는 그대로 둔다)
    if ((k === 'source' || k === 'cand') && x.heldPick) return { ...x, heldPick: false, heldOn: undefined };
    if (k === 'purpose') return { ...x, purpose: undefined };
    if (k === 'buy') return { ...x, buy: undefined };
    if (k === 'scene') return { ...x, scene: [], date: undefined, plans: undefined, place: undefined, sceneMemo: undefined, weather: undefined, sceneSkip: false };
    if (k === 'base') return { ...x, baseDone: false, baseSkip: false };
    if (k === 'source') return { ...x, cands: [] };
    if (k === 'mine') { const { mine: _m, ...pick } = x.pick; void _m; return { ...x, pick }; }
    if (k === 'note') return { ...x, note: undefined };
    if (k === 'pickshot') return { ...x, fixShot: undefined };
    if (k === 'shots') return { ...x, shotsDone: false };
    if (k === 'fill') return { ...x, fill: undefined, fillMore: undefined };
    // 고른 색은 남겨 두어 서식에 다시 보인다
    if (k === 'tint') return { ...x, tintMore: false, tintDone: false };
    if (k === 'shot') return { ...x, shot: undefined, shotOpt: undefined };
    if (k === 'etc') return { ...x, etcDone: false, fillNote: undefined, ask: undefined, askOn: undefined };
    if (k === 'focus') return { ...x, focus: undefined, focusBy: undefined };
    if (k === 'info') return { ...x, info: undefined, infoOpt: undefined, infoSkip: false, infoNew: false, ...(x.infoSeed ? { infoSeed: x.infoOpt ?? x.infoSeed } : {}) };
    // 이전 단계로 돌아갈 때만 쓰는 칸: 갈래 물음은 그 답만, 여러 개 받는 칸(사진 · 참고 링크)은 마지막 하나만 지운다
    if (k === 'pinfo') return { ...x, pinfoDone: false };
    if (k === 'product') return { ...x, product: undefined };
    // 구매 상담의 후보는 그 물음에서 ×로 빼므로 돌아갈 때 지우지 않는다
    if (k === 'cand') return x;
    if (k === 'more') return { ...x, cands: x.cands.length > 1 ? x.cands.slice(0, -1) : x.cands };
    if (k === 'ref') return { ...x, refs: x.refs?.slice(0, -1) };
    if (k === 'look') { const { look: _l, ...pick } = x.pick; void _l; return { ...x, pick, lookVia: undefined, ...(x.ask?.kind === 'fit' ? { etcDone: false, fillNote: undefined, ask: undefined, askOn: undefined } : {}) }; }
    return x;
  };
  /**
   * 바로 앞 물음: 이 일을 시작한 뒤(메뉴 · 앞서 맡긴 일 다음) 물은 물음을 차례로 쌓고, 「이전 단계로」를 누른 자리에서는
   * 그때의 물음과 돌아간 물음을 덜어 낸다. 확인 전표 · 추가 · 변경은 쌓지 않는다
   */
  const BACK_SAY = '이전 단계로 돌아갈게요.';
  const prevAsk = (): StepKind | undefined => {
    const from = talk.msgs.findLastIndex(x => x.by === 'dept' || (x.by === 'stylist' && (!!x.menu || !!x.sentAt)));
    const asked: StepKind[] = [];
    // 확인 전표에서 돌아가면 덜어 낼 지금 물음이 없어 돌아간 물음 하나만 던다
    // 후보 더하기는 확인 전표에서 열리므로 쌓지 않고, 돌아가면 다시 전표다
    let onSlip = false, onCand = false;
    for (const x of talk.msgs.slice(from + 1)) {
      if (x.by === 'me' && x.text === BACK_SAY) { if (!onCand) asked.splice(onSlip ? -1 : -2); }
      else if (x.by === 'stylist' && x.step && x.step !== 'confirm' && x.step !== 'cand' && !CONFIRM_STEPS.includes(x.step)) asked.push(x.step);
      if (x.by === 'stylist' && x.step) { onSlip = x.step === 'confirm' || CONFIRM_STEPS.includes(x.step); onCand = x.step === 'cand'; }
    }
    const cur = lastMsg?.by === 'stylist' && lastMsg.step;
    // 확인 전표 · 추가 · 변경에서는 마지막으로 물은 물음이, 그 밖에는 지금 물음 바로 앞이 이전 단계다
    return cur && cur !== 'confirm' && !CONFIRM_STEPS.includes(cur) ? asked.at(-2) : asked.at(-1);
  };
  /** 이전 단계로: 바로 앞 물음의 답을 지우고 그 물음을 다시 묻는다 */
  const goBack = (k: StepKind) => step === 'cand' ? answer(BACK_SAY, x => x.heldPick ? { ...clearStep(x, 'cand'), asking: 'cand' } : x) : answer(BACK_SAY, x => ({ ...clearStep(x, k), asking: k }));
  /** 「변경」에서 추가할 수 있는 더할 것: 아직 적지 않았거나 여러 개 받는 것(참고 링크 · 사진). 후보는 확인 전표의 「후보 추가」와 「상담할 옷」에서 고친다 */
  const addable = (d: Draft) => FLOWS[d.flow].opt.filter(k => !(OPT_CHANGE.has(k) && filled(d, k)) && k !== 'cand' && !(k === 'more' && d.cands.length >= 5) && !(k === 'ref' && (d.refs?.length ?? 0) >= 5));
  /** 작업 그만두기: 고른 내용이 있으면 확인 창으로 한 번 더 묻는다 */
  const quit = async () => {
    const d = talk.draft;
    const has = !!d && (d.cands.length > 0 || Object.keys(d.pick).length > 0 || d.scene.length > 0 || !!d.date || !!d.product || !!d.info || !!d.note || !!d.refs?.length || !!d.extras?.length || !!d.fillNote || !!d.shot || !!d.purpose || !!d.buy);
    if (has && !(await askConfirm({ title: '작업을 그만둘까요?', body: '지금까지 고른 사진 · 옷 · 조건이 사라지고 되돌릴 수 없어요. 맡긴 다른 일은 그대로예요.', confirm: '작업 그만두기' }))) return;
    cancel('작업을 그만둘게요.');
  };
  /** 말풍선 없이 묻는 중인 초안만 고친다 (꼭 넣을 옷을 쌓거나 나머지 자리를 고를 때) */
  const patchDraft = (fn: (d: Draft) => Draft) => patch(t => (t.draft ? { ...t, draft: fn(t.draft) } : t));
  const baseIds = (d: Draft) => d.pick.base?.ids ?? (d.pick.base?.id ? [d.pick.base.id] : []);
  /** 채우지 않아도 코디가 되는지: 코디 추천은 넣을 옷이 있고, 착용컷은 입힐 옷이 두 벌 이상일 때 */
  const fillNone = (d: Draft) => (d.flow === 'atelier' ? baseIds(d).length + (d.extras?.length ?? 0) > 0 : lookCount(d) >= 2);
  /** 착용컷의 입힐 코디를 이 옷으로 */
  const setLookPick = (ids: number[], extras: Extra[]) => patchDraft(x => ({ ...x, pick: { ...x.pick, look: { kind: 'look', label: [...ids.map(nm).filter(Boolean), ...extras.map(e => e.name)].slice(0, 3).join(' · ') || '고른 코디', ids, extras } } }));
  /** 곁칸이 다루는 옷: 코디 추천은 넣을 옷, 착용컷은 입힐 코디 */
  const dockIds = (d: Draft) => d.flow !== 'atelier' ? d.pick.look?.ids ?? [] : baseIds(d);
  const dockExtras = (d: Draft) => d.flow !== 'atelier' ? d.pick.look?.extras ?? [] : d.extras ?? [];
  const setDockIds = (ids: number[]) => talk.draft && talk.draft.flow !== 'atelier' ? setLookPick(ids, dockExtras(talk.draft)) : setBase(ids);
  /** 꼭 넣을 옷을 이 목록으로 바꾼다 (여러 벌) */
  const setBase = (ids: number[]) => patchDraft(x => {
    const keep = x.pick.base && !x.pick.base.ids?.length && !x.pick.base.id ? x.pick.base : undefined;
    if (!ids.length) { const { base: _b, ...rest } = x.pick; void _b; return { ...x, pick: keep ? x.pick : rest }; }
    return { ...x, pick: { ...x.pick, base: { kind: 'item', label: ids.map(nm).filter(Boolean).join(' · ') || x.pick.base?.label || '고른 옷', ids, src: items[ids[0]]?.img } } };
  });
  /** 나머지 자리 기본값: 구경용 샘플은 옷장 + 예시, 실제로 입을 코디는 옷장에서 */
  const defaultFill = (d: Draft): Fill => (d.purpose === 'sample' ? 'mixed' : 'wardrobe');
  /** 찜해 둔 옷 (구매 상담 후보 · 꼭 넣을 옷으로 고른다) */
  const heldItems = wardrobe.filter(isCandidate);
  /** 결과 뒤 이어 묻는 말풍선을 띄운다 (같은 일을 묻는 중이면 다시 띄우지 않는다) */
  /** slip은 함께 보일 내용이다. 버튼(act)과 따로 두어 답한 뒤에도 남는다. said가 있으면 누른 버튼을 내 말풍선으로 먼저 남긴다 (고른 것이 대화에 보이게) */
  const askAfter = (act: ResultAct, text: string, said?: string, stages?: StageMark[], slip?: { rows: AskRow[]; pics?: string[] }) => patch(t => t.msgs.some(x => x.by === 'stylist' && x.act && !x.act.done && x.act.at === act.at && x.act.kind === act.kind && x.act.option === act.option) ? t
    : { ...t, msgs: [...t.msgs, ...(said ? [{ by: 'me' as const, at: now(), text: said }] : []), { by: 'stylist', at: now(), text, act, ...slip, ...(stages ? { stages } : {}) }] });
  /** 이어 묻는 일이 가리키는 결과의 자리 (의뢰 번호가 있으면 그 의뢰의 마지막 결과) */
  /** 결과 말풍선의 자리. 다시 맡긴 의뢰는 화면에 그릴 때 사본으로 바뀌므로(foldRedo) 같은 결과를 가진 말풍선을 찾는다 */
  const posOf = (m?: Msg) => (m ? talk.msgs.findIndex(x => x === m || (x.by === 'dept' && m.by === 'dept' && !!x.result && x.result === m.result)) : -1);
  const resAt = (a: ResultAct) => { const k = a.job ? talk.msgs.findLastIndex(x => x.by === 'dept' && x.job === a.job && !!x.result) : -1; return k >= 0 ? k : a.at; };
  /** 받은 결과를 대화 끝으로 다시 꺼낸다. 앞서 꺼내 둔 것은 접는다. rows는 함께 보일 값(고친 정보) */
  const resume = (at: number, said: string, text?: string, rows?: AskRow[]) => {
    const m = talk.msgs[at];
    if (m?.by !== 'dept' || !m.result) return;
    const title = resultTitle(m.result), job = m.job;
    patch(t => ({ ...t, draft: undefined, msgs: [
      ...t.msgs.map((x): Msg => (x.by === 'stylist' && x.act?.kind === 'resume' ? { ...x, act: { ...x.act, done: true } } : x)),
      ...(said ? [{ by: 'me' as const, at: now(), text: said }] : []),
      { by: 'stylist', at: now(), text: text ?? `「${title}」부터 이어서 봐 드릴게요. 아래에서 고르시거나 편하게 말씀해 주세요.`, ...(rows ? { rows } : {}), act: { kind: 'resume', job, at } }] }));
  };
  /** 버튼을 누른 것을 내 말풍선으로 남긴다 */
  const iSaid = (said: string) => patch(t => ({ ...t, msgs: [...t.msgs, { by: 'me', at: now(), text: said }] }));
  /** 이어 묻는 말풍선을 거두고 결과를 말풍선으로 알린다 */
  const closeAct = (i: number, said?: string, attach?: Attach[]) => patch(t => ({ ...t, msgs: [...t.msgs.map((x, j) => (j === i && x.by === 'stylist' && x.act ? { ...x, act: { ...x.act, done: true } } : x)), ...(said ? [{ by: 'me' as const, at: now(), text: said, attach }] : [])] }));
  /**
   * 상품컷 결과 처리: apply 구매한 옷으로 진열(구매함 · 수선 바꾸기) · hold 찜한 옷으로 진열(구매 안 함).
   * 처리하면 버튼을 바꾸지 않고 말풍선을 하나 더 띄운다. 리허설 · 예시는 결과만 바꾼다
   */
  const SHELVED: Record<'hold' | 'apply' | 'repair', string> = { hold: '옷장의 「찜한 옷」에 담아 두었어요.', apply: '구매한 옷으로 진열해 두었어요.', repair: '옷장의 상품컷을 바꿔 두었어요.' };
  const finishProduct = async (at: number, job: number | undefined, how: 'apply' | 'hold', repair = false) => {
    const text = SHELVED[repair ? 'repair' : how];
    if (live && job) {
      setHanding({});
      const r = await (how === 'hold' ? holdPressingJob(job) : applyPressingJob(job)).catch(() => ({ ok: false as const, error: '일을 마치지 못했어요. 잠시 뒤에 다시 부탁드려요.' }));
      setHanding(undefined);
      if (!r.ok) return setNotice(r.error);
      reread();
    } else {
      // 매장 안내: 구매한 새 옷은 안내의 옷장에 실제로 걸어, 다음 화면으로 이어지게 한다
      const made = talk.msgs[at], product = made?.by === 'dept' && made.result?.type === 'product' ? made.result : undefined;
      const id = fresh && how === 'apply' && product && !product.repair ? tourAdd(fresh, product) : undefined;
      patch(t => ({ ...t, msgs: t.msgs.map((x, j) => (j === at && x.by === 'dept' && x.result?.type === 'product' ? { ...x, result: { ...x.result, ...(how === 'hold' ? { held: true } : { applied: true, ...(id ? { id } : {}) }) } } : x)) }));
    }
    stylistSays(text);
  };
  /** 내 옷 · 찜한 옷 하나를 기준으로 코디 추천을 시작한다 */
  const coordWith = (label: string, id: number | undefined, src?: string, from?: number) => begin('atelier', `「${label}」${josa(label, '으로/로')} 코디 추천해 주세요.`, [], { pick: { base: { kind: 'item', label, src, ...(id ? { id, ids: [id] } : {}) } }, ...(from != null ? { from } : {}) });
  /** 옷 하나로 착용컷을 시작한다 (나머지를 무엇으로 채울지는 착용컷 흐름이 묻는다) */
  const shootWith = (label: string, id: number | undefined, from?: number) => begin('studio', `「${label}」 입은 모습이 보고 싶어요.`, [], { pick: { look: { kind: 'look', label, ids: id ? [id] : [] } }, ...(from != null ? { from } : {}) });
  /**
   * 구매 상담 후보의 찜 상태: 담겼으면 그 찜한 옷 id, 상품컷을 준비 중이면 waiting, 준비하지 못했으면 failed와 그 작업.
   * 상품컷이 없던 후보는 찜 준비 작업(purchase, input.mode = 'hold')의 번호가 찜한 옷 id가 된다
   */
  const holdState = (job?: number, option?: number): { id?: number; waiting?: boolean; failed?: string; prep?: number } => {
    if (!job) return {};
    const own = liveJobs?.find(j => j.id === job);
    const pick = own?.kind === 'compare' ? Number((own.result as { pick?: number } | null)?.pick ?? 0) : 0;
    const at = own?.kind === 'compare' ? option ?? pick : 0;
    const has = (n: number) => wardrobe.some(w => w.id === -(1_000_000_000 + n));
    if (at === pick && has(job)) return { id: -(1_000_000_000 + job) };
    // 찜한 옷을 다시 상담한 의견은 그 찜한 옷으로 잇는다 (한 번 더 찜하지 않는다)
    const from = Number(own?.input.held_from ?? 0);
    if (from && has(from)) return { id: -(1_000_000_000 + from) };
    const prep = liveJobs?.filter(j => j.kind === 'purchase' && j.input.mode === 'hold' && Number(j.input.from_job) === job && Number(j.input.from_option ?? 0) === at).sort((a, b) => b.id - a.id)[0];
    if (!prep) return {};
    if (has(prep.id)) return { id: -(1_000_000_000 + prep.id) };
    return prep.status === 'failed' ? { failed: prep.error || '상품컷을 만들지 못했어요.', prep: prep.id } : prep.status === 'done' ? {} : { waiting: true };
  };
  /** 예전 구매 상담이 만들어 둔 상품컷이 있어 바로 찜할 수 있는 후보인지 (2026-12-19부터 구매 상담은 상품컷을 만들지 않는다) */
  const hasCut = (job?: number, option?: number) => {
    const own = job ? liveJobs?.find(j => j.id === job) : undefined;
    const r = own?.result as { pick?: number; candidate?: { image?: string } } | null | undefined;
    return !!r?.candidate?.image && (own?.kind !== 'compare' || (option ?? r.pick ?? 0) === (r.pick ?? 0));
  };
  /**
   * 다음 일의 찜하기 버튼: 상품컷이 있으면 바로 담고, 없으면 옷 추가(찜한 옷으로 진열)로 이어져 과정과 결과가 상담에 보인다.
   * 이미 담겼거나 준비 중이면 이어 갈 말풍선을 다시 띄운다
   */
  const holdNext = (at: number, c: { name: string; src: string; url?: string; info?: InfoSeed }, job?: number, option?: number): Next => {
    const h = holdState(job, option);
    const label = h.id ? '찜한 옷으로 이어가기' : h.waiting ? '찜 준비 중' : '찜한 옷으로 등록';
    return { label, run: () => !h.id && !h.waiting && !hasCut(job, option) ? toPressing(c.name, c.src, c.url, 'hold', c.info) : void startHold(at, job, option) };
  };
  const startHold = async (at: number, job?: number, option?: number) => {
    const known = holdState(job, option);
    let text = '찜해 두었어요. 이어서 해 볼까요?';
    if (live && job && !known.id && !known.waiting) {
      const r = await holdCandidateJob(job, option).catch(() => ({ ok: false as const, error: '찜하지 못했어요. 잠시 뒤에 다시 부탁드려요.' }));
      if (!r.ok) return setNotice(r.error);
      if (r.converting) text = '상품컷이 완성되면 찜한 옷에 담아 드릴게요.';
      router.refresh(); announceJobs();
    } else if (known.waiting) text = '상품컷이 완성되면 찜한 옷에 담아 드릴게요.';
    // 같은 후보로 앞서 띄운 말풍선은 접고 대화 끝에 새로 띄운다
    patch(t => ({ ...t, msgs: [
      ...t.msgs.map((x): Msg => (x.by === 'stylist' && x.act?.kind === 'hold' && x.act.at === at && x.act.option === option ? { ...x, act: { ...x.act, done: true } } : x)),
      { by: 'me', at: now(), text: known.id ? '찜한 옷으로 이어갈게요.' : '찜할게요.' },
      { by: 'stylist', at: now(), text, act: { kind: 'hold', job, option, at } }] }));
  };
  /** 안 살게요: 이 후보 이야기를 마치고 처음 메뉴로 */
  const noBuy = (i?: number) => {
    if (i != null) closeAct(i);
    void sayQuit('알겠어요. 구매 의견은 「받은 결과」에서 다시 보실 수 있어요.', NO_BUY_SAID);
  };
  /** 구매 의견의 첫째 일: 확인할 것의 답 · 다른 의견을 받아 처음부터 다시 본다. 다른 후보와 비교 · 대안 묻기도 그 안에 있다 */
  const deepNext = (at: number, job?: number, option?: number): Next[] => !live || job ? [{ label: DEEP,
    run: () => askDeep(at, job, option, '심층 분석해 주세요.') }] : [];
  const askDeep = (at: number, job?: number, option?: number, said?: string) =>
    askAfter({ kind: 'deep', job, at, option, deep: { ask: 'topic', topics: [], k: 0, answers: [], not_dup: [], pics: [] } }, '어떤 점을 더 깊이 봐 드릴까요? 여러 개 고르셔도 돼요.', said);
  /** 구매 의견의 「다시 맡기기」: 같은 옷(후보)과 참고 사진으로 목적 · 고민을 처음부터 다시 정해 맡긴다. 앞 의견을 두고 더 묻는 심층 분석과 다르다 */
  const buyAgain = (at: number, job: number | undefined, cands: { name: string; src?: string; url?: string; price?: string; material?: string; note?: string }[]): Next[] =>
    cands.some(c => !c.src && !c.url) ? [] : [{ label: AGAIN, run: () => begin('private', '구매 상담을 다시 받고 싶어요.', [], {
      cands: cands.map((c, k) => ({ pics: jobPics(liveJobs?.find(j => j.id === job), k), kind: c.url || !live ? 'link' : 'photo', label: c.name, src: c.src, url: c.url, site: c.url ? hostOf(c.url) : undefined, note: c.note || [c.price, c.material].filter(Boolean).join(' · ') || undefined })),
      pics: jobPics(liveJobs?.find(j => j.id === job), -1), from: at }) }];
  const AGAIN = '다시 맡기기';
  const DEEP = '심층 분석하기', BOUGHT = '구매한 옷으로 등록';
  /** 구매한 옷으로 등록: 찜한 옷이면 그 상품컷으로 바로 진열하고, 아니면 새 옷 맡기기를 시작한다 */
  const buyCand = async (name: string, src: string, url: string | undefined, job?: number, option?: number, info?: InfoSeed) => {
    const h = live ? holdState(job, option) : {};
    if (!h.id) return bought(name, src, url, info);
    const r = await call(buyHeldItem(jobOfCandidate(h.id)).then((x): Res => ({ ok: x.ok, error: 'error' in x ? x.error : undefined })));
    if (r.ok) patch(t => ({ ...t, msgs: [...t.msgs, { by: 'me', at: now(), text: `「${name}」 샀어요.` }, { by: 'stylist', at: now(), text: '찜해 둔 상품컷으로 옷장에 진열해 두었어요. 정보는 정보 수정에서 고치실 수 있어요.' }] }));
  };
  const lookAttach = (l: { title: string; ids: number[]; extras?: Extra[] }): Attach => ({ kind: 'look', label: l.title, ids: l.ids, extras: l.extras });
  const looks = talk.msgs.flatMap(m => m.by === 'dept' && m.result?.type === 'look' ? [{ round: m.round, look: bestLook(m.result.looks) }] : []);
  const lastLook = looks.at(-1);
  /** 착용컷 수정에서 고를 수 있는 착용컷: 이 상담에서 받은 착용컷(최근 것부터) */
  const talkShots = talk.msgs.flatMap(m => m.by === 'dept' && m.result?.type === 'photo' && (!live || m.job) ? [{ job: m.job, label: m.result.title, src: m.result.src }] : []).reverse();
  /** 사용자가 직접 하는 말을 대화에 남기고 스타일리스트가 답을 쓰게 한다 */
  const askPlain = (said: string) => patch(t => ({ ...t, msgs: [...t.msgs, { by: 'me', at: now(), text: said }, { by: 'typing', at: now() }] }));
  /** 아직 안 산 옷을 샀을 때: 링크를 들고 새 옷 맡기기를 시작한다 */
  /** 판정한 옷을 새 옷 맡기기로: 상품컷을 만든 뒤 구매함이면 진열, 아니면 찜해 둔다 (구매 여부는 다시 묻지 않는다) */
  const toPressing = (name: string, src: string, url: string | undefined, intent: 'bought' | 'hold', info?: InfoSeed) => begin('pressing',
    intent === 'bought' ? `「${name}」 샀어요. 옷장에 등록해 주세요.` : `아직 안 산 옷이에요. 「${name}」 찜해 두고 싶어요.`,
    [url || !live ? { kind: 'link', label: name, src, site: url ? hostOf(url) : 'shop.example.com', url } : { kind: 'photo', label: name, src }], { intent, photoSet: true,
      ...(info ? { infoSeed: withInfoRows({ name, option: info.option ?? '', memo: '', shop: url ? hostOf(url) : '', bought: '', seg: info.seg, subtype: info.subtype, attrs: info.attrs ?? {} }) } : {}) });
  const bought = (name: string, src: string, url?: string, info?: InfoSeed) => toPressing(name, src, url, 'bought', info);
  /** 매장 안내의 갤러리에 실을 착용컷 */
  const shotLook = (r: Extract<Result, { type: 'photo' }>) => ({ title: r.title.replace(/\s*착용컷$/, ''), item_ids: r.ids ?? [], src: r.src, reason: tour?.find(l => l.item_ids.join() === r.ids?.join())?.reason ?? '' });
  /** 이 결과(i) 뒤, 다음 일을 맡기기 전에 스타일리스트가 그 답을 했는지 */
  const repliedAfter = (i: number, is: (text: string) => boolean) => {
    const next = talk.msgs.findIndex((x, j) => j > i && x.by === 'dept');
    return i >= 0 && talk.msgs.slice(i + 1, next < 0 ? undefined : next).some(x => x.by === 'stylist' && is(x.text));
  };
  /** 결과와 함께 하는 말. 진열 · 찜을 정한 답이 아래에 따로 있으면, 정하기 전에 건넨 말로 보인다 */
  const sayOf = (r: Result, i: number) => resultSay(r.type === 'product' && (r.applied || r.held) && repliedAfter(i, t => Object.values(SHELVED).includes(t)) ? { ...r, applied: false, held: false } : r);
  /**
   * 결과마다 「다음에 할 일」. 첫 번째가 스타일리스트의 추천이고, 판정에 따라 순서가 바뀐다.
   * (Amazon Rufus의 이어서 할 말 제안을 결과 카드의 버튼 줄로 합쳤다)
   */
  const nextFor = (r: Result, job?: number, m?: Msg) => (sel?: Chosen): Next[] => {
    const look = sel?.look;
    switch (r.type) {
      case 'look': return look ? [
        { label: 'Styling room에 저장', disabled: !look.ids.length, run: () => void keepInRoom(look) },
        { label: '착용컷 만들기', run: () => begin('studio', `「${look.title}」${josa(look.title, '으로/로')} 착용컷을 만들어 주세요.`, [], { pick: { look: { kind: 'look', label: look.title, ids: look.ids, extras: look.extras } } }) },
        { label: '갤러리에 저장', run: async () => {
          if (live) { const x = await call(plainRes(saveLook({ title: look.title, item_ids: look.ids, reason: look.reason, mood: '', extras: look.extras }))); if (!x.ok) return; }
          patch(t => ({ ...t, msgs: [...t.msgs, { by: 'me', at: now(), text: `「${look.title}」${josa(look.title, '을/를')} 갤러리에 담아 주세요.` }, { by: 'stylist', at: now(), text: '갤러리의 「보관한 코디」에 담아 두었어요. 이어서 착용컷을 만들거나 조합을 바꾸셔도 돼요.' }] }));
        } },
        { label: '다시 맡기기', run: () => askAfter({ kind: 'again', job, at: posOf(m) }, '어떤 조건으로 다시 추천해 드릴까요?', '코디를 다시 추천해 주세요.') },
      ] : [];
      case 'photo': {
        const day = wearDay(m);
        // 저장하면 이 착용컷 일은 끝난다: 말풍선으로 알리고 다음에 맡길 일을 띄운다
        const finish = (mine: string, answer: string) => {
          const at = posOf(m);
          setClosedRes(xs => [...xs, resKey(m, at)]);
          patch(t => ({ ...t, msgs: [...t.msgs, { by: 'me', at: now(), text: mine }, { by: 'stylist', at: now(), text: answer }] }));
        };
        return [
        ...(day ? [{ label: `${shortDay(day.date)} 달력에 걸기`, run: async () => {
          if (live && job && !(await hangShot(job, day))) return;
          if (tour) tourHang(shotLook(r), day);
          finish(`${shortDay(day.date)} 달력에 걸어 주세요.`, `갤러리에 담고 ${shortDay(day.date)} 달력에 걸어 두었어요. 갤러리 벽의 달력에서 보실 수 있어요.`);
        } }] : []),
        // 저장한 말이 아래에 이어지면 그 답이 저장을 알리므로 여기에는 두지 않는다
        ...(r.saved ? (repliedAfter(posOf(m), t => t.startsWith('갤러리에 담')) ? [] : [{ label: '갤러리에 실었어요', run: () => {}, disabled: true }])
          : [{ label: '갤러리에 저장', run: async () => {
            if (live && job) { const x = await call(saveShotToLookbook(job).then(x => ({ ok: x.ok, error: 'error' in x ? x.error : undefined }))); if (!x.ok) return; }
            if (tour) tourHang(shotLook(r));
            finish('갤러리에 담아 주세요.', '갤러리에 담아 두었어요. 갤러리에서 언제든 다시 보실 수 있어요.');
          } }]),
        // 갤러리에 실은 착용컷은 그대로 두고, 그 사진을 기준으로 고친 착용컷을 새로 맡긴다 (착용컷 수정)
        ...(r.saved ? (!live || job ? [{ label: AGAIN, run: () => begin('shotfix', '이 착용컷을 고쳐 주세요.', [], { fixShot: { job, label: r.title, src: r.src } }) }] : []) : [{ label: AGAIN, run: () => askAfter({ kind: 'redo', job, at: posOf(m) }, '어떻게 다시 찍을까요? 이 착용컷에서 아쉬운 점만 다듬거나, 같은 곳에서 새로 찍어 드릴 수 있어요.', '착용컷을 고쳐 주세요.', redoStages(0, true)) }]),
        ...(r.ids?.length ? [{ label: '옷 바꿔서 다시 찍기', run: () => reshootWith(r.ids!, r.extras, job, r.opt) }] : []),
        { label: '촬영 조건 바꾸기', run: () => { keepShot(r.opt); begin('studio', '다른 조건으로 다시 찍어 주세요.', [], { pick: { look: lookAttach({ title: r.title.replace(/\s*(착용컷|착샷)$/, ''), ids: r.ids ?? [], extras: r.extras }) }, asking: 'shot', shotNew: true }); } },
        ];
      }
      case 'verdict': {
        // 링크가 없으면 판정에 쓴 사진으로 다시 맡긴다 (photoFile)
        const canRelink = !live || !!r.url || !!r.src;
        // 판정은 참고 의견이고 결정은 주인이 한다: 어떤 판정이든 심층 분석 · 구매한 옷 · 찜한 옷 셋을 같은 순서로 둔다 (2026-12-24 주인).
        // 코디 · 착용컷은 찜해 둔 다음 단계에 있다
        const at = posOf(m);
        return [
          ...deepNext(at, job),
          ...(canRelink ? [{ label: BOUGHT, run: () => void buyCand(r.name, r.src, r.url, job, undefined, r.info) }] : []),
          holdNext(at, r, job),
          ...buyAgain(at, job, [r]),
        ];
      }
      case 'shots': {
        // 비교는 하나로 정하면 끝난다: 의견이 맞으면 고른 장으로 마치고 다음에 맡길 일을 띄우고, 다르면 까닭을 받아 다시 견준다 (2026-12-19 주인)
        const s = r.shots[sel?.index ?? r.pick], at = posOf(m);
        return [
          { label: '이 착용컷으로 할게요', run: () => { setClosedRes(xs => [...xs, resKey(m, at)]); void sayQuit('알겠어요. 비교는 여기서 마칠게요.', pickSaid(s.title)); } },
          ...(!live || job ? [{ label: AGAIN, run: () => askAfter({ kind: 'appeal', job, at }, '어떤 점이 다르게 느껴지셨나요? 그 점을 기준으로 다시 비교해 드릴게요.', '착용컷 비교를 다시 맡길게요.') }] : []),
        ];
      }
      case 'compare': {
        const o = r.options[sel?.index ?? r.pick];
        const opt = sel?.index ?? r.pick;
        return [
          ...deepNext(posOf(m), job, opt),
          ...(o.src ? [{ label: BOUGHT, run: () => void buyCand(o.name, o.src, undefined, job, opt, o.info) }] : []),
          holdNext(posOf(m), { name: o.name, src: o.src ?? '', info: o.info }, job, opt),
          ...buyAgain(posOf(m), job, r.options),
        ];
      }
      case 'product': {
        if (r.discarded || r.redone) return [];
        if (r.held) return [
          // 리허설 · 예시는 찜한 옷 번호가 없어 코디는 이름과 상품컷으로 잇는다 (착용컷은 상품컷이 있는 옷 번호가 있어야 찍는다)
          { label: '코디 추천받기', run: () => coordWith(r.title, job ? -(1_000_000_000 + job) : undefined, r.src) },
          ...(job ? [{ label: '착용컷 만들기', run: () => shootWith(r.title, -(1_000_000_000 + job)) }] : []),
          { label: '찜한 옷 보기', run: () => router.push(roomPath('/wardrobe#hold')) },
        ];
        // 진열을 마친 옷: 그 옷으로 이어서 할 수 있는 일
        if (r.applied) {
          const id = r.id;
          // 리허설 · 예시는 옷장에 옷을 넣지 않으므로 결과의 이름과 상품컷으로 잇는다
          if (live && (!id || !items[id])) return [];
          const mine: Attach = id && items[id] ? { kind: 'item', id, ids: [id], label: nm(id) || r.title, src: items[id].img } : { kind: 'item', label: r.title, src: r.src };
          return [
            { label: '이 옷으로 코디 추천받기', run: () => coordWith(mine.label, id, mine.src) },
            // 예시는 고칠 옷이 옷장에 없어 정보 수정을 두지 않는다
            ...(mine.id ? [{ label: '정보 수정', run: () => begin('details', `「${mine.label}」 정보를 고칠게요.`, [], { pick: { mine } }) }] : []),
            // 진열한 옷의 다시 맡기기는 수선이다 (지금 상품컷을 고친다)
            { label: AGAIN, run: () => begin('repair', `「${mine.label}」 상품컷을 손봐 주세요.`, [], { pick: { mine } }) },
          ];
        }
        const at = posOf(m);
        // 수선 결과는 지금 상품컷을 바꾸기만 한다. 새 옷은 진열 · 찜을 바로 고른다(작업을 마친 뒤 구매 여부를 되묻지 않는다)
        if (r.repair) return [
          { label: '수선한 상품컷으로 바꾸기', run: () => { iSaid('수선한 상품컷으로 바꿔 주세요.'); void finishProduct(at, job, 'apply', true); } },
          { label: '다시 맡기기', run: () => askAfter({ kind: 'redo', job, at }, '어느 사진을 고칠까요? 원본 사진에서 새로 고치거나, 수선한 사진에서 이어서 고칠 수 있어요.', '수선을 다시 맡길게요.', redoStages(0)) },
        ];
        return [
          ...(['bought', 'hold'] as const).filter(k => !intentOf(at) || intentOf(at) === k).map(k => ({
            label: k === 'bought' ? '구매한 옷으로 진열' : '찜한 옷으로 진열',
            run: () => { iSaid(k === 'bought' ? '구매한 옷으로 진열해 주세요.' : '찜한 옷으로 진열해 주세요.'); void finishProduct(at, job, k === 'bought' ? 'apply' : 'hold'); },
          })),
          { label: '정보 수정', run: () => askAfter({ kind: 'edit', job, at }, '고칠 정보를 적어 주세요.', '정보를 고칠게요.') },
          { label: '다시 맡기기', run: () => askAfter({ kind: 'redo', job, at }, '어느 사진을 고칠까요? 원본 사진에서 처음부터 고치거나, 새로 만든 사진에서 이어서 고칠 수 있어요.', '상품컷을 다시 맡길게요.', redoStages(0)) },
        ];
      }
      case 'review': return [];
    }
  };

  /** 결과 카드의 다음 일 · 카드 안의 일: 그 결과에서 시작했다는 자리(origin)를 남긴다 */
  const nextCard = (m: Msg, i: number) => (sel?: Chosen): Next[] => m.by === 'dept' && m.result ? nextFor(m.result, m.job, m)(sel).map(n => ({ ...n, run: () => { origin.current = i; try { n.run(); } finally { origin.current = undefined; } } })) : [];
  /**
   * 지난 결과 아래의 글자 버튼: 받은 결과를 다시 작업하는 흐름으로 바로 잇는다. 그 결과의 다음 일 가운데 다시 작업하는 버튼과 같은 일을 하고 이름도 그대로 쓴다
   * (진열한 옷은 다시 맡기기, 찜한 옷은 코디 추천받기)
   */
  const REWORK = [AGAIN, '코디 추천받기'];
  const reworkOf = (m: Msg, i: number) => m.by === 'dept' && m.result
    ? nextCard(m, i)(m.result.type === 'look' ? { look: bestLook(m.result.looks) } : undefined).find(n => REWORK.includes(n.label) && !n.disabled)
    : undefined;
  /**
   * 진열 · 찜으로 정한 상품컷은 대화가 지나가면 결과 카드에 새 버튼을 띄우지 않는다. 다시 손볼 때는 아래 「다시 맡기기」(수선)로 잇는다 (2026-12-18 주인).
   * 정한 바로 뒤에는 맡기실 일 메뉴가 나오므로 따로 버튼을 두지 않고, 나중에 그 결과를 다시 열었을 때만 카드에 보인다 (2026-12-21 주인)
   */
  const settled = (m: Msg, i: number) => i < talk.msgs.length - 1 && m.by === 'dept' && m.result?.type === 'product' && (!!m.result.applied || !!m.result.held);
  /** 지난 결과 아래의 글자 버튼을 누르면 위에 열려 있던 물음은 닫고 다시 작업하는 흐름을 연다 */
  const rework = (n: Next) => { patch(t => ({ ...t, msgs: t.msgs.map(x => (x.by === 'stylist' && x.act && !x.act.done ? { ...x, act: { ...x.act, done: true } } : x)) })); n.run(); };
  const cardAct = (m: Msg, i: number): CardActions => {
    const a = actFor(m.by === 'dept' ? m.job : undefined, m);
    return { ...a, redo: (...x) => { origin.current = i; try { a.redo(...x); } finally { origin.current = undefined; } } };
  };
  const jump = (i: number) => {
    const el = feed.current, li = el?.querySelector<HTMLElement>(`:scope > [data-i="${i}"]`);
    if (!el || !li) return;
    pinned.current = false;
    slideTo(el, li.offsetTop - el.offsetTop - ANCHOR_GAP);
  };
  /** 정보 수정에서 바뀌는 칸: [칸, 이전 → 새 값] */
  const itemChanges = (it: Pick<Item, 'seg' | 'name' | 'option' | 'attrs'>, e: PressEdit): [string, string][] => {
    // 색이 비어 있으면 서식은 이름 · 옵션에서 읽은 색으로 열린다. 같은 기준으로 견주어 직접 고친 칸만 적는다
    const a = { ...it.attrs, color: colorOf({ ...it, attrs: it.attrs ?? {} } as Item) } as Record<string, string>;
    const cat = (seg: string, sub: string) => [CATS.find(([k]) => k === seg)?.[1] ?? seg, sub].filter(Boolean).join(' · ');
    const rows: [string, string][] = [];
    const add = (k: string, was: string, now: string) => { if ((was ?? '') !== (now ?? '')) rows.push([k, `${was || '없음'} → ${now || '없음'}`]); };
    add('이름', it.name, e.name);
    add('분류', cat(it.seg, a.subtype ?? ''), cat(e.seg, e.subtype));
    add('옵션', it.option ?? '', e.option);
    add('구매 사이즈', a.purchase_size ?? '', e.attrs.purchase_size ?? '');
    const skip = new Set(['subtype', 'purchase_size']);
    const others = [...new Set([...Object.keys(a), ...Object.keys(e.attrs)])].filter(k => !skip.has(k) && (a[k] ?? '') !== (e.attrs[k] ?? ''));
    const labels = new Map<string, string>([...attrLabels(e.seg, e.subtype), ...measureFields({ seg: e.seg }), ['notes', '메모']]);
    for (const k of others) if (labels.has(k)) add(labels.get(k)!, a[k] ?? '', e.attrs[k] ?? '');
    const rest = others.filter(k => !labels.has(k)).length;
    if (rest) rows.push(['그 밖의 칸', `${rest}칸`]);
    return rows;
  };
  /** 맡길 때 정한 구매 여부 (판정에서 새 옷 맡기기로 온 일): 그 의뢰 바로 앞 확인 전표에 적어 둔다 */
  const intentOf = (at: number) => (s => s?.by === 'stylist' ? s.intent : undefined)(talk.msgs.slice(0, Math.max(0, at)).findLast(x => x.by === 'stylist' && !!x.sentAt));
  /** 결정 전인 결과: 진열 · 찜하기 · 취소를 아직 고르지 않은 상품컷 (다음 일 버튼을 띄우지 않는다) */
  const [closedRes, setClosedRes] = useState<string[]>([]);
  /** 작업 그만두기로 끝낸 결과 (작업 목차 탭을 흐리게 긋는다). 저장 · 결정으로 끝난 결과는 closedRes에만 둔다 */
  const [stoppedRes, setStoppedRes] = useState<string[]>([]);
  /** 결과의 열쇠: 다시 맡기면 대화의 말 순서가 바뀌므로 번호 대신 의뢰 번호와 맡긴 시각으로 가린다 */
  const resKey = (m: Msg | undefined, i: number, of = openId) => (m?.by === 'dept' && m.job ? `${of}:j${m.job}@${m.sentAt ?? m.at}` : `${of}:${i}`);
  /** 아직 정하지 않은 결과 (고르지 않은 검수 의견 포함): 이때는 처음 메뉴를 띄우지 않는다 */
  const openRes = (m: Msg, i: number) => undecided(m, i) || (m.by === 'dept' && m.result?.type === 'review' && !m.result.redone && !ended(m, i));
  /**
   * 작업 그만두기 · 안 살게요 · 이 착용컷으로 할게요로 마친 결과: 다음 일 버튼을 거둔다. 새로 고쳐도 알 수 있게 다음 의뢰 전까지의 내 말로 가린다
   * (갤러리에 저장한 뒤 그만두기도 한다). 「다시 열기」를 누르면 버튼을 다시 연다. 상품컷은 그만두면 의뢰가 지워져 해당이 없다.
   * 결과 없이 실패한 의뢰와 담당이 답하지 못한 말도 그만둘 수 있다
   */
  const [reopened, setReopened] = useState<string[]>([]);
  const endSaid = (m: Msg, i: number, t: Talk = talk) => {
    const failed = (m.by === 'dept' || m.by === 'stylist') && !!m.failed;
    if (!failed && (m.by !== 'dept' || !m.result || m.result.type === 'product' || ('redone' in m.result && m.result.redone)) || reopened.includes(resKey(m, i, t.id))) return undefined;
    const rest = t.msgs.slice(i + 1), next = rest.findIndex(x => x.by === 'dept');
    const said = (next < 0 ? rest : rest.slice(0, next)).find(x => x.by === 'me' && (x.text === QUIT_SAID || x.text === NO_BUY_SAID || isPickSaid(x.text)));
    return said?.by === 'me' ? said.text : undefined;
  };
  const ended = (m: Msg, i: number, t: Talk = talk) => !!endSaid(m, i, t);
  /** 그만둘 수 있는 자리인지: 의뢰를 지우는 일이 아니면 뒤에 남긴 말로 가리므로(endSaid), 그 뒤에 다른 일을 맡기지 않았을 때만 */
  const canQuit = (m: Msg, i: number) => !!discardOf(m) || !talk.msgs.some((x, j) => j > i && x.by === 'dept');
  /** 작업 그만두기로 마친 뒤 다시 정하고 싶을 때: 거둔 버튼을 다시 연다 */
  const reopenBtn = (m: Msg, i: number) => <button type="button" className="keep-btn" onClick={() => { const k = resKey(m, i), rest = (xs: string[]) => xs.filter(x => x !== k); setClosedRes(rest); setStoppedRes(rest); setReopened(xs => [...rest(xs), k]); }}>다시 열기</button>;
  /** 다시 연 것을 또 그만둘 때: 다시 연 표시를 지워 마친 것으로 돌아가게 한다 */
  const shut = (m: Msg, i: number) => setReopened(xs => xs.filter(x => x !== resKey(m, i)));
  const undecided = (m: Msg, i: number) => m.by === 'dept' && m.state === 'done' && !!m.result && !m.failed && m.result.type !== 'review'
    && (m.result.type === 'product' ? !m.result.applied && !m.result.held && !m.result.discarded && !m.result.redone : !closedRes.includes(resKey(m, i)));
  /** 조합 변경: 그 코디를 맡긴 확인 전표의 용도를 그대로 쓴다 (없으면 다시 묻는다) */
  /**
   * 코디를 맡긴 확인 전표에서 다시 쓸 조건: keep은 용도와 입을 자리,
   * fill · note는 채우기와 요청 사항이다. 같은 조건으로 다시 맡길 때 쓴다. 날짜는 글자로만 남아 있어 메모에 붙인다
   */
  const slipOf = (m?: Msg): { keep: Partial<Draft>; fill?: Fill; note?: string; palette?: string } => {
    const at = posOf(m);
    const slip = talk.msgs.slice(0, at).findLast(x => x.by === 'stylist' && x.rows?.some(([k]) => k === '용도' || k === '보기'));
    const rows = new Map(slip?.by === 'stylist' ? slip.rows ?? [] : []);
    const v = rows.get('용도') ?? rows.get('보기');
    if (!v) return { keep: {} };
    const sample = /샘플|구경/.test(v);
    const memo = [rows.get('날짜') && `날짜 ${rows.get('날짜')}`, rows.get('메모')].filter(Boolean).join(' · ');
    const keep: Partial<Draft> = sample ? { purpose: 'sample' } : { purpose: 'real', scene: rows.get('행사')?.split(' · ').filter(Boolean) ?? [], place: rows.get('장소'), sceneMemo: memo || undefined, weather: rows.get('날씨'), plans: rows.get('일정')?.split(PLAN_SEP), ...(!rows.get('행사') && !memo ? { sceneSkip: true } : {}) };
    const fillLabel2 = rows.get('채우기') ?? rows.get('나머지');
    return { keep, fill: FILLS.find(([, l]) => l === fillLabel2)?.[0] ?? OLD_FILLS[fillLabel2 ?? ''], note: rows.get('요청 사항') ?? rows.get('원하는 옷'), palette: paletteOf(rows.get('색 조합'))?.key };
  };
  /** 코디를 같은 조건으로 다시 추천받는다: 맡길 때의 전표에서 날 · 자리 · 넣을 옷 · 채우기를 되살리고, 받은 코디와 다르게 해 달라고 적어 확인 전표로 간다 */
  const sameAgain = (m: Msg, at: number) => {
    if (m.by !== 'dept' || m.result?.type !== 'look') return;
    const { keep, fill, note, palette } = slipOf(m), day = wearDay(m);
    const slip = talk.msgs.slice(0, at).findLast(x => x.by === 'stylist' && x.rows?.some(([k]) => k === '용도' || k === '보기'));
    // 리허설은 의뢰가 없어 마지막으로 맡긴 초안에서 넣을 옷을 찾는다
    const sim = simDrafts.current[openId];
    const ids = m.picIds ?? (!live && sim?.flow === 'atelier' ? baseIds(sim) : []);
    const extras = (slip?.by === 'stylist' ? new Map(slip.rows ?? []).get('없는 옷') : undefined)?.split(' · ').map(v => ({ slot: v.split(' ')[0], name: v.split(' ').slice(1).join(' ') })).filter(e => e.name);
    const old = note?.split(' / ').filter(v => v !== '없어요' && !/^지난 추천\(.*\)과 다른 코디로$/.test(v)).join(' / ');
    begin('atelier', '같은 조건으로 다른 코디를 추천해 주세요.', [], {
      purpose: 'sample', ...keep, palette, tintDone: true, ...(day ? { date: day.date, sceneMemo: undefined } : {}), stepsTold: true,
      ...(ids.length ? { pick: { base: lookBase({ title: '넣을 옷', ids }) } } : {}), ...(extras?.length ? { extras } : {}), baseDone: true,
      fill: fill === 'none' && !ids.length && !extras?.length ? 'wardrobe' : fill ?? 'wardrobe',
      etcDone: true, fillNote: [old, `지난 추천(${m.result.looks.map(l => l.title).join(', ')})과 다른 코디로`].filter(Boolean).join(' / '),
    });
  };
  /** 이 결과에 앞서 코디를 맡긴 전표의 입을 날과, 달력에서 고른 일정 하나(여럿이면 달력에 맡긴다). 전표의 날짜에는 해가 없어 오늘과 가장 가까운 해로 읽는다 */
  const wearDay = (m?: Msg): WearDay | undefined => {
    const at = posOf(m);
    const slip = talk.msgs.slice(0, Math.max(at, 0)).findLast(x => x.by === 'stylist' && x.rows?.some(([k]) => k === '용도' || k === '보기'));
    const rows = new Map(slip?.by === 'stylist' ? slip.rows ?? [] : []);
    const md = /^(\d{1,2})월 (\d{1,2})일/.exec(rows.get('날짜') ?? ''), today = todayKst();
    if (!md) return undefined;
    const gap = (d: string) => Math.abs(Date.parse(d) - Date.parse(today));
    const date = [-1, 0, 1].map(n => `${Number(today.slice(0, 4)) + n}-${md[1].padStart(2, '0')}-${md[2].padStart(2, '0')}`).filter(isDate).sort((a, b) => gap(a) - gap(b))[0];
    const plans = rows.get('일정')?.split(PLAN_SEP) ?? [];
    return date ? { date, plan: plans.length === 1 ? plans[0].split(' ')[0] : undefined, memo: rows.get('메모') } : undefined;
  };
  /** 착용컷을 갤러리에 싣고 입을 날의 벽 달력에 건다. 그날 다른 룩이 걸려 있으면 바꿀지 먼저 묻는다 */
  const hangShot = async (job: number, { date, plan, memo }: WearDay): Promise<boolean> => {
    const days = await getLookDays().catch(() => null);
    if (!days) { setNotice('달력을 읽지 못했어요. 잠시 뒤에 다시 부탁드려요.'); return false; }
    const was = days[date];
    // 달력에서 이유를 들고 온 상담이면(전표 메모에 그대로 있다) 그 이유는 새 룩에도 이어진다
    const keepWhy = !!was?.why && !!memo?.includes(was.why);
    const own = (liveJobs?.find(j => j.id === job)?.result as { look_id?: string } | null)?.look_id;
    if (was?.look && was.look !== own && !(await askConfirm({ title: `${dayLabel(date)}의 룩을 바꿀까요?`, body: '이날 달력에 이미 걸린 룩이 있어요. 그 룩은 달력에서만 내려가고 갤러리에는 그대로 있어요.' + (was.why && !keepWhy ? ' 적어 두신 고른 이유는 지워지고 되돌릴 수 없어요.' : ''), confirm: '이 착용컷으로 바꾸기' }))) return false;
    let id: string | undefined;
    const saved = await call(saveShotToLookbook(job).then((x): Res => { id = x.id; return { ok: x.ok, error: 'error' in x ? x.error : undefined }; }));
    if (!saved.ok || !id) return false;
    return (await call(plainRes(setLookDay(date, { ...(was?.look === id || keepWhy ? was : {}), look: id, plan: plan ?? was?.plan })))).ok;
  };
  const lookBase = (look: { title: string; ids: number[] }): Attach => ({ kind: 'item', label: look.ids.map(nm).filter(Boolean).join(' · ') || look.title, ids: look.ids, src: items[look.ids[0]]?.img });
  /** 그만둔 말을 대화에 남기고 바로 저장한다 */
  const sayQuit = async (answer: string, mineSaid = QUIT_SAID) => {
    const said: Msg[] = [{ by: 'me', at: now(), text: mineSaid }, { by: 'stylist', at: now(), text: answer }];
    const base = serverTalks.find(t => t.id === openId);
    const mine = [...talk.msgs.slice(base?.msgs.length ?? 0).filter(x => x.by !== 'typing'), ...said];
    patch(t => ({ ...t, msgs: [...t.msgs, ...said] }));
    // 새로 고쳐도 그만둔 일로 남게 바로 저장한다 (예시 · 새 상담은 화면에만)
    const s = live?.status?.owner && openId > 0 && live.consults?.some(c => c.id === openId) ? await storeMsgs(openId, mine).catch(() => null) : null;
    if (s?.ok) { settle(s.consult ?? openId, { saved: s.last }); router.refresh(); }
  };
  /** 결정 전인 결과 · 준비하지 못한 의뢰의 작업 그만두기: 새 옷 맡김 · 수선은 의뢰를 지우고(확인 창), 그 밖에는 남겨 두고 이 일을 마친다 */
  const quitResult = async (m: Msg, i: number) => {
    const d = discardOf(m);
    if (d) return d.run();
    shut(m, i);
    if (m.by === 'dept' && m.failed) return sayQuit('알겠어요. 이 일은 여기서 마칠게요.');
    if (m.by === 'dept' && m.result?.type !== 'product') {
      setClosedRes(xs => [...xs, resKey(m, i)]);
      setStoppedRes(xs => [...xs, resKey(m, i)]);
      return sayQuit('알겠어요. 결과는 「받은 결과」에서 다시 보실 수 있어요.');
    }
    const repair = m.by === 'dept' && !!m.repair;
    if (!(await askConfirm({ title: '작업을 그만둘까요?', body: '리허설 · 예시라 실제로 지워지는 것은 없어요.', confirm: '작업 그만두기' }))) return;
    patch(t => ({ ...t, msgs: [...t.msgs.map((x, j) => (j === i && x.by === 'dept' && x.result?.type === 'product' ? { ...x, result: { ...x.result, discarded: true } } : x)), { by: 'me', at: now(), text: '작업을 그만둘게요.' }, { by: 'stylist', at: now(), text: repair ? '수선을 취소했어요. 지금 상품컷은 그대로 두었어요.' : '맡김을 취소했어요.' }] }));
  };

  // 매장 안내 카드에 이야기의 단계를 알린다: 지금 묻고 있는 일이 있으면 그 일, 없으면 이 상담에서 마지막으로 맡긴 일
  const touring = !!tour;
  const lastJob = talk.msgs.findLast(m => m.by === 'dept'), got = lastJob?.by === 'dept' && lastJob.state === 'done' ? lastJob.result : undefined;
  const tourFlow = talk.draft?.flow, tourDept = lastJob?.by === 'dept' ? lastJob.dept : undefined;
  const tourStep: StoryStep = tourFlow === 'pressing' ? 'adding' : tourFlow === 'atelier' ? 'styling' : tourFlow === 'studio' ? 'shooting' : tourFlow ? 'start'
    : got?.type === 'product' ? (got.applied || got.repair ? 'start' : 'made') : got?.type === 'look' ? 'look' : got?.type === 'photo' ? 'photo'
    : tourDept === 'pressing' ? 'adding' : tourDept === 'atelier' ? 'styling' : tourDept === 'studio' ? 'shooting' : 'start';
  const tourBusy = !tourFlow && !!lastJob && !got, tourDay = got?.type === 'photo' && !!lastJob && !!wearDay(lastJob), tourBrowse = talk.draft?.purpose === 'sample';
  const tourAsk = step === 'fill' && talk.draft && !(fillNone(talk.draft) && !talk.draft.fillMore) ? 'fillMore' : step === 'tint' && talk.draft?.tintMore ? 'tintMore' : step;
  useEffect(() => { if (touring) tellTour({ step: tourStep, busy: tourBusy, day: tourDay, ask: tourAsk, browse: tourBrowse }); }, [touring, tourStep, tourBusy, tourDay, tourAsk, tourBrowse]);
  /** 처음 온 손님에게는 리허설이라는 말 대신 예시라고 적는다 */
  const shownResult = (r: Result): Result => (tour ? JSON.parse(JSON.stringify(r).replaceAll('리허설', '예시')) : r);
  // ── 예시 진행 (실제 연결이 없을 때): 맡긴 의뢰는 1초 뒤 작업 중, 3초 뒤 예시 결과가 도착한다. 자유 대화는 예시 답장이 온다
  const simDrafts = useRef<Record<number, Draft>>({});
  const simDone = useRef(new Set<string>());
  // 타이머는 화면을 떠날 때만 정리한다 (단계가 바뀌어 다시 그려질 때 지우면 결과가 오지 않는다)
  const simTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => simTimers.current.forEach(clearTimeout), []);
  useEffect(() => {
    if (live) return;
    const timers = simTimers.current;
    const setMsg = (talkId: number, i: number, fn: (m: Msg) => Msg) => setDemoTalks(ts => ts.map(t => t.id === talkId ? { ...t, msgs: t.msgs.map((m, j) => (j === i ? fn(m) : m)) } : t));
    for (const t of demoTalks) t.msgs.forEach((m, i) => {
      const key = `${t.id}:${i}`;
      if (simDone.current.has(key)) return;
      // 편지로 답하는 일: 의뢰서가 끝나면 담당이 예시 답장을 전한다
      if (m.by === 'dept' && m.state === 'sent' && m.letter && m.letter !== 'versus') {
        simDone.current.add(key);
        const asked = t.msgs.slice(0, i).findLast(x => x.by === 'me');
        timers.push(setTimeout(() => setMsg(t.id, i, x => (x.by === 'dept' ? { ...x, state: 'working', startAt: now() } : x)), 1000));
        timers.push(setTimeout(() => setDemoTalks(ts => ts.map(x => x.id !== t.id ? x : { ...x, msgs: [...x.msgs.slice(0, i), { ...x.msgs[i], state: 'done', at: now() } as Msg, { by: 'stylist', at: now(), answer: true, ...sampleAnswer(asked?.by === 'me' ? asked : undefined, t.msgs.slice(0, i)) }, ...x.msgs.slice(i + 1)] })), 3000));
        return;
      }
      if (m.by === 'dept' && m.state === 'sent' && !m.result) {
        simDone.current.add(key);
        const d = simDrafts.current[t.id];
        timers.push(setTimeout(() => setMsg(t.id, i, x => (x.by === 'dept' ? { ...x, state: 'working', startAt: now() } : x)), 1000));
        timers.push(setTimeout(() => setMsg(t.id, i, x => (x.by === 'dept' ? { ...x, state: 'done', at: now(), result: shownResult(fakeResult(x.dept, x, d)) } : x)), 3000));
      }
      if (m.by === 'typing') {
        simDone.current.add(key);
        const asked = t.msgs.slice(0, i).findLast(x => x.by === 'me');
        timers.push(setTimeout(() => setMsg(t.id, i, () => ({ by: 'stylist', at: now(), answer: true, ...sampleAnswer(asked?.by === 'me' ? asked : undefined, t.msgs.slice(0, i)) })), 1500));
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- fakeResult는 그릴 때마다 새로 만들어지는 예시 결과 함수라 대화가 바뀔 때만 돈다
  }, [demoTalks, live]);
  /** 옷장에서 종류별로 한 벌씩 (예시 코디) */
  const pickSeg = (segs: string[], skip: number[] = []) => wardrobe.find(w => segs.includes(w.seg) && !skip.includes(w.id) && !isCandidate(w) && items[w.id]?.img)?.id;
  const anyPic = (id?: number) => (id != null ? items[id]?.img : undefined) ?? Object.values(items)[0]?.img ?? '';
  /** 맡긴 일에 맞는 예시 결과. 실제 결과와 같은 카드로 보여 다음에 할 일을 이어 누를 수 있다 */
  /**
   * 예시 답장: 리허설에서도 실제 답장과 같은 모양이 보이도록 내 옷장 옷 이름으로 채운다.
   * 내 코디 평가는 붙인 코디의 옷으로, 옷장 점검은 분류별로 앞에 있는 옷으로 잘 입은 옷 · 쉬는 옷 · 비어 있는 자리를 만든다
   */
  const sampleAnswer = (asked?: Extract<Msg, { by: 'me' }>, before: Msg[] = []): Partial<Extract<Msg, { by: 'stylist' }>> & { text: string } => {
    // 옷장 점검이면 고른 목적의 말(checkupFocusSaid)을 찾아, 계절 점검은 그 계절 옷만 본다. 계절 칸이 비었거나 사계절인 옷도 넣는다
    const focus = CHECKUP_FOCUS.findLast(f => before.some(x => x.by === 'me' && x.text === checkupFocusSaid(f)));
    const season = focus === 'now' || focus === 'next' ? /\((봄|여름|가을|겨울)\)/.exec(checkupFocusSaid(focus))?.[1] : undefined;
    const target = focus ? (season ?? checkupFocusLabel(focus)) : '이번 계절';
    const fits = (it: Item) => { const v = String(it.attrs.season ?? ''); return !season || !v || v.includes(season) || v.includes('사계절'); };
    const owned = wardrobe.filter(it => it.prepared && !it.hidden && (asked?.text !== CHECKUP_SAID || fits(it)));
    const pick = (segs: string[], skip: number[] = []) => owned.find(it => segs.includes(it.seg) && !skip.includes(it.id));
    const name = (it?: Item) => it?.name ?? '가지신 옷';
    const nameGwa = (it?: Item) => name(it) + josa(name(it), '과/와');
    if (asked?.text === '이 코디를 봐 주세요.') {
      const ids = asked.attach?.find(a => a.kind === 'look')?.ids ?? [];
      const [a, b] = ids.map(id => wardrobe.find(w => w.id === id));
      // 고른 물음은 확인 전표의 「궁금한 점」에서 읽는다. 자리를 찾는 물음이면 그 자리의 옷장 옷을 권한다
      const row = before.findLast(x => x.by === 'stylist' && x.step === 'confirm'), said = (row?.by === 'stylist' && row.rows?.find(([k]) => k === '궁금한 점')?.[1]) || '';
      const slot = said.startsWith(CRITIQUE_LABEL.find) ? Object.keys(FIND_SLOTS).find(s => s.split(' · ').some(w => said.slice(CRITIQUE_LABEL.find.length).includes(w))) : undefined;
      if (slot) {
        const nameOf = (id: number) => items[id]?.name ?? '가지신 옷';
        const picks = owned.filter(it => FIND_SLOTS[slot].includes(it.seg) && !ids.includes(it.id)).slice(0, 2).map((it, k) => ({ id: it.id, why: k ? '분위기를 조금 바꾸고 싶으실 때 좋아요.' : '코디의 색과 부드럽게 이어져요.' }));
        return picks.length ? { text: `이 코디에는 「${nameOf(picks[0].id)}」${josa(nameOf(picks[0].id), '을/를')} 권해 드려요.`, items: picks.map(p => p.id), sections: [], offer: { picks, slot } }
          : { text: `옷장에 어울리는 ${slot}${josa(slot, '이/가')} 아직 없어요.`, sections: [] };
      }
      return {
        text: '코디 잘 봤어요. 전체적으로 색이 차분하게 이어져서 균형이 좋아요.', items: ids.slice(0, 4),
        sections: [['잘된 점', [`${nameGwa(a)} ${name(b)}의 색이 부드럽게 이어져 단정해 보여요.`]], ['개선할 점', ['신발을 한 톤 밝은 색으로 바꾸면 아래쪽이 덜 무거워 보여요.']], ['그 외', ['출근이나 가벼운 저녁 약속에 입기 좋은 코디예요.']]],
      };
    }
    if (asked?.text === CHECKUP_SAID) {
      const top = pick(['top', 'outer']), bottom = pick(['bottom', 'dress']), idle = pick(['top', 'outer', 'dress', 'bottom'], [top?.id ?? 0, bottom?.id ?? 0]), shoe = pick(['heels', 'casual']);
      const want = '베이지 미디 플리츠스커트';
      // 옷장 기록 숫자도 예시로 만든다: 앞의 옷 몇 벌이 룩에 쓰인 것으로 치고 실제와 같은 계산을 거친다
      const used = owned.slice(0, Math.ceil(owned.length * .6)).map(it => it.id), pair = [top, bottom].flatMap(it => it ? [it.id] : []);
      const looks = [pair, pair, pair, ...Array.from({ length: Math.ceil(used.length / 4) }, (_, k) => used.slice(k * 4, k * 4 + 4))].map(ids => ids.filter(id => id !== idle?.id));
      const stat = computeInsights(owned, looks), summary = checkupSummary(stat, season ?? '');
      const countOf = (it?: Item) => looks.filter(ids => it && ids.includes(it.id)).length;
      return {
        text: `${season ? `${season} 옷장을` : focus === 'all' ? '옷장 전체를' : focus ? `${target}에 입을 옷을` : '이번 계절 옷장을'} 돌아봤어요. 아직 룩북에 쓰지 않으신 옷이 ${stat.unused.length}벌이에요.`,
        items: [top, bottom, idle].filter((x): x is Item => !!x).map(it => it.id),
        checkup: {
          worn: [{ id: top?.id, note: '어느 하의와도 잘 맞는 색이에요.', count: countOf(top) }, { id: bottom?.id, note: '출근 코디의 기본이 되어 줘요.', count: countOf(bottom) }],
          idle: [{ id: idle?.id, note: '주말에 가볍게 입기 좋아요.', withIds: shoe ? [shoe.id] : [] }],
          gaps: [{ want, why: `${season ? `출근 × ${season}` : target}에 맞출 하의가 모자라요.` }], summary,
        },
        wants: [want],
      };
    }
    const any = pick(['top', 'outer', 'dress', 'bottom']);
    // 무엇을 살지 물으면 새 옷 제안 카드를 함께 보인다 (이슈 #293)
    if (asked && /뭘 사|무엇을 사|살까|사면 좋|구매|새 옷|없는 옷/.test(asked.text)) return {
      text: '가지신 옷을 보면 겨울 하의가 조금 모자라요. 아래 두 가지를 권해 드려요.', items: any ? [any.id] : [],
      suggest: [
        { slot: '하의', name: '차콜 울 미디 스커트', why: `${nameGwa(any)} 맞추면 출근에도 주말에도 입기 좋아요.` },
        { slot: '하의', name: '크림 코듀로이 와이드 팬츠', why: '밝은 하의가 적어 겨울 코디가 무거워 보이지 않게 해 줘요.' },
      ],
    };
    return { text: `말씀하신 내용 잘 들었어요. 가지신 옷 가운데 ${name(any)}${josa(name(any), '을/를')} 중심으로 맞춰 보면 좋겠어요. 원하시면 코디 추천으로 바로 맡겨 드릴게요.`, items: any ? [any.id] : [] };
  };

  const fakeResult = (dept: Dept, m: Extract<Msg, { by: 'dept' }>, d?: Draft): Result => {
    const base = d ? baseIds(d) : [];
    if (d?.flow === 'versus') return {
      type: 'shots', title: '착용컷 비교', pick: 0, comment: `(리허설) 「${d.shots?.[0]?.label ?? '첫 착용컷'}」${josa(d.shots?.[0]?.label ?? '첫 착용컷', '을/를')} 권해 드려요. 실제로는 사진과 옷을 함께 보고 고른 이유를 말씀드려요.`,
      shots: (d.shots ?? []).map(s => ({ src: s.src ?? anyPic(), title: s.label, note: '(리허설) 이 착용컷의 좋은 점과 아쉬운 점이 여기에 와요.', job: s.job, look: s.look })),
    };
    if (dept === 'atelier') {
      // 매장 안내: 고른 옷이 든 예시 룩이 있으면 그 코디를 권한다
      const ready = base.length ? tour?.find(l => base.every(id => l.item_ids.includes(id))) : undefined;
      if (ready) return { type: 'look', looks: [{ title: ready.title, ids: ready.item_ids, reason: ready.reason }] };
      const fill = d?.fill ?? (d ? defaultFill(d) : 'wardrobe');
      const extra = fill === 'example' || fill === 'mixed';
      const look = (title: string, k: number) => {
        const ids = [...base];
        for (const segs of [['top', 'dress'], ['bottom'], ['heels', 'casual'], ['bigbag']]) {
          if (fill === 'example' && !ids.length) break;
          const id = wardrobe.filter(w => segs.includes(w.seg) && !ids.includes(w.id) && !isCandidate(w) && items[w.id]?.img)[k]?.id;
          if (id && !ids.some(x => segs.includes(wardrobe.find(w => w.id === x)?.seg ?? ''))) ids.push(id);
        }
        return { title, ids, reason: '(리허설 코디) 실제로는 아틀리에가 입을 자리 · 날씨 · 옷장을 보고 고른 이유를 적어 드려요.', ...(extra ? { extras: [{ slot: '아우터', name: '크림 울 숏 재킷' }] } : {}) };
      };
      return { type: 'look', looks: [look('리허설 코디 하나', 0), look('리허설 코디 둘', 1)] };
    }
    if (dept === 'studio') {
      // 매장 안내의 예시 룩이면 그 사진과 입은 옷을 그대로 쓴다
      const shown = tour?.find(l => l.id === d?.fixShot?.look || (d?.pick.look?.ids?.length && l.item_ids.join() === d.pick.look.ids.join()));
      const ids = d?.pick.look?.ids ?? shown?.item_ids ?? [];
      const worn = tourShot(shown?.id, d?.shotOpt?.background);
      return { type: 'photo', title: d?.fixShot ? d.fixShot.label : `${d?.pick.look?.label ?? '코디'} 착용컷`, src: d?.fixShot?.src ?? worn ?? shown?.src ?? anyPic(ids[0]), comment: worn ? isTourShot(d?.shotOpt) ? '(리허설 착용컷) 고르신 조건대로 미리 찍어 둔 예시 룩 사진이에요.' : '(리허설 착용컷) 미리 찍어 둔 예시 룩 사진이라 고르신 조건과 달라요. 실제로는 고르신 조건대로 찍어 보내 드려요.' : '(리허설 착용컷) 실제로는 모델이 입은 사진이 와요. 지금은 옷 사진으로 대신 보여 드려요.', ids, opt: d?.shotOpt ?? DEFAULT_SHOT.opt, ...(d?.fillNote?.trim() ? { memo: d.fillNote.trim() } : {}) };
    }
    if (dept === 'private') {
      const cands = d?.cands ?? [];
      // 찜한 옷처럼 종류를 알면 같은 종류에서 고른다 (가방 상담에 상의가 나오지 않게)
      const kind = wardrobe.find(w => w.id === cands[0]?.id)?.seg;
      const dup = kind ? pickSeg([kind], [cands[0].id!]) : pickSeg(['outer', 'top']);
      // 후보마다 옷장(찜한 옷 · 샘플 옷)에서 종류를 찾는다. 올린 사진처럼 모르는 옷은 재킷을 예로 든다
      const infoOf = (c?: Attach): InfoSeed => {
        const w = c && [...(fresh ? [fresh] : []), ...wardrobe].find(x => x.id === c.id || x.name === c.label);
        return w ? { seg: w.seg, subtype: String(w.attrs?.subtype ?? ''), option: w.option ?? '', attrs: Object.fromEntries(Object.entries(w.attrs ?? {}).map(([k, v]) => [k, String(v ?? '')])) }
          : { seg: 'outer', subtype: '재킷', option: '아이보리', attrs: { color: '아이보리', material: '울', pattern: '무지', season: '가을·겨울', mood: '캐주얼' } };
      };
      // 확인할 것은 권하는 후보(첫 옷)에 대해 묻는다
      const seg = infoOf(cands[0]).seg;
      const sizeAsk = `(리허설) ${isBagSeg(seg) ? '가방의 가로와 세로 길이는 각각 몇 cm인가요?' : seg === 'heels' || seg === 'casual' ? '발볼과 굽 높이는 각각 몇 cm인가요?'
        : seg === 'bottom' ? '허리 단면과 총장은 각각 몇 cm인가요?' : ['outer', 'top', 'dress'].includes(seg) ? '어깨 가장 높은 점부터 밑단까지 총장이 몇 cm인가요?' : '실제 크기는 몇 cm인가요?'}`;
      if (cands.length > 1) return {
        type: 'compare', headline: '(리허설) 후보 1이 나아요', reason: '실제로는 상담실이 옷장과 견줘 한 벌을 골라 드려요.', pick: 0,
        options: cands.map((c, k) => ({ name: c.label, src: c.src ?? anyPic(c.id), verdict: k === 0 ? 'buy' as const : 'think' as const, why: '(리허설) 이 후보를 고른 이유가 여기에 와요.', dups: k === 0 || !dup ? [] : [dup], info: infoOf(c) })),
        checks: [sizeAsk],
      };
      const c = cands[0];
      return { type: 'verdict', name: c?.label ?? '상담할 옷', src: c?.src ?? anyPic(c?.id), verdict: 'think', headline: '(리허설) 한 번 더 생각해요', reason: '실제로는 상담실이 겹치는 옷과 같이 입을 옷 수로 판단해요.',
        dups: dup ? [{ id: dup, why: '(리허설) 다른 점이 먼저 와요. 이어서 같은 점과 겹치는 쓰임을 적어 드려요.' }] : [], url: c?.url, checks: [sizeAsk, '(리허설) 자연광에서 가까이 찍은 사진을 받을 수 있을까요?'],
        info: infoOf(c) };
    }
    // 프레싱 룸: 새 옷 맡기기는 확인 대기 상품컷, 수선은 지금 상품컷과 나란히
    const repair = m.repair || d?.flow === 'repair';
    const src = repair ? d?.pick.mine?.src ?? anyPic(d?.pick.mine?.id) : d?.cands[0]?.src ?? anyPic();
    // 옷 정보 서식: 수선은 그 옷의 지금 정보, 새 옷은 적은 정보, 적지 않았으면 예시 값(분류만 AI가 채운 것으로)
    const isNew = !repair && !!fresh && d?.cands[0]?.label === fresh.name;
    const mine = repair ? wardrobe.find(w => w.id === d?.pick.mine?.id) : isNew ? fresh : undefined, io = d?.infoOpt;
    const form: ProductForm = mine
      ? { name: mine.name, seg: mine.seg, subtype: String(mine.attrs?.subtype ?? ''), option: mine.option ?? '', attrs: Object.fromEntries(Object.entries(mine.attrs ?? {}).map(([k, v]) => [k, String(v ?? '')])), ai: [] }
      : io?.seg ? { name: io.name || '새 옷', seg: io.seg, subtype: io.subtype, option: io.option, attrs: io.attrs, ai: [] }
      : { name: d?.cands[0]?.label || '새 옷', seg: 'outer', subtype: '재킷', option: '', attrs: { subtype: '재킷', material: '울' }, ai: ['category'] };
    const kind = { seg: form.seg as Seg, attrs: { subtype: form.subtype } }, at = cat(form.seg)?.[2];
    const floor = `${at}F ${ITEM_FLOORS.find(([f]) => f === at)?.[1] ?? ''}`;
    return { type: 'product', title: repair ? `${d?.pick.mine?.label ?? '옷'} 수선` : d?.infoOpt?.name || d?.cands[0]?.label || '새 옷', src, ...(repair ? { before: src, repair: true } : {}),
      shelf: floor, applied: false, attrs: [['대분류', floor, 'ai'], ['중분류', itemGroup(kind).label, 'ai'], ['소분류', subtypeLabel(kind) || '미분류', 'ai'], ...(form.attrs.material ? [['소재', form.attrs.material, isNew ? 'ai' : 'me'] as [string, string, 'ai' | 'me']] : [])], form,
      ...(repair ? { notes: [['고친 점', d?.note || '(리허설) 규칙에 맞게 고쳐 주세요']] } : d?.fillNote ? { notes: [['요청 사항', d.fillNote]] } : {}) };
  };

  // ── 보관 · 그룹 (이슈 #155): 보관한 상담은 목록 맨 아래 「보관함」에, 그룹에 넣은 상담은 그 그룹에 둔다.
  // 결과는 따로 보관하지 않고 상담째 보관한다. 실패하면 바꾸기 전 표시로 되돌린다
  const liveShelf = live?.shelf;
  const [shelf, setShelf] = useState<ConsultShelf>(liveShelf ?? { archived: [], groups: [] });
  const [serverShelf, setServerShelf] = useState(liveShelf);
  if (liveShelf !== serverShelf) { setServerShelf(liveShelf); if (liveShelf) setShelf(liveShelf); }
  /** 접어 둔 칸 (그룹 번호 · archive). 그룹은 펼친 채, 보관함은 접은 채 시작한다 */
  const [folded, setFolded] = useState<Record<string, boolean>>({ archive: true });
  /** 그룹 이름을 적는 중: 이름 바꾸기(group) 또는 새 그룹(into: 넣을 상담) */
  const [naming, setNaming] = useState<{ group?: string; into?: number } | null>(null);
  /** 표시를 서버에 저장한다. 서버가 넘긴 표시가 없으면(예시 화면) 화면에서만 바꾼다 */
  const shelfCall = (save: () => Promise<Res>, done: string) => {
    const before = shelf;
    if (liveShelf) void call(save(), done).then(r => { if (!r.ok) setShelf(before); });
  };
  const toggleArchive = (id: number) => {
    const on = !shelf.archived.includes(id);
    setShelf(x => ({ ...x, archived: on ? [id, ...x.archived] : x.archived.filter(k => k !== id) }));
    shelfCall(() => archiveConsultAction(id, on), on ? '상담을 보관함에 옮겨 두었어요.' : '상담을 목록으로 되돌렸어요.');
    // 보고 있던 상담을 보관하면 빈 새 상담을 연다
    if (on && id === openId) open(HOME);
  };
  const removeTalk = async (t: Talk) => {
    if (!(await askConfirm({ title: `「${t.title}」 상담을 지울까요?`, body: '대화와 이 상담에서 맡긴 의뢰 기록이 지워지고 되돌릴 수 없어요. 진열한 옷, 갤러리에 실은 착용컷, 찜한 옷은 그대로예요.', confirm: '상담 지우기' }))) return;
    // 보고 있던 상담을 지우면 빈 새 상담을 연다
    const leave = () => { if (t.id === openId) open(HOME); };
    if (!live) { setDemoTalks(ts => ts.filter(x => x.id !== t.id)); return leave(); }
    if (t.id < 0) { setOverlay(o => { const { [t.id]: _gone, ...rest } = o; void _gone; return rest; }); return leave(); }
    const r = await call(deleteConsultAction(t.id), '상담을 지웠어요.');
    if (r.ok) { setShelf(x => ({ archived: x.archived.filter(k => k !== t.id), groups: x.groups.map(g => ({ ...g, ids: g.ids.filter(k => k !== t.id) })) })); leave(); }
  };
  const groupOf = (id: number) => shelf.groups.find(g => g.ids.includes(id));
  /** 상담을 그룹에 넣거나(group) 그룹에서 뺀다(null) */
  const moveTalk = (id: number, group: string | null) => {
    setShelf(x => ({ ...x, groups: x.groups.map(g => ({ ...g, ids: g.id === group ? [id, ...g.ids.filter(k => k !== id)] : g.ids.filter(k => k !== id) })) }));
    if (group) setFolded(f => ({ ...f, [group]: false }));
    shelfCall(() => moveToGroupAction(id, group), group ? '그룹에 옮겨 두었어요.' : '그룹에서 뺐어요.');
  };
  /** 이름 칸을 마친다: 새 그룹을 만들거나(넣을 상담이 있으면 바로 넣는다) 그룹 이름을 바꾼다 */
  const finishName = (raw: string | null) => {
    const n = naming;
    setNaming(null);
    const name = raw?.replace(/\s+/g, ' ').trim().slice(0, GROUP_NAME_MAX);
    if (!n || !name) return;
    if (n.group) {
      const g = shelf.groups.find(x => x.id === n.group);
      if (!g || g.name === name) return;
      setShelf(x => ({ ...x, groups: x.groups.map(y => (y.id === n.group ? { ...y, name } : y)) }));
      return shelfCall(() => renameGroupAction(g.id, name), '그룹 이름을 바꿨어요.');
    }
    const id = `g${Date.now().toString(36)}`;
    setShelf(x => ({ ...x, groups: [...x.groups.map(g => ({ ...g, ids: g.ids.filter(k => k !== n.into) })), { id, name, ids: n.into ? [n.into] : [] }] }));
    shelfCall(() => createGroupAction(id, name, n.into), n.into ? `「${name}」 그룹을 만들어 옮겨 두었어요.` : `「${name}」 그룹을 만들었어요.`);
  };
  const removeGroup = async (g: ConsultGroup) => {
    const n = talks.filter(t => g.ids.includes(t.id)).length;
    if (!(await askConfirm({ title: `「${g.name}」 그룹을 지울까요?`, body: n ? `그룹만 지워지고, 안에 든 상담 ${n}개는 그룹 밖 목록으로 돌아가요. 상담은 지워지지 않아요.` : '빈 그룹이에요. 상담은 지워지지 않아요.', confirm: '그룹 지우기' }))) return;
    setShelf(x => ({ ...x, groups: x.groups.filter(y => y.id !== g.id) }));
    shelfCall(() => deleteGroupAction(g.id), '그룹을 지웠어요.');
  };
  /** 확인이 필요한 까닭 (없으면 null): 의뢰 확인 전표 · 검수 불통과(그만둔 것은 빼고) · 확인 대기 상품컷 · 결과 없는 실패 · 고객 카드 */
  const attnOf = (t: Talk): string | null => {
    const last = t.msgs.at(-1), lastDept = t.msgs.findLast(m => m.by === 'dept');
    // 맡긴 확인 전표(sentAt)는 답을 기다리지 않는다. 맡긴 뒤 의뢰를 취소하면 대화가 그 전표에서 끝난다
    if (last?.by === 'stylist' && last.step === 'confirm' && !last.sentAt) return '맡기실 내용을 확인해 주세요';
    if (lastDept?.by === 'dept') {
      if (lastDept.result?.type === 'review' && !ended(lastDept, t.msgs.lastIndexOf(lastDept), t)) return '검수 의견을 보고 정해 주세요';
      if (lastDept.result?.type === 'product' && lastDept.result.applied === false) return '상품컷을 확인하고 진열해 주세요';
      if (lastDept.failed && !ended(lastDept, t.msgs.lastIndexOf(lastDept), t)) return '다시 맡길지 정해 주세요';
    }
    if (t.msgs.some(m => m.by === 'card' && m.state === 'ask')) return '고객 카드에 적을지 정해 주세요';
    return null;
  };
  /** 상담 목록의 한 줄. ⋯ 메뉴에서 보관 · 그룹으로 옮기기 · 지우기를 고른다 */
  const listRow = (t: Talk) => {
    // 여러 일을 맡겼으면 지금 하고 있는 일을 먼저 적는다
    const jobs = t.msgs.filter(m => m.by === 'dept').filter(m => m.state !== 'done'), busy = jobs.find(m => m.state === 'working') ?? jobs[0];
    // 확인이 필요한 상담: 의뢰 확인 전표가 답을 기다리거나, 마지막 결과가 확인 필요일 때
    // 확인 대기 상품컷(진열 전)과 결과 없이 실패한 의뢰(다시 맡기기)도 확인할 것이다 (attnOf)
    const attn = !!attnOf(t);
    const kept = shelf.archived.includes(t.id), cur = groupOf(t.id)?.id;
    return (
      <li key={t.id} data-menu={rowMenu === t.id || undefined}>
        <button type="button" aria-current={t.id === openId || undefined} data-attn={attn || undefined} onClick={() => open(t.id)}>
          <span>{t.title}</span>
          <small suppressHydrationWarning>{attn ? '확인이 필요해요' : t.draft ? '답을 기다리고 있어요' : busy ? `${DEPTS[busy.dept].ko} · ${busy.state === 'working' ? '작업 중' : '대기 중'}` : t.updated}</small>
          {attn ? <i className="dot dot-attn" aria-label="확인 필요" /> : t.unread && <i className="dot" aria-label="새 답장" />}
          {busy && !t.unread && !attn && <i className="dot dot-busy" aria-hidden />}
        </button>
        {/* 상담 설정: 마우스를 올리면 ⋯이 보이고, 누르면 보관 · 그룹 · 지우기를 고른다 */}
        {!guest && (t.id > 0 || t.msgs.length > 0) && <div className="row-menu">
          <button type="button" className="row-more" aria-label={`「${t.title}」 설정`} aria-expanded={rowMenu === t.id} onClick={() => setRowMenu(m => m === t.id ? null : t.id)}>⋯</button>
          {rowMenu === t.id && <div className="row-pop" role="menu">
            {t.id > 0 && <button type="button" role="menuitem" onClick={() => { setRowMenu(null); toggleArchive(t.id); }}>{kept ? '보관 풀기' : '보관'}</button>}
            {t.id > 0 && !kept && <>
              <p className="row-pop-label">그룹으로 옮기기</p>
              {shelf.groups.map(g => <button key={g.id} type="button" role="menuitemradio" aria-checked={cur === g.id} disabled={cur === g.id} onClick={() => { setRowMenu(null); moveTalk(t.id, g.id); }}>{g.name}</button>)}
              <button type="button" role="menuitem" onClick={() => { setRowMenu(null); setNaming({ into: t.id }); }}>새 그룹…</button>
              {cur && <button type="button" role="menuitem" onClick={() => { setRowMenu(null); moveTalk(t.id, null); }}>그룹에서 빼기</button>}
            </>}
            {t.msgs.length > 0 && <button type="button" role="menuitem" className="danger" onClick={() => { setRowMenu(null); void removeTalk(t); }}>지우기</button>}
          </div>}
        </div>}
      </li>
    );
  };
  /** 접고 펼치는 칸: 그룹(group이 있으면 ⋯에서 이름 바꾸기 · 지우기)과 보관함 */
  const listFold = (key: string, name: string, list: Talk[], group?: ConsultGroup) => {
    const shut = !!folded[key];
    return (
      <section key={key} className="consult-fold" data-kind={group ? 'group' : 'archive'} aria-label={name}>
        {naming?.group === key
          ? <div className="group-head"><GroupName initial={name} onDone={finishName} /></div>
          : <div className="group-head" data-menu={rowMenu === key || undefined}>
            <button type="button" className="group-toggle" aria-expanded={!shut} onClick={() => setFolded(f => ({ ...f, [key]: !shut }))}>
              <svg viewBox="0 0 10 10" width="9" height="9" aria-hidden="true"><path d="M3 2l4 3-4 3" fill="none" stroke="currentColor" strokeWidth="1.2" /></svg>
              <span>{name}</span><small>{list.length}</small>
            </button>
            {group && !guest && <div className="row-menu">
              <button type="button" className="row-more" aria-label={`「${name}」 그룹 설정`} aria-expanded={rowMenu === key} onClick={() => setRowMenu(m => m === key ? null : key)}>⋯</button>
              {rowMenu === key && <div className="row-pop" role="menu">
                <button type="button" role="menuitem" onClick={() => { setRowMenu(null); setNaming({ group: key }); }}>이름 바꾸기</button>
                <button type="button" role="menuitem" className="danger" onClick={() => { setRowMenu(null); void removeGroup(group); }}>그룹 지우기</button>
              </div>}
            </div>}
          </div>}
        {!shut && (list.length ? <ul>{list.map(listRow)}</ul> : <p className="group-empty">상담 옆의 ⋯을 누르고 이 그룹의 이름을 고르시면 여기에 담겨요.</p>)}
      </section>
    );
  };
  // 따로 된 첫 화면은 두지 않는다: 열린 상담이 없으면(처음 들어올 때 · 보던 상담을 지우거나 보관했을 때) 빈 새 상담을 연다
  // eslint-disable-next-line react-hooks/exhaustive-deps -- 열린 상담이 바뀔 때만 본다 (newTalk는 그때의 목록을 쓴다)
  useEffect(() => { if (openId === HOME) newTalk(); else madeBlank.current = null; }, [openId]);
  // 갤러리 달력의 「이날 코디 부탁하기」 · 「옷 바꾸기」로 왔으면 빈 새 상담을 열고 그 날짜로 코디 추천을 시작한다
  const [dayAsk, setDayAsk] = useState<DayAsk | null>(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- 화면에 들어올 때마다 맡겨 둔 날짜가 있는지 한 번 본다
  useEffect(() => { const a = takeDayAsk(); if (a) { setDayAsk(a); newTalk(); } }, []);
  useEffect(() => {
    if (!dayAsk || openId === HOME || talk.msgs.length || talk.draft) return;
    setDayAsk(null);
    const { date, plan, look, why } = dayAsk;
    begin('atelier', look ? `${dayLabel(date)}에 입을 「${look.title}」의 옷을 바꿔 주세요.` : `${dayLabel(date)}에 입을 코디를 추천해 주세요.`, [],
      { purpose: 'real', scene: [], askDay: date, askPlan: plan, askMemo: why, date: undefined, ...(look ? { pick: { base: lookBase(look) }, extras: look.extras ?? [] } : {}) });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 날짜를 받았거나 열린 상담이 바뀔 때만 본다
  }, [dayAsk, openId]);
  // 옷장(Styling room · 옷 상세 · 옷 추가) · 갤러리의 요청 버튼으로 왔으면 빈 새 상담을 열고 그 흐름을 고른 옷과 함께 시작한다
  const [wardAsk, setWardAsk] = useState<ConciergeAsk | null>(null);
  useEffect(() => {
    const a = takeConciergeAsk();
    if (a) { setWardAsk(a); newTalk(); }
    // 매장 안내의 건너뛰기는 이 화면에 있는 채로 다음 일을 맡긴다. 다른 화면에서 온 요청은 들어올 때 본다
    if (!tour) return;
    const take = () => { const x = takeConciergeAsk(); if (x) { setWardAsk(x); setOpenId(HOME); } };
    window.addEventListener(ASKED, take);
    return () => window.removeEventListener(ASKED, take);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 화면에 들어올 때마다 맡겨 둔 요청이 있는지 한 번 본다
  }, []);
  useEffect(() => {
    if (!wardAsk || openId === HOME || talk.msgs.length || talk.draft) return;
    setWardAsk(null);
    const a = wardAsk;
    if (a.flow === 'repair') {
      const mine: Attach = { kind: 'item', id: a.id, ids: [a.id], label: nm(a.id), src: items[a.id]?.img };
      begin('repair', `「${mine.label}」 상품컷을 손봐 주세요.`, [], { pick: { mine } });
    } else if (a.flow === 'pressing') {
      begin('pressing', a.sample ? '샘플 옷을 옷장에 걸고 싶어요.' : '새로 산 옷을 옷장에 넣어 주세요.', []);
      if (a.sample) { setSampleFloor(a.sample); setPicker('sample'); }
      const c = a.clip;
      if (c) { const choices = c.images.map(x => x.src); setAttach([{ kind: 'link', label: c.title || hostOf(c.url), url: c.url, site: c.shop || hostOf(c.url), src: choices[0], choices }]); setChatOpen(true); }
    } else {
      const label = a.title ?? (a.ids.map(nm).filter(Boolean).slice(0, 3).join(' · ') || '고른 옷');
      const look: Attach = { kind: 'look', label, ids: a.ids, extras: a.extras };
      if (a.flow === 'atelier') begin('atelier', `「${label}」${josa(label, '으로/로')} 코디 추천해 주세요.`, [], { pick: { base: { ...lookBase({ title: label, ids: a.ids }), label } }, ...(a.extras?.length ? { extras: a.extras } : {}) });
      else if (a.flow === 'studio') begin('studio', `「${label}」 입은 모습이 보고 싶어요.`, [], { pick: { look } });
      else begin('critique', `「${label}」${josa(label, '을/를')} 봐 주세요.`, [], { pick: { look } });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 요청을 받았거나 열린 상담이 바뀔 때만 본다
  }, [wardAsk, openId]);

  /** 착용컷을 옷 바꿔 다시 찍기: 지난 촬영 조건 그대로, 입힐 코디를 보드에서 고친다 */
  /** 옷 바꿔 다시 찍기. sceneJob은 배경 · 장소를 이어 쓸 지난 착용컷 의뢰 (배경 조건이 같을 때만 서버가 쓴다) */
  /** 그 착용컷의 촬영 조건을 「지난 조건」으로 둔다 (새로 고친 뒤에도 처음 조건으로 돌아가지 않게). 바꾼 조건을 돌려준다 */
  const keepShot = (opt?: ShotOpt) => {
    const o = opt ? { sum: shotSum(opt), opt } : lastShot;
    if (opt) setLastShot(o);
    return o;
  };
  const reshootWith = (ids: number[], extras?: Extra[], sceneJob?: number, opt?: ShotOpt) => { const o = keepShot(opt); begin('studio', '옷을 바꿔서 다시 찍어 주세요.', [], {
    ...(sceneJob ? { sceneJob } : {}), pick: { look: { kind: 'look', label: ids.map(nm).filter(Boolean).slice(0, 3).join(' · ') || '고른 코디', ids, extras } }, shot: o.sum, shotOpt: o.opt, asking: 'look',
  }); };
  /** 물음 아래 바로 답하기 버튼 (카카오톡 채널의 바로연결 버튼을 참고) */
  const quick = () => {
    if (!step || !talk.draft) return null;
    const d = talk.draft;
    const skip = FLOWS[d.flow].opt.includes(step as StepKind) && <button type="button" onClick={() => answer('괜찮아요.', x => x)}>건너뛰기</button>;
    const nextSource = SOURCES[d.cands.length % SOURCES.length];
    switch (step) {
      // 확인 전표: 맡기기 · 변경. 전할 말은 앞의 「요청 사항」에서 받으므로 다른 요청은 두지 않는다.
      // 더할 것(사진 더 붙이기 등)은 「변경」 안에서 고르고(2026-12-18 주인), 구매 상담의 후보만 바로 더한다 (2026-12-25 주인)
      case 'confirm': return <>
        <button type="button" className="slip-primary" disabled={sending} onClick={() => void submit()}>{sending ? '맡기는 중…' : '맡기기'}</button>
        {d.flow === 'private' && <button type="button" onClick={() => answer(d.cands.length < CAND_MAX ? '다른 후보도 있어요.' : '후보를 바꿀게요.', x => ({ ...x, asking: 'cand' }))}>{d.cands.length < CAND_MAX ? '후보 추가' : '후보 변경'}</button>}
        <button type="button" onClick={() => answer('변경할게요.', x => ({ ...x, asking: 'change' }))}>변경</button>
      </>;
      case 'combo': return <>
        {(['base', 'fill'] as StepKind[]).map(k => <button key={k} type="button" onClick={() => answer(`${EDIT_LABEL[k]}${josa(EDIT_LABEL[k]!, '을/를')} 바꿀게요.`, x => ({ ...clearStep(x, k), asking: k }))}>{EDIT_LABEL[k]}</button>)}
        <button type="button" onClick={() => answer('변경 없어요.', x => x)}>변경 없음</button>
      </>;
      // 무엇을 바꾸거나 더할지. 「변경 없음」으로 확인 전표에 돌아간다 (add는 예전 「추가」 물음이 남은 초안)
      case 'add': case 'change': {
        const needs = FLOWS[d.flow].need.filter(k => EDIT_LABEL[k] && !(k === 'scene' && d.purpose === 'sample') && !(d.flow === 'atelier' && COMBO.has(k)));
        const label = (k: StepKind) => (k === 'source' && d.flow === 'private' ? '상담할 옷' : k === 'etc' && d.flow === 'critique' ? '궁금한 점' : k === 'look' && d.flow === 'critique' ? '평가할 코디' : EDIT_LABEL[k]!);
        // 옷 구성은 물어본 순서대로 색 조합 앞에 둔다. 고른 옷만으로 코디하면 색 조합은 바꿀 것이 없다
        const combo = d.flow === 'atelier' && <button key="combo" type="button" onClick={() => answer('옷 구성을 바꿀게요.', x => ({ ...x, asking: 'combo' }))}>옷 구성</button>;
        const opts = FLOWS[d.flow].opt.filter(k => OPT_CHANGE.has(k) && filled(d, k));
        return <>
          {/* 바꿀 칸은 처음 물었을 때와 같은 물음 · 답 버튼으로 다시 묻는다. 옷 추가의 사진은 「옷 사진」에서 다시 붙인다(여러 장을 한 번에 붙일 수 있다), 사진 더 붙이기를 따로 두지 않는다 (2026-12-18 주인) */}
          {needs.map(k => [k === 'tint' && combo, !(k === 'tint' && d.fill === 'none') && <button key={k} type="button" onClick={() => answer(`${label(k)}${josa(label(k), '을/를')} 바꿀게요.`, x => (k === 'source' && d.flow === 'private' ? { ...x, asking: 'cand' } : { ...clearStep(x, k), asking: k }))}>{label(k)}</button>])}
          {opts.map(k => <button key={k} type="button" onClick={() => answer(`${OPT_LABEL[k]}${josa(OPT_LABEL[k]!, '을/를')} 바꿀게요.`, x => ({ ...x, asking: k }))}>{OPT_LABEL[k]}</button>)}
          {addable(d).filter(k => k !== 'more').map(k => <button key={k} type="button" onClick={() => answer(OPT_SAY[k]!, x => ({ ...x, asking: k }))}>{ADD_LABEL[k] ?? OPT_LABEL[k]}</button>)}
          <button type="button" onClick={() => answer('변경 없어요.', x => x)}>변경 없음</button>
        </>;
      }
      case 'scene': return <SceneForm day={d.askDay} plan={d.askPlan} memo={d.askMemo} onDone={s => {
        // 일정 이름은 대화 글에 적지 않고 수만 적는다. 이름은 확인 전표의 「일정」 칸에만 두어, 상담을 시연용에 공개해도 나가지 않게 한다 (src/lib/demo.ts)
        const said = [s.date && dayLabel(s.date), s.plans.length ? `달력 일정 ${s.plans.length}개` : '', s.events.join(' · '), s.place.trim(), s.memo.trim()].filter(Boolean).join(' · ');
        const next = { date: s.date || undefined, plans: s.plans.length ? s.plans : undefined, place: s.place.trim() || undefined, sceneMemo: s.memo.trim() || undefined };
        answer(said, x => ({ ...x, scene: s.events, ...next }));
        weatherFor({ ...d, ...next });
      }} />;
      // 입힐 코디(착용컷): 코디 보드에 모은 옷 · 없는 옷으로 찍는다
      // 입힐 코디: 착용컷은 코디를 만드는 곳이 아니라 정해 둔 코디를 가져온다. 직접 맞추기만 곁칸의 Styling room을 쓴다
      case 'look': {
        const look = d.pick.look;
        const lids = look?.ids ?? [], lextras = look?.extras ?? [];
        const verb = d.flow === 'critique' ? '봐 주세요' : '찍어 주세요';
        const use = (a: Attach, said: string) => answer(said, x => ({ ...x, lookVia: undefined, pick: { ...x.pick, look: a } }), [a]);
        const back = <button type="button" onClick={() => answer('다른 방법으로 할게요.', x => ({ ...x, lookVia: undefined }))}>다른 방법으로</button>;
        if (d.lookVia === 'own') return <div className="base-form">
          <span className="base-dock"><button type="button" onClick={goWardrobe}>옷장에서 고르기</button>{!dockOpen && <button type="button" onClick={() => setDockOpen(true)}>Styling room 열기</button>}</span>
          <span className="base-done"><button type="button" className="strong" disabled={!lids.length && !lextras.length}
            onClick={() => answer(`코디: ${[...lids.map(nm).filter(Boolean), ...lextras.map(e => `${e.name}(없는 옷)`)].join(' · ')}`, x => ({ ...x, lookVia: undefined }))}>{d.flow === 'critique' ? '이 코디로 봐 주세요' : '이 코디로 찍을게요'}</button>
            {back}</span>
        </div>;
        if (d.lookVia === 'make') return <>
          <button type="button" onClick={() => { setDockOpen(!phone); answer('직접 만들게요.', x => ({ ...x, lookVia: 'own' })); }}>직접 만들기</button>
          <button type="button" onClick={() => begin('atelier', '코디를 먼저 추천해 주세요.', [])}>코디 추천받기</button>
          {back}
        </>;
        if (d.lookVia === 'book') return <div className="base-form">
          {savedLooks === undefined ? <small className="muted">갤러리를 불러오는 중이에요…</small>
            : !savedLooks?.length ? <small className="muted">갤러리에 저장한 코디가 없어요.</small>
            : <div className="book-pick">{savedLooks.slice(0, 24).map(l => (
              <button key={l.id} type="button" title={l.title} onClick={() => use({ kind: 'look', label: l.title, ids: l.item_ids, extras: l.extras ?? undefined }, `갤러리의 「${l.title}」${josa(l.title, '으로/로')} ${verb}.`)}>
                {(l.src || items[l.item_ids[0]]?.img) ? <img src={l.src || items[l.item_ids[0]]?.img} alt="" /> : <span />}<small>{l.title}</small>
              </button>
            ))}</div>}
          <span className="base-done">{back}</span>
        </div>;
        return <>
          {lastLook && <button type="button" onClick={() => use({ kind: 'look', label: lastLook.look.title, ids: lastLook.look.ids, extras: lastLook.look.extras }, `받은 코디 「${lastLook.look.title}」${josa(lastLook.look.title, '으로/로')} ${verb}.`)}>받은 코디</button>}
          <button type="button" onClick={() => { answer('갤러리에서 고를게요.', x => ({ ...x, lookVia: 'book' })); if (savedLooks === undefined || savedLooks === null) void listLooks().then(ls => setSavedLooks(ls ?? [])).catch(() => setSavedLooks([])); }}>갤러리에서 고르기</button>
          {roomLook && <button type="button" onClick={() => use(roomLook, `Styling room에 담아 둔 옷으로 ${verb}.`)}>Styling room에서 가져오기</button>}
          {/* 코디 만들기: 착용컷은 다음 말풍선에서 직접 만들기 · 코디 추천받기, 평가는 바로 직접 만들기 */}
          <button type="button" onClick={() => { if (d.flow === 'studio') return answer('코디를 만들게요.', x => ({ ...x, lookVia: 'make' })); setDockOpen(!phone); answer('코디를 직접 만들게요.', x => ({ ...x, lookVia: 'own' })); }}>코디 만들기</button>
        </>;
      }
      case 'purpose': return <>
        <button type="button" onClick={() => answer('그냥 구경할게요.', x => ({ ...clearStep(x, 'scene'), purpose: 'sample' }))}>그냥 구경</button>
        <button type="button" onClick={() => answer('입을 날이 있어요.', x => ({ ...x, purpose: 'real' }))}>입을 날이 있어요</button>
      </>;
      // 구매 상담의 목적 · 고민: 목록에서 고르지 않는다 (2026-12-25 주인)
      case 'buy': return <>
        <button type="button" onClick={() => answer('따로 없어요.', x => ({ ...x, buy: { said: '' } }))}>따로 없어요</button>
        <button type="button" onClick={openChat}>직접 적을게요</button>
      </>;
      case 'more': return <>
        <button type="button" onClick={() => pickPhoto(true)}>사진</button>
        {skip}
      </>;
      case 'source': case 'cand': {
        const sampleButton = d.flow === 'pressing' && <button type="button" onClick={() => { setSampleFloor(undefined); setPicker('sample'); }}>샘플 옷에서 고르기</button>;
        // 후보 더하기: 지금 후보를 늘어놓고 ×로 뺀다. 더해도 이 물음에 머물러 여러 벌을 이어서 더한다 (2026-12-25 주인)
        const candNow = step === 'cand' && <span className="cand-now">{d.cands.map((c, k) => <span key={k} className="cand-one">
          {c.src ? <img src={c.src} alt="" /> : <i>링크</i>}<small title={candName(c)}>{short(c.label)}</small>{c.url && c.label === hostOf(c.url) && <small title={c.url}>{linkTail(c.url)}</small>}
          {candPicsRoom(d, k) > 0 && (live || rehearsal) && <button type="button" className="cand-more" aria-label={`「${c.label}」 사진 더하기`} onClick={() => pickPhoto(k)}>{c.pics?.length ? `사진 +${c.pics.length}` : '사진 더하기'}</button>}
          {d.cands.length > 1 && <button type="button" aria-label={`후보 「${c.label}」 빼기`} onClick={() => patchDraft(x => ({ ...x, cands: x.cands.filter((_, j) => j !== k) }))}>×</button>}
        </span>)}</span>;
        const candDone = step === 'cand' && <button type="button" className="strong" onClick={() => answer(d.cands.length > 1 ? `${d.cands.length}벌을 비교해 주세요.` : '이 옷만 봐 주세요.', x => x)}>{d.cands.length > 1 ? `${d.cands.length}벌 비교하기` : '이 옷만 상담하기'}</button>;
        return live || rehearsal ? <>
        {/* 사진 · 링크는 쓰는 중인 내 말풍선에 붙여 보낸다. 찜한 옷에서 고르기는 다음 말풍선에서 고른다 */}
        {d.heldPick ? (() => {
          // 여러 벌을 한 번에 고른다 (2026-12-25 주인). 두 벌부터는 후보 비교가 된다
          const on = d.heldOn ?? [], left = CAND_MAX - d.cands.length;
          const picked = heldItems.filter(h => on.includes(h.id)).map((h): Attach => ({ kind: 'item', id: h.id, label: h.name, src: items[h.id]?.img ?? h.src }));
          return <div className="base-form">
            <div className="book-pick">{heldItems.filter(h => !d.cands.some(c => c.id === h.id)).map(h => { const src = items[h.id]?.img ?? h.src; return (
              <button key={h.id} type="button" title={h.name} aria-pressed={on.includes(h.id)} disabled={!on.includes(h.id) && on.length >= left}
                onClick={() => patchDraft(x => ({ ...x, heldOn: on.includes(h.id) ? on.filter(k => k !== h.id) : [...on, h.id] }))}>{src ? <img src={src} alt="" /> : <span />}<small>{h.name}</small></button>); })}</div>
            <span className="base-done"><button type="button" className="strong" disabled={!picked.length} onClick={() => answer(picked.length > 1 ? `찜한 옷 ${picked.length}벌이에요.` : `찜한 옷 「${short(picked[0].label)}」${josa(short(picked[0].label), '이에요/예요')}.`, x => addCands({ ...x, heldPick: false, heldOn: undefined }, picked, step), picked)}>{picked.length ? `${picked.length}벌 고르기` : '옷을 골라 주세요'}</button></span>
          </div>;
        })() : <>
          {/* 매장 안내: 올릴 사진이 없어도 새로 산 예시 옷으로 해 본다 */}
          {fresh && d.flow === 'pressing' && !d.cands.length && !wardrobe.some(w => w.id === fresh.id) && <button type="button" className="tour-sample" onClick={() => { const a: Attach = { kind: 'photo', label: fresh.name, src: fresh.src }; answer(`새로 산 ${fresh.name}예요.`, x => ({ ...x, cands: [a] }), [a]); }}>예시 · {fresh.name}</button>}
          {candNow}
          {d.cands.length < CAND_MAX && <>
            {/* 후보는 고른 사진을 바로 더한다 (보내기를 한 번 더 누르지 않게) */}
            <button type="button" onClick={() => pickPhoto(step === 'cand')}>{step === 'cand' ? '다른 옷 사진' : '사진'}</button>
            <button type="button" onClick={askLink}>{step === 'cand' ? '다른 옷 링크' : '링크'}</button>
          </>}
          {sampleButton}
          {/* 매장 안내: 올릴 사진이 없어도 상담을 받아 보게 샘플 옷으로 대신한다 */}
          {tour && d.flow === 'private' && TOUR_CANDS.map(k => [...(fresh ? [fresh] : []), ...wardrobe].find(w => w.src?.endsWith(`/${k}.webp`))).filter(w => !!w && !d.cands.some(c => c.label === w.name)).map(w => (
            <button key={w!.id} type="button" onClick={() => { const a: Attach = { kind: 'photo', label: w!.name, src: w!.src }; answer('예시 옷으로 해 볼게요.', x => addCands(x, [a], step), [a]); }}>예시 · {w!.name}</button>))}
          {/* 구매 상담은 찜해 둔 옷도 판정할 옷 · 후보로 넣는다 */}
          {d.flow === 'private' && d.cands.length < CAND_MAX && heldItems.some(h => !d.cands.some(c => c.id === h.id)) && <button type="button" onClick={() => answer('찜한 옷에서 고를게요.', x => ({ ...x, heldPick: true, ...(step === 'cand' ? { asking: 'cand' as StepKind } : {}) }))}>찜한 옷에서 고르기</button>}
          {step === 'cand' && mergeCount(d) > 0 && <button type="button" onClick={() => answer(mergeCount(d) < d.cands.length ? `방금 올린 사진 ${mergeCount(d)}장은 같은 옷이에요. 한 벌로 봐 주세요.` : '모두 같은 옷이에요. 한 벌로 봐 주세요.', x => ({ ...mergeCands(x), asking: 'cand' }))}>한 벌로 묶기</button>}
          {candDone}
        </>}
      </> : <>
        {candNow}
        <button type="button" onClick={() => answer('', x => addCands(x, [{ ...nextSource, kind: 'photo' }], step), [{ ...nextSource, kind: 'photo', site: undefined }])}>사진</button>
        <button type="button" onClick={() => answer('', x => addCands(x, [{ ...nextSource, kind: 'link', site: 'shop.example.com' }], step), [{ ...nextSource, kind: 'link', site: 'shop.example.com' }])}>링크</button>
        {sampleButton}
        {candDone}
      </>; }
      // 꼭 넣을 옷(여러 벌)과 나머지 자리를 한 번에 정한다. 고른 옷은 바로 아래에 쌓이고, 「이대로 정할게요」로 넘어간다
      case 'base': {
        const chosen = baseIds(d);
        const has = chosen.length || d.pick.base || d.extras?.length;
        // 답은 옷 이름을 늘어놓지 않고 Styling room 배치를 그대로 붙인다 (없는 옷은 배치 아래 딱지)
        const room = chosen.length ? [{ kind: 'look' as const, label: 'Styling room', ids: chosen, extras: d.extras }] : undefined;
        const done = () => answer(!has ? '넣을 옷은 없어요.' : room ? 'Styling room에 담은 옷을 넣어 주세요.' : `넣을 옷: ${(d.extras ?? []).map(e => `${e.name}(없는 옷)`).join(' · ') || d.pick.base?.label}`,
          x => ({ ...x, baseDone: true, baseSkip: !baseIds(x).length && !x.pick.base && !x.extras?.length }), room);
        return <div className="base-form">
          {/* 옷은 옷장에서 Styling room에 담는다. 말풍선에는 옷장에서 고르기와 곁칸 열기만 */}
          <span className="base-dock"><button type="button" onClick={goWardrobe}>옷장에서 고르기</button>{!dockOpen && <button type="button" onClick={() => setDockOpen(true)}>Styling room 열기</button>}</span>
          <span className="base-done"><button type="button" className="strong" onClick={done}>{has ? '이대로 정할게요' : '없이 넘어갈게요'}</button></span>
        </div>;
      }
      case 'pickshot': case 'shots': {
        // 이 상담의 착용컷과 갤러리의 착용컷(착용컷이 있는 코디만)을 한 줄로 보인다. 갤러리에 실은 착용컷은 한 번만
        const seen = new Set(talkShots.map(x => x.src));
        const shots: ShotPick[] = [...talkShots, ...(savedLooks ?? []).filter(l => l.src && !seen.has(l.src)).map(l => ({ look: l.id, label: l.title, src: l.src }))].slice(0, 24);
        // 리허설에는 찍어 둔 착용컷이 없을 수 있어 옷 사진으로 자리를 채운다 (저장하거나 맡기지 않는다)
        if (!live && shots.length < 3) shots.push(...Object.values(items).filter(it => it.img).slice(0, 3 - shots.length).map((it, k) => ({ label: `예시 착용컷 ${k + 1}`, src: it.img })));
        const many = step === 'shots', on = d.shots ?? [], same = (a: ShotPick, b: ShotPick) => a.job === b.job && a.look === b.look && a.src === b.src;
        const toggle = (x: ShotPick) => patchDraft(d => { const was = d.shots ?? []; return { ...d, shots: was.some(s => same(s, x)) ? was.filter(s => !same(s, x)) : [...was, x] }; });
        const fixOne = (x: ShotPick) => answer('이 착용컷을 고쳐 주세요.', d => ({ ...d, fixShot: x }), [{ kind: 'photo', label: x.label, src: x.src }]);
        return <div className="base-form">
          {savedLooks === undefined && !talkShots.length ? <small className="muted">착용컷을 불러오는 중이에요…</small>
            : shots.length < (many ? 2 : 1) ? <small className="muted">{many ? '비교하려면 착용컷이 두 장 이상 있어야 해요.' : '고칠 착용컷이 없어요.'} 먼저 착용컷을 맡겨 주세요.</small>
            : <div className="book-pick">{shots.map((x, k) => (picked => (
              <button key={k} type="button" title={x.label} {...(many ? { 'aria-pressed': picked, disabled: !picked && on.length >= VERSUS_MAX } : {})} onClick={() => (many ? toggle(x) : fixOne(x))}>
                {x.src ? <img src={x.src} alt="" /> : <span />}<small>{x.label}</small>
              </button>
            ))(on.some(s => same(s, x))))}</div>}
          {many && shots.length > 1 && <span className="base-done"><button type="button" className="strong" disabled={on.length < 2} onClick={() => answer(`착용컷 ${on.length}장을 비교해 주세요.`, x => ({ ...x, shotsDone: true }))}>{on.length < 2 ? '두 장 이상 골라 주세요' : `${on.length}장 비교하기`}</button></span>}
        </div>;
      }
      // 방금 이 상담에 나온 옷은 버튼으로 따로 두지 않는다: 결과 카드의 「수선 맡기기」 · 「정보 수정」에서 바로 온다 (2026-12-16 주인)
      case 'mine': return <>
        <button type="button" onClick={() => setPicker('mine')}>내 옷에서 고르기</button>
        {skip}
      </>;
      case 'ref': return <>
        <button type="button" onClick={live || rehearsal ? askLink : () => answer('', x => ({ ...x, refs: [...(x.refs ?? []), { kind: 'link', label: '같은 모델 판매 글', url: 'https://blog.example.com/post', site: 'blog.example.com' }] }), [{ kind: 'link', label: '같은 모델 판매 글', site: 'blog.example.com' }])}>링크</button>
        {skip}
      </>;
      // 후보가 여럿이면 후보마다 가격 · 특이사항을 따로 적는다
      case 'product': return d.cands.length > 1 ? <CandNotes cands={d.cands} onDone={notes => answer(
        notes.map((v, k) => v && `후보 ${k + 1}: ${v}`).filter(Boolean).join(' / ') || '추가 정보는 없어요.', x => ({ ...x, cands: x.cands.map((c, k) => ({ ...c, note: notes[k] || undefined })) }))} /> : (
        <div className="prod-quick">
          <label>가격<input value={memo.price} onChange={e => setMemo(m => ({ ...m, price: e.target.value }))} placeholder="32만 원" /></label>
          <label className="wide">예산 · 특이사항<input value={memo.note} onChange={e => setMemo(m => ({ ...m, note: e.target.value }))} placeholder="예산 5만 원 · 세일이 오늘까지예요" /></label>
          <button type="button" className="strong" disabled={!memo.price && !memo.note} onClick={() => { const v = [memo.price, memo.note].filter(Boolean).join(' · '); setMemo({ price: '', note: '' }); answer(v, x => ({ ...x, product: v })); }}>붙이기</button>
          {skip}
        </div>
      );
      // 색 조합: 먼저 원하는 색이 있는지만 묻고, 「예」면 다음 말풍선에 견본을 보인다. 없으면 스타일리스트가 알아서 고른다
      case 'tint': return d.tintMore
        ? <TintForm init={d.palette} onDone={key => answer('이 색 조합으로 맞춰 주세요.', x => ({ ...x, palette: key, tintDone: true }))} />
        : <>
          <button type="button" onClick={() => answer('예', x => ({ ...x, tintMore: true }))}>예</button>
          <button type="button" onClick={() => answer('색은 알아서 골라 주세요.', x => ({ ...x, palette: undefined, tintDone: true }))}>알아서 골라 주세요</button>
        </>;
      // 나머지 자리: 먼저 채울지만 묻고(채우지 않아도 코디가 될 때), 채우기를 고르면 무엇으로 채울지 묻는다
      case 'fill': {
        if (fillNone(d) && !d.fillMore) return <>
          <button type="button" onClick={() => answer(fillLabel('none'), x => ({ ...x, fill: 'none' }))}>{fillLabel('none')}</button>
          <button type="button" onClick={() => answer('채우기', x => ({ ...x, fillMore: true }))}>채우기</button>
        </>;
        return <>{MORE_FILLS[d.flow === 'atelier' ? 'atelier' : 'studio'].map(k => <button key={k} type="button" onClick={() => answer(fillLabel(k), x => ({ ...x, fill: k }))}>{fillLabel(k)}</button>)}</>;
      }
      // ③ 다른 요청: 없으면 넘어가고, 있으면 「다른 요청」으로 적는다
      // 구매 상담 정보 더하기: 고르면 그 칸을 묻고, 답하면 다시 이 물음으로 돌아온다
      case 'pinfo': return <>
        <button type="button" onClick={() => answer('추가 정보를 적을게요.', x => ({ ...x, asking: 'product' }))}>{filled(d, 'product') ? '추가 정보 변경' : '추가 정보'}</button>
        <button type="button" onClick={() => answer('참고 링크를 붙일게요.', x => ({ ...x, asking: 'ref' }))}>참고 링크</button>
        <button type="button" onClick={() => answer('후보를 더할게요.', x => ({ ...x, asking: 'cand' }))}>후보 추가</button>
        <button type="button" onClick={() => answer('더 넣을 정보는 없어요.', x => ({ ...x, pinfoDone: true }))}>없어요</button>
      </>;
      // 옷장 점검: 볼 계절
      // 옷장 점검: 점검 목적 (계절 · 쓰임 · 옷장 전체)
      // 계절 · 쓰임을 고르면 그 안의 선택지를 한 번 더 묻는다 (한 물음의 답은 세 개 안팎으로)
      case 'focus': {
        const pick = (f: CheckupFocus) => <button key={f} type="button" onClick={() => answer(checkupFocusSaid(f), x => ({ ...x, focus: f }))}>{checkupFocusLabel(f)}</button>;
        if (d.focusBy) return <>
          {(d.focusBy === 'season' ? (['now', 'next'] as const) : (['work', 'weekend', 'event'] as const)).map(pick)}
        </>;
        return <>
          <button type="button" onClick={() => answer('계절 옷을 정리하고 싶어요.', x => ({ ...x, focusBy: 'season' }))}>계절 옷 정리</button>
          <button type="button" onClick={() => answer('입는 자리별로 보고 싶어요.', x => ({ ...x, focusBy: 'use' }))}>쓰임별 점검</button>
          {pick('all')}
        </>;
      }
      case 'etc': if (d.flow === 'critique') {
        // 물음 하나를 고르면 전체는 바로 확인으로, 나머지는 옷 · 자리를 한 번 더 묻는다 (이슈 #397)
        const kind = d.ask?.kind, done = (said: string, what: string, ask: CritiqueAsk) => answer(said, x => ({ ...x, ask, fillNote: `${CRITIQUE_LABEL[ask.kind]}: ${what}`, etcDone: true }));
        if (kind === 'fit') {
          const on = d.askOn ?? [];
          const rows = [...(d.pick.look?.ids ?? []).flatMap(id => (items[id] ? [{ key: String(id), name: items[id].name, src: items[id].img as string | undefined }] : [])),
            ...(d.pick.look?.extras ?? []).map((e, k) => ({ key: `x${k}`, name: e.name, src: undefined }))];
          const names = rows.filter(r => on.includes(r.key)).map(r => r.name);
          return <div className="base-form">
            <div className="book-pick">{rows.map(r => <button key={r.key} type="button" title={r.name} aria-pressed={on.includes(r.key)} disabled={!on.includes(r.key) && on.length >= FIT_MAX}
              onClick={() => patchDraft(x => ({ ...x, askOn: on.includes(r.key) ? on.filter(k => k !== r.key) : [...on, r.key] }))}>{r.src ? <img src={r.src} alt="" /> : <span />}<small>{r.name}</small></button>)}</div>
            <span className="base-done"><button type="button" className="strong" disabled={!names.length} onClick={() => done(`${names.map(n => `「${n}」`).join(' · ')} 어울리는지 봐 주세요.`, names.join(', '), { kind, item_ids: on.map(Number).filter(Number.isInteger) })}>어울리는지 물어보기</button></span>
          </div>;
        }
        if (kind === 'find') return <>{Object.keys(FIND_SLOTS).map(slot => <button key={slot} type="button" onClick={() => done(`${slot}${josa(slot, '을/를')} 찾아 주세요.`, slot, { kind, slot })}>{slot}</button>)}</>;
        if (kind === 'scene') return <>{EVENTS.map(v => <button key={v} type="button" onClick={() => done(`「${v}」에 맞는지 봐 주세요.`, v, { kind })}>{v}</button>)}</>;
        return <>
          <button type="button" onClick={() => answer('전체적으로 봐 주세요.', x => ({ ...x, ask: { kind: 'all' }, etcDone: true }))}>{CRITIQUE_LABEL.all}</button>
          <button type="button" onClick={() => answer('이 옷이 어울리는지 봐 주세요.', x => ({ ...x, ask: { kind: 'fit' } }))}>{CRITIQUE_LABEL.fit}</button>
          <button type="button" onClick={() => answer('어울리는 아이템을 찾아 주세요.', x => ({ ...x, ask: { kind: 'find' } }))}>{CRITIQUE_LABEL.find}</button>
          <button type="button" onClick={() => answer('때와 장소에 맞는지 봐 주세요.', x => ({ ...x, ask: { kind: 'scene' } }))}>{CRITIQUE_LABEL.scene}</button>
        </>;
      }
      return <>
        {/* 요청 사항 물음: 「있어요」(입력 칸을 연다)를 먼저, 다른 요청 버튼 대신 둔다 */}
        {noteAsk && <button type="button" onClick={openChat}>있어요</button>}
        <button type="button" onClick={() => answer('요청 사항은 없어요.', x => ({ ...x, etcDone: true }))}>없어요</button>
      </>;
      // 촬영 조건: 지난 조건(말풍선의 kept) 아래 「지난 조건 그대로 · 새로 정하기」. 새로 정하면 지난 값으로 채운 서식
      case 'shot': return d.shotNew || !pastShot
        ? <ShotForm guide={!!tour} init={tour ? pastShot?.opt : lastShot.opt} onDone={(v, opt) => answer(v, x => ({ ...x, shot: v, shotOpt: opt, shotNew: false }))} />
        : <>
          <button type="button" className="strong" onClick={() => answer('지난 조건 그대로 찍어 주세요.', x => ({ ...x, shot: lastShot.sum, shotOpt: lastShot.opt }))}>지난 조건 그대로</button>
          <button type="button" onClick={() => answer('새로 정할게요.', x => ({ ...x, shotNew: true }))}>새로 정하기</button>
        </>;
      // 옷 정보: 구매 상담에서 파악한 정보가 있으면 촬영 조건처럼 보여 주고 고치게 한다. 없으면 넣기를 누를 때 전체 칸을 펼친다(접지 않는다), 건너뛰면 프레싱 룸이 채운다
      case 'info': return d.infoNew
        ? <InfoForm init={d.infoSeed} shop={d.cands.find(c => c.site)?.site} onDone={(v, vals) => answer('정보를 적었어요.', x => ({ ...x, info: v, infoOpt: vals, infoSkip: false, infoNew: false }))} />
        : d.infoSeed ? <>
          <button type="button" onClick={() => answer('고칠 곳은 없어요.', x => ({ ...x, info: infoSum(x.infoSeed!), infoOpt: x.infoSeed }))}>없어요</button>
          <button type="button" onClick={() => answer('고칠 곳이 있어요.', x => ({ ...x, infoNew: true }))}>있어요</button>
        </> : <>
          {d.flow === 'pressing' && d.cands.length < 5 && (live || rehearsal) && <button type="button" onClick={() => pickPhoto(true)}>사진으로 넣기</button>}
          <button type="button" onClick={() => answer('정보를 넣을게요.', x => ({ ...x, infoNew: true }))}>직접 적기</button>
          <button type="button" onClick={() => answer('정보는 넣지 않을게요.', x => ({ ...x, infoSkip: true }))}>정보 입력 건너뛰기</button>
        </>;
      default: return null;
    }
  };
  const placeholder = linkHint ? '상품 링크를 붙여 넣어 주세요 (https://…)' : noteAsk || step === 'buy' ? NOTE_EXAMPLE[talk.draft?.flow ?? 'atelier'] ?? NOTE_EXAMPLE.atelier : step === 'etc' && talk.draft?.ask?.kind === 'scene' ? '예: 토요일 저녁 전시회, 오래 걸어요' : fixAt >= 0 ? '고칠 점을 적어 주세요 (예: 단추를 금색으로)' : step === 'note' ? (talk.draft?.flow === 'shotfix' ? '고칠 점을 적어 주세요 (예: 가방을 조금 작게)' : '고칠 점을 적어 주세요 (예: 색이 실제보다 어두워요)') : step === 'scene' ? '버튼으로 고르시거나 직접 적어 주세요'
    : step === 'product' || step === 'info' ? '버튼 대신 글로 적으셔도 돼요' : '담당 스타일리스트에게 말씀해 주세요.';
  /** 이어 말할 선택지를 붙일 답: 대화 끝의 담당 답 (뒤에 고객 카드만 붙은 것 포함) */
  const tail = talk.msgs.findLastIndex(m => m.by !== 'card');
  const answerIdx = !talk.draft && talk.msgs[tail]?.by === 'stylist' && (talk.msgs[tail] as Extract<Msg, { by: 'stylist' }>).answer ? tail : -1;
  /** 코디 평가가 권한 옷 가운데 고른 것. 처음에는 첫 번째 옷이 골라져 있고, 다시 누르면 원래 코디로 돌아간다(0) */
  const [offerPick, setOfferPick] = useState<Record<string, number>>({});
  const offerKey = (m: Extract<Msg, { by: 'stylist' }>, i: number) => `${openId}:${m.job ?? i}`;
  const offerOn = (m: Extract<Msg, { by: 'stylist' }>, i: number) => offerPick[offerKey(m, i)] ?? m.offer?.picks.find(p => items[p.id])?.id ?? 0;
  /** 답 아래의 이어 말할 선택지. 내 코디 평가는 그 코디로 이어 갈 일, 그 밖에는 답에 나온 옷과 이어 물은 결과로 */
  const answerNext = (m: Extract<Msg, { by: 'stylist' }>, i: number) => {
    const asked = talk.msgs.slice(0, i).findLast(x => x.by === 'me');
    const look = m.sections && asked?.by === 'me' ? asked.attach?.find(a => a.kind === 'look') : undefined;
    const improve = m.sections?.find(([k]) => k === '개선할 점')?.[1] ?? [];
    // 권한 옷을 골라 두었으면 그 옷을 넣은 코디로 잇는다
    const add = offerOn(m, i), next = look && add ? { ...look, ids: withCritiquePick(look.ids ?? [], add, id => wardrobe.find(w => w.id === id), m.offer?.asked), extras: look.extras?.filter(e => e.slot !== m.offer?.slot) } : look;
    const at = m.of ? talk.msgs.findLastIndex(x => x.by === 'dept' && x.job === m.of && !!x.result) : -1;
    const mine = (m.items ?? []).filter(id => items[id]);
    return <><div className="quick answer-next" data-act="answer">
      {look && next && <>
        {improve.length > 0 && <button type="button" onClick={() => begin('atelier', '개선할 점을 반영해 코디를 고쳐 주세요.', [], { pick: { base: lookBase({ title: next.label, ids: next.ids ?? [] }) }, extras: next.extras ?? [], tintDone: true, etcDone: true, fillNote: `개선할 점: ${improve.join(' ')}`.slice(0, 160) })}>개선할 점 반영해 코디 받기</button>}
        <button type="button" onClick={() => begin('studio', '이 코디로 착용컷을 만들어 주세요.', [next], { pick: { look: next } })}>착용컷 만들기</button>
        <button type="button" onClick={async () => {
          if (live) { const x = await call(plainRes(saveLook({ title: next.label, item_ids: next.ids ?? [], reason: m.text, mood: '', extras: next.extras }))); if (!x.ok) return; }
          patch(t => ({ ...t, msgs: [...t.msgs, { by: 'me', at: now(), text: add ? `「${items[add]?.name}」${josa(items[add]?.name ?? '', '을/를')} 넣은 코디를 갤러리에 담아 주세요.` : '이 코디를 갤러리에 담아 주세요.' }, { by: 'stylist', at: now(), text: '갤러리의 「보관한 코디」에 담아 두었어요.' }] }));
        }}>갤러리에 저장</button>
        <button type="button" onClick={() => begin('critique', '이 코디 평가를 다시 받고 싶어요.', [look], { pick: { look } })}>{AGAIN}</button>
      </>}
      {m.wants?.map(w => <button key={w} type="button" title="이런 옷을 찾으면 사진이나 링크로 보여 주세요" onClick={() => begin('private', `「${w}」 같은 옷을 찾고 있어요.`, [], { want: w })}>「{short(w)}」 구매 상담</button>)}
      {m.wants && <button type="button" onClick={() => begin('atelier', '옷장 점검을 바탕으로 코디 추천해 주세요.', [])}>코디 추천받기</button>}
      {m.wants && <button type="button" onClick={() => begin('checkup', '옷장 점검을 다시 받고 싶어요.', [])}>{AGAIN}</button>}
      {!look && !m.wants && mine.length > 0 && <button type="button" onClick={() => begin('atelier', '말씀해 주신 옷으로 코디 추천해 주세요.', [], { pick: { base: lookBase({ title: '답에 나온 옷', ids: mine.slice(0, 6) }) } })}>이 옷으로 코디 추천받기</button>}
      {at >= 0 && <button type="button" onClick={() => resume(at, '그 결과를 다시 볼게요.')}>그 결과 다시 보기</button>}
      <button type="button" onClick={openChat}>더 물어보기</button>
      </div>
      {/* 이 답을 마치면 처음 메뉴가 나온다. 다른 결과처럼 아래 글자 버튼 「작업 그만두기」로 둔다 (2026-12-18 주인) */}
      <p className="quick-links"><button type="button" className="quit" onClick={() => void sayQuit('알겠어요. 지난 이야기는 이 상담에서 다시 보실 수 있어요.')}>작업 그만두기</button></p>
    </>;
  };
  const lastStylistIdx = talk.msgs.findLastIndex(m => m.by === 'stylist');
  /** 상담실 무대의 작업실 문: 그 부서에서 준비 중인 일이 있으면 「작업 중」. 무대는 상담 전체를 다루므로 어느 상담을 열어도 모든 상담(보관 제외)을 본다 */
  const busyAt = (msgs: Msg[], dept: Dept) => msgs.findLastIndex(m => m.by === 'dept' && m.dept === dept && m.state !== 'done' && !m.failed);
  const stageTalks = talks.filter(t => !shelf.archived.includes(t.id));
  const stageSigns = Object.fromEntries((Object.keys(DEPTS) as Dept[]).map(d => [d, stageTalks.some(t => busyAt(t.msgs, d) >= 0)])) as Partial<Record<Dept, boolean>>;
  const openStage = (d: Dept) => {
    // 지금 상담에 그 일이 있으면 그 말풍선으로, 없으면 그 일이 있는 상담을 연다
    if (talk.msgs.length) { const i = busyAt(talk.msgs, d); if (i >= 0) { jump(i); return; } }
    const t = stageTalks.find(x => busyAt(x.msgs, d) >= 0);
    if (t) open(t.id);
  };
  /**
   * 받은 결과: 이레 안에 끝난 결과 중 아직 열어 보지 않은 것은 무대의 작업실 문 앞에 선물 상자로 쌓이고, 수첩의 「받은 결과」 칸에는 모든 결과가 액자로 놓인다.
   * 열어 보았는지는 알림 벨과 같은 확인 표시(KEYS.seen, 작업 번호)를 쓴다. 작업 번호가 없는 예시 · 리허설 결과는 이 화면에서만 기억하고,
   * 그 결과 뒤로 내가 말했으면 열어 본 것으로 친다
   */
  const [seenJobs, setSeenJobs] = useState<number[] | null>(null);
  /** 이 시각 뒤에 끝난 결과만 새것으로 본다 */
  const [freshFrom, setFreshFrom] = useState(0);
  useEffect(() => {
    const read = () => { setSeenJobs(readLS<number[] | null>(KEYS.seen, null)); setFreshFrom(Date.now() - FRESH_DAYS * 86_400_000); };
    read();
    window.addEventListener(SEEN_EVENT, read); window.addEventListener('storage', read);
    return () => { window.removeEventListener(SEEN_EVENT, read); window.removeEventListener('storage', read); };
  }, []);
  const [openedLocal, setOpenedLocal] = useState<string[]>([]);
  const resultAt = (m: Msg): m is Extract<Msg, { by: 'dept' }> & { result: Result } => m.by === 'dept' && m.state === 'done' && !!m.result && !m.failed;
  const isFresh = (t: Talk, i: number) => {
    const m = t.msgs[i];
    if (m.by !== 'dept') return false;
    if (m.job) return !!seenJobs && !seenJobs.includes(m.job) && Date.parse(liveJobs?.find(j => j.id === m.job)?.updated_at ?? '') >= freshFrom;
    return !openedLocal.includes(`${t.id}:${i}`) && t.msgs.findLastIndex(x => x.by === 'me') < i;
  };
  const markOpened = (t: Talk, i: number) => {
    const m = t.msgs[i];
    if (m.by === 'dept' && m.job) {
      // 알림 벨이 처음 확인 표시를 남기기 전이면, 벨과 같이 지금 끝나 있는 결과를 모두 본 것으로 두고 시작한다
      const base = readLS<number[] | null>(KEYS.seen, null) ?? (liveJobs ?? []).filter(j => j.status === 'done' || j.status === 'failed').map(j => j.id);
      if (base.includes(m.job) && seenJobs) return;
      const next = [...new Set([...base, m.job])];
      writeLS(KEYS.seen, next); setSeenJobs(next); window.dispatchEvent(new Event(SEEN_EVENT));
    } else setOpenedLocal(xs => [...xs, `${t.id}:${i}`]);
  };
  // 받은 결과는 어느 상담에서든 모두 모은다(보관한 상담 제외). 최근에 맡긴 일이 앞이고, 누르면 그 상담의 그 자리로 간다
  const shelfItems: ShelfItem[] = talks.filter(t => !shelf.archived.includes(t.id)).flatMap(t => t.msgs.flatMap((m, i) => {
    if (!resultAt(m)) return [];
    const cell: ShelfItem = { key: `${t.id}:${i}`, title: resultTitle(m.result), pic: resultPic(m.result, items), fresh: isFresh(t, i), dept: m.dept, turn: 'redone' in m.result && m.result.redone ? '다시 맡기기 전' : m.again ? '다시 맡긴 결과' : m.fromJob != null ? '다시 본 의견' : undefined,
      onOpen: () => { markOpened(t, i); if (t.id === openId) { setListOpen(false); requestAnimationFrame(() => jump(i)); } else { landAt.current = i; open(t.id); } } };
    return [[m.job ?? 0, cell] as const];
  }).reverse()).sort((a, b) => b[0] - a[0]).map(([, cell]) => cell);
  // 대화에서 아직 열어 보지 않은 결과 말풍선이 화면에 잠시(SEEN_MS) 머무르면 열어 본 것으로 치고, 무대의 문 앞 상자를 거둔다.
  // 결과가 도착하는 순간 대화를 보고 있어도 작업자가 상자를 내려놓는 모습은 보이도록 바로 거두지 않는다
  const freshHere = talk.msgs.flatMap((m, i) => (resultAt(m) && isFresh(talk, i) ? [i] : [])).join(',');
  useEffect(() => {
    const ol = feed.current;
    if (!ol || !freshHere) return;
    const waits = new Map<number, number>();
    const io = new IntersectionObserver(es => {
      for (const e of es) {
        const i = Number((e.target as HTMLElement).dataset.i);
        if (e.isIntersecting) { if (!waits.has(i)) waits.set(i, window.setTimeout(() => markOpened(talk, i), SEEN_MS)); }
        else { window.clearTimeout(waits.get(i)); waits.delete(i); }
      }
    }, { root: ol, threshold: 0.2 });
    for (const i of freshHere.split(',')) { const el = ol.querySelector(`:scope > [data-i="${i}"]`); if (el) io.observe(el); }
    return () => { io.disconnect(); waits.forEach(t => window.clearTimeout(t)); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 열어 보지 않은 결과 목록이 바뀔 때만 다시 본다
  }, [freshHere, openId]);
  // 작업 목차(편지지 왼쪽 인덱스 탭): 이 상담에서 맡긴 일마다 하나, 맡기기 전에 고르는 일이 있으면 「작성 중」.
  // 편지로 답하는 일(내 코디 평가 · 옷장 점검)은 의뢰서가 끝나도 담당의 편지가 올 때까지 준비 중이다
  // 「작성 중」의 자리는 그 일을 꺼낸 내 말이다. 물음에 버튼으로만 답하면 쓰는 칸이 없어, 쓰는 칸으로 찾으면 앞의 일이 계속 앞에 나온다
  const draftAt = !talk.draft ? -1 : (said => said >= 0 ? said : talk.msgs.findIndex((m, i) => m.by === 'me' && i > talk.msgs.findLastIndex(x => x.by === 'dept')))(talk.msgs.findLastIndex(m => m.by === 'me' && m.text === talk.draft?.said));
  /** 맡긴 일(i)을 꺼낸 내 말: 앞의 일 뒤에서 처음 나온 물음의 바로 앞 말. 물음 없이 맡긴 일은 없다 */
  const askedFrom = (i: number) => {
    const prev = talk.msgs.findLastIndex((m, j) => j < i && m.by === 'dept');
    const ask = talk.msgs.findIndex((m, j) => j > prev && j < i && m.by === 'stylist' && (!!m.step || !!m.stages));
    return ask < 0 ? undefined : (said => (said > prev ? said : ask))(talk.msgs.findLastIndex((m, j) => j < ask && m.by === 'me'));
  };
  /** 작업실 직원 얼굴: 작업실에서 온 말풍선(진행 · 결과)의 말한 이 */
  /** 전표 · 의뢰서에 보일 사진: 붙여 둔 사진과 내 옷 번호의 상품컷 */
  const slipPics = (m: { pics?: string[]; picIds?: number[] }) => [...(m.pics ?? []), ...(m.picIds ?? []).map(id => items[id]?.img)].filter((x): x is string => !!x).slice(0, 8);
  const roomFace = (m: Extract<Msg, { by: 'dept' }>) => <span className="dept-avatar" title={`${DEPTS[m.dept].staff} · ${DEPTS[m.dept].no} ${DEPTS[m.dept].ko}`}><img src={`/interiors/consult-staff-face-${STAFF_FACE[m.dept]}-v1.webp`} alt={DEPTS[m.dept].staff} /></span>;
  /** 맡긴 일의 진행은 작업실에서 시작한다: 준비 중이면 작업실 직원의 말풍선에 하는 일 한 줄 + 진행 막대를 두고, 결과가 오면 막대는 다 채운 채 결과 말풍선 바로 위 회색 말풍선에 남는다 */
  const roomTrack = (m: Extract<Msg, { by: 'dept' }>) => <div className="room-track"><JobTrack dept={m.dept} state={m.state} sentAt={m.sentAt ?? m.at} startAt={m.startAt} doneAt={m.state === 'done' ? m.doneAt ?? m.at : undefined} /></div>;
  /** 일이 시작되는 말: 「다음엔 무엇을 도와드릴까요?」에서 고른 일이면 고른 버튼이 보이는 그 말풍선부터다 */
  const startOf = (k: number) => (x => (x?.by === 'stylist' && x.text === NEXT_ASK ? k - 1 : k))(talk.msgs[k - 1]);
  /** 맡긴 일(i)의 단계 지도: 그 일에서 마지막으로 물은 말풍선의 단계 줄을 지난 단계로 보이고, 단계마다 그 단계를 마지막으로 물은 말풍선으로 간다 */
  const pastSteps = (i: number): TabStep[] | undefined => {
    const prev = talk.msgs.findLastIndex((m, j) => j < i && m.by === 'dept');
    const asks = talk.msgs.flatMap((m, j) => (j > prev && j < i && m.by === 'stylist' && m.stages ? [{ j, stages: m.stages }] : []));
    return asks.at(-1)?.stages.map(([label, st]) => ({ label, state: st === 'skip' ? 'skip' : 'done', at: asks.findLast(a => a.stages.some(([l, x]) => l === label && x === 'now'))?.j ?? null }));
  };
  const taskTabs: TaskTab[] = openId === HOME ? [] : [
    ...talk.msgs.flatMap((m, i): TaskTab[] => m.by !== 'dept' ? [] : [{
      at: i, from: (f => f !== undefined ? startOf(f) : talk.msgs[i - 1]?.by === 'me' ? startOf(i - 1) : undefined)(askedFrom(i)), steps: pastSteps(i), key: `d${i}`, icon: TAB_ICON[m.dept], label: tabKind(m), sub: tabTitle(m),
      state: m.letter && m.letter !== 'versus' ? (r => (r?.by === 'stylist' ? (r.failed ? (ended(r, talk.msgs.indexOf(r)) ? 'stop' : 'fail') : 'done') : 'work'))(talk.msgs.slice(i + 1).find(x => x.by === 'stylist')) : m.failed ? (ended(m, i) ? 'stop' : 'fail') : (m.result?.type === 'product' && m.result.discarded) || stoppedRes.includes(resKey(m, i)) && !reopened.includes(resKey(m, i)) || endSaid(m, i) === QUIT_SAID ? 'stop' : m.state === 'done' ? 'done' : 'work',
      title: `${tabKind(m)} · ${m.ask.map(([, v]) => v).filter(Boolean).slice(0, 2).join(' · ') || DEPTS[m.dept].ko}`,
      // 답이 다른 말로 오는 일은 탭을 누르면 그 답으로 간다
      res: m.letter && m.letter !== 'versus' ? (k => (k < 0 ? undefined : k))(talk.msgs.findIndex((x, j) => j > i && x.by === 'stylist')) : undefined,
    }]),
    ...(talk.draft ? [{ at: draftAt >= 0 ? draftAt : null, from: draftAt >= 0 ? startOf(draftAt) : undefined, key: 'draft', icon: TAB_ICON[FLOWS[talk.draft.flow].dept], label: FLOWS[talk.draft.flow].label, sub: '작성 중', state: 'draft' as const, title: `${FLOWS[talk.draft.flow].label} · 맡기기 전에 고르는 중`,
      // 단계 지도: 단계마다 그 단계를 마지막으로 물은 말풍선으로 간다 (아직 묻지 않은 단계는 누를 수 없다)
      steps: stageStates(talk.draft, lastMsg?.by === 'stylist' ? lastMsg.step : undefined).map(st => ({
        label: st.label, state: st.state, at: (k => (k >= 0 ? k : null))(talk.msgs.findLastIndex(x => x.by === 'stylist' && !!x.step && (st.label === '확인' ? x.step === 'confirm' || CONFIRM_STEPS.includes(x.step as StepKind) : st.steps.includes(x.step as StepKind)))),
      })) }] : []),
  ];
  /** 새 일로 넘어가는 자리(그 일을 꺼낸 말 앞)에 가는 선과 일 이름 · 시각을 둔다. 상담의 첫 일에는 두지 않는다 */
  const taskLines = new Map(taskTabs.slice(1).flatMap(t => (k => (k === null || k === undefined ? [] : [[k, `${t.label} · ${talk.msgs[k]?.at ?? ''}`] as const]))(t.from ?? t.at)));
  /** 무대가 볼 기록: 맡긴 일 수 · 마지막으로 맡긴 작업실 · 내 말 수 · 끝난 일 수 · 스타일리스트의 말 수 (같은 상담에서 늘면 다녀오고, 귀를 기울이고, 결과를 내보내고, 편지를 내민다) */
  // 맡긴 일 · 끝난 일은 상담 전체(보관 제외)로 센다: 어느 상담을 보고 있어도 결과가 오면 작업자가 상자를 내려놓는다. 내 말 · 스타일리스트의 말은 지금 상담만 본다
  const lastDept = talk.msgs.findLast(m => m.by === 'dept');
  const stageLog: StageLog = { talk: openId, depts: stageTalks.reduce((n, t) => n + t.msgs.filter(m => m.by === 'dept').length, 0), dept: lastDept?.by === 'dept' ? lastDept.dept : undefined, mine: talk.msgs.filter(m => m.by === 'me').length,
    done: shelfItems.length, doneDept: shelfItems[0]?.dept, said: talk.msgs.filter(m => m.by === 'stylist').length };

  // 핸드폰: 한 번에 한 가지만 보인다 — 첫 화면(home) · 상담(chat) · 상담 목록(list) · Styling room(dock). 아래 메뉴와 상단바는 첫 화면에만 둔다(phone.css)
  const phoneView = !phone ? undefined : listOpen ? 'list' : dockOn ? 'dock' : talk.msgs.length === 0 ? 'home' : 'chat';
  useLayoutEffect(() => {
    if (!phoneView) return;
    const root = document.documentElement;
    root.dataset.phoneView = phoneView;
    return () => { delete root.dataset.phoneView; };
  }, [phoneView]);
  const stylistCard = (
      <div className="client-card stylist-card" role="dialog" aria-label="담당 스타일리스트">
        <div className="client-card-head"><b>담당 스타일리스트</b><button type="button" className="quiet" onClick={() => setStylistOpen(false)}>닫기</button></div>
        <ul className="stylist-presets">
          {STYLISTS.map(x => {
            const on = sameStylist(x, st);
            return <li key={x.key}><button type="button" aria-pressed={on} onClick={() => setTalkStylist(x)}>
              <b>{x.mark}</b><strong>{x.name}</strong>
            </button></li>;
          })}
        </ul>
        <p className="stylist-custom-head">맞춤</p>
        <dl className="stylist-custom">
          {STYLIST_AXES.map(([label, opts, key]) => (
            <div key={key}><dt>{label}</dt><dd>{opts.map(o => (
              <button key={o} type="button" aria-pressed={st[key] === o} onClick={() => setTalkStylist({ ...st, [key]: o } as Stylist)}>{axisLabel(key, o)}</button>
            ))}</dd></div>
          ))}
        </dl>
        {/* 기본 담당은 내 정보에서만 정한다. 여기서 바꾼 것은 이 상담에만 */}
        <p className="client-consent">이 상담에만 적용돼요.</p>
        <a className="text-link" href="/profile?tab=stylist">내 정보에서 기본 담당 정하기</a>
      </div>
);
  const phoneBack = () => { if (listOpen) setListOpen(false); else if (dockOn) setDockOpen(false); else newTalk(); };
  /** 직접 말하기: 쓰는 중인 내 말풍선. PC는 대화 끝에, 핸드폰은 화면 맨 아래에 둔다 */
  const composeForm = (
    <form className="bubble compose-bubble" onSubmit={e => { e.preventDefault(); sendText(); }}>
      {attach.length > 0 && <div className="tags">{attach.map((a, j) => <AttachView key={j} a={a} wardrobe={wardrobe} onRemove={() => setAttach(xs => xs.filter((_, k) => k !== j))} />)}</div>}
      {/* 「옷장에 담기」로 가져온 사진 후보: 대표 사진을 고른다 */}
      {attach.map((a, j) => a.choices && a.choices.length > 1 && <div key={j} className="clip-choices" role="radiogroup" aria-label={`대표 사진 고르기 (후보 ${a.choices.length}장)`}>
        {a.choices.map((src, k) => <button key={src} type="button" role="radio" aria-checked={src === a.src} aria-label={`사진 후보 ${k + 1}`} onClick={() => setAttach(xs => xs.map((x, n) => (n === j ? { ...x, src } : x)))}><img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setAttach(xs => xs.map((x, n) => { if (n !== j) return x; const left = x.choices?.filter(y => y !== src); return { ...x, choices: left, src: x.src === src ? left?.[0] : x.src }; }))} /></button>)}
      </div>)}
      {linkHint && <p className="clip-hint">이 탭을 열어 둔 채 쇼핑몰 탭의 상품 페이지에서 「옷장에 담기」를 누르셔도 이 말풍선에 담겨요.</p>}
      {/* 맡기는 중 사진 · 링크를 붙였으면 글 칸을 두지 않는다 (전할 말은 맡기기 전 마지막에 받는다) */}
      {!(attach.length && (step === 'source' || step === 'cand' || step === 'more')) && <textarea ref={textRef} value={text} onChange={e => setText(e.target.value)} rows={2} maxLength={SAY_MAX} placeholder={placeholder}
        onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); sendText(); } }} />}
      <p className="free-guess" aria-live="polite">{(() => {
        if (text.length >= SAY_MAX) return `한 번에 ${SAY_MAX}자까지 전해 드릴 수 있어요`;
        if (step || fixAt >= 0) return '';
        if (deepTopic) return '살펴볼 점을 먼저 골라 주시면 이어서 보내실 수 있어요';
        // 심층 분석의 물음에 답하는 중이면 새 일로 알아듣지 않는다
        if (lastMsg?.by === 'stylist' && lastMsg.act?.kind === 'deep' && !lastMsg.act.done) return '';
        const g = text.trim() || attach.length ? guessFlow(text, attach) : null;
        return g ? `「${FLOWS[g].label}」${josa(FLOWS[g].label, '으로/로')} 알아들었어요 · ${DEPTS[FLOWS[g].dept].no} ${DEPTS[FLOWS[g].dept].ko}` : text.trim() ? '스타일리스트가 말로 답해 드려요' : '';
      })()}</p>
      <div className="compose-actions">
        <span className="compose-attach">
          <button type="button" onClick={() => { if (live || rehearsal) pickPhoto(false); else setAttach(xs => [...xs, SOURCES[0]]); }}>사진</button>
          <button type="button" onClick={() => { if (live || rehearsal) askLink(); else setAttach(xs => [...xs, SOURCES[1]]); }}>링크</button>
        </span>
        {step !== 'note' && <button type="button" onClick={() => { setChatOpen(false); setText(''); setAttach([]); setLinkHint(false); if (fixAt >= 0) { const a = (talk.msgs[fixAt] as Extract<Msg, { by: 'stylist' }>).act!; closeAct(fixAt); resume(resAt(a), '다시 맡기지 않을게요.'); } }}>{fixAt >= 0 ? '작업 그만두기' : '취소'}</button>}
        <button type="submit" className="strong" disabled={!text.trim() && !attach.length}>보내기</button>
      </div>
    </form>
  );
  return (
    <div className="consult consult-final" data-view={phoneView} data-layout="free" data-dock={dockOn || undefined} data-writing={penWriting || undefined}>
      {/* 담당 스타일리스트: 상담 안에서 무대의 스타일리스트를 누르면 이 상담의 담당을 바꾸는 카드가 열린다 */}
      {!phone && <ConsultStage mark={st.mark} closed={!!live?.status && !live.status.enabled} signs={stageSigns} onOpen={openStage} shelf={shelfItems} log={stageLog} writing={openId !== HOME && lastMsg?.by === 'typing'} stylist={openId === HOME ? undefined : { open: stylistOpen, toggle: () => setStylistOpen(v => !v), card: stylistCard }} />}
      {/* 책상 위 깃털펜 (장식, 작업실 부엉이의 깃털): 편지지 오른쪽 여백 */}
      {/* 바깥은 자리와 기울기를 맡는다. 안쪽은 한 그림을 네 토막(깃대 → 깃털 셋)으로 나눠 마디마다 이어 붙여, 깃털이 휘며 흔들린다 */}
      {phoneView && phoneView !== 'home' && <header className="phone-head">
        <button type="button" className="phone-icon" aria-label="뒤로" onClick={phoneBack}><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg></button>
        <h1>{phoneView === 'list' ? '상담 목록' : talk.title}</h1>
        {phoneView === 'list' ? <button type="button" className="phone-pill" onClick={() => { setListOpen(false); newTalk(); }}>새 상담 쓰기</button> : <>
          {phoneView === 'chat' && <button type="button" className="phone-icon phone-mark" aria-label="담당 스타일리스트" aria-expanded={stylistOpen} onClick={() => setStylistOpen(v => !v)}>{st.mark}</button>}
          <button type="button" className="phone-pill" aria-expanded={dockOn} onClick={() => setDockOpen(!dockOn)}>{dockOn ? '상담 보기' : `Styling room ${roomItems.length}`}</button>
        </>}
      </header>}
      {phoneView === 'home' && <button type="button" className="phone-icon phone-list" aria-label="상담 목록 · 받은 결과" onClick={() => setListOpen(true)}><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 4h12v16H6zM9 8.5h6M9 12h6M9 15.5h4" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" strokeLinecap="round" /></svg></button>}
      {phoneView === 'chat' && stylistOpen && stylistCard}
      {!phone && <ConsultTabs tabs={taskTabs} feed={feed} gap={ANCHOR_GAP} onJump={() => { pinned.current = false; }} />}
      <span ref={penRef} className="desk-pen" aria-hidden="true">
        <span className="quill-seg"><span className="quill-seg"><span className="quill-seg"><span className="quill-seg" /></span></span></span>
      </span>
      {/* 책상 왼쪽: 새 상담 메모지 묶음 아래에 상담 목록 수첩 */}
      <div className="desk-left">
      <button type="button" className="consult-new" onClick={newTalk}>
        <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M3 13l1-3.5L10.5 3a1.4 1.4 0 0 1 2 2L6 11.5 3 13z M9.5 4l2 2" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round" /></svg>
        <span>새 상담 쓰기</span>
      </button>
      <nav className="consult-list" aria-label={bookTab === 'talks' ? '상담 목록' : '받은 결과'}>
        {/* 수첩 머리의 칸 둘: 상담 목록 · 받은 결과. 열어 보지 않은 결과가 있으면 「받은 결과」에 점이 켜진다 */}
        <div className="book-tabs" role="tablist">{BOOK_TABS.map(([k, label]) => <button key={k} type="button" role="tab" aria-selected={bookTab === k} data-new={(k === 'results' && shelfItems.some(x => x.fresh)) || undefined} onClick={() => setBookTab(k)}>{label}</button>)}</div>
        {/* 받은 결과: 모든 상담(보관한 상담 제외)의 결과를 최근 순으로 한 줄씩. 대표 사진 · 제목 · 작업실(열어 보지 않았으면 「새 결과」). 누르면 그 상담의 그 결과로 간다 */}
        {bookTab === 'results' && (shelfItems.length ? <ul className="result-rows">{shelfItems.map(x => <li key={x.key}>
          <button type="button" className="result-row" data-new={x.fresh || undefined} onClick={x.onOpen}>
            <span className="result-thumb">{x.pic && <img src={x.pic} alt="" draggable={false} />}</span>
            <span>{x.title}</span>
            <small>{DEPTS[x.dept].ko}{x.turn && ` · ${x.turn}`}{x.fresh && ' · 새 결과'}</small>
          </button>
        </li>)}</ul> : <p className="board-empty">아직 받은 결과가 없어요.</p>)}
        {/* 그룹(펼치고 접는다) → 그룹에 넣지 않은 상담 → 보관함 순서다. 칸 안쪽만 스크롤한다 */}
        <div className="consult-list-body" hidden={bookTab !== 'talks'}>
          {shelf.groups.map(g => {
            const list = talks.filter(t => g.ids.includes(t.id) && !shelf.archived.includes(t.id));
            return listFold(g.id, g.name, list, g);
          })}
          {naming && !naming.group && <div className="group-head"><GroupName initial="" onDone={finishName} /></div>}
          <ul className="consult-loose">{talks.filter(t => !shelf.archived.includes(t.id) && !groupOf(t.id)).map(listRow)}</ul>
          {shelf.archived.length > 0 && listFold('archive', '보관함', talks.filter(t => shelf.archived.includes(t.id)))}
        </div>
      </nav>
      </div>


      <>
      {/* Styling room은 대화 위로 덮이는 서랍이다. 손잡이를 누르면 열고, 다시 누르면 닫는다 */}
      <nav className="ref-handles" aria-label="Styling room">
        <button type="button" className="drawer-tab drawer-dock" aria-expanded={dockOn} onClick={() => setDockOpen(!dockOn)}>Styling room</button>
      </nav>
      {/* 고객 카드: 편지지 오른쪽 위 책상에 놓인 종이 한 장(ClientCard.tsx). 예시 화면에서는 예시 고객 카드 값을 쓴다 */}
      <ClientCard demo={cardDemo || !live ? demoCard : undefined} readOnly={guest} edit={cardEdit} onEdit={setCardEdit} />
      <main className="consult-chat" onClickCapture={stopGuest}>
        {/* 대화 편지지 위에는 아무것도 두지 않는다: 상담 제목은 목록, 담당 · 새 상담은 위 무대에 있다 */}

        {rehearsal && <p className="consult-notice">{tour ? '매장 안내 중이에요.' : '리허설이에요.'} 결과는 예시이고 저장되지 않아요.</p>}
        {live && !live.status?.owner && <p className="consult-notice">{phoneView === 'chat' ? '예시 상담을 보고 계세요. 다른 상담을 보시려면 왼쪽 위 화살표를 눌러 주세요.' : `${phone ? '오른쪽 위 상담 목록에서' : '왼쪽 목록의'} 상담을 눌러 보세요.`} 구경 모드에서는 보기만 하실 수 있어요.</p>}
        {live?.status && !live.status.enabled && <p className="consult-notice">지금은 작업실이 닫혀 있어요. 맡겨 두신 일은 작업실이 열리면 차례대로 시작해요.</p>}
        {notice && <p className="consult-notice" role="status">{notice}<button type="button" className="quiet" aria-label="알림 닫기" onClick={() => setNotice('')}>×</button></p>}
        {/* 첫 화면에서 사진 · 링크를 붙이면 기능 카드를 거두어 쓰는 말풍선에 자리를 내준다 */}
        {talk.msgs.length === 0 && (
          <div className="welcome">
            <div className="msg msg-stylist">{menuSaid(GREETING, !(chatOpen && attach.length) && <FlowMenu pick={k => begin(k, live || rehearsal ? `${FLOWS[k].label} 부탁드려요.` : FLOWS[k].ex, [])} ask={() => { if (!live && !rehearsal) setText('니트 보풀은 어떻게 관리해요?'); openChat(); }} />)}</div>
          </div>
        )}

        <ol ref={feed} className="chat-feed" hidden={talk.msgs.length === 0 && (phone || !chatOpen)}>
          {talk.started && <li className="date-line"><span>{dayLine(talk.started)}</span></li>}
          {foldRedo(talk.msgs).map((m, i) => m.by === 'me' && !m.text && !m.attach?.length ? null : (<Fragment key={i}>
            {taskLines.has(i) && <li className="task-line"><span>{taskLines.get(i)}</span></li>}
            <li data-i={i} data-done={(m.by === 'dept' && m.state === 'done') || undefined} data-ask={(m.by === 'stylist' && !!m.step) || undefined} className={`msg msg-${m.by}`}>
              {m.by === 'me' && (
                <div className="bubble">
                  {m.attach?.length ? <div className="tags">{m.attach.map((a, j) => <AttachView key={j} a={a} wardrobe={wardrobe} />)}</div> : null}
                  {m.text && <p>{m.text}</p>}
                  <time>{m.at}</time>
                </div>
              )}
              {/* 물음 위(말풍선 밖)에 물을 때의 단계 줄. 답한 물음에도 남기고 흐리게 보인다 */}
              {m.by === 'stylist' && m.stages && (
                <ol className="step-line" aria-label="상담 단계" data-past={!(i === lastStylistIdx && i === talk.msgs.length - 1 && (step || (m.act && !m.act.done))) || undefined}>{m.stages.map(([l, st], n) => <li key={n} aria-current={st === 'now' ? 'step' : undefined} data-state={st}>{CIRCLED[n]} {l}</li>)}</ol>
              )}
              {/* 고른 기능 메뉴는 말풍선으로 바꾸지 않고 그대로 남긴다 */}
              {m.by === 'stylist' && m.menu && menuSaid(m.text, <FlowMenu chosen={m.menu} pick={() => {}} ask={() => {}} />)}
              {m.by === 'stylist' && !m.menu && (
                <div className={'bubble' + (m.step === 'confirm' && !m.sentAt ? ' slip' : '')} onClickCapture={e => keepPicks(e, i)} data-staff={staffOf(talk.msgs, i) ? '' : undefined} data-attn={(m.step === 'confirm' && !m.sentAt && i === talk.msgs.length - 1) || undefined}>
                  {/* 작업실이 살펴본 일(코디 평가 · 옷장 점검)의 답: 살펴본 작업실 직원이 직접 말한다 (2026-12-19 주인) */}
                  {/* 답했으면 바로 위 진행 말풍선에 얼굴이 있어 다시 달지 않는다 */}
                  {(x => x && m.failed && <>{roomFace(x)}<p className="from-room">{DEPTS[x.dept].no} {DEPTS[x.dept].ko}</p></>)(staffOf(talk.msgs, i))}
                  <Lines text={speak(m.sentAt ? sentLine(foldRedo(talk.msgs), i) : m.text)} />
                  {m.checkup && <CheckupCard t={m.checkup} items={items} />}
                  {m.sections && m.sections.length > 0 && <div className="slip-look">{m.sections.map(([k, xs]) => <section key={k} className="slip-step">
                    <div className="shot-side-title">{k}</div><ul>{xs.map((p, j) => <li key={j}>{speak(p)}</li>)}</ul></section>)}</div>}
                  {/* 코디 평가가 권한 내 옷: 상품컷으로 보이고, 마지막 답이면 고른 옷을 넣은 코디로 아래 버튼이 이어진다 (이슈 #397) */}
                  {m.offer && m.offer.picks.some(p => items[p.id]) && <div className="offer-picks">
                    {m.offer.picks.filter(p => items[p.id]).map(p => <button key={p.id} type="button" aria-pressed={offerOn(m, i) === p.id} disabled={i !== answerIdx} title={items[p.id].name}
                      onClick={() => setOfferPick(x => ({ ...x, [offerKey(m, i)]: offerOn(m, i) === p.id ? 0 : p.id }))}>
                      <img src={items[p.id].img} alt="" /><span><b>{items[p.id].name}</b>{p.why && <small>{speak(p.why)}</small>}</span></button>)}
                    {i === answerIdx && <p>{offerOn(m, i) ? '고른 옷을 넣은 코디로 이어 드려요. 다시 누르시면 원래 코디로 돌아가요.' : '원래 코디로 이어 드려요. 옷을 누르시면 그 옷을 넣어 드려요.'}</p>}
                  </div>}
                  {m.points && <ul>{m.points.map((p, j) => <li key={j}>{speak(p)}</li>)}</ul>}
                  {/* 새로 사기를 권한 옷: 답 글과 따로 제안 카드로 두고, 구매 상담 · 예시 옷으로 착용컷 · 코디 추천으로 잇는다 (이슈 #293) */}
                  {m.suggest && m.suggest.length > 0 && <ul className="suggest-cards">{m.suggest.map(g => {
                    const ex = [{ slot: g.slot, name: g.name }];
                    return <li key={g.name}>
                      <p className="suggest-head"><em>새 옷 제안</em><small>{g.slot}</small></p>
                      <b>{g.name}</b>
                      {g.why && <p className="suggest-why">{speak(g.why)}</p>}
                      <div className="quick" data-act="suggest">
                        <button type="button" title="이런 옷을 찾으면 사진이나 링크로 보여 주세요. 찜은 상품을 찾은 뒤에 할 수 있어요" onClick={() => begin('private', `「${g.name}」 같은 옷을 찾고 있어요.`, [], { want: g.name })}>구매 상담</button>
                        <button type="button" onClick={() => begin('studio', `「${g.name}」${josa(g.name, '을/를')} 입은 모습이 보고 싶어요.`, [], { pick: { look: { kind: 'look', label: g.name, ids: [], extras: ex } }, fill: 'wardrobe' })}>예시 옷으로 착용컷</button>
                        <button type="button" onClick={() => begin('atelier', `「${g.name}」${josa(g.name, '을/를')} 넣어 코디 추천해 주세요.`, [], { extras: ex })}>넣어서 코디 추천</button>
                      </div>
                    </li>;
                  })}</ul>}
                  {m.failed && <>
                    <p className="failed-why">{m.failed}</p>
                    {live?.status?.owner && m.job && (ended(m, i) ? reopenBtn(m, i) : <>
                      <div className="quick"><button type="button" className="slip-primary" onClick={() => void call(retryAiJob(m.job!), '다시 맡겼어요.')}>다시 맡기기</button></div>
                      {canQuit(m, i) && <p className="quick-links"><button type="button" className="quit" onClick={() => { shut(m, i); void sayQuit('알겠어요. 이 일은 여기서 마칠게요.'); }}>작업 그만두기</button></p>}
                    </>)}
                  </>}
                  {/* 확인 전표 · 다시 작업의 전표는 단계별로, 그 밖의 행(고친 옷 정보)은 「바뀐 것」 한 단계로 보인다 */}
                  {(m.step === 'confirm' || !!m.rows?.length) && <SlipLook groups={m.step === 'confirm' ? m.groups : isRedoRows(m.rows) ? undefined : [['바뀐 것', m.rows!]]} rows={m.rows ?? []} pics={slipPics(m)} shot={m.shot} />}
                  {m.kept && m.kept.length > 0 && <div className="shot-last"><TabSummary tabs={m.kept} /></div>}
                  {m.act && !m.act.done && (a => {
                    const at = resAt(a), res = talk.msgs[at];
                    const product = res?.by === 'dept' && res.result?.type === 'product' ? res.result : undefined;
                    const shot = res?.by === 'dept' && res.result?.type === 'photo';
                    if (a.kind === 'resume') return res?.by === 'dept' && res.result ? <div className="resume-card reply-say">
                      <div className="inline-detail"><ResultCard r={res.result} round={res.round} items={items} wardrobe={wardrobe} act={cardAct(res, at)} next={settled(res, at) && i < talk.msgs.length - 1 ? () => [] : nextCard(res, at)} /></div>
                      {i === talk.msgs.length - 1 && <>
                        {canAsk(res.job) && <div className="quick resume-tools"><button type="button" onClick={openChat}>말로 이어가기</button></div>}
                        {/* 결정 전인 결과는 결과 말풍선의 작업 그만두기와 같이 하고, 그 밖에는 이 일을 마친다 */}
                        <p className="quick-links"><button type="button" className="quit" onClick={() => (openRes(res, at) ? void quitResult(res, at) : closeAct(i, QUIT_SAID))}>작업 그만두기</button></p>
                      </>}
                    </div> : null;
                    // 찜해 둔 다음: 코디 · 착용컷. 상품컷을 준비하는 동안은 기다린다는 말만, 준비되면 버튼이 나온다
                    if (a.kind === 'hold') {
                      const r = res?.by === 'dept' ? res.result : undefined;
                      const c = r?.type === 'verdict' ? { name: r.name, src: r.src } : r?.type === 'compare' ? r.options[a.option ?? r.pick] : undefined;
                      if (!c) return null;
                      const h = live ? holdState(a.job, a.option) : {};
                      const last = i === talk.msgs.length - 1;
                      if (h.failed) return <>
                        <p className="failed-why">{h.failed}</p>
                        {h.prep && <RetryForm onRetry={memo => call(retryAiJob(h.prep!, memo), '상품컷을 다시 준비할게요.')} />}
                        {last && <p className="quick-links"><button type="button" className="quit" onClick={() => closeAct(i, QUIT_SAID)}>작업 그만두기</button></p>}
                      </>;
                      return <>
                        {live && !h.id ? <p className="hold-wait-line">상품컷을 준비하는 중이에요. 준비되면 여기에서 코디와 착용컷을 만들 수 있어요.</p> : <div className="quick" data-act={a.kind}>
                          <button type="button" onClick={() => { closeAct(i); coordWith(c.name, h.id, c.src, at); }}>코디 추천받기</button>
                          <button type="button" onClick={() => { closeAct(i); shootWith(c.name, h.id, at); }}>착용컷 만들기</button>
                          <button type="button" onClick={() => router.push(roomPath('/wardrobe#hold'))}>찜한 옷 보기</button>
                        </div>}
                        {last && <p className="quick-links"><button type="button" className="quit" onClick={() => closeAct(i, QUIT_SAID)}>작업 그만두기</button></p>}
                      </>;
                    }
                    if (a.kind === 'deep' && a.deep) {
                      const d = a.deep, v = deepOf(a);
                      if (!v) return null;
                      const ask = (q: string) => live ? void freeTalk(q) : askPlain(q);
                      const shown = v.dups.filter(id => items[id]);
                      return <>
                        {d.ask === 'topic' && <DeepPick options={DEEP_LABELS.map(label => ({ label }))} onDone={on => {
                          const topics = on.map(k => DEEP_LABELS[k]), see = topics.filter(t => t !== OPINION && t !== OVERLAP), over = topics.includes(OVERLAP);
                          deepGo(i, a, { ...d, topics }, [over ? '제가 가진 옷과 겹치는지 봐 주세요.' : '', see.length ? `${see.join(', ')} ${over ? '쪽도' : '쪽을'} 봐 주세요.` : '', topics.includes(OPINION) ? '제 의견은 달라요.' : ''].filter(Boolean).join(' '));
                        }} />}
                        {d.ask === 'check' && <div className="quick" data-act="deep">
                          <button type="button" onClick={openChat}>적어 드릴게요</button>
                          <button type="button" onClick={() => deepGo(i, a, { ...d, k: d.k + 1, answers: [...d.answers, { q: d.q!, a: '모르겠어요' }] }, '모르겠어요.')}>모르겠어요</button>
                        </div>}
                        {d.ask === 'dups' && <DeepPick none="없어요. 겹치는 것 같아요" options={shown.map(id => ({ label: nm(id), img: items[id].img }))} onDone={on => {
                          const ids = on.map(k => shown[k]);
                          deepGo(i, a, { ...d, dupsAsked: true, not_dup: ids }, ids.length ? `쓰임이 다른 옷은 ${ids.map(nm).join(', ')}${josa(nm(ids.at(-1)!), '이에요/예요')}.` : '모두 겹치는 것 같아요.');
                        }} />}
                        {d.ask === 'more' && <div className="quick" data-act="deep">
                          <button type="button" onClick={openChat}>{d.topics.includes(OPINION) ? '적어 드릴게요' : '있어요'}</button>
                          {(d.topics.some(t => t !== OPINION) || d.pics.length > 0) && <button type="button" disabled={!!handing} onClick={() => void sendAppeal(i, at, a.job, { ...d, text: '' }, a.option)}>없어요. 이대로 맡길게요</button>}
                        </div>}
                        {d.ask === 'topic' && <p className="quick-links deep-links">
                          {v.single && <button type="button" onClick={() => { closeAct(i); const slip = talk.msgs.slice(0, Math.max(at, 0)).findLast(x => x.by === 'stylist' && buyFrom(x.rows ?? [])); begin('private', '다른 후보와 비교해 주세요.', [], { pics: jobPics(liveJobs?.find(j => j.id === a.job), -1), buy: slip?.by === 'stylist' ? buyFrom(slip.rows ?? []) : undefined, cands: [{ pics: jobPics(liveJobs?.find(j => j.id === a.job), 0), kind: v.url || !live ? 'link' : 'photo', label: v.name, src: v.src, url: v.url, site: v.url ? hostOf(v.url) : undefined }], asking: 'cand', from: at }); }}>다른 후보와 비교하기</button>}
                          <button type="button" onClick={() => { closeAct(i); ask(`「${v.name}」${josa(v.name, '과/와')} 비슷하지만 가진 옷과 겹치지 않는 대안이 있을까요?`); }}>겹치지 않는 대안 묻기</button>
                        </p>}
                        <p className="quick-links">
                          {d.ask !== 'topic' && <button type="button" className="back" onClick={() => { closeAct(i, '볼 점을 다시 고를게요.'); askDeep(a.at, a.job, a.option); }}>← 볼 점 다시 고르기</button>}
                          <button type="button" className="quit" onClick={() => { closeAct(i); resume(at, '이전 의견 그대로 둘게요.'); }}>작업 그만두기</button>
                        </p>
                      </>;
                    }
                    if (a.kind === 'appeal') return res?.by === 'dept' && res.result?.type === 'shots'
                      ? <><AppealForm onSend={text => sendAppeal(i, at, a.job, text)} />
                        <p className="quick-links"><button type="button" className="quit" onClick={() => { closeAct(i); resume(at, '이전 의견 그대로 둘게요.'); }}>작업 그만두기</button></p></> : null;
                    if (a.kind === 'item') {
                      const it = wardrobe.find(w => w.id === a.item);
                      if (!it) return <p className="failed-why">옷을 찾지 못했어요.</p>;
                      const e0 = a.edit;
                      const pr = { clothes_id: it.id, seg: e0?.seg ?? it.seg, subtype: e0?.subtype ?? it.attrs?.subtype ?? '', name: e0?.name ?? it.name, image: '', option: e0?.option ?? it.option ?? '', attrs: e0?.attrs ?? it.attrs ?? {} } as PressingResult;
                      // 고친 내용 확인을 누르면 바로 바꾸지 않고 바뀌는 칸을 보여 확인을 받는다
                      return <><div className="press-edit-inline"><PressEditForm r={pr} toast={setNotice} submit="고친 내용 확인"
                        onSave={async e => {
                          const rows = itemChanges(it, e);
                          if (!rows.length) { closeAct(i, '바꿀 정보가 없어요.'); return stylistSays('바뀐 칸이 없어 그대로 두었어요.'); }
                          closeAct(i, '이렇게 고쳐 주세요.');
                          askAfter({ kind: 'itemOk', item: it.id, at: -1, edit: e }, '이렇게 고칠까요? 반영하면 옷장에도 바로 보여요.', undefined, detailStages(2), { rows });
                        }} /></div>
                        <p className="quick-links"><button type="button" className="back" onClick={() => { closeAct(i); begin('details', '다른 옷으로 고를게요.', []); }}>← 다른 옷 고르기</button>
                          <button type="button" className="quit" onClick={() => { closeAct(i, '정보는 그대로 둘게요.'); stylistSays('정보는 바꾸지 않았어요.'); }}>작업 그만두기</button></p></>;
                    }
                    if (a.kind === 'itemOk') {
                      const it = wardrobe.find(w => w.id === a.item);
                      const e = a.edit;
                      if (!it || !e) return null;
                      const rows = itemChanges(it, e);
                      return <>
                        <div className="quick" data-act={a.kind}>
                          <button type="button" className="slip-primary" onClick={async () => {
                            if (live) {
                              const r = await call(updateItem(it.id, { name: e.name, seg: e.seg, option: e.option, shop: it.shop, bought_at: it.bought_at, attrs: { ...e.attrs, subtype: e.subtype } }));
                              if (!r.ok) return;
                            }
                            closeAct(i, '옷장에 반영해 주세요.');
                            patch(t => ({ ...t, msgs: [...t.msgs, { by: 'stylist', at: now(), text: `「${e.name}」의 정보를 이렇게 바꿔 두었어요. 옷장에도 바로 보여요.`, rows }] }));
                          }}>옷장에 반영해 주세요</button>
                          <button type="button" onClick={() => { closeAct(i, '다시 고칠게요.'); askAfter({ kind: 'item', item: it.id, at: -1, edit: e }, '고칠 정보를 다시 적어 주세요.', undefined, detailStages(1)); }}>다시 고칠게요</button>
                        </div>
                        <p className="quick-links"><button type="button" className="quit" onClick={() => { closeAct(i, '정보는 그대로 둘게요.'); stylistSays('정보는 바꾸지 않았어요.'); }}>작업 그만두기</button></p>
                      </>;
                    }
                    // 코디 다시 맡기기: 같은 조건이면 전표를 되살려 확인만, 다른 조건이면 처음 물음부터 (2026-12-22 주인)
                    if (a.kind === 'again') return <>
                      <div className="quick" data-act={a.kind}>
                        <button type="button" onClick={() => { closeAct(i); origin.current = at; if (res) sameAgain(res, at); }}>같은 조건으로 다른 코디 추천받기</button>
                        <button type="button" onClick={() => { closeAct(i); origin.current = at; begin('atelier', '다른 조건으로 코디를 추천해 주세요.', []); }}>다른 조건으로 코디 추천받기</button>
                      </div>
                      <p className="quick-links"><button type="button" className="quit" onClick={() => { closeAct(i); resume(at, '다시 맡기지 않을게요.'); }}>작업 그만두기</button></p>
                    </>;
                    // 착용컷 다시 작업: 상품컷과 같은 결로 고칠 방법 → 고칠 점 → 확인, 아래 「작업 그만두기」 (2026-12-18)
                    if (a.kind === 'redo' && shot) return <>
                      <div className="quick" data-step="redo">
                        <button type="button" onClick={() => { closeAct(i, '이 착용컷을 다듬어 주세요.'); askAfter({ kind: 'fix', job: a.job, at: a.at, how: 'continue' }, '고칠 점을 적어 주세요.', undefined, redoStages(1, true)); }}>이 착용컷을 다듬어 주세요</button>
                        <button type="button" onClick={() => { closeAct(i, '같은 곳에서 새로 찍어 주세요.'); askAfter({ kind: 'fix', job: a.job, at: a.at, how: 'fresh' }, '고칠 점을 적어 주세요. 배경과 장소는 이 착용컷 그대로 둘게요.', undefined, redoStages(1, true)); }}>새로 찍어 주세요</button>
                      </div>
                      <p className="quick-links"><button type="button" className="quit" onClick={() => { closeAct(i); resume(at, '다시 맡기지 않을게요.'); }}>작업 그만두기</button></p>
                    </>;
                    // 상품컷 다시 작업: 수선과 같은 결로 고칠 사진 → 고칠 점 → 확인. 답 버튼 줄과 아래 「작업 그만두기」는 다른 물음과 같은 모양이다 (2026-12-18 주인)
                    if (a.kind === 'redo') return <>
                      <div className="quick" data-step="redo">
                        {(['fresh', 'continue'] as const).map(how => (base => <button key={how} type="button" onClick={() => { closeAct(i, `${base}${josa(base, '을/를')} 고쳐 주세요.`); askAfter({ kind: 'fix', job: a.job, at: a.at, how }, '고칠 점을 적어 주세요.', undefined, redoStages(1)); }}>{base}</button>)(redoBase(!!product?.repair, how)))}
                      </div>
                      <p className="quick-links"><button type="button" className="quit" onClick={() => { closeAct(i); resume(at, '다시 맡기지 않을게요.'); }}>작업 그만두기</button></p>
                    </>;
                    if (a.kind === 'fix') return null;
                    // 다시 작업의 확인 전표 (내용은 말풍선의 rows)
                    if (a.kind === 'redoOk') return <>
                      <div className="quick" data-act={a.kind}>
                        <button type="button" className="slip-primary" onClick={() => {
                          closeAct(i);
                          origin.current = at;
                          actFor(a.job, res).redo(a.how ?? 'continue', a.fix ?? '', shot ? 'photo' : 'product', '맡길게요.', a.shown);
                          origin.current = undefined;
                        }}>맡기기</button>
                        <button type="button" onClick={() => { closeAct(i, '고칠 점을 바꿀게요.'); if (a.shown) setAttach(a.shown); askAfter({ kind: 'fix', job: a.job, at: a.at, how: a.how }, '고칠 점을 다시 적어 주세요.', undefined, redoStages(1, shot)); }}>변경</button>
                      </div>
                      <p className="quick-links"><button type="button" className="quit" onClick={() => { closeAct(i); resume(at, '다시 맡기지 않을게요.'); }}>작업 그만두기</button></p>
                    </>;
                    // 예전 대화에 남은 구매 물음 (지금은 결과 카드에서 진열 · 찜을 바로 고른다)
                    if (a.kind === 'register') return <div className="quick" data-act={a.kind}>
                      <button type="button" onClick={() => { closeAct(i, '구매했어요.'); void finishProduct(at, a.job, 'apply'); }}>구매함</button>
                      <button type="button" onClick={() => { closeAct(i, '아직 구매하지 않았어요.'); void finishProduct(at, a.job, 'hold'); }}>구매 안 함</button>
                    </div>;
                    // 정보 수정: 실제 결과(맡김 작업의 결과)가 있으면 그 값으로, 예시는 카드의 값으로 서식을 채운다
                    const pr = (live?.jobs.find(j => j.id === a.job)?.result as PressingResult | undefined)
                      ?? (product ? { clothes_id: 0, seg: 'outer', name: product.title, image: '', option: '', attrs: {} } as PressingResult : undefined);
                    return pr ? <><div className="press-edit-inline"><PressEditForm r={pr} toast={setNotice}
                      onSave={async e => {
                        // 고친 칸을 아래 말풍선에 다시 보이고, 그 상품컷을 이어서 정하게 한다
                        const rows = itemChanges({ seg: pr.seg as Item['seg'], name: pr.name, option: pr.option ?? '', attrs: { ...pr.attrs, subtype: pr.subtype ?? '' } }, e);
                        if (!rows.length) { closeAct(i); return resume(at, '바꿀 정보가 없어요.'); }
                        if (live && a.job) { const r = await call(editPressingJob(a.job, e)); if (!r.ok) return; }
                        else patch(t => ({ ...t, msgs: t.msgs.map((x, j) => (j === at && x.by === 'dept' && x.result?.type === 'product' ? { ...x, result: { ...x.result, title: e.name } } : x)) }));
                        closeAct(i);
                        resume(at, '정보를 고쳤어요.', '이렇게 고쳐 두었어요. 이어서 정해 주세요.', rows);
                      }} /></div>
                      <p className="quick-links"><button type="button" className="quit" onClick={() => { closeAct(i); resume(at, '정보는 그대로 둘게요.'); }}>작업 그만두기</button></p></> : null;
                  })(m.act)}
                  {i === answerIdx && !chatOpen && answerNext(m, i)}
                  {/* 답한 물음: 버튼 줄을 흐리게 남기고 고른 버튼만 진하게 (누를 수 없다) */}
                  {m.picks && !m.sentAt && !(m.act && !m.act.done) && !(i === answerIdx && !chatOpen) && !(i === lastStylistIdx && i === talk.msgs.length - 1 && step) && <div className="quick" data-past>
                    {m.picks.opts.map((o, k) => <button key={k} type="button" disabled aria-pressed={m.picks!.on.includes(o)}>{o}</button>)}
                  </div>}
                  {i === lastStylistIdx && i === talk.msgs.length - 1 && step && <>
                    {/* 답 버튼 줄 끝에 다른 요청(바탕색 버튼), 아래 줄에는 작업 그만두기(작은 빨간 글자, 고른 내용이 있으면 확인 창)만.
                        마지막에 「요청 사항」을 묻는 일은 전할 말을 거기서 받으므로 다른 요청을 두지 않는다 (코디 평가는 궁금한 점에서 다른 요청을 쓴다) */}
                    {!textOnly && <div className="quick" data-step={step}>{quick()}{otherAsk && <button type="button" className="other-ask" onClick={openChat}>{talk.draft?.ask ? '직접 적기' : '다른 요청'}</button>}</div>}
                    <p className="quick-links">{(k => k && <button type="button" className="back" onClick={() => goBack(k)}>← 이전 단계로</button>)(prevAsk())}<button type="button" className="quit" onClick={() => void quit()}>작업 그만두기</button></p>
                  </>}
                  <time>{m.sentAt ?? m.at}</time>
                </div>
              )}
              {m.by === 'dept' && (
                <div className="dispatch" data-state={m.state}>
                  {/* 확인 전표 없이 바로 맡긴 것(고치기 · 다시 찍기)은 의뢰서를 확인 전표와 같은 서식으로 따로 보인다. 전표를 거친 것은 그 전표가 의뢰서다 */}
                  {!m.viaSlip && <div className="msg-stylist">
                    <div className="bubble">
                      <p><span className="line">{speak(`${DEPTS[m.dept].no} ${DEPTS[m.dept].ko}에 맡겼어요.`)}</span></p>
                      <SlipLook rows={m.ask} pics={slipPics(m)} shot={m.shot} />
                      <time>{m.sentAt ?? m.at}</time>
                    </div>
                  </div>}
                  {/* 결과 없이 실패한 의뢰: 까닭과 다시 맡기기 */}
                  {m.failed && <div className="msg-stylist"><div className="bubble" data-attn={(!m.retried && !ended(m, i)) || undefined}>
                    <Lines text={speak(`${DEPTS[m.dept].no} ${DEPTS[m.dept].ko}에서 준비하지 못했어요.`)} />
                    <p className="failed-why">{m.failed}</p>
                    {!m.retried && live?.status?.owner && m.job && (ended(m, i) ? reopenBtn(m, i) : <><RetryForm onRetry={memo => redoJob(() => retryAiJob(m.job!, memo), `다시 맡길게요.${memo ? `\n${memo}` : ''}`, m.job!)} others={[
                      ...(m.conflict ? [{ label: '옷 정보도 고치고 다시 맡기기', run: () => void redoJob(() => resolveConflictJob(m.job!), '요청대로 옷 정보도 고쳐서 다시 맡길게요.', m.job!) }] : []),
                    ]} />
                      {canQuit(m, i) && <p className="quick-links"><button type="button" className="quit" onClick={() => void quitResult(m, i)}>작업 그만두기</button></p>}</>)}
                    <time>{m.at}</time>
                  </div></div>}
                  {/* 준비 중: 작업실 직원이 하는 일 한 줄과 진행 막대 */}
                  {m.state !== 'done' && <div className="bubble reply-say work-say" data-state={m.state}>
                    {roomFace(m)}
                    <p className="from-room">{DEPTS[m.dept].no} {DEPTS[m.dept].ko}</p>
                    <p className="working-text"><b>{m.state === 'working' ? `${DEPTS[m.dept].staff}가 ${m.letter ? LETTER_DOING[m.letter] : DOING[m.dept]}` : `차례가 되면 ${DEPTS[m.dept].staff}가 바로 시작해요`}{m.state === 'working' && <span className="dots">···</span>}</b>
                      {m.state === 'working' && <small>{speak('보통 몇 분 걸려요')}</small>}</p>
                    {roomTrack(m)}
                  </div>}
                  {/* 편지로 답하는 일(코디 평가 · 옷장 점검)은 결과 카드가 없으므로 다 채운 진행 막대만 남기고, 답은 다음 말풍선으로 온다 */}
                  {m.state === 'done' && !m.result && m.letter && !m.failed && talk.msgs[i + 1]?.by === 'stylist' && !(x => x?.by === 'stylist' && x.failed)(talk.msgs[i + 1]) && <div className="bubble reply-say work-say" data-state="done">
                    {roomFace(m)}
                    <p className="from-room">{DEPTS[m.dept].no} {DEPTS[m.dept].ko}</p>
                    {roomTrack(m)}
                  </div>}
                  {m.state === 'done' && m.result && (r => <>
                    {/* 진행 막대(대기 중 · 작업 중 · 완료)는 결과와 떼어 작업실 직원의 회색 말풍선 하나로 둔다. 결과는 같은 직원이 이어 말하므로 얼굴을 다시 달지 않는다 (2026-12-18 주인) */}
                    {/* 확인 필요에서 고른 사진(picked)은 새로 준비한 일이 아니라 진행 말풍선을 두지 않는다 */}
                    {!m.picked && <div className="bubble reply-say work-say" data-state="done">
                      {roomFace(m)}
                      <p className="from-room">{DEPTS[m.dept].no} {DEPTS[m.dept].ko}</p>
                      {roomTrack(m)}
                    </div>}
                    {/* 결과와 다음에 할 일은 모두 말풍선 안에 보인다 (다음 일은 고른 후보에 맞춰 바뀐다) */}
                    {
                      <div className="bubble reply-say" data-attn={(r.type === 'review' && !r.redone && !r.ended) || undefined}>
                        <p className="letter-text">{sayOf(r, i).map((l, k) => <span key={k} className="line" data-warn={(r.type === 'review' && !r.redone && !r.ended && k === 0) || undefined}>{speak(l)}</span>)}</p>
                        <div className="inline-detail"><ResultCard r={r} round={m.round} items={items} wardrobe={wardrobe} act={cardAct(m, i)} next={settled(m, i) || ended(m, i) ? () => [] : nextCard(m, i)} /></div>
                        {/* 정할 버튼이 남아 있는 확인 필요 · 확인 대기 상품컷에는 말을 더 나눈 뒤에도 둔다. 아래에 묻는 중인 말풍선이 있으면 그쪽의 그만두기만 보인다 */}
                        {openRes(m, i) && canQuit(m, i) && (r.type === 'review' || r.type === 'product' || reopened.includes(resKey(m, i)) || i > talk.msgs.findLastIndex(x => x.by === 'me')) && !talk.draft && !talk.msgs.some((x, j) => j > i && x.by === 'stylist' && x.act && !x.act.done) && <p className="quick-links"><button type="button" className="quit" onClick={() => { if (r.type === 'verdict' || r.type === 'compare') { shut(m, i); setClosedRes(xs => [...xs, resKey(m, i)]); noBuy(); } else void quitResult(m, i); }}>{r.type === 'verdict' || r.type === 'compare' ? '안 살게요' : '작업 그만두기'}</button></p>}
                        {ended(m, i) && reopenBtn(m, i)}
                        {/* 진열 · 찜으로 정해 카드의 버튼을 거둔 상품컷만 글자 버튼으로 잇는다. 그 밖의 결과는 카드에 같은 버튼이 있다 */}
                        {settled(m, i) && (n => n && <button type="button" className="keep-btn" onClick={() => rework(n)}>{n.label}</button>)(reworkOf(m, i))}
                        <time>{m.at}</time>
                      </div>
                    }
                  </>)(m.result.type !== 'review' ? m.result : handing?.job != null && handing.job === m.job ? { ...m.result, redone: true, ...(handing.use ? { used: true } : {}) } : ended(m, i) ? { ...m.result, ended: true } : m.result)}
                </div>
              )}
              {m.by === 'card' && (
                <div className="msg-stylist">
                  {/* 고객 카드: 대화 · 부서 의뢰서와 다른 「카드」 모양. 머리에 무엇을 했는지, 몸에 바뀐 값 */}
                  <div className="bubble card-say" data-attn={(live && m.state === 'ask') || undefined}>
                    {(() => {
                      // 실제 연결은 의뢰의 카드 상태(내 정보의 「상담에서 알게 된 정보」 설정에 따라 물어보거나 바로 적는다), 예시는 바로 적기
                      const state = live ? m.state ?? 'applied' : m.undone ? 'undone' : 'applied';
                      const line = { ask: '내 정보에 적어 둘까요?', applied: '적어 둘게요', declined: '적지 않았어요', undone: '이전대로 되돌렸어요' }[state];
                      const undo = () => live ? m.job && void call(settleCardAction(m.job, 'undo'), '이전대로 되돌렸어요.') : undoNote(i);
                      return <>
                        <p className="card-head"><b>고객 카드</b><span>{speak(line)}</span>
                          {state === 'applied' && (!live || live.status?.owner) && <button type="button" onClick={undo}>되돌리기</button>}</p>
                        <dl className="card-rows">{m.changes.map(c => (
                          <div key={c.key + c.to}><dt>{PROFILE_LABEL[c.key]}</dt><dd>{c.add ? `+ ${showValue(c.key, c.to)}` : c.from ? <><s>{showValue(c.key, c.from)}</s> → {showValue(c.key, c.to)}</> : showValue(c.key, c.to)}</dd></div>
                        ))}</dl>
                        {state === 'ask' && m.job && <div className="quick" data-step="confirm">
                          <button type="button" className="slip-primary" onClick={() => void call(settleCardAction(m.job!, 'accept'), '내 정보에 적어 두었어요.')}>네, 적어 주세요</button>
                          <button type="button" onClick={() => void call(settleCardAction(m.job!, 'decline'))}>적지 않을게요</button>
                        </div>}
                      </>;
                    })()}
                    <time>{m.at}</time>
                  </div>
                </div>
              )}
              {m.by === 'typing' && <p className="typing">스타일리스트가 답장을 쓰고 있어요<span>···</span></p>}
            </li>
          </Fragment>))}
          {/* 일이 끝났으면(묻는 중 · 준비 중 · 답장 쓰는 중이 아니면) 다음에 맡길 일을 버튼으로 띄운다. 준비 중이면 기다린다는 말만 */}
          {talk.msgs.length > 0 && !talk.draft && lastMsg?.by !== 'typing' && !(lastMsg?.by === 'stylist' && lastMsg.act && !lastMsg.act.done) && !chatOpen && !handing && !talk.msgs.some((m, j) => j > talk.msgs.findLastIndex(x => x.by === 'me') && openRes(m, j)) && answerIdx < 0 && (talk.msgs.some(m => m.by === 'dept' && m.state !== 'done')
            ? null
            : <li className="msg msg-stylist next-start">{menuSaid(NEXT_ASK, <FlowMenu pick={k => { menuPick.current = k; begin(k, `${FLOWS[k].label} 부탁드려요.`, []); }} ask={openChat} />)}</li>)}
          {/* 직접 말하기: 쓰는 중인 내 말풍선. 사진 · 링크도 여기에 붙는다 */}
          {chatOpen && !phone && <li className="msg msg-me composing">
            {composeForm}
          </li>}
        </ol>
        <FeedJump feed={feed} onJump={() => { pinned.current = false; }} />

        {/* 핸드폰: 쓰는 칸은 늘 맨 아래에 둔다. 누르면 말풍선이 펼쳐진다 */}
        {phone && !guest && (chatOpen ? <div className="msg msg-me composing phone-compose">{composeForm}</div> : <div className="phone-ask">
          <button type="button" className="phone-icon" aria-label="사진 붙이기" onClick={() => { openChat(); pickPhoto(false); }}><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 8h3l2-2.5h6L17 8h3v11H4V8Zm8 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" /></svg></button>
          <button type="button" className="phone-say" onClick={openChat}>담당 스타일리스트에게 말씀해 주세요.</button>
        </div>)}

        {picker === 'sample' && <SamplePicker base={sampleBase} floor={sampleFloor} owned={new Set(wardrobe.filter(w => !w.hidden).map(w => sampleKeyOf(w.image)))} onDone={addSamples} onClose={() => setPicker(null)} />}
        {picker && picker !== 'sample' && <ListPicker wardrobe={wardrobe} items={items} onClose={() => setPicker(null)}
          onPick={it => {
            const a: Attach = { kind: 'item', label: nm(it.id) || it.name, src: items[it.id]?.img, id: it.id };
            if (picker === 'attach') { addAttach([a]); return setPicker(null); }
            answer('', x => ({ ...x, pick: { ...x.pick, [picker]: a } }), [a]);
          }} />}

        {/* 사진 · 링크는 입력 말풍선 아래 줄에서 붙인다 */}
        <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={onFile} />
      </main>
      <aside className="coord-dock" aria-label="Styling room" aria-hidden={!dockOn}><div className="dock-inner">
        <div className="dock-head"><span><button type="button" className="quiet" onClick={() => setDockOpen(false)}>접기</button></span></div>
        <>
          {/* 옷장 Styling room을 보기만 한다. 담고 빼는 것은 옷장에서 한다 */}
          <div className="board-stage dock-stage">
            {roomItems.length ? <LookBoard items={roomItems} onOpen={() => undefined} full plain />
              : <p className="board-empty">Styling room에 담긴 옷이 없어요.<br />옷장에서 골라 담아 주세요.</p>}
          </div>
          {talk.draft && dockExtras(talk.draft).length > 0 && <div className="board-chosen">{dockExtras(talk.draft).map((x, k) => <span key={k} className="board-chip board-extra"><i>없는 옷</i>{x.slot} · {x.name}</span>)}</div>}
          <button type="button" className="quiet ref-go" onClick={goWardrobe}>옷장에서 고르기</button>
        </>
      </div></aside>
      </>
    </div>
  );
}

/** 진행 막대의 선 아이콘 (32 칸, 선만). 대기 중은 의뢰서, 작업 중은 작업실 문의 표식과 같은 도구, 완료는 리본 상자 */
const TRACK_ICON: Record<Dept | 'sent' | 'done', React.ReactNode> = {
  sent: <><path d="M9 5h10l5 5v17H9z" /><path d="M19 5v5h5M12.5 15h8M12.5 19h8M12.5 23h5" /></>,
  pressing: <><path d="M4 24h23v-4c0-4-2.5-6.5-7-6.5h-7C8 13.5 4 18 4 24z" /><path d="M11 13.5V12c0-2.5 1.8-4 4.5-4H24v5.5" /><path d="M9 20h14" /></>,
  atelier: <><path d="M16 11.5c0-1.3.9-1.6 1.6-2.2a2.3 2.3 0 1 0-3.8-1.8" /><path d="M16 11.5L4.5 20.5c-.9.7-.4 2 .7 2h21.6c1.1 0 1.6-1.3.7-2z" /></>,
  studio: <><path d="M5 11h5l2-3h8l2 3h5v14H5z" /><circle cx="16" cy="17.5" r="4.5" /></>,
  private: <><circle cx="14" cy="14" r="7.5" /><path d="M19.5 19.5L26.5 26.5" /></>,
  done: <><path d="M6 14h20v12H6zM4.5 10h23v4h-23zM16 10v16" /><path d="M16 10c-1.5-3.5-6-4.5-6-1.8C10 10 13.5 10 16 10c2.5 0 6 0 6-1.8 0-2.7-4.5-1.7-6 1.8z" /></>,
};

/**
 * 의뢰 진행 막대: 대기 중 → 작업 중 → 완료 세 칸을 선으로 잇고, 지나온 칸까지 선을 채운다 (배달 앱의 진행 표시처럼).
 * 칸 아래에 맡긴 시각 · 시작한 시각을 적는다. 지금 칸의 점은 천천히 숨 쉰다.
 * 칸 위에는 그 단계의 선 아이콘(대기 중 의뢰서 · 작업 중 그 작업실의 도구 · 완료 상자)을 두고, 지금 칸만 진하게 보인다.
 * 대화창에서 시선을 뺏지 않도록 직원 그림 대신 아이콘으로 바꿨다(2026-12-17 주인)
 */
function JobTrack({ dept, state, sentAt, startAt, doneAt }: { dept: Dept; state: 'sent' | 'working' | 'done'; sentAt: string; startAt?: string; doneAt?: string }) {
  const now = state === 'done' ? 2 : state === 'working' ? 1 : 0;
  const steps: [string, string | undefined][] = [['대기 중', sentAt], ['작업 중', startAt], ['완료', doneAt]];
  return (
    <ol className="job-track" aria-label={`진행 상황: ${steps[now][0]}`} style={{ '--reached': now / 2 } as CSSProperties}>
      {steps.map(([label, at], k) => (
        <li key={label} data-on={k <= now || undefined} data-now={(k === now && state !== 'done') || undefined}>
          {((icon: keyof typeof TRACK_ICON) => <svg className="track-icon" data-icon={icon} viewBox="0 0 32 32" aria-hidden="true">{TRACK_ICON[icon]}</svg>)(k === 1 ? dept : k === 0 ? 'sent' : 'done')}
          <i aria-hidden="true" />
          <span>{label}</span>
          <time>{k <= now && at ? at : ' '}</time>
        </li>
      ))}
    </ol>
  );
}
