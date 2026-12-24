// 시연용 이야기의 맡기는 과정: 실제 상담처럼 인사 → 단계 안내 → 물음과 답 → 확인 전표를 말풍선으로 만든다 (demo-story.ts가 쓴다).
// 글과 버튼 이름은 상담 화면(src/components/site/Consult.tsx의 QUESTION · askText · quick)에서 실제로 남는 것과 같게 둔다.
import type { NewMessage } from '@/lib/consults';
import { fillLabel, type Fill } from '@/lib/example-items';
import { shotRows, shotSum, shotTabs, type ShotOpt } from '@/lib/shot-rows';

type Row = [string, string];
type Attach = { kind: 'photo' | 'look' | 'item'; label: string; src?: string; id?: number; ids?: number[] };
/** 확인 전표의 단계별 묶음: [단계 이름, 행, 탭별로 나눈 행] */
type Group = [string, Row[], [string, Row[]][]?];
/** 물음 하나와 내 답. stage는 단계 번호, pick은 [버튼들, 고른 것] */
export type Turn = { stage: number; ask: string; pick?: [string[], string]; me: string; attach?: Attach[] };

const FLOWS = {
  atelier: { label: '코디 추천', room: '101 스타일링 아틀리에', stages: ['조건', '옷 구성', '요청 사항'] },
  critique: { label: '코디 평가', room: '101 스타일링 아틀리에', stages: ['옷 구성', '궁금한 점'] },
  versus: { label: '착용컷 비교', room: '101 스타일링 아틀리에', stages: ['비교할 착용컷', '요청 사항'] },
  studio: { label: '착용컷', room: '102 포토 스튜디오', stages: ['옷 구성', '촬영 조건', '요청 사항'] },
  shotfix: { label: '착용컷 수정', room: '102 포토 스튜디오', stages: ['고칠 착용컷', '고칠 점'] },
  private: { label: '구매 상담', room: '103 프라이빗 상담실', stages: ['옷', '목적 · 고민', '요청 사항'] },
  checkup: { label: '옷장 점검', room: '103 프라이빗 상담실', stages: ['점검 목적', '요청 사항'] },
  pressing: { label: '옷 추가', room: '100 프레싱 룸', stages: ['옷 사진', '옷 정보', '요청 사항'] },
  repair: { label: '옷 수선', room: '100 프레싱 룸', stages: ['고칠 옷', '고칠 점'] },
  details: { label: '옷 정보 수정', room: '100 프레싱 룸', stages: ['고칠 옷', '고칠 정보'] },
} as const;
type Flow = keyof typeof FLOWS;

const NO = '①②③④⑤⑥⑦⑧⑨';
const closed = (w: string) => { const c = w.charCodeAt(w.length - 1) - 0xac00; return c >= 0 && c <= 11171 && c % 28 > 0; };
const eul = (w: string) => w + (closed(w) ? '을' : '를');
const ro = (w: string) => (closed(w) && (w.charCodeAt(w.length - 1) - 0xac00) % 28 !== 8 ? '으로' : '로');
/** 단계 줄: n번째를 묻는 중 */
const marks = (names: readonly string[], n: number) => names.map((l, k) => [l, k < n ? 'done' : k === n ? 'now' : 'todo']);

export const mine = (text: string, attach?: Attach[]): NewMessage => ({ by: 'me', text, ...(attach ? { data: { attach } } : {}) });
export const stylist = (text: string, data: Record<string, unknown> = {}): NewMessage => ({ by: 'stylist', text, data });
/** 상담을 여는 첫 인사. menu는 그때 메뉴에서 고른 일 */
export const greeting = (menu?: Flow) => stylist('어서 오세요. 오늘은 무엇을 도와드릴까요? 편하게 말씀해 주시면 필요한 것은 제가 다시 여쭤볼게요.', menu ? { menu } : {});

/**
 * 일 하나를 맡기기까지의 대화. from: 처음 메뉴(first) · 결과의 버튼을 눌러 이어 온 말.
 * change는 확인 전표를 한 번 고친 말들(고치기 전 전표의 묶음과 함께), what은 전표에 적을 일의 이름
 */
