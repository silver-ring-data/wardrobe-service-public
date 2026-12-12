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

// 갤러리 달력에서 코디를 부탁한 날. 주소에 두면 새로 고칠 때마다 상담이 다시 시작되므로 같은 탭 안에서 한 번만 건넨다
let wearDay: string | null = null;
export const askWearDay = (date: string) => { wearDay = date; };
export const takeWearDay = () => { const day = wearDay; wearDay = null; return day; };
