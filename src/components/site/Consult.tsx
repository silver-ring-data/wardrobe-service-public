'use client';
// 컨시어지 상담 시안 (최종 방향). 담당 스타일리스트와 편하게 대화하고, 정해진 일은 부서에 의뢰해 받아 온다.
// 참고한 것: 카카오톡 채널(바로연결 버튼 · 하단 메뉴 · 캐러셀 · 상담 가능 시간), Apple Messages for Business(목록 고르기 · 링크 미리보기),
// Stitch Fix(옷마다 남기는 피드백), Intercom(한 번 답한 값을 기억), Amazon Rufus(답 뒤에 이어서 할 말 제안).
// 결과물 카드와 옵션 서식은 ConsultParts.tsx. 예시 데이터만 쓰며 저장하지 않는다.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Item } from '@/lib/wardrobe';
import { LookBoard } from './LookBoard';
import { KEYS, readLS } from '@/components/wardrobe/storage';
import { STYLISTS, STYLIST_AXES, axisLabel, readStylist, sameStylist, type Stylist } from '@/lib/stylist';
import { DEPTS, InfoForm, KIND_NAME, Lines, NextHost, ResultCard, SHORT, ShotForm, resultPic, resultSay, resultTitle, type CardActions, type Dept, type Next, type Chosen, type ProtoItem, type Result } from './ConsultParts';

export type { ProtoItem } from './ConsultParts';

/** 첨부. 링크는 미리보기(제목 · 사진 · 주소)로, Styling room 코디는 작은 배치로 보인다 */
type Attach = { kind: 'photo' | 'link' | 'item' | 'look'; label: string; src?: string; site?: string; ids?: number[] };

type FlowKey = 'atelier' | 'studio' | 'private' | 'pressing' | 'repair';
type StepKind = 'scene' | 'base' | 'look' | 'source' | 'cand' | 'product' | 'shot' | 'info' | 'mine' | 'note';

/** 일마다 꼭 물을 것(need)과 원하면 더하는 것(opt). 꼭 물을 것만 하나씩 묻고, 더할 것은 확인할 때 버튼으로 권한다 */
const FLOWS: Record<FlowKey, { label: string; dept: Dept; need: StepKind[]; opt: StepKind[]; ex: string }> = {
  atelier: { label: '코디 추천', dept: 'atelier', need: ['scene'], opt: ['base'], ex: '토요일 데이트에 뭐 입을까요?' },
  studio: { label: '착샷', dept: 'studio', need: ['look'], opt: ['shot'], ex: '이 코디 입은 모습이 보고 싶어요' },
  private: { label: '구매 상담', dept: 'private', need: ['source'], opt: ['cand', 'product'], ex: '이 재킷 살까 말까 고민돼요' },
  pressing: { label: '새 옷 맡기기', dept: 'pressing', need: ['source'], opt: ['info'], ex: '새로 산 옷 등록해 주세요' },
  repair: { label: '수선', dept: 'pressing', need: ['mine', 'note'], opt: [], ex: '상품컷 색이 실제보다 어두워요' },
};
const FLOW_KEYS = Object.keys(FLOWS) as FlowKey[];
const QUESTION: Record<StepKind, string> = {
  scene: '어떤 자리에 입으세요? 여러 개 고르셔도 돼요.',
  base: '꼭 넣고 싶은 옷이 있으세요?',
  look: '어떤 코디를 입어 볼까요?',
  source: '어떤 옷인지 사진이나 링크로 보여 주세요.',
  cand: '함께 견줄 후보도 사진이나 링크로 보여 주세요. 최대 10개까지 받을게요.',
  product: '가격이나 특이사항이 있으면 적어 주세요. 예산도 좋아요.',
  shot: '어떻게 찍어 드릴까요? 지난번 조건으로 찍거나 새로 정하실 수 있어요.',
  info: '아시는 정보를 적어 주세요. 비워 두시면 사진을 보고 채워 드릴게요.',
  mine: '어떤 옷을 손봐 드릴까요?',
  note: '어떤 점을 고쳐 드릴까요? 편하게 적어 주세요.',
};
const OPT_LABEL: Partial<Record<StepKind, string>> = { base: '꼭 넣을 옷 더하기', shot: '촬영 조건 정하기', cand: '후보 더하기', product: '가격 · 메모 적기', info: '정보 더 적기' };
/** 더할 것 버튼을 눌렀을 때 내 말풍선에 남는 말 */
const OPT_SAY: Partial<Record<StepKind, string>> = { base: '꼭 넣고 싶은 옷이 있어요.', shot: '촬영 조건을 정할게요.', cand: '다른 후보도 있어요.', product: '가격이랑 메모를 적을게요.', info: '정보를 더 적을게요.' };
const SCENES: [string, string[]][] = [
  ['언제', ['출근', '주말', '저녁', '여행']],
  ['어디서', ['실내', '야외', '면접', '전시회', '결혼식', '데이트']],
  ['날씨', ['비', '추움', '더움']],
  ['분위기', ['단정하게', '편안하게', '화사하게']],
];

/** 의뢰 초안. asking은 확인 단계에서 고른 「더할 것」 */
type Draft = { flow: FlowKey; scene: string[]; pick: Partial<Record<'look' | 'base' | 'mine', Attach>>; cands: Attach[]; product?: string; shot?: string; info?: string; note?: string; asking?: StepKind };
const filled = (d: Draft, k: StepKind) =>
  k === 'scene' ? d.scene.length > 0 : k === 'source' ? d.cands.length > 0 : k === 'cand' ? false
  : k === 'product' ? !!d.product : k === 'shot' ? !!d.shot : k === 'info' ? !!d.info : k === 'note' ? !!d.note : !!d.pick[k as 'look'];
/** 맡긴 조건 한 줄: [항목, 대답] */
type AskRow = [string, string];
/** 확인 전표를 맡긴 뒤의 글: 바로 다음 부서 메시지의 작업실 이름으로 */
const sentLine = (msgs: Msg[], i: number) => { const d = msgs.slice(i + 1).find(x => x.by === 'dept'); return d?.by === 'dept' ? `${DEPTS[d.dept].no} ${DEPTS[d.dept].ko}에 맡겼어요.` : '맡겼어요.'; };
const PICK_LABEL: Record<string, string> = { look: '코디', base: '기준 옷', mine: '맡길 옷' };
/** 여쭤 모은 칸을 항목별 행으로 정리한다 (맡김 말풍선에 그대로 보인다) */
const askRows = (d: Draft): AskRow[] => ([
  ['상황', d.scene.join(' · ')],
  ...Object.entries(d.pick).map(([k, a]) => [PICK_LABEL[k] ?? k, a?.label ?? ''] as AskRow),
  d.cands.length > 1 ? ['후보', `${d.cands.length}개 · ${d.cands.map(c => c.label).join(' · ')}`] : ['판정할 옷', d.cands[0]?.label ?? ''],
  ['상품 정보', d.product ?? ''], ['촬영 조건', d.shot ?? ''], ['옷 정보', d.info ?? ''], ['요청', d.note ?? ''],
] as AskRow[]).filter(([, v]) => v);
const flowLabel = (d: Draft) => d.flow === 'private' && d.cands.length > 1 ? `구매 상담(후보 ${d.cands.length}개 비교)` : FLOWS[d.flow].label;

type Msg =
  | { by: 'me'; at: string; text: string; attach?: Attach[] }
  /** step이 있으면 그 칸을 묻는 말이고, 대화의 마지막 물음이면 아래에 바로 답하기 버튼이 붙는다 */
  | { by: 'stylist'; at: string; text: string; points?: string[]; rows?: AskRow[]; step?: StepKind | 'confirm'; sentAt?: string }
  | { by: 'dept'; at: string; dept: Dept; state: 'sent' | 'working' | 'done'; ask: AskRow[]; viaSlip?: boolean; result?: Result; round?: number; sentAt?: string; startAt?: string }
  | { by: 'typing'; at: string }
  /** 고객 카드 메모: 대화에서 알게 된 치수 · 취향. 동의를 받은 뒤 바뀌는 값을 보여 주고 적어 둘지 묻는다 */
  /** 대화 사이의 안내 한 줄 (예: 고객 카드에 적었어요) */
  /** 고객 카드에 적은 것: 스타일리스트가 짧게 알리고, 잘못 알아들었으면 되돌린다 */
  | { by: 'card'; at: string; changes: Change[]; undone?: boolean };