export function hand(flow: Flow, from: 'first' | NewMessage[], turns: Turn[], groups: Group[], more: { change?: [Group[], Turn[]]; what?: string } = {}): NewMessage[] {
  const f = FLOWS[flow], stages = [...f.stages, '확인'], last = stages.length - 1;
  const slip = (what: string, gs: Group[], on: '맡기기' | '변경') => stylist(`${f.room}에 ${eul(what)} 맡겨 드릴게요. 이대로 괜찮으세요?`, {
    rows: gs.flatMap(g => g[1]), groups: gs, step: 'confirm', stages: marks(stages, last), picks: { opts: ['맡기기', '변경'], on: [on] },
  });
  const talk = (ts: Turn[]) => ts.flatMap(t => [
    stylist(t.ask, { stages: marks(stages, t.stage), ...(t.pick ? { picks: { opts: t.pick[0], on: [t.pick[1]] } } : {}) }), mine(t.me, t.attach),
  ]);
  return [
    ...(from === 'first' ? [greeting(flow), mine(`${f.label} 부탁드려요.`)] : from),
    // 물을 단계가 셋 이상 남았을 때만 단계를 미리 알린다
    ...(turns.length && stages.length - turns[0].stage > 2 ? [stylist(`${f.label}${closed(f.label) ? '은' : '는'} ${stages.length}단계로 여쭤볼게요.\n${stages.map((s, k) => `${NO[k]} ${s}`).join(' → ')} 순서예요.`)] : []),
    ...talk(turns),
    ...(more.change ? [slip(f.label, more.change[0], '변경'), mine('변경할게요.'), ...talk(more.change[1])] : []),
    slip(more.what ?? f.label, groups, '맡기기'),
  ];
}

const note = (stage: number, ask: string, said?: string): Turn => ({ stage, ask, pick: [['있어요', '없어요'], said ? '있어요' : '없어요'], me: said ?? '요청 사항은 없어요.' });
const noteGroup = (said?: string): Group => ['요청 사항', [['요청 사항', said ?? '없어요']]];

/** 입을 날이 있는 코디 추천. base는 Styling room에 담아 둔 옷 */
export function askOutfit(from: 'first' | NewMessage[], o: { day: { date: string; plan: string; place: string }; base: number[]; fill: Fill; note?: string; again?: boolean }): NewMessage[] {
  const turns: Turn[] = [
    { stage: 0, ask: '어떤 코디인가요? 그냥 구경하시면 날짜 · 자리를 묻지 않고 어울리는 조합만 보여 드려요.', pick: [['그냥 구경', '입을 날이 있어요'], '입을 날이 있어요'], me: '입을 날이 있어요.' },
    { stage: 0, ask: '어떤 자리에 입으세요? 여러 개 고르셔도 돼요.', me: `${o.day.date} · 달력 일정 1개 · ${o.day.place}` },
    { stage: 1, ask: '담아 두신 옷이 Styling room에 있어요. 이 옷을 꼭 넣으시려면 「이대로 정할게요」를 눌러 주세요. 다른 옷은 옷장에서 더 담거나 빼실 수 있어요.', pick: [['옷장에서 고르기', '이대로 정할게요'], '이대로 정할게요'], me: 'Styling room에 담은 옷을 넣어 주세요.', attach: [{ kind: 'look', label: 'Styling room', ids: o.base }] },
    { stage: 1, ask: '넣을 옷 말고 나머지 자리도 채워 드릴까요?', pick: [['채우지 않기', '채우기'], '채우기'], me: '채우기' },
    { stage: 1, ask: '나머지 자리는 무엇으로 채울까요? 「안 입던 옷」은 갤러리에도 최근 추천에도 없던 옷부터 골라 드리고, 「없는 옷」은 옷장에 없는 옷을 글자로 제안해 드려요.', pick: [(['wardrobe', 'fresh', 'mixed'] as const).map(fillLabel), fillLabel(o.fill)], me: fillLabel(o.fill) },
    note(2, '스타일링 아틀리에에 요청하실 점이 있으세요?', o.note),
  ];
  return hand('atelier', from, o.again ? [] : turns, [
    ['조건', [['용도', '입을 날 있음'], ['날짜', o.day.date], ['일정', o.day.plan], ['장소', o.day.place]]],
    ['옷 구성', [['넣을 옷', `Styling room ${o.base.length}벌`], ['채우기', fillLabel(o.fill)]]], noteGroup(o.note),
  ]);
}
/** 받은 코디 아래의 「다시 맡기기」: 같은 조건 · 다른 조건 */
export function againOutfit(how: '같은' | '다른'): NewMessage[] {
  const opts = ['같은 조건으로 다른 코디 추천받기', '다른 조건으로 코디 추천받기'];
  return [mine('코디를 다시 추천해 주세요.'), stylist('어떤 조건으로 다시 추천해 드릴까요?', { picks: { opts, on: [opts[how === '같은' ? 0 : 1]] } }),
    mine(how === '같은' ? '같은 조건으로 다른 코디를 추천해 주세요.' : '다른 조건으로 코디를 추천해 주세요.')];
}

