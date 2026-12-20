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
/** 한 단계 안에서 지금 손대고 있는 곳. 카드가 다음에 누를 것 하나만 말하게 한다: 옷 정보 판(sheet), 입을 자리의 날짜 · 일정 · 다 고름 */
export type TourHint = 'sheet' | 'date' | 'plan' | 'chosen';
/** 안내 카드(TourGuide)에 알리는 것: Styling room에 담은 옷, 지금 손대는 곳, 이야기의 단계. busy 맡긴 일을 하는 중, day 입을 날을 정했는지, ask 컨시어지가 지금 묻는 칸, browse 날짜 없이 구경하는 코디인지 */
export type TourNews = { picked: number[] } | { hint: TourHint | null } | { step: StoryStep; busy?: boolean; day?: boolean; ask?: string; browse?: boolean };
export const TOUR_EVENT = 'maison:tour';
export const tellTour = (news: TourNews) => { if (inTour()) window.dispatchEvent(new CustomEvent<TourNews>(TOUR_EVENT, { detail: news })); };

/** 예시 룩을 모델이 입은 사진. 입은 옷이 그 룩과 같지 않은 임시 사진이며, 같은 옷을 입은 사진이 생기면 바꾼다 */
export const TOUR_SHOTS: Record<string, string> = { 'demo-tour-weekend': '/interiors/tour-shot-weekend-v1.webp' };
