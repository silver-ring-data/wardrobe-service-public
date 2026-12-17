// 요청 종류마다 다른 선 아이콘: 코디 추천(옷걸이), 착용컷(카메라), 살까 말까(쇼핑백), 비교(나란히 선 행택 둘), 질문(말풍선), 매장 모델 얼굴(얼굴), 옷 추가(다리미).
// 상단바 알림 벨과 상담 작업 목차 탭이 함께 쓴다.
export const KIND_ICON = {
  outfit: 'M12 6a2 2 0 1 1 2 2c-1 .4-2 1-2 2v1M12 11 3.5 17.5c-.6.5-.3 1.5.5 1.5h16c.8 0 1.1-1 .5-1.5L12 11Z',
  look_image: 'M4 8h3l2-2.5h6L17 8h3v11H4V8Zm8 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
  purchase: 'M5 8h14l-1 12H6L5 8Zm4 0V6a3 3 0 0 1 6 0v2',
  compare: 'M3 9l3-3h5v13H3V9Zm10 0 3-3h5v13h-8V9ZM6.5 9.5h.01M16.5 9.5h.01',
  question: 'M4 5h16v11h-9l-4 3.5V16H4V5Zm5 5h.01M12 10h.01M15 10h.01',
  model_samples: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8c0-3.3 3.1-6 7-6s7 2.7 7 6',
  // 다리미 옆모습(뾰족한 바닥판 · 둥근 손잡이 · 뒤쪽 전선). 컨시어지 무대 프레싱 룸 문 표식(consult-room-pressing-*-v3)과 같은 도안이다
  pressing: 'M2 17.5 Q5.3 12 12 11.5 H17.8 L19 18.8 H2 Z M2.8 16.9 H18.5 M8.4 12.1 Q9.5 6 13 5.8 H15 Q17.8 5.8 17.8 11.5 M10.9 11.5 Q11.5 8 13.6 8 H14.6 Q15.7 8 15.7 11.5 M18.5 14.3 C21 14.3 19.3 9.1 22.4 9.1',
} as const;
export const KindIcon = ({ kind }: { kind: keyof typeof KIND_ICON }) => (
  <svg className="kind-icon" viewBox="0 0 24 24" width="13" height="13" aria-hidden="true"><path d={KIND_ICON[kind]} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round" /></svg>
);