/** 착용컷. 갤러리에 담은 코디(title)나 Styling room에 담아 둔 옷으로 찍는다 */
export function askShot(o: { title?: string; ids: number[]; opt: ShotOpt; note?: string }): NewMessage[] {
  const label = o.title ?? 'Styling room', look: Attach[] = [{ kind: 'look', label, ids: o.ids }];
  return hand('studio', 'first', [
    { stage: 0, ask: '어떤 코디로 찍을까요? 저장한 코디나 Styling room의 옷을 쓰시거나 직접 맞추셔도 돼요. 아직 정한 코디가 없으면 코디 추천부터 받아 보세요.', pick: [['갤러리에서 고르기', 'Styling room에서 가져오기', '코디 만들기'], o.title ? '갤러리에서 고르기' : 'Styling room에서 가져오기'],
      ...(o.title ? { me: '갤러리에서 고를게요.' } : { me: 'Styling room에 담아 둔 옷으로 찍어 주세요.', attach: look }) },
    ...(o.title ? [{ stage: 0, ask: '갤러리에서 코디를 골라 주세요.', me: `갤러리의 「${o.title}」${ro(o.title)} 찍어 주세요.`, attach: look }] : []),
    { stage: 1, ask: '어떻게 찍어 드릴까요? 촬영 배경과 모델을 골라 주세요.', me: shotSum(o.opt) },
    note(2, '포토 스튜디오에 요청하실 점이 있으세요?', o.note),
  ], [['옷 구성', [['입힐 코디', label]]], ['촬영 조건', shotRows(o.opt), shotTabs(o.opt)], noteGroup(o.note)]);
}

/** 착용컷 수정: 갤러리의 착용컷에서 고칠 점만 반영한다 */
export const askShotFix = (title: string, src: string, fix: string) => hand('shotfix', 'first', [
  { stage: 0, ask: '어떤 착용컷을 고쳐 드릴까요? 이 상담에서 받은 착용컷이나 갤러리의 착용컷에서 골라 주세요.', me: '이 착용컷을 고쳐 주세요.', attach: [{ kind: 'photo', label: title, src }] },
  { stage: 1, ask: '어떤 점을 고쳐 드릴까요? 고칠 점만 반영하고 자세 · 배경 · 옷은 그대로 둘게요.', me: fix },
], [['고칠 착용컷', [['고칠 착용컷', title]]], ['고칠 점', [['고칠 점', fix]]]]);

/** 코디 평가: Styling room에 직접 담은 옷을 보인다 */
export const askCritique = (ids: number[], said: string) => hand('critique', 'first', [
  { stage: 0, ask: '어떤 코디를 봐 드릴까요? 저장한 코디나 Styling room의 옷을 쓰시거나 직접 맞추셔도 돼요.', pick: [['갤러리에서 고르기', 'Styling room에서 가져오기', '코디 만들기'], 'Styling room에서 가져오기'], me: 'Styling room에 담아 둔 옷으로 봐 주세요.', attach: [{ kind: 'look', label: 'Styling room', ids }] },
  { stage: 1, ask: '어떤 점이 궁금하세요?', pick: [['전체적으로 봐 주세요', '이 옷이 어울리는지', '어울리는 아이템 찾기', '때와 장소에 맞는지', '다른 요청'], '때와 장소에 맞는지'], me: '때와 장소에 맞는지 봐 주세요.' },
  { stage: 1, ask: '언제, 어디에 입으시나요?', pick: [['출근', '데이트', '하객', '모임', '여행', '면접', '직접 적기'], '직접 적기'], me: said },
], [['옷 구성', [['평가할 코디', 'Styling room']]], ['궁금한 점', [['궁금한 점', `때와 장소에 맞는지: ${said}`]]]]);