/** 부서가 준비하는 동안 하는 일 */
const DOING: Record<Dept, string> = { atelier: '코디를 고르고 있어요', studio: '착샷을 찍고 있어요', private: '꼼꼼히 살펴보고 있어요', pressing: '상품컷을 만들고 있어요' };
type Talk = { id: number; title: string; updated: string; unread?: boolean; msgs: Msg[]; draft?: Draft; started?: string; stylist?: Stylist };
/** n일 전 날짜(YYYY-MM-DD). 시안의 예시 상담 시작일에 쓴다 */
const daysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10); };
/** 상담 시작일 안내: 2026년 11월 27일 목요일 */
const dayLine = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' });

/** 고객 카드: 「내 정보」에 있는 칸. weight는 새로 더하는 칸이다 */
type ProfileKey = 'height' | 'weight' | 'top_size' | 'waist' | 'shoe' | 'moods' | 'avoid' | 'personal_color';
const PROFILE_LABEL: Record<ProfileKey, string> = { height: '키', weight: '몸무게', top_size: '상의 사이즈', waist: '허리', shoe: '신발', moods: '좋아하는 것', avoid: '피하는 것', personal_color: '퍼스널 컬러' };
const PROFILE_UNIT: Partial<Record<ProfileKey, string>> = { height: 'cm', weight: 'kg', waist: 'inch', shoe: 'mm' };
type Profile = Record<ProfileKey, string | string[]>;
const PROFILE_DEMO: Profile = { height: '163', weight: '55', top_size: 'S', waist: '26', shoe: '230', moods: ['단정한', '여리여리한'], avoid: ['짧은 기장', '핑크'], personal_color: '여름 쿨' };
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
  ['어서 오세요.', '어서 와.'], ['무엇을 도와드릴까요?', '뭘 도와줄까?'], ['말씀해 주시면', '말해 주면'], ['말씀해 주세요', '말해 줘'],
  ['여쭤볼게요', '물어볼게'], ['괜찮으시면', '괜찮으면'], ['마음에 드시면', '마음에 들면'], ['아시는', '아는'], ['비워 두시면', '비워 두면'],
  ['고르셔도', '골라도'], ['정하실 수', '정할 수'], ['입으세요?', '입어?'], ['있으세요?', '있어?'], ['괜찮으세요?', '괜찮아?'],
  ['보세요', '봐'], ['쓰세요', '써'], ['하세요', '해'], ['제가', '내가'], ['저한테', '나한테'],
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
    id: 11, started: daysAgo(1), title: '겨울 코디 착샷 비교', updated: '어제',
    msgs: [
      { by: 'stylist', at: '19:02', text: GREETING },
      { by: 'me', at: '19:03', text: '듀플 코트 코디랑 아이보리 재킷 코디, 착샷으로 비교해 주세요. 주말에 둘 중 하나 입으려고요.' },
      { by: 'stylist', at: '19:03', text: '착샷 비교로 102 포토 스튜디오에 맡겨 드릴게요. 이대로 괜찮으세요?', rows: [['코디', '듀플 코트 · 아이보리 재킷'], ['배경', '주말 거리'], ['요청', '둘 중 하나 고르기']], step: 'confirm', sentAt: '19:04' },
      { by: 'dept', at: '19:20', sentAt: '19:04', startAt: '19:06', viaSlip: true, dept: 'studio', state: 'done', ask: [['코디', '듀플 코트 · 아이보리 재킷'], ['배경', '주말 거리'], ['요청', '둘 중 하나 고르기']], result: {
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
      { by: 'dept', at: '14:31', dept: 'private', state: 'done', ask: [['판정할 옷', '브라운 레더 퍼 재킷'], ['상황', '면접 코디에 걸칠지']], result: {
        type: 'verdict', name: '브라운 레더 퍼 재킷', src: JACKETS.leather, verdict: 'think', price: '32만 원', material: '양가죽 · 안감 무톤', headline: '예쁘지만 지금은 겹쳐요',
        reason: '면접에는 겉옷 없이도 충분해요. 주말용으로는 잘 어울리지만 비슷한 레더 재킷이 이미 있어요.',
        dups: [{ id: 106, why: '같은 크롭 길이의 레더 재킷이라 쓰임이 겹쳐요.' }],
      } },
      { by: 'me', at: '14:41', text: '편안한 첫인상으로 착샷도 부탁드려요.' },
      { by: 'dept', at: '14:50', dept: 'studio', state: 'done', ask: [['코디', '편안한 첫인상'], ['모델', '얼굴 있는 AI 모델'], ['배경', '아이보리 스튜디오']], result: {
        type: 'photo', title: '편안한 첫인상 착샷', src: '/local-assets/demo/recent-boutique.jpg', ids: [13, 1, 33, 8], comment: '실내 조명 아래에서 단정하게 찍었어요. 플랫 슈즈라 걷는 자세도 자연스러워요.',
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
    id: 8, started: daysAgo(0), title: '레그워머 착샷', updated: '3시간 전',
    msgs: [
      { by: 'me', at: '10:00', text: '레그워머 넣은 겨울 코디로 착샷 부탁드려요.' },
      { by: 'dept', at: '10:15', dept: 'studio', state: 'done', ask: [['코디', '레그워머 겨울 코디'], ['배경', '카페'], ['시간', '노을']], result: {
        type: 'review', of: 'photo', title: '레그워머 겨울 착샷',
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
  if (/수선|다시 손질|손봐|색이 .*(어둡|밝)|상품컷.*(이상|다르|어둡)/.test(text)) return 'repair';
  // 「착샷 비교」는 구매 비교가 아니라 착샷 여러 장
  if (/착샷|입은 모습/.test(text) && /비교|견줘|나란히/.test(text)) return 'studio';
  if (/등록|맡길|맡겨|진열|새로 샀|샀어요/.test(text)) return 'pressing';
  if (/살까|사도 될|살지|구매|사려고|고민돼|비교/.test(text) || attach.some(a => a.kind === 'link')) return 'private';
  if (/착샷|입은 모습|입혀|사진으로 보여/.test(text)) return 'studio';
  if (/코디|뭐 입|입을|입고 싶|차림|조합/.test(text)) return 'atelier';
  return null;
}
/** 글에서 뽑을 수 있는 값은 미리 채워 다시 묻지 않는다 */
function draftFrom(flow: FlowKey, text: string, attach: Attach[]): Draft {
  const words = SCENES.flatMap(([, vs]) => vs).filter(v => v !== '비' && text.includes(v));
  if (/비\s?(와|온|오|가 와)/.test(text)) words.push('비');
  if (/추워|추운|쌀쌀/.test(text)) words.push('추움');
  if (/더워|더운/.test(text)) words.push('더움');
  if (/오전|아침/.test(text) && !words.includes('출근')) words.unshift('오전');
  if (/오후/.test(text)) words.unshift('오후');
  if (/토요일|일요일|주말/.test(text) && !words.includes('주말')) words.unshift('주말');
  const size = text.match(/\b(XS|S|M|L|XL|FREE|\d{2,3})\b/)?.[1];
  const price = text.match(/(\d+(?:\.\d+)?\s*만\s*원)/)?.[1];
  const color = ['블랙', '화이트', '아이보리', '베이지', '브라운', '네이비', '그레이', '카키', '핑크'].find(c => text.includes(c));
  const look = attach.find(a => a.kind === 'look');
  const opt = [color, size, price].filter(Boolean).join(' · ');
  return {
    flow, scene: [...new Set(words)], pick: look ? { look } : {},
    cands: attach.filter(a => a.kind === 'photo' || a.kind === 'link'),
    product: flow === 'private' && opt ? opt : undefined,
    info: flow === 'pressing' && opt ? opt : undefined,
    note: flow === 'repair' && /어둡|밝|다르|이상/.test(text) ? text : undefined,
  };
}

/** 사진 · 링크 예시 (후보를 더할 때마다 다음 것을 쓴다) */
const SOURCES: Attach[] = [
  { kind: 'photo', label: '카키 울 벨트 재킷', src: JACKETS.wool },
  { kind: 'link', label: '브라운 레더 퍼 재킷', src: JACKETS.leather, site: 'shop.example.com' },
  { kind: 'photo', label: '카키 코튼 필드 재킷', src: JACKETS.cotton },
];

function AttachView({ a, onRemove, wardrobe }: { a: Attach; onRemove?: () => void; wardrobe?: Item[] }) {
  const x = onRemove && <button type="button" className="x" aria-label="첨부 빼기" onClick={onRemove}>×</button>;
  // Styling room에서 맞춰 보낸 코디: 말풍선 안에 작은 배치로 보인다
  const look = a.kind === 'look' && a.ids && wardrobe ? a.ids.map(id => wardrobe.find(w => w.id === id)).filter((w): w is Item => !!w) : [];
  if (look.length) return <span className="look-attach"><span className="look-attach-board"><LookBoard items={look} onOpen={() => undefined} full /></span><small>{a.label}</small>{x}</span>;
  if (a.kind === 'link') return <span className="rich-link">{a.src && <img src={a.src} alt="" />}<span><b>{a.label}</b><small>↗ {a.site ?? a.label}</small></span>{x}</span>;
  return <span className={`tag tag-${a.kind}`}>{a.src && <img src={a.src} alt="" />}{a.label}{x}</span>;
}

/** 내 옷에서 고르기: 종류 탭과 사진 목록 (Apple Messages의 목록 고르기를 참고) */
const PICK_TABS: [string, string[]][] = [['상의', ['top']], ['하의', ['bottom']], ['원피스', ['dress']], ['아우터', ['outer']], ['신발', ['heels', 'casual']], ['가방', ['bigbag', 'minibag']], ['소품', ['jewel', 'belthat', 'scarfleg']]];
function ListPicker({ wardrobe, onPick, onClose, multi }: {
  wardrobe: Item[]; onPick: (it: Item) => void; onClose: () => void;
  /** 여러 벌 담기(Styling room): 고른 옷을 표시하고, 다 고르면 담는다 */
  multi?: { selected: number[]; onDone: (ids: number[]) => void };
}) {
  const [tab, setTab] = useState(0);
  const [sel, setSel] = useState<number[]>(multi?.selected ?? []);
  const list = wardrobe.filter(w => PICK_TABS[tab][1].includes(w.seg) && w.image).slice(0, 18);
  const pick = (w: Item) => multi ? setSel(xs => xs.includes(w.id) ? xs.filter(x => x !== w.id) : [...xs, w.id]) : onPick(w);
  return (
    <div className="picker" role="dialog" aria-label="내 옷에서 고르기">
      <div className="picker-head"><b>{multi ? 'Styling room에 담을 옷' : '내 옷에서 고르기'}</b>
        <span>{multi && <button type="button" className="button primary" onClick={() => multi.onDone(sel)}>{sel.length}벌 담기</button>}<button type="button" className="quiet" onClick={onClose}>닫기</button></span>
      </div>
      <div className="picker-tabs">{PICK_TABS.map(([name], i) => <button key={name} type="button" aria-pressed={i === tab} onClick={() => setTab(i)}>{name}</button>)}</div>
      <ul className="picker-grid">
        {list.map(w => <li key={w.id}><button type="button" aria-pressed={multi ? sel.includes(w.id) : undefined} onClick={() => pick(w)}><img src={'/local-assets/' + w.image} alt="" /><span>{SHORT[w.id] ?? w.name}</span></button></li>)}
      </ul>
    </div>
  );
}

export function Consult({ items, wardrobe }: { items: Record<number, ProtoItem>; wardrobe: Item[] }) {
  const [talks, setTalks] = useState(TALKS);
  // 고객 카드와 저장 동의. 동의 전에는 처음 한 번 묻고, 동의하지 않으면 그 상담 안에서만 참고한다
  const [profile, setProfile] = useState<Profile>(PROFILE_DEMO);
  // 「내 정보」의 「상담에서 알게 된 정보 저장」 설정. 꺼져 있으면 적지도 묻지도 않는다
  const [consent, setConsent] = useState(true);
  const [recent, setRecent] = useState<ProfileKey[]>([]);
  const [cardOpen, setCardOpen] = useState(false);
  // 기본 담당은 「내 정보」에서 정하고, 상담마다 바꿀 수 있다
  // 기본 담당은 「내 정보」에서 정한다(profile의 stylist). 상담마다 머리에서 바꿀 수 있다
  const [baseStylist, setBaseStylist] = useState<Stylist>(STYLISTS[0]);
  /* eslint-disable-next-line react-hooks/set-state-in-effect -- 마운트 후 저장값 복원 */
  useEffect(() => { const p = readLS<{ stylist?: unknown; consult_memory?: boolean }>(KEYS.profile, {}); setBaseStylist(readStylist(p.stylist)); setConsent(p.consult_memory !== false); }, []);
  const [stylistOpen, setStylistOpen] = useState(false);
  const [openId, setOpenId] = useState(9);
  // Styling room은 옷장의 것 하나다. 컨시어지에서는 칸으로 두지 않고, 코디가 필요한 순간에 시트로 연다
  const [room, setRoom] = useState<number[]>([13, 1, 33, 8]);
  const [sheet, setSheet] = useState(false);
  // 시트를 연 까닭: 착샷을 옷 바꿔 다시 찍으려고 열었으면 보내기가 착샷 의뢰가 된다
  const [sheetFor, setSheetFor] = useState<'reshoot' | null>(null);
  const [tag, setTag] = useState<Dept | null>(null);
  // 자료 서랍: 평소에는 닫혀 있고, 답장 속 사진이나 머리의 「자료」를 누르면 오른쪽에 펼친다. 숫자는 펼쳐 보일 결과의 대화 위치
  const [drawer, setDrawer] = useState(false);
  const [menu, setMenu] = useState(false);
  const [more, setMore] = useState(false);
  const [picker, setPicker] = useState<'base' | 'mine' | 'room' | null>(null);
  const [text, setText] = useState('');
  const [attach, setAttach] = useState<Attach[]>([]);
  const [scenePick, setScenePick] = useState<string[]>([]);
  const [memo, setMemo] = useState({ price: '', note: '' });
  const [shotOpen, setShotOpen] = useState(false);
  // 한 번 정한 촬영 조건은 기억해 두었다가 다음에 「지난번처럼」으로 권한다 (Intercom의 속성 저장을 참고)
  const [lastShot, setLastShot] = useState('얼굴 있는 AI 모델 · 청순 · 아이보리 스튜디오');
  const feed = useRef<HTMLOListElement>(null);
  const talk = talks.find(t => t.id === openId)!;
  const st = talk.stylist ?? baseStylist;
  /** 담당의 말투로 말한다 */
  const speak = (t: string) => st.tone === 'casual' ? casual(t) : t;
  const setTalkStylist = (x: Stylist) => patch(t => ({ ...t, stylist: { mark: x.mark, tone: x.tone, field: x.field, fit: x.fit, tries: x.tries, budget: x.budget } }));
  const roomItems = room.map(id => wardrobe.find(w => w.id === id)).filter((x): x is Item => !!x);
  const roomLook: Attach | undefined = roomItems.length ? { kind: 'look', label: `Styling room 코디 ${roomItems.length}벌`, ids: roomItems.map(it => it.id) } : undefined;

  // 상담을 열면 맨 아래에서 바로 시작한다(위에서 굴러 내려오지 않게). 사진이 늦게 뜨며 높이가 늘어도
  // 사용자가 위로 올려 보기 전까지는 맨 아래에 붙여 둔다. 새 말이 오면 부드럽게 내려간다.
  const pinned = useRef(true);
  useLayoutEffect(() => {
    const el = feed.current;
    if (!el) return;
    pinned.current = true;
    el.scrollTop = el.scrollHeight;
    const stick = () => { if (pinned.current) el.scrollTop = el.scrollHeight; };
    // 사용자가 직접 위로 올릴 때만 풀고(휠 · 키), 다시 맨 아래로 내려오면 붙인다.
    // scroll 이벤트만으로 판단하면 높이가 늘어난 직후의 이벤트에 잘못 풀린다
    const onScroll = () => { if (el.scrollHeight - el.scrollTop - el.clientHeight < 40) pinned.current = true; };
    const onWheel = (e: WheelEvent) => { if (e.deltaY < 0) pinned.current = false; };
    const onKey = (e: KeyboardEvent) => { if (['ArrowUp', 'PageUp', 'Home'].includes(e.key)) pinned.current = false; };
    // 사진이 뜨거나 버튼 줄이 늦게 그려져 말 높이가 바뀌어도 맨 아래에 붙여 둔다
    const ro = new ResizeObserver(stick);
    Array.from(el.children).forEach(c => ro.observe(c));
    el.addEventListener('load', stick, true);
    el.addEventListener('scroll', onScroll);
    el.addEventListener('wheel', onWheel, { passive: true });
    el.addEventListener('keydown', onKey);
    return () => { ro.disconnect(); el.removeEventListener('load', stick, true); el.removeEventListener('scroll', onScroll); el.removeEventListener('wheel', onWheel); el.removeEventListener('keydown', onKey); };
  }, [openId]);
  // 같은 상담에 새 말이 붙었을 때만 부드럽게 내려간다 (상담을 바꾼 것은 위에서 바로 맨 아래로 맞춘다)
  const seen = useRef({ id: openId, n: talk.msgs.length });
  useEffect(() => {
    const grew = seen.current.id === openId && talk.msgs.length > seen.current.n;
    seen.current = { id: openId, n: talk.msgs.length };
    if (grew) feed.current?.scrollTo({ top: feed.current.scrollHeight, behavior: 'smooth' });
  }, [openId, talk.msgs.length]);

  const now = () => new Date().toTimeString().slice(0, 5);
  const patch = (f: (t: Talk) => Talk) => setTalks(ts => ts.map(t => t.id === openId ? f(t) : t));
  const open = (id: number) => { setOpenId(id); setTag(null); setStylistOpen(false); setDrawer(false); setMenu(false); setPicker(null); setSheet(false); setText(''); setAttach([]); setTalks(ts => ts.map(t => t.id === id ? { ...t, unread: false } : t)); };
  const newTalk = () => { const id = Math.max(...talks.map(t => t.id)) + 1; setTalks(ts => [{ id, title: '새 상담', updated: '방금', msgs: [] }, ...ts]); open(id); };
  const greet = (t: Talk, at: string): Msg[] => t.msgs.length ? [] : [{ by: 'stylist', at, text: GREETING }];
  /** 첫 말을 건넨 날을 상담 시작일로 둔다 */
  const since = (t: Talk) => t.started ?? daysAgo(0);
  const titled = (t: Talk, s: string) => t.title === '새 상담' && s ? s.slice(0, 18) : t.title;
  /** 상담 제목은 다시 찾을 때 떠올릴 말로 짓는다 (예: 출근 코디 상담). 첫 문장은 대화에 그대로 남는다 */
  const OCCASIONS = ['출근', '면접', '주말', '저녁', '여행', '전시회', '결혼식', '데이트'];
  const topic = (d: Draft) => d.flow === 'atelier' ? `${d.scene.find(x => OCCASIONS.includes(x)) ?? ''} 코디 상담`.trim()
    : d.flow === 'studio' ? '착샷 상담' : d.flow === 'private' ? `${d.cands[0]?.label ?? ''} 구매 상담`.trim()
    : d.flow === 'pressing' ? '새 옷 맡기기' : '수선 상담';
  const autoTitle = (t: Talk, d: Draft) => t.title === '새 상담' || /^(코디 상담|구매 상담)$/.test(t.title) ? topic(d) : t.title;

  /** 초안의 다음 물음: 고른 「더할 것」 → 꼭 필요한 빈 칸 → 확인 */
  const nextAsk = (d: Draft, at: string): Msg => {
    if (d.asking) return { by: 'stylist', at, text: QUESTION[d.asking], step: d.asking };
    const miss = FLOWS[d.flow].need.find(k => !filled(d, k));
    if (miss) return { by: 'stylist', at, text: QUESTION[miss], step: miss };
    const dept = DEPTS[FLOWS[d.flow].dept];
    return { by: 'stylist', at, text: `${flowLabel(d)}${d.flow === 'studio' ? '을' : '으로'} ${dept.no} ${dept.ko}에 맡겨 드릴게요. 이대로 괜찮으세요?`, rows: askRows(d), step: 'confirm' };
  };
  const begin = (flow: FlowKey, said: string, att: Attach[], seed?: Partial<Draft>, memo: Msg[] = []) => {
    const at = now();
    const d = { ...draftFrom(flow, said, att), ...seed };
    patch(t => ({ ...t, updated: '방금', title: autoTitle(t, d), draft: d,
      started: since(t), msgs: [...greet(t, at), ...t.msgs.filter(m => m.by !== 'typing'), { by: 'me', at, text: said, attach: att.length ? att : undefined }, ...memo, nextAsk(d, at)] }));
  };
  /** 물음에 답한다: 내 말풍선으로 답을 남기고 다음 물음으로 */
  const answer = (said: string, change: (d: Draft) => Draft, att?: Attach[]) => {
    const at = now();
    patch(t => {
      if (!t.draft) return t;
      // 답하면 고른 「더할 것」은 끝난다. 이번 답이 새로 「더할 것」을 고른 경우만 남는다
      const d = change({ ...t.draft, asking: undefined });
      return { ...t, draft: d, title: autoTitle(t, d), msgs: [...t.msgs, { by: 'me', at, text: said, attach: att }, nextAsk(d, at)] };
    });
    setPicker(null); setScenePick([]); setShotOpen(false);
  };
  const submit = () => {
    const at = now();
    if (talk.draft?.shot) setLastShot(talk.draft.shot);
    patch(t => {
      if (!t.draft) return t;
      const f = FLOWS[t.draft.flow];
      const round = f.dept === 'atelier' ? t.msgs.filter(m => m.by === 'dept' && m.dept === 'atelier').length + 1 : undefined;
      return { ...t, draft: undefined, msgs: [...t.msgs.map((x, j) => j === t.msgs.length - 1 && x.by === 'stylist' && x.step === 'confirm' ? { ...x, sentAt: at } : x), { by: 'dept', at, viaSlip: true, dept: f.dept, state: 'sent', ask: askRows(t.draft).length ? askRows(t.draft) : [['맡긴 일', f.label]], round }] };
    });
  };
  const plain = () => patch(t => ({ ...t, draft: undefined, msgs: [...t.msgs, { by: 'me', at: now(), text: '말로만 답해 주세요.' }, { by: 'typing', at: now() }] }));

  /** 지금 답을 기다리는 칸: 마지막 말이 스타일리스트의 물음이면 그 칸 */
  const lastMsg = talk.msgs.at(-1);
  const step = talk.draft && lastMsg?.by === 'stylist' ? lastMsg.step : undefined;

  /** 입력 칸에서 보내기. 묻는 중인 칸이 글로 답할 수 있는 칸이면 답으로 받는다 */
  const sendText = () => {
    const said = text.trim();
    if (!said && !attach.length) return;
    setText(''); setAttach([]); setMenu(false);
    if (step === 'note') return answer(said, d => ({ ...d, note: said }));
    if (step === 'scene' && said) return answer(said, d => ({ ...d, scene: [said] }));
    if (step === 'product' && said) return answer(said, d => ({ ...d, product: said }));
    if (step === 'info' && said) return answer(said, d => ({ ...d, info: said }));
    if ((step === 'source' || step === 'cand') && attach.length) return answer(said || '이 옷이에요.', d => ({ ...d, cands: [...d.cands, ...attach] }), attach);
    const changes = consent ? findChanges(said, profile) : [];
    if (changes.length) saveProfile(changes);
    const memo: Msg[] = changes.length ? [{ by: 'card', at: now(), changes }] : [];
    const flow = guessFlow(said, attach);
    if (flow) return begin(flow, said, attach, undefined, memo);
    const at = now();
    patch(t => ({ ...t, updated: '방금', title: titled(t, said), draft: undefined, started: since(t), msgs: [...greet(t, at), ...t.msgs.filter(m => m.by !== 'typing'), { by: 'me', at, text: said, attach: attach.length ? attach : undefined }, ...memo, { by: 'typing', at }] }));
  };
  const saveProfile = (cs: Change[]) => {
    setProfile(p => { const n = { ...p }; for (const c of cs) n[c.key] = c.add ? [...(p[c.key] as string[]), c.to] : c.to; return n; });
    setRecent(cs.map(c => c.key));
  };
  /** 잘못 알아들었을 때: 적은 값을 이전 값으로 되돌린다 */
  const undoNote = (i: number) => {
    const m = talk.msgs[i];
    if (m?.by !== 'card') return;
    const cs = m.changes;
    setProfile(p => { const n = { ...p }; for (const c of cs) n[c.key] = c.add ? (p[c.key] as string[]).filter(v => v !== c.to) : c.from ?? ''; return n; });
    setRecent([]);
    patch(t => ({ ...t, msgs: t.msgs.map((x, j) => j === i && x.by === 'card' ? { ...x, undone: true } : x) }));
  };

  const openRoom = (ids?: number[], purpose: 'reshoot' | null = null) => { if (ids) setRoom(ids); setSheet(true); setSheetFor(purpose); setPicker(null); };
  const stylistSays = (s: string) => patch(t => ({ ...t, msgs: [...t.msgs, { by: 'stylist', at: now(), text: s }] }));
  // 결과물 카드에서 하는 일
  const act: CardActions = {
    // 옷마다 남긴 피드백은 아틀리에에 다음 차수로 바로 전한다 (Stitch Fix의 옷별 피드백을 참고)
    feedback: (id, how, why) => {
      const at = now();
      const said = `「${SHORT[id] ?? items[id]?.name}」 ${how === 'swap' ? '다른 걸로 바꿔 주세요' : '빼 주세요'}${why ? ` (${why}이 아쉬워요)` : ''}`;
      patch(t => ({ ...t, msgs: [...t.msgs, { by: 'me', at, text: said }, { by: 'dept', at, dept: 'atelier', state: 'sent', ask: [['고칠 점', said]], round: t.msgs.filter(m => m.by === 'dept' && m.dept === 'atelier').length + 1 }] }));
    },
    edit: ids => openRoom(ids),
    reshoot: ids => openRoom(ids, 'reshoot'),
    say: stylistSays,
    redo: (how, fix, of) => {
      const at = now();
      const dept: Dept = of === 'photo' ? 'studio' : 'pressing';
      if (how === 'use') return patch(t => ({ ...t, msgs: [...t.msgs, { by: 'me', at, text: '이 사진으로 쓸게요.' }, { by: 'stylist', at, text: of === 'photo' ? '이 사진으로 정리해 드렸어요. 룩북에 저장하실 수 있어요.' : '이 상품컷으로 정리했어요. 정보를 확인하시면 진열해 드릴게요.' }] }));
      const said = how === 'continue' ? `이 사진을 바탕으로 고쳐 주세요.${fix ? `\n${fix}` : ''}` : `처음부터 다시 부탁드려요.${fix ? `\n${fix}` : ''}`;
      patch(t => ({ ...t, msgs: [...t.msgs, { by: 'me', at, text: said }, { by: 'dept', at, dept, state: 'sent', ask: [['방법', how === 'continue' ? '이 사진으로 이어서' : '처음부터 다시'], ...(fix ? [['고칠 점', fix.replace(/\n/g, ' · ')] as AskRow] : [])] }] }));
    },
  };

  /** 아직 안 산 후보를 기준 옷으로 넣어 코디 추천을 시작한다 */
  const withCandidate = (name: string, src: string) =>
    begin('atelier', `「${name}」으로 코디 추천해 주세요.`, [], { pick: { base: { kind: 'item', label: `${name} (아직 안 산 옷)`, src } } });
  const looks = talk.msgs.flatMap(m => m.by === 'dept' && m.result?.type === 'look' ? [{ round: m.round, look: m.result.looks[0] }] : []);
  const lastLook = looks.at(-1);
  const lastLookAttach: Attach | undefined = lastLook ? { kind: 'look', label: `받은 코디 · ${lastLook.round ?? ''}차 ${lastLook.look.title}`, ids: lastLook.look.ids } : undefined;
  /** 사용자가 직접 하는 말을 대화에 남기고 스타일리스트가 답을 쓰게 한다 */
  const askPlain = (said: string) => patch(t => ({ ...t, msgs: [...t.msgs, { by: 'me', at: now(), text: said }, { by: 'typing', at: now() }] }));
  /** 아직 안 산 옷을 샀을 때: 링크를 들고 새 옷 맡기기를 시작한다 */
  const bought = (name: string, src: string) => begin('pressing', `「${name}」 샀어요. 옷장에 넣어 주세요.`, [{ kind: 'link', label: name, src, site: 'shop.example.com' }]);
  const HOLD = 'Hold(고민 중인 옷)에 두기';
  /**
   * 결과마다 「다음에 할 일」. 첫 번째가 스타일리스트의 추천이고, 판정에 따라 순서가 바뀐다.
   * (Amazon Rufus의 이어서 할 말 제안을 결과 카드의 버튼 줄로 합쳤다)
   */
  const nextFor = (r: Result) => (sel?: Chosen): Next[] => {
    const look = sel?.look;
    switch (r.type) {
      case 'look': return look ? [
        { label: '이 코디로 착샷 보기', run: () => begin('studio', `「${look.title}」으로 착샷 보고 싶어요.`, [], { pick: { look: { kind: 'look', label: look.title, ids: look.ids } } }) },
        { label: '직접 고쳐 보기', run: () => openRoom(look.ids) },
        { label: '룩북에 저장', run: () => {}, done: '룩북에 담았어요' },
      ] : [];
      case 'photo': return [
        { label: '룩북에 저장', run: () => {}, done: '룩북에 담았어요' },
        ...(r.ids?.length ? [{ label: '옷 바꿔서 다시 찍기', run: () => openRoom(r.ids, 'reshoot') }] : []),
        { label: '다른 배경으로 다시 찍기', run: () => begin('studio', '다른 배경으로 다시 찍어 주세요.', [], { pick: { look: { kind: 'look', label: r.title } }, asking: 'shot' }) },
      ];
      case 'verdict': {
        const coord: Next = { label: '이 옷으로 코디 추천받기', run: () => withCandidate(r.name, r.src) };
        const compare: Next = { label: '다른 후보와 비교하기', run: () => begin('private', '다른 후보와 비교해 주세요.', [], { cands: [{ kind: 'link', label: r.name, src: r.src }], asking: 'cand' }) };
        const hold: Next = { label: HOLD, run: () => {}, done: 'Hold에 두었어요' };
        return r.verdict === 'buy' ? [{ label: '샀어요 · 옷장에 맡기기', run: () => bought(r.name, r.src) }, coord, hold]
          : r.verdict === 'think' ? [coord, compare, hold]
          : [{ label: '비슷한 대안 물어보기', run: () => askPlain('비슷하지만 가진 옷과 겹치지 않는 대안이 있을까요?') }, compare];
      }
      case 'shots': {
        const s = r.shots[sel?.index ?? r.pick];
        return [
          { label: '이 착샷 룩북에 저장', run: () => {}, done: '룩북에 담았어요' },
          ...(s.ids?.length ? [{ label: '이 코디로 옷 바꿔 다시 찍기', run: () => openRoom(s.ids, 'reshoot') }] : []),
          { label: '다른 배경으로 다시 찍기', run: () => begin('studio', `「${s.title}」을 다른 배경으로 다시 찍어 주세요.`, [], { pick: { look: { kind: 'look', label: s.title } }, asking: 'shot' }) },
        ];
      }
      case 'compare': {
        const o = r.options[sel?.index ?? r.pick];
        return [
          { label: '추천 후보로 코디 추천받기', run: () => withCandidate(o.name, o.src) },
          { label: '샀어요 · 옷장에 맡기기', run: () => bought(o.name, o.src) },
          { label: HOLD, run: () => {}, done: 'Hold에 두었어요' },
        ];
      }
      case 'product': return [
        { label: '진열에 걸기', run: () => {}, done: '진열했어요' },
        { label: '정보 고치기', run: () => stylistSays('바꿀 정보를 말씀해 주세요. 예: 소재는 아크릴이에요.') },
        { label: '수선 맡기기', run: () => begin('repair', '상품컷을 다시 손질해 주세요.', [], { pick: { mine: { kind: 'item', label: r.title, src: r.src } } }) },
      ];
      case 'review': return [];
    }
  };

  // 받은 자료: 최신이 위. 같은 부서의 코디 차수(1차 · 2차)는 한 줄로 묶어 최신 차수를 보인다
  const papers = (() => {
    const out: { i: number; r: Result; round?: number; dept: Dept; at: string; count: number }[] = [];
    talk.msgs.forEach((m, i) => {
      if (m.by !== 'dept' || !m.result) return;
      const same = m.result.type === 'look' ? out.find(o => o.r.type === 'look' && o.dept === m.dept) : undefined;
      if (same) Object.assign(same, { i, r: m.result, round: m.round, at: m.at, count: same.count + 1 });
      else out.push({ i, r: m.result, round: m.round, dept: m.dept, at: m.at, count: 1 });
    });
    return out.sort((a, b) => b.i - a.i);
  })();
  const TAB_ORDER: Dept[] = ['atelier', 'studio', 'private', 'pressing'];
  const shown = tag ? papers.filter(p => p.dept === tag) : papers;
  const jump = (i: number) => feed.current?.querySelector(`[data-i="${i}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });

  /** 물음 아래 바로 답하기 버튼 (카카오톡 채널의 바로연결 버튼을 참고) */
  const quick = () => {
    if (!step || !talk.draft) return null;
    const d = talk.draft;
    const skip = FLOWS[d.flow].opt.includes(step as StepKind) && <button type="button" onClick={() => answer('괜찮아요.', x => x)}>건너뛰기</button>;
    const nextSource = SOURCES[d.cands.length % SOURCES.length];
    switch (step) {
      case 'confirm': {
        const opts = FLOWS[d.flow].opt.filter(k => !filled(d, k) && !(k === 'cand' && d.cands.length >= 10));
        return <>
          <button type="button" className="slip-primary" onClick={submit}>이대로 맡길게요</button>
          <span className="slip-links">
            {opts.map(k => <button key={k} type="button" onClick={() => answer(OPT_SAY[k]!, x => ({ ...x, asking: k }))}>{OPT_LABEL[k]}</button>)}
            <button type="button" onClick={plain}>말로만 답해 주세요</button>
          </span>
        </>;
      }
      case 'scene': return (
        <div className="scene-quick">
          {SCENES.map(([g, vs]) => <div key={g}><span>{g}</span>{vs.map(v => <button key={v} type="button" aria-pressed={scenePick.includes(v)} onClick={() => setScenePick(xs => xs.includes(v) ? xs.filter(x => x !== v) : [...xs, v])}>{v}</button>)}</div>)}
          <div><span /><button type="button" className="strong" disabled={!scenePick.length} onClick={() => answer(scenePick.join(' · '), x => ({ ...x, scene: scenePick }))}>다 골랐어요</button></div>
        </div>
      );
      case 'look': return <>
        <button type="button" onClick={() => openRoom()}>Styling room에서 맞추기</button>
        {lastLookAttach && <button type="button" onClick={() => answer('', x => ({ ...x, pick: { ...x.pick, look: lastLookAttach } }), [lastLookAttach])}>{lastLookAttach.label}</button>}
        <button type="button" onClick={() => answer('룩북의 「갤러리 오후」로 할게요.', x => ({ ...x, pick: { ...x.pick, look: { kind: 'look', label: '룩북 · 갤러리 오후' } } }))}>룩북에서 고르기</button>
      </>;
      case 'source': case 'cand': return <>
        <button type="button" onClick={() => answer('', x => ({ ...x, cands: [...x.cands, { ...nextSource, kind: 'photo' }] }), [{ ...nextSource, kind: 'photo', site: undefined }])}>사진 올리기</button>
        <button type="button" onClick={() => answer('', x => ({ ...x, cands: [...x.cands, { ...nextSource, kind: 'link', site: 'shop.example.com' }] }), [{ ...nextSource, kind: 'link', site: 'shop.example.com' }])}>링크 붙이기</button>
        {step === 'cand' && skip}
      </>;
      case 'mine': case 'base': return <>
        {step === 'base' && <button type="button" onClick={() => openRoom()}>Styling room에서 맞추기</button>}
        <button type="button" onClick={() => setPicker(step)}>내 옷에서 고르기</button>
        {skip}
      </>;
      case 'product': return (
        <div className="prod-quick">
          <label>가격<input value={memo.price} onChange={e => setMemo(m => ({ ...m, price: e.target.value }))} placeholder="32만 원" /></label>
          <label className="wide">특이사항 · 예산<input value={memo.note} onChange={e => setMemo(m => ({ ...m, note: e.target.value }))} placeholder="출근용으로 하나만 / 예산 30만 원" /></label>
          <button type="button" className="strong" disabled={!memo.price && !memo.note} onClick={() => { const v = [memo.price, memo.note].filter(Boolean).join(' · '); setMemo({ price: '', note: '' }); answer(v, x => ({ ...x, product: v })); }}>붙이기</button>
          {skip}
        </div>
      );
      case 'shot': return shotOpen
        ? <ShotForm onDone={v => answer(v, x => ({ ...x, shot: v }))} />
        : <>
          <button type="button" className="strong" onClick={() => answer(`지난번처럼 찍어 주세요. (${lastShot})`, x => ({ ...x, shot: lastShot }))}>지난번처럼 · {lastShot}</button>
          <button type="button" onClick={() => setShotOpen(true)}>새로 정하기</button>
          {skip}
        </>;
      case 'info': return <InfoForm shop={d.cands.find(c => c.site)?.site} onDone={v => answer(v, x => ({ ...x, info: v }))} />;
      default: return null;
    }
  };
  /** 시트에서 맞춘 코디를 보낸다: 코디를 묻는 중이면 그 답으로, 아니면 입력 칸의 첨부로 */
  const sendRoom = () => {
    if (!roomLook) return;
    setSheet(false);
    // 착샷을 옷 바꿔 다시 찍기: 지난번 촬영 조건 그대로 착샷 의뢰 확인으로 간다
    if (sheetFor === 'reshoot') { setSheetFor(null); return begin('studio', '옷을 바꿔서 다시 찍어 주세요.', [roomLook], { pick: { look: roomLook }, shot: lastShot }); }
    if (step === 'look' || step === 'base') return answer('', x => ({ ...x, pick: { ...x.pick, [step]: roomLook } }), [roomLook]);
    setAttach(xs => [...xs, roomLook]);
  };
  const placeholder = step === 'note' ? '고칠 점을 적어 주세요 (예: 색이 실제보다 어두워요)' : step === 'scene' ? '버튼으로 고르시거나 직접 적어 주세요'
    : step === 'product' || step === 'info' ? '버튼 대신 글로 적으셔도 돼요' : '담당 스타일리스트에게 말씀해 주세요.';
  const lastStylistIdx = talk.msgs.findLastIndex(m => m.by === 'stylist');

  return (
    <div className="consult consult-final" data-layout="free">
      <nav className="consult-list" aria-label="상담 목록">
        <p className="eyebrow">Concierge</p>
        <button type="button" className="consult-new" onClick={newTalk}>+ 새 상담</button>
        <ul>
          {talks.map(t => {
            const busy = t.msgs.some(m => m.by === 'dept' && m.state !== 'done');
            // 확인이 필요한 상담: 의뢰 확인 전표가 답을 기다리거나, 마지막 결과가 확인 필요일 때
            const last = t.msgs.at(-1);
            const lastDept = t.msgs.findLast(m => m.by === 'dept');
            const attn = (last?.by === 'stylist' && last.step === 'confirm')
              || (lastDept?.by === 'dept' && lastDept.result?.type === 'review');
            return (
              <li key={t.id}>
                <button type="button" aria-current={t.id === openId || undefined} data-attn={attn || undefined} onClick={() => open(t.id)}>
                  <span>{t.title}</span>
                  <small>{attn ? '확인이 필요해요' : t.draft ? '답을 기다리고 있어요' : busy ? '부서에서 준비 중' : t.updated}</small>
                  {attn ? <i className="dot dot-attn" aria-label="확인 필요" /> : t.unread && <i className="dot" aria-label="새 답장" />}
                  {busy && !t.unread && !attn && <i className="dot dot-busy" aria-label="준비 중" />}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>


      <main className="consult-chat" style={{ ['--mark' as string]: `'${st.mark}'` }}>
        <header className="chat-head">
          <div className="chat-title">
            <h1 className="serif">{talk.title}</h1>
            <button type="button" className="stylist-line" aria-expanded={stylistOpen} onClick={() => { setStylistOpen(v => !v); setCardOpen(false); }}>
              <b>{st.mark}</b> 담당 스타일리스트
            </button>
          </div>
          <span className="head-tools">
            <button type="button" className="client-card-btn" aria-expanded={cardOpen} onClick={() => { setCardOpen(v => !v); setStylistOpen(false); }}>고객 카드{recent.length > 0 && <i aria-label="방금 바뀜" />}</button>
            <button type="button" className="client-card-btn" aria-expanded={drawer} disabled={!papers.length} onClick={() => setDrawer(v => !v)}>자료 {papers.length || ''}</button>
          </span>
          {/* 이 상담의 담당 바꾸기: 이름 붙은 담당 셋 + 맞춤 */}
          {stylistOpen && (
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
          )}
          {cardOpen && (
            <div className="client-card" role="dialog" aria-label="고객 카드">
              <div className="client-card-head"><b>고객 카드</b><button type="button" className="quiet" onClick={() => setCardOpen(false)}>닫기</button></div>
              <dl>{(Object.keys(PROFILE_LABEL) as ProfileKey[]).map(k => (
                <div key={k} data-recent={recent.includes(k) || undefined}><dt>{PROFILE_LABEL[k]}</dt>
                  <dd>{Array.isArray(profile[k]) ? (profile[k] as string[]).join(' · ') : showValue(k, profile[k] as string)}{recent.includes(k) && <em>방금 바뀜</em>}</dd></div>
              ))}</dl>
              <p className="client-consent">상담에서 알게 된 정보 저장 · <b>{consent ? '켜짐' : '꺼짐'}</b></p>
              <a className="text-link" href="/profile?tab=size">내 정보에서 고치기 · 저장 설정</a>
            </div>
          )}
        </header>

        {talk.msgs.length === 0 && (
          <div className="welcome">
            <div className="msg msg-stylist"><div className="bubble"><Lines text={speak(GREETING)} /></div></div>
            {/* 할 수 있는 일: 결과 아래 「다음에 할 일」과 같은 점선 버튼 (예시 문장은 마우스를 올리면 보인다) */}
            <div className="next-row">
              {FLOW_KEYS.map(k => <button key={k} type="button" className="next-chip" title={`「${FLOWS[k].ex}」 · ${DEPTS[FLOWS[k].dept].ko}`} onClick={() => begin(k, FLOWS[k].ex, [])}>{FLOWS[k].label}</button>)}
              <button type="button" className="next-chip" title="「니트 보풀은 어떻게 관리해요?」 · 스타일리스트가 바로 답해요" onClick={() => setText('니트 보풀은 어떻게 관리해요?')}>물어보기</button>
            </div>
          </div>
        )}

        <ol ref={feed} className="chat-feed" hidden={talk.msgs.length === 0}>
          {talk.started && <li className="date-line"><span>{dayLine(talk.started)}</span></li>}
          {talk.msgs.map((m, i) => (
            <li key={i} data-i={i} className={`msg msg-${m.by}`}>
              {m.by === 'me' && (
                <div className="bubble">
                  {m.attach?.length ? <div className="tags">{m.attach.map((a, j) => <AttachView key={j} a={a} wardrobe={wardrobe} />)}</div> : null}
                  {m.text && <p>{m.text}</p>}
                  <time>{m.at}</time>
                </div>
              )}
              {m.by === 'stylist' && (
                <div className={'bubble' + (m.sentAt ? ' order' : m.step === 'confirm' ? ' slip' : '')} data-attn={(m.step === 'confirm' && !m.sentAt && i === talk.msgs.length - 1) || undefined}>
                  <Lines text={speak(m.sentAt ? sentLine(talk.msgs, i) : m.text)} />
                  {m.points && <ul>{m.points.map((p, j) => <li key={j}>{speak(p)}</li>)}</ul>}
                  {m.rows && m.rows.length > 0 && <dl className="hand-off-rows">{m.rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
                  {i === lastStylistIdx && i === talk.msgs.length - 1 && step && <div className="quick" data-step={step}>{quick()}</div>}
                  <time>{m.sentAt ?? m.at}</time>
                </div>
              )}
              {m.by === 'dept' && (
                <div className="dispatch" data-state={m.state}>
                  {/* 확인 전표 없이 바로 맡긴 것(고치기 · 다시 찍기)은 의뢰서를 따로 보인다. 전표를 거친 것은 그 전표가 의뢰서다 */}
                  {!m.viaSlip && <div className="msg-stylist">
                    <div className="bubble order">
                      <p><span className="line">{speak(`${DEPTS[m.dept].no} ${DEPTS[m.dept].ko}에 맡겼어요.`)}</span></p>
                      <dl className="hand-off-rows">{m.ask.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
                      <time>{m.sentAt ?? m.at}</time>
                    </div>
                  </div>}
                  {/* 준비 중: 시스템 줄 대신 작업실 그림과 하는 일 한 줄 (그림은 임시로 예전 별관 작업 그림을 쓴다) */}
                  {m.state !== 'done' && <div className="working-card" data-state={m.state}>
                    <img src={`/interiors/concierge-room-${m.dept}-${m.state === 'working' ? 'work-b' : 'idle'}-v1.webp`} alt="" />
                    <p><b>{m.state === 'working' ? `${DEPTS[m.dept].staff}가 ${DOING[m.dept]}` : `${DEPTS[m.dept].staff}에게 전했어요`}{m.state === 'working' && <span className="dots">···</span>}</b>
                      <small>{m.state === 'working' ? `${m.startAt ?? m.at}부터 · ${speak('보통 몇 분 걸려요')}` : '곧 시작해요'}</small></p>
                  </div>}
                  {m.state === 'done' && m.result && (r => <>
                    {/* 결과는 말풍선 안에 바로 보인다. 다음에 할 일은 말풍선 밖 줄로 옮겨 그린다(고른 후보에 맞춰 바뀐다) */}
                    <NextHost bubble={
                      <div className="bubble reply-say" data-attn={r.type === 'review' || undefined}>
                        {/* 말한 이: 스타일리스트의 M 동그라미와 같은 자리에 부서 직원 그림 */}
                        <span className="dept-avatar" title={`${DEPTS[m.dept].staff} · ${DEPTS[m.dept].no} ${DEPTS[m.dept].ko}`}><img src={`/interiors/concierge-room-${m.dept}-idle-v1.webp`} alt={DEPTS[m.dept].staff} /></span>
                        <p className="letter-text">{resultSay(r).map((l, k) => <span key={k} className="line" data-warn={(r.type === 'review' && k === 0) || undefined}>{speak(l)}</span>)}</p>
                        <div className="inline-detail"><ResultCard r={r} round={m.round} items={items} wardrobe={wardrobe} act={act} next={nextFor(r)} /></div>
                        <time>{m.at}</time>
                      </div>
                    } />
                  </>)(m.result)}
                </div>
              )}
              {m.by === 'card' && (
                <div className="msg-stylist">
                  {/* 고객 카드: 대화 · 부서 의뢰서와 다른 「카드」 모양. 머리에 무엇을 했는지, 몸에 바뀐 값 */}
                  <div className="bubble card-say">
                    <p className="card-head"><b>고객 카드</b><span>{speak(m.undone ? '이전대로 되돌렸어요' : '적어 둘게요')}</span>
                      {!m.undone && <button type="button" onClick={() => undoNote(i)}>되돌리기</button>}</p>
                    {!m.undone && <dl className="card-rows">{m.changes.map(c => (
                      <div key={c.key + c.to}><dt>{PROFILE_LABEL[c.key]}</dt><dd>{c.add ? `+ ${showValue(c.key, c.to)}` : c.from ? <><s>{showValue(c.key, c.from)}</s> → {showValue(c.key, c.to)}</> : showValue(c.key, c.to)}</dd></div>
                    ))}</dl>}
                    <time>{m.at}</time>
                  </div>
                </div>
              )}
              {m.by === 'typing' && <p className="typing">스타일리스트가 답장을 쓰고 있어요<span>···</span></p>}
            </li>
          ))}
        </ol>


        {/* 자료 서랍: 받은 자료 목록(전체 최신순 · 작업실 태그). 고르면 서랍을 닫고 대화의 그 자리에서 펼친다 */}
        {drawer && (
          <aside className="paper-drawer" aria-label="받은 자료">
            <div className="drawer-head"><b>받은 자료 {papers.length}</b><button type="button" className="quiet" onClick={() => setDrawer(false)}>닫기</button></div>
        <section className="papers">
              <p className="eyebrow">받은 자료</p>
              {new Set(papers.map(p => p.dept)).size > 1 && (
                <div className="paper-tags" aria-label="작업실로 거르기">
                  {TAB_ORDER.filter(d => papers.some(p => p.dept === d)).map(d => (
                    <button key={d} type="button" className="dept-tag" data-dept={d} aria-pressed={tag === d} onClick={() => setTag(tag === d ? null : d)}>{DEPTS[d].short}</button>
                  ))}
                  {tag && <button type="button" className="quiet" onClick={() => setTag(null)}>전체 보기</button>}
                </div>
              )}
              {shown.length ? (
                <ul>
                  {shown.map(p => (
                    <li key={p.i}>
                      <button type="button" onClick={() => { setDrawer(false); jump(p.i); }} data-review={p.r.type === 'review' || undefined}>
                        <span className="pic">{resultPic(p.r, items) && <img src={resultPic(p.r, items)} alt="" />}</span>
                        <span className="what"><b>{resultTitle(p.r)}{p.count > 1 && <em>{p.round}차</em>}</b>
                          <small><i className="dept-tag" data-dept={p.dept}>{DEPTS[p.dept].short}</i>{KIND_NAME[p.r.type]} · {p.at}</small></span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : <p className="muted small">아직 받은 자료가 없어요. 부서에서 도착하면 여기에 모여요.</p>}
            </section>
          </aside>
        )}

        {picker && <ListPicker wardrobe={wardrobe} onClose={() => setPicker(null)}
          multi={picker === 'room' ? { selected: room, onDone: ids => { setRoom(ids); setPicker(null); } } : undefined}
          onPick={it => {
            if (picker === 'room') return;
            const a: Attach = { kind: 'item', label: SHORT[it.id] ?? it.name, src: '/local-assets/' + it.image };
            answer('', x => ({ ...x, pick: { ...x.pick, [picker]: a } }), [a]);
          }} />}

        {/* Styling room 시트: 옷장의 Styling room을 대화 위에 꺼내 맞추고, 맞춘 코디를 대화로 보낸다 */}
        {sheet && (
          <div className="room-sheet" role="dialog" aria-label="Styling room">
            <div className="room-sheet-head">
              <span><b>Styling room</b><small>옷장의 Styling room과 같아요 · {roomItems.length}벌</small></span>
              <span>{roomItems.length > 0 && <button type="button" className="quiet" onClick={() => setRoom([])}>비우기</button>}<button type="button" className="quiet" onClick={() => setSheet(false)}>닫기</button></span>
            </div>
            <div className="room-sheet-body">
              <div className="room2-stage">
                {roomItems.length ? <LookBoard items={roomItems} onOpen={() => undefined} full /> : <p className="muted small">「내 옷 더하기」로 맞춰 보세요.</p>}
              </div>
              <ul className="room2-list">
                {roomItems.map(it => (
                  <li key={it.id}>
                    <img src={'/local-assets/' + it.image} alt="" />
                    <span>{SHORT[it.id] ?? it.name}</span>
                    <button type="button" aria-label={`${SHORT[it.id] ?? it.name} 빼기`} onClick={() => setRoom(xs => xs.filter(x => x !== it.id))}>×</button>
                  </li>
                ))}
                <li className="room2-add"><button type="button" onClick={() => setPicker('room')}>+ 내 옷 더하기</button></li>
              </ul>
            </div>
            <div className="room-sheet-foot">
              <button type="button" className="button primary" disabled={!roomLook} onClick={sendRoom}>{sheetFor === 'reshoot' ? '이 코디로 다시 찍기' : '이 코디로 보내기'}</button>
            </div>
          </div>
        )}

        {/* 입력: 메뉴(정해진 일) · 첨부 · 글. 메뉴를 열면 글 칸 자리에 일 목록이 나온다 (카카오톡 채널의 하단 메뉴를 참고) */}
        <form className="free-input" onSubmit={e => { e.preventDefault(); sendText(); }}>
          {attach.length > 0 && <div className="tags">{attach.map((a, j) => <AttachView key={j} a={a} wardrobe={wardrobe} onRemove={() => setAttach(xs => xs.filter((_, k) => k !== j))} />)}</div>}
          <div className="free-box">
            <button type="button" className="plus menu-toggle" aria-expanded={menu} aria-label={menu ? '글 쓰기' : '메뉴'} onClick={() => setMenu(v => !v)}>{menu ? '⌨' : '☰'}</button>
            {menu ? (
              <div className="menu-panel">
                {FLOW_KEYS.map(k => <button key={k} type="button" onClick={() => { setMenu(false); begin(k, `${FLOWS[k].label} 부탁드려요.`, []); }}><b>{FLOWS[k].label}</b><small>{DEPTS[FLOWS[k].dept].ko}</small></button>)}
              </div>
            ) : <>
              <div className="tool">
                <button type="button" className="plus" aria-expanded={more} aria-label="첨부" onClick={() => setMore(v => !v)}>＋</button>
                {more && <div className="pop" role="menu">
                  <button type="button" onClick={() => { setAttach(xs => [...xs, SOURCES[0]]); setMore(false); }}>이미지</button>
                  <button type="button" onClick={() => { setAttach(xs => [...xs, SOURCES[1]]); setMore(false); }}>상품 링크</button>
                  <button type="button" onClick={() => { setAttach(xs => [...xs, { kind: 'item', label: SHORT[2], src: items[2]?.img }]); setMore(false); }}>내 옷</button>
                  <button type="button" onClick={() => { setMore(false); openRoom(); }}>Styling room 코디</button>
                </div>}
              </div>
              <textarea value={text} onChange={e => setText(e.target.value)} rows={2} placeholder={placeholder}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); sendText(); } }} />
              <button type="submit" className="button primary" disabled={!text.trim() && !attach.length}>보내기</button>
            </>}
          </div>
          <p className="free-guess" aria-live="polite">{(() => {
            if (menu || step) return ' ';
            const g = text.trim() || attach.length ? guessFlow(text, attach) : null;
            return g ? `「${FLOWS[g].label}」으로 알아들었어요 · ${DEPTS[FLOWS[g].dept].no} ${DEPTS[FLOWS[g].dept].ko}` : text.trim() ? '스타일리스트가 말로 답해 드려요' : ' ';
          })()}</p>
        </form>
      </main>
    </div>
  );
}
