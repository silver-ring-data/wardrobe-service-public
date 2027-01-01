import type { Plan } from '@/lib/calendar';
import type { Clip } from '@/lib/clip';
import type { Extra } from '@/lib/example-items';

/**
 * 컨시어지에서 「옷장에서 고르기」로 옷장에 다녀오는 동안 상담 화면의 상태(연 상담 · 맡기기 전 대화)를 들고 있는다.
 * 같은 탭 안의 화면 이동 동안만 남고, 새로 고치면 사라진다(사진 첨부 같은 파일도 그대로 들고 있으려고 저장소에 쓰지 않는다).
 */
export type ParkedConsult = { openId: number; overlay: unknown; demo?: unknown };

let parked: ParkedConsult | null = null;

/** 옷장으로 가기 직전에 상담 화면 상태를 맡긴다 */
export const parkConsult = (p: ParkedConsult) => { parked = p; };
/** 맡긴 상태를 본다(지우지 않는다). 상담 화면은 처음 그릴 때 이것으로 시작하고, 그린 뒤 clearParked로 지운다 */
export const peekParked = () => parked;
export const clearParked = () => { parked = null; };

// 갤러리 달력에서 부탁한 코디. 주소에 두면 새로 고칠 때마다 상담이 다시 시작되므로 같은 탭 안에서 한 번만 건넨다
/** plan: 옷을 맞출 일정, look: 고칠 룩(없으면 새로 추천), why: 그날 룩을 고른 이유. 「입을 자리」의 메모에 미리 적어 둔다 */
export type DayAsk = { date: string; plan?: Plan; look?: { title: string; ids: number[]; extras?: Extra[] }; why?: string };
let dayAsk: DayAsk | null = null;
export const askForDay = (a: DayAsk) => { dayAsk = a; };
export const takeDayAsk = () => { const a = dayAsk; dayAsk = null; return a; };

// 옷장 · 갤러리의 요청 버튼은 자기 창을 띄우지 않고 컨시어지 새 상담으로 넘긴다(2026-12-16 주인). 위의 날짜 부탁과 같이 같은 탭 안에서 한 번만 건넨다
/**
 * atelier 코디 추천 · studio 착용컷: 고른 옷(ids)과 코디 이름(title) / critique 코디 평가: 갤러리의 룩 /
 * repair 수선: 진열 중인 옷 하나 / pressing 옷 추가: 「옷장에 담기」로 가져온 상품(clip)이 있으면 상담의 첨부로 두고,
 * sample이 있으면 샘플 옷 고르기를 바로 열고 그 층의 종류부터 보인다(빈 층의 안내)
 */
export type ConciergeAsk =
  | { flow: 'atelier' | 'studio' | 'critique'; ids: number[]; title?: string; extras?: Extra[] }
  | { flow: 'repair'; id: number }
  | { flow: 'pressing'; clip?: Clip; sample?: number };
let conciergeAsk: ConciergeAsk | null = null;
/** 이미 컨시어지 화면에 있을 때 맡겨 둔 요청을 바로 보게 알리는 이벤트 */
export const ASKED = 'maison:asked';
export const askConcierge = (a: ConciergeAsk) => { conciergeAsk = a; window.dispatchEvent(new Event(ASKED)); };
export const takeConciergeAsk = () => { const a = conciergeAsk; conciergeAsk = null; return a; };
