import type { Spot } from './TourSpot';

/** 이야기의 장. 새로 산 트렌치코트 한 벌이 옷장에 걸리고, 코디와 착용컷을 거쳐 달력에 걸린다. 그 길에 필요한 기능만 소개한다 */
export const CHAPTERS = ['add', 'hang', 'style', 'shoot', 'gallery'] as const;
export type Chapter = (typeof CHAPTERS)[number];
/** 장마다의 이름과 화면 */
export const PLACES: Record<Chapter | 'door', string> = { door: '입구', add: '옷 추가', hang: '옷장', style: '코디 추천', shoot: '착용컷', gallery: '갤러리와 달력' };
export const PATHS: Record<Chapter, string> = { add: '/tour/ai', hang: '/tour/wardrobe', style: '/tour/ai', shoot: '/tour/ai', gallery: '/tour/lookbook' };
/** 화면 소개의 장면들. 제목에서 소개하는 기능 이름 하나를 *별표*로 감싸면 짙게 칠해 보인다. 지금 할 일에 필요한 것만 짚고, 나머지 기능은 마지막 한 장(MORE)에 모은다 */
export const SPOTS: Record<Chapter | 'door', Spot[]> = {
  door: [
    { at: '.plan-building', title: '이 건물이 손님의 *옷장*이에요', body: '가지고 계신 옷을 층마다 나누어 걸어 두고, 입을 옷을 고르는 일은 1층에 맡기시면 돼요.' },
    { at: '#site-header nav', title: '위쪽 *메뉴*로 층을 오가요', body: '먼저 1층 컨시어지로 가 볼까요?' },
  ],
  // 컨시어지에 처음 들어온 장이라, 화면이 어떻게 나뉘어 있는지부터 짚고 일로 들어간다
  add: [
    { place: '1층 컨시어지', at: '.consult-chat', and: '.desk-left, .coord-dock', title: '*컨시어지*는 옷에 관한 일을 맡기시는 곳이에요', body: '옷을 새로 걸거나 코디를 추천받고, 입은 모습을 사진으로 보고, 옷을 구매할지 말지도 상담하실 수 있어요.' },
    { place: '1층 컨시어지', at: '.consult-chat', title: '가운데 *편지지*에서 이야기를 나눠요', body: '담당 스타일리스트가 여쭤보면 버튼을 누르거나 글로 답하시면 돼요. 맡기신 결과도 여기로 도착해요.' },
    { place: '1층 컨시어지', at: '.consult-list', title: '*지난 상담*은 왼쪽에 있어요', body: '나누던 이야기와 받으신 결과를 언제든 다시 열어 보실 수 있어요.' },
    { place: '1층 컨시어지', at: '.flow-menu', title: '*맡기실 일*은 여기서 골라요', body: '새로 산 트렌치코트 한 벌을 걸어 볼게요. 「옷 추가」에서 시작해요.' },
  ],
  hang: [
    { at: '.interior-room [data-item]', title: '방금 맡기신 옷이 *옷장*에 걸렸어요', body: '옷은 종류에 맞는 층에 걸려요. 누르시면 사이즈 · 소재 같은 정보를 보실 수 있어요.' },
  ],
  style: [
    { at: '.consult-chat', title: '*코디 추천*은 스타일링 아틀리에가 맡아요', body: '고르신 트렌치코트에 어울리는 옷을 옷장에서 찾아 드릴게요. 입으실 날의 날씨와 일정도 함께 살펴요.' },
  ],
  shoot: [
    { at: '.consult-chat', title: '*착용컷*은 포토 스튜디오가 맡아요', body: '추천받으신 코디를 모델이 입은 모습으로 만들어 드려요. 이번 안내에서는 예시 사진으로 보여 드려요.' },
  ],
  gallery: [
    { at: '.salon-room', near: '.wall-calendar', title: '*갤러리*는 완성한 코디를 모아 두는 곳이에요', body: '착용컷을 다시 꺼내 보고, 입으실 날도 정해 두실 수 있어요.' },
    { at: '.lectern', title: '만든 착용컷은 *룩북*에 실려요', body: '표지를 누르면 펼쳐지고, 룩마다 입은 옷이 적혀 있어요.' },
    { at: '.wall-calendar', title: '날마다 입을 옷을 걸어 두는 *달력*이에요', body: '관리자가 구글 달력을 연결해 드리면 그날의 일정과 날씨를 함께 보며 옷을 정하실 수 있어요. 지금 보이는 일정은 예시예요.' },
  ],
};
/** 안내를 마치며 보이는 한 장: 이야기에서 만나지 못한 기능 */
export const MORE: Spot[] = [
  // 나머지 기능은 화면에서 만날 수 있으므로, 다음에 해 볼 만한 네 가지만 둔다 (2026-12-21)
  { title: '이런 것도 하실 수 있어요', body: '이제 1층의 「옷 추가」에서 가지고 계신 옷부터 걸어 보세요.',
    list: [
      ['사기 전에', '「구매 상담」에서 옷을 구매할지 말지 함께 고민해요. 고민 중인 옷은 「찜」에 담아 두세요'],
      ['고른 코디', '「코디 평가」와 「착용컷 비교」로 의견을 들어 보세요'],
      ['옷장 정리', '「옷장 점검」과 「옷장 기록」으로 돌아보고, 입지 않는 옷은 「수거함」에 넣어요'],
      ['내 취향', '사이즈와 지역은 「내 정보」, 좋아하는 분위기는 1층 「고객 카드」에 적어 두시면 추천할 때 참고해요'],
    ] },
];
