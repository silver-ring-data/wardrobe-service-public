// 매장 안내(튜토리얼, /tour): 실제 옷장 · 컨시어지 · 갤러리 화면을 샘플 옷과 예시 결과로 체험한다 (이슈 #8, docs/screens/tour.md).
// 저장하지 않는 것은 두 겹으로 지킨다. 브라우저 저장은 이 탭의 메모리로 돌리고(wardrobe/storage.ts),
// 서버는 /tour에서 온 요청을 보기만 하는 시연용 계정으로 다룬다(proxy.ts → auth-server.ts).
export const TOUR = '/tour';
/** proxy가 /tour의 요청에 붙이는 표시. 권한을 낮추기만 하므로 값을 믿지 않아도 된다 */
export const TOUR_HEADER = 'x-maison-tour';
export const isTourPath = (path: string) => path === TOUR || path.startsWith(TOUR + '/');
export const inTour = () => typeof location !== 'undefined' && isTourPath(location.pathname);

/** 안내 중에는 옷장 · 컨시어지 · 갤러리 사이를 옮길 때도 안내용 화면에 머문다 */
export const roomPath = (path: '/ai' | '/wardrobe' | '/wardrobe#hold' | '/lookbook') => (inTour() ? TOUR + path : path);

/**
 * 안내의 이야기가 어디까지 왔는지, 차례대로.
 * 옷 추가(start · adding · made) → 옷장에 걸림(added) · 담음(picked) → 코디(styling · look) → 착용컷(shooting · photo) → 달력에 걺(hung) → 달력을 펼침(opened)
 */
export const STORY = ['start', 'adding', 'made', 'added', 'picked', 'styling', 'look', 'shooting', 'photo', 'hung', 'opened'] as const;
export type StoryStep = (typeof STORY)[number];
/** 한 단계 안에서 지금 손대고 있는 곳. 카드가 다음에 누를 것 하나만 말하게 한다: 옷 정보 판(sheet), 입을 자리의 날짜 · 일정 · 다 고름, 촬영 조건의 배경 · 얼굴 · 체형 · 포즈 · 다 고름 */
export type TourHint = 'sheet' | 'date' | 'plan' | 'chosen' | 'shotBg' | 'shotFace' | 'shotBody' | 'shotPose' | 'shotDone';
/** 안내 카드(TourGuide)에 알리는 것: Styling room에 담은 옷, 지금 손대는 곳, 이야기의 단계. busy 맡긴 일을 하는 중, day 입을 날을 정했는지, ask 컨시어지가 지금 묻는 칸, browse 날짜 없이 구경하는 코디인지 */
export type TourNews = { picked: number[] } | { hint: TourHint | null } | { step: StoryStep; busy?: boolean; day?: boolean; ask?: string; browse?: boolean };
export const TOUR_EVENT = 'maison:tour';
export const tellTour = (news: TourNews) => { if (inTour()) window.dispatchEvent(new CustomEvent<TourNews>(TOUR_EVENT, { detail: news })); };

// 안내를 마쳤는지, 어느 장의 소개를 보았는지. 새로고침이나 뒤로 가기로 안내가 되살아나지 않게 탭이 닫힐 때까지 남긴다.
// 안내 중의 저장은 메모리로 돌려지므로(storage.ts) sessionStorage를 바로 쓴다
const MARK = 'maison-tour-mark-v1';
type Mark = { over?: boolean; told?: string[] };
export const tourMark = (): Mark => {
  try { return JSON.parse(sessionStorage.getItem(MARK) ?? '{}') as Mark; } catch { return {}; }
};
export const markTour = (m: Mark) => {
  try { sessionStorage.setItem(MARK, JSON.stringify({ ...tourMark(), ...m })); } catch { /* 저장소를 못 쓰면 남기지 않는다 */ }
};
/** 안내를 처음부터 시작한다. 지난 안내의 상태를 비우려고 화면을 새로 연다 */
export const startTour = () => {
  try { sessionStorage.removeItem(MARK); } catch { /* 저장소를 못 쓰면 남은 것도 없다 */ }
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- 지난 안내의 상태를 비우려고 일부러 새로 연다
  location.assign('/tour/ai');
};

/** 공원 산책 예시 룩을 모델이 입은 사진. 그 룩의 옷을 그대로 입었고, 고른 배경의 사진을 보인다 */
const TOUR_SHOTS = {
  park: '/interiors/tour-shot-weekend-park-v6.webp', street: '/interiors/tour-shot-weekend-street-v6.webp', cafe: '/interiors/tour-shot-weekend-cafe-v6.webp',
};
/** 안내가 권하는 배경: 사진이 준비된 것 */
export const TOUR_BACKGROUNDS = Object.keys(TOUR_SHOTS);
/** 그 룩의 착용컷. 준비되지 않은 배경을 고르면 공원 사진을 보인다 */
export const tourShot = (look?: string, background?: unknown) => (look !== 'demo-tour-weekend' ? undefined : TOUR_SHOTS[background as keyof typeof TOUR_SHOTS] ?? TOUR_SHOTS.park);
/** 그 사진의 모델 얼굴. 매장 안내의 촬영 조건에서 얼굴 보관함 대신 보인다 */
export const TOUR_FACE = { image: 'tour-face-cute', style: 'cute', src: '/interiors/tour-face-cute-v1.webp' };
/** 그 사진을 찍은 조건(배경은 TOUR_BACKGROUNDS 가운데 하나). 안내가 이대로 고르도록 짚어, 고른 조건과 받는 사진이 같게 한다 (이슈 #446) */
export const TOUR_SHOT = { model: 'face', face: TOUR_FACE.image, body: 'standard', pose: 'stand' } as const;
/** 고른 조건이 그 사진과 같은지. 사진에서 알아볼 수 있는 칸을 모두 견준다 */
export const isTourShot = (o?: Record<string, unknown>) => !!o && TOUR_BACKGROUNDS.includes(String(o.background)) && Object.entries(TOUR_SHOT).every(([k, v]) => (o[k] ?? '') === v)
  && ['hair', 'bangs', 'side', 'expression', 'time'].every(k => (o[k] ?? 'auto') === 'auto');