/** 착용컷 비교 */
export const askVersus = (titles: string[], said: string) => hand('versus', 'first', [
  { stage: 0, ask: '어떤 착용컷을 비교해 드릴까요? 두세 장 골라 주세요.', me: `착용컷 ${titles.length}장을 비교해 주세요.` },
  note(1, '더 전하실 말씀이 있으세요? 입으실 자리나 궁금한 점을 알려 주시면 그것부터 봐 드려요.', said),
], [['비교할 착용컷', [['비교할 착용컷', titles.join(' · ')]]], noteGroup(said)]);

/** 옷장 점검: 출근 옷 */
export const askCheckup = (said: string) => hand('checkup', 'first', [
  { stage: 0, ask: '어떤 목적으로 점검할까요?', pick: [['계절 옷 정리', '쓰임별 점검', '옷장 전체'], '쓰임별 점검'], me: '입는 자리별로 보고 싶어요.' },
  { stage: 0, ask: '어떤 자리에 입을 옷을 살펴볼까요?', pick: [['출근 · 일', '주말 · 나들이', '모임 · 행사'], '출근 · 일'], me: '출근 · 일에 입을 옷을 봐 주세요.' },
  note(1, '프라이빗 상담실에 요청하실 점이 있으세요?', said),
], [['점검 목적', [['점검 목적', '쓰임별 점검 → 출근 · 일']]], noteGroup(said)]);

/** 구매 상담. 옷이 둘이면 확인 전표에서 후보를 더한다 */
export function askBuy(cands: { name: string; src: string }[], why: [string, string], worry: [string, string], said: string): NewMessage[] {
  const photo = (c: { name: string; src: string }): Attach[] => [{ kind: 'photo', label: c.name, src: c.src }];
  const wants: Group = ['목적 · 고민', [['구매 목적', why[0]], ['걸리는 점', worry[0]]]];
  const turns: Turn[] = [
    { stage: 0, ask: '어떤 옷인지 사진이나 링크로 보여 주세요.', pick: [['사진', '링크'], '사진'], me: '', attach: photo(cands[0]) },
    { stage: 1, ask: '어떤 이유로 사려고 하세요? 이유에 맞는지부터 봐 드릴게요. 목록에 없으면 「다른 이유」로 적어 주세요.', pick: [['없는 옷이라서', '있는 옷을 바꾸려고', '입을 자리가 있어서', '마음에 들어서', '다른 이유', '딱히 없어요'], why[0]], me: why[1] },
    { stage: 1, ask: '어떤 점이 고민되세요? 고르신 점을 중심으로 봐 드릴게요. 여러 개 고르셔도 돼요. 목록에 없으면 「다른 이유」로 적어 주세요.', pick: [['가격', '비슷한 옷이 있어서', '체형에 맞을지', '품질 · 소재', '코디하기 어려울지', '다른 이유', '딱히 없어요'], worry[0]], me: worry[1] },
    note(2, '프라이빗 상담실에 요청하실 점이 있으세요? 입을 자리나 옷 정보, 지금 상황을 적어 주셔도 돼요.', said),
  ];
  const one: Group[] = [['옷', [['상담할 옷', cands[0].name]]], wants, noteGroup(said)];
  if (cands.length < 2) return hand('private', 'first', turns, one);
  return hand('private', 'first', turns, [['옷', [['후보', `${cands.length}개 · ${cands.map(c => c.name).join(' · ')}`]]], wants, noteGroup(said)], {
    what: `구매 상담(후보 ${cands.length}개 비교)`, change: [one, [
      { stage: 3, ask: '무엇을 바꾸거나 더할까요?', pick: [['상담할 옷', '구매 목적', '걸리는 점', '요청 사항', '후보 추가', '추가 정보 적기', '참고 링크 추가', '변경 없음'], '후보 추가'], me: '다른 후보도 있어요.' },
      ...cands.slice(1).map((c): Turn => ({ stage: 2, ask: '함께 견줄 후보도 사진이나 링크로 보여 주세요. 최대 10개까지 받을게요.', pick: [['사진', '링크', '건너뛰기'], '사진'], me: '', attach: photo(c) })),
    ]],
  });
}

/** 옷 추가. info는 직접 적은 옷 정보 */
export const askAdd = (name: string, src: string, info: Row[], said: string) => hand('pressing', 'first', [
  { stage: 0, ask: '어떤 옷을 옷장에 걸어 드릴까요?', pick: [['사진', '링크', '샘플 옷에서 고르기'], '사진'], me: '', attach: [{ kind: 'photo', label: name, src }] },
  { stage: 1, ask: '옷 정보를 넣을까요? 넣지 않으시면 프레싱 룸이 사진을 보고 채워 드려요.', pick: [['정보 넣기', '정보 입력 건너뛰기'], '정보 넣기'], me: '정보를 넣을게요.' },
  { stage: 1, ask: '옷 정보를 적어 주세요.', me: info.map(([k, v]) => `${k} ${v}`).join(' · ') },
  note(2, '프레싱 룸에 요청하실 점이 있으세요?', said),
], [['옷 사진', [['옷 사진', name]]], ['옷 정보', info, [['정보', info]]], noteGroup(said)]);

/** 옷 수선 */
export const askRepair = (id: number, name: string, src: string, said: string) => hand('repair', 'first', [
  { stage: 0, ask: '어떤 옷을 손봐 드릴까요?', pick: [['내 옷에서 고르기', '다른 요청'], '내 옷에서 고르기'], me: '', attach: [{ kind: 'item', label: name, src, id }] },
  { stage: 1, ask: '어떤 점을 고쳐 드릴까요? 편하게 적어 주세요.', me: said },
], [['고칠 옷', [['고칠 옷', name]]], ['고칠 점', [['고칠 점', said]]]]);

/** 옷 정보 수정: 맡기지 않고 서식에서 고친 뒤 확인을 받아 바로 반영한다. why: 고치는 까닭 */
export function editInfo(id: number, name: string, src: string, rows: Row[], why: string): NewMessage[] {
  const steps = [...FLOWS.details.stages, '확인'];
  return [
    greeting('details'), mine(`${FLOWS.details.label} 부탁드려요.`),
    stylist('어떤 옷의 정보를 고칠까요?', { stages: marks(steps, 0), picks: { opts: ['내 옷에서 고르기', '다른 요청'], on: ['내 옷에서 고르기'] } }), mine('', [{ kind: 'item', label: name, src, id }]),
    stylist(`「${name}」의 정보를 고쳐 주세요. 고치신 내용을 한 번 보여 드린 뒤에 옷장에 반영할게요.`, { stages: marks(steps, 1) }), mine(`${why} 이렇게 고쳐 주세요.`),
    stylist('이렇게 고칠까요? 반영하면 옷장에도 바로 보여요.', { stages: marks(steps, 2), rows }), mine('옷장에 반영해 주세요.'),
    stylist(`「${name}」의 정보를 이렇게 바꿔 두었어요. 옷장에도 바로 보여요.`, { rows }),
  ];
}

/** 받은 상품컷 · 착용컷 아래의 「다시 맡기기」: 받은 사진에서 이어서 고친다. 맡기면 이 전표가 의뢰서가 된다 */
export function redo(of: '상품컷' | '착용컷', fix: string): NewMessage[] {
  const shot = of === '착용컷', steps = [shot ? '고칠 방법' : '고칠 사진', '고칠 점', '확인'];
  const opts = shot ? ['이 착용컷을 다듬어 주세요', '새로 찍어 주세요'] : ['원본 사진', '새로 만든 사진'];
  return [
    mine(shot ? '착용컷을 고쳐 주세요.' : '상품컷을 다시 맡길게요.'),
    stylist(shot ? '어떻게 다시 찍을까요? 이 착용컷에서 아쉬운 점만 다듬거나, 같은 곳에서 새로 찍어 드릴 수 있어요.' : '어느 사진을 고칠까요? 원본 사진에서 처음부터 고치거나, 새로 만든 사진에서 이어서 고칠 수 있어요.', { stages: marks(steps, 0), picks: { opts, on: [opts[shot ? 0 : 1]] } }),
    mine(shot ? '이 착용컷을 다듬어 주세요.' : '새로 만든 사진을 고쳐 주세요.'),
    stylist('고칠 점을 적어 주세요.', { stages: marks(steps, 1) }), mine(fix),
    stylist('이대로 다시 맡길까요?', { rows: [[steps[0], shot ? '이 착용컷 다듬기' : '새로 만든 사진'], ['고칠 점', fix]], stages: marks(steps, 2), picks: { opts: ['맡기기', '변경'], on: ['맡기기'] } }),
    mine('맡길게요.'),
  ];
}
