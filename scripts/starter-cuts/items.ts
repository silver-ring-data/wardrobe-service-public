// 미리 만들어 두는 기본 옷 목록 (이슈 #281). 속성 값은 src/lib/attr-options.ts의 선택지만 쓴다.
// 참고 사진 없이 글만으로 만들므로, 상품컷마다 흔들리면 안 되는 모양은 details에 적는다.
import type { PieceForImage } from '../../src/lib/image-rules';

export type StarterItem = PieceForImage & { key: string };
const item = (key: string, seg: PieceForImage['seg'], subtype: string, name: string, attrs: Record<string, string>, ...details: string[]): StarterItem =>
  ({ key, seg, subtype, name, attrs, details });

export const STARTER_ITEMS: StarterItem[] = [
  // 아우터
  item('outer-blazer-black', 'outer', '재킷', '검정 싱글 블레이저', { color: '블랙', pattern: '무지', material: '울 혼방', length: '기본', fit: '레귤러', sleeve: '긴팔', season: '봄·가을' }, '노치드 라펠, 앞 단추 2개', '허리 양옆 플랩 주머니', '단추도 검정'),
  item('outer-jacket-charcoal', 'outer', '재킷', '차콜 오버핏 울 재킷', { color: '차콜', pattern: '무지', material: '울 혼방', length: '기본', fit: '오버핏', sleeve: '긴팔', season: '가을·겨울' }, '어깨선이 살짝 내려오고 품이 넉넉한 일자 실루엣, 허리선이 들어가지 않는다', '엉덩이를 덮는 길이', '좁지 않은 노치드 라펠, 앞 단추 2개, 플랩 주머니', '은은한 멜란지 결의 도톰한 울'),
  item('outer-trench-beige', 'outer', '코트', '베이지 트렌치코트', { color: '베이지', pattern: '무지', material: '코튼', length: '롱', fit: '레귤러', sleeve: '긴팔', season: '봄·가을' }, '더블 여밈, 단추는 갈색', '같은 천의 허리 벨트를 앞에서 묶은 모습', '어깨 견장과 한쪽 스톰 플랩', '안감의 체크무늬는 보이지 않는다'),
  item('outer-coat-black', 'outer', '코트', '검정 울 코트', { color: '블랙', pattern: '무지', material: '울', length: '롱', fit: '레귤러', sleeve: '긴팔', season: '겨울' }, '싱글 여밈, 검정 단추 3개', '노치드 라펠', '허리선 아래 플랩 주머니 2개'),
  item('outer-puffer-black', 'outer', '패딩', '검정 숏 패딩', { color: '블랙', pattern: '무지', material: '나일론', length: '기본', fit: '오버핏', sleeve: '긴팔', season: '겨울' }, '가로 누빔, 앞 지퍼', '목을 감싸는 스탠드 칼라', '무광 원단'),
  item('outer-cardigan-gray', 'outer', '가디건', '회색 브이넥 가디건', { color: '그레이', pattern: '무지', material: '니트', length: '기본', fit: '레귤러', sleeve: '긴팔', neckline: '브이넥', season: '봄·가을' }, '앞 단추 5개, 단추는 같은 회색', '밑단과 소매 끝 골지'),
  item('outer-cardigan-crop-gray', 'outer', '가디건', '연회색 크롭 가디건', { color: '그레이', pattern: '무지', material: '니트', length: '크롭', fit: '레귤러', sleeve: '긴팔', neckline: '라운드', season: '봄·가을' }, '허리선에서 끝나는 짧은 길이', '부드럽고 폭신한 울 캐시미어 결, 옅은 멜란지 회색', '작은 조개빛 단추 7개', '목둘레 · 소매 끝 · 밑단의 좁은 골지'),
  // 상의
  item('top-tee-white', 'top', '티셔츠', '흰색 반팔 티셔츠', { color: '화이트', pattern: '무지', material: '코튼', length: '기본', fit: '레귤러', sleeve: '반팔', neckline: '라운드', season: '봄·여름·가을' }, '목둘레 얇은 골지 한 줄', '주머니와 프린트 없음'),
  item('top-tee-black', 'top', '티셔츠', '검정 반팔 티셔츠', { color: '블랙', pattern: '무지', material: '코튼', length: '기본', fit: '레귤러', sleeve: '반팔', neckline: '라운드', season: '봄·여름·가을' }, '목둘레 얇은 골지 한 줄', '주머니와 프린트 없음'),
  item('top-tee-stripe', 'top', '티셔츠', '네이비 스트라이프 긴팔 티셔츠', { color: '화이트', point: '네이비', pattern: '스트라이프', material: '코튼', length: '기본', fit: '레귤러', sleeve: '긴팔', neckline: '라운드', season: '봄·가을' }, '바탕은 보랏빛이나 푸른 기 없는 깨끗한 흰색', '같은 간격의 얇은 네이비 가로줄', '목둘레와 어깨 위쪽은 줄 없는 흰색'),
  item('top-shirt-white', 'top', '셔츠', '흰색 셔츠', { color: '화이트', pattern: '무지', material: '코튼', length: '기본', fit: '레귤러', sleeve: '긴팔', season: '봄·가을' }, '흰 단추, 소매 끝 단추 하나', '주머니 없음'),
  item('top-shirt-sky', 'top', '셔츠', '하늘색 셔츠', { color: '스카이블루', pattern: '무지', material: '코튼', length: '기본', fit: '루즈', sleeve: '긴팔', season: '봄·가을' }, '흰 단추, 소매 끝 단추 하나', '왼쪽 가슴 주머니 하나'),
  item('top-knit-ivory', 'top', '니트', '아이보리 라운드 니트', { color: '아이보리', pattern: '무지', material: '니트', length: '기본', fit: '레귤러', sleeve: '긴팔', neckline: '라운드', season: '가을·겨울' }, '매끈한 평짜기', '목둘레 · 소매 끝 · 밑단 골지'),
  item('top-turtleneck-black', 'top', '니트', '검정 터틀넥 니트', { color: '블랙', pattern: '무지', material: '골지 니트', length: '기본', fit: '슬림', sleeve: '긴팔', neckline: '터틀넥', season: '가을·겨울' }, '얇은 세로 골지', '목은 한 번 접은 모습'),
  item('top-sweat-gray', 'top', '맨투맨', '회색 맨투맨', { color: '그레이', pattern: '무지', material: '코튼', length: '기본', fit: '레귤러', sleeve: '긴팔', neckline: '라운드', season: '봄·가을' }, '잔잔한 멜란지 회색', '목둘레 · 소매 끝 · 밑단 시보리', '프린트 없음'),
  item('top-hoodie-gray', 'top', '후드', '회색 후드 티셔츠', { color: '그레이', pattern: '무지', material: '코튼', length: '기본', fit: '루즈', sleeve: '긴팔', season: '봄·가을' }, '잔잔한 멜란지 회색', '앞 캥거루 주머니', '같은 색 끈, 프린트 없음'),
  item('top-tank-white', 'top', '민소매', '흰색 골지 민소매', { color: '화이트', pattern: '무지', material: '저지', length: '기본', fit: '슬림', sleeve: '민소매', neckline: '유넥', season: '여름' }, '얇은 세로 골지', '어깨끈 폭 약 4cm'),
  item('top-tank-black', 'top', '민소매', '검정 골지 민소매', { color: '블랙', pattern: '무지', material: '저지', length: '기본', fit: '슬림', sleeve: '민소매', neckline: '유넥', season: '여름' }, '얇은 세로 골지', '어깨끈 폭 약 4cm'),
  // 하의
  item('bottom-denim-mid', 'bottom', '데님', '중청 일자 데님', { color: '중청', pattern: '무지', material: '데님', length: '기본', fit: '스트레이트', waist_rise: '하이', season: '봄·가을' }, '허벅지에 옅은 자연스러운 워싱, 찢어진 곳 없음', '연한 갈색 스티치, 은색 단추', '앞주머니 2개와 작은 동전 주머니'),
  item('bottom-denim-wide-light', 'bottom', '데님', '연청 와이드 데님', { color: '연청', pattern: '무지', material: '데님', length: '롱', fit: '와이드', waist_rise: '하이', season: '봄·가을' }, '허벅지부터 밑단까지 곧고 넓게 떨어진다', '회색 기가 도는 빈티지 연청, 허벅지에 자연스러운 워싱, 찢어진 곳 없음', '신발 등을 덮는 긴 기장', '은색 단추'),
  item('bottom-denim-black', 'bottom', '데님', '흑청 일자 데님', { color: '흑청', pattern: '무지', material: '데님', length: '기본', fit: '스트레이트', waist_rise: '하이', season: '봄·가을·겨울' }, '워싱이 거의 없는 짙은 흑청', '검정 스티치', '앞주머니 2개와 작은 동전 주머니'),
  item('bottom-slacks-black', 'bottom', '팬츠', '검정 슬랙스', { color: '블랙', pattern: '무지', material: '울 혼방', length: '기본', fit: '스트레이트', waist_rise: '하이', season: '봄·가을·겨울' }, '앞 주름선이 곧게 잡힌 모습', '벨트 고리가 있고 벨트는 없음'),
  item('bottom-slacks-gray', 'bottom', '팬츠', '회색 와이드 슬랙스', { color: '그레이', pattern: '무지', material: '울 혼방', length: '롱', fit: '와이드', waist_rise: '하이', season: '봄·가을·겨울' }, '허리에 앞주름 양쪽 하나씩', '벨트 고리가 있고 벨트는 없음'),
  item('bottom-slacks-cream', 'bottom', '팬츠', '크림 와이드 팬츠', { color: '아이보리', pattern: '무지', material: '울 혼방', length: '롱', fit: '와이드', waist_rise: '하이', season: '봄·가을' }, '허리에 앞주름 양쪽 하나씩, 곧고 넓게 떨어진다', '노란 기가 적은 부드러운 크림색, 비치지 않는 도톰한 원단', '벨트 고리가 있고 벨트는 없음'),
  item('bottom-chino-beige', 'bottom', '팬츠', '베이지 코튼 팬츠', { color: '베이지', pattern: '무지', material: '코튼', length: '기본', fit: '스트레이트', waist_rise: '미드', season: '봄·가을' }, '비스듬한 앞주머니', '벨트 고리가 있고 벨트는 없음'),
  item('bottom-skirt-black', 'bottom', '스커트', '검정 미디스커트', { color: '블랙', pattern: '무지', material: '폴리', length: '미디', fit: 'A라인', waist_rise: '하이', season: '봄·가을' }, '주름과 트임 없는 매끈한 모양', '얇은 허리 밴드'),
  item('bottom-skirt-check-brown', 'bottom', '스커트', '브라운 체크 롱스커트', { color: '브라운', pattern: '체크', material: '울 혼방', length: '롱', fit: 'A라인', waist_rise: '하이', season: '가을·겨울' }, '짙은 브라운 바탕에 크림과 검정의 잔잔한 글렌 체크', '무릎 아래에서 살짝만 퍼지는 가는 A라인, 종아리 아래까지 오는 길이', '얇은 허리 밴드, 주름 없음'),
  item('bottom-shorts-denim', 'bottom', '쇼츠', '중청 데님 쇼츠', { color: '중청', pattern: '무지', material: '데님', length: '숏', fit: 'A라인', waist_rise: '하이', season: '여름' }, '밑단은 한 번 박은 깔끔한 마감, 찢어진 곳 없음', '은색 단추'),
  // 원피스
  item('dress-midi-black', 'dress', '원피스', '검정 민소매 미디 원피스', { color: '블랙', pattern: '무지', material: '폴리', length: '미디', fit: 'A라인', sleeve: '민소매', neckline: '라운드', season: '봄·여름·가을' }, '허리 절개선 하나', '장식 없음'),
  item('dress-shirt-sky', 'dress', '원피스', '하늘색 셔츠 원피스', { color: '스카이블루', pattern: '무지', material: '코튼', length: '미디', fit: '레귤러', sleeve: '긴팔', season: '봄·가을' }, '셔츠 카라와 앞 단추 한 줄, 흰 단추', '같은 천의 허리끈을 앞에서 묶은 모습'),
  // 신발
  item('shoes-sneakers-white', 'casual', '스니커즈', '흰색 가죽 스니커즈', { color: '화이트', material: '가죽', toe_shape: '라운드', heel_shape: '플랫', season: '사계절' }, '낮은 목, 흰 끈, 흰 고무창', '옆면에 줄무늬 · 별 · 글씨 같은 상징 없이 매끈함'),
  item('shoes-loafer-black', 'heels', '로퍼', '검정 페니 로퍼', { color: '블랙', material: '가죽', toe_shape: '라운드', heel_shape: '플랫', season: '봄·가을' }, '발등 띠에 가로 홈 하나, 금속 장식 없음', '낮은 검정 굽'),
  item('shoes-pumps-black', 'heels', '힐', '검정 펌프스', { color: '블랙', material: '가죽', toe_shape: '포인티드', heel_shape: '스틸레토', heel_height: '7cm', season: '봄·가을' }, '무광 가죽, 장식 없음', '밑창도 검정'),
  item('shoes-flat-black', 'heels', '플랫', '검정 발레 플랫', { color: '블랙', material: '가죽', toe_shape: '라운드', heel_shape: '플랫', season: '봄·여름·가을' }, '앞코에 가는 끈으로 묶은 작은 리본 하나', '밑창도 검정'),
  item('shoes-ankle-black', 'casual', '부츠', '검정 앵클부츠', { color: '블랙', material: '가죽', toe_shape: '라운드', heel_shape: '블록힐', heel_height: '5cm', boot_height: '앵클', season: '가을·겨울' }, '안쪽 지퍼, 겉에는 버클과 끈 없음'),
  // 가방
  item('bag-shoulder-black', 'bigbag', '숄더백', '검정 가죽 숄더백', { color: '블랙', material: '가죽', bag_size: '스몰', season: '사계절' }, '가로로 긴 부드러운 직사각형 몸체, 위쪽 지퍼', '같은 가죽의 짧은 어깨끈', '로고와 금속 글자 없음'),
  item('bag-suede-brown', 'bigbag', '숄더백', '브라운 스웨이드 숄더백', { color: '브라운', material: '스웨이드', bag_size: '미디엄', season: '가을·겨울' }, '짙은 초콜릿 브라운 스웨이드', '위가 살짝 처지는 부드러운 가로형 몸체', '같은 스웨이드의 어깨끈, 로고 없음'),
  item('bag-shoulder-burgundy', 'bigbag', '숄더백', '버건디 숄더백', { color: '버건디', material: '가죽', bag_size: '스몰', season: '사계절' }, '깊고 차분한 버건디, 무광 가죽', '가로로 길고 납작한 직사각형 몸체, 위쪽 지퍼', '같은 가죽의 짧은 어깨끈', '로고와 금속 글자 없음'),
  item('bag-tote-brown', 'bigbag', '토트백', '브라운 가죽 토트백', { color: '브라운', material: '가죽', bag_size: '라지', season: '사계절' }, '위가 열린 네모난 몸체', '손잡이 2개, 로고 없음'),
  item('bag-eco-ivory', 'bigbag', '토트백', '아이보리 에코백', { color: '아이보리', material: '코튼', bag_size: '라지', season: '사계절' }, '도톰한 면 캔버스, 같은 천의 긴 손잡이 2개', '프린트와 글씨 없음'),
  // 레그웨어
  item('leg-socks-white', 'scarfleg', '양말', '흰색 양말', { color: '화이트', pattern: '무지', material: '코튼', wear_height: '종아리', season: '사계절' }, '발목 위부터 세로 골지', '줄무늬와 글씨 없음', '두 짝 모두 옆모습으로, 발끝이 똑같이 왼쪽을 향한다'),
  item('leg-socks-black', 'scarfleg', '양말', '검정 양말', { color: '블랙', pattern: '무지', material: '코튼', wear_height: '종아리', season: '사계절' }, '발목 위부터 세로 골지', '줄무늬와 글씨 없음', '두 짝 모두 옆모습으로, 발끝이 똑같이 왼쪽을 향한다'),
  item('leg-tights-sheer-black', 'scarfleg', '스타킹', '검정 비치는 스타킹', { color: '블랙', pattern: '무지', material: '나일론', sheerness: '비침', season: '봄·가을' }, '20데니어쯤의 얇고 고른 비침', '허리 밴드는 조금 더 진함', '두 다리를 나란히 곧게'),
  item('leg-tights-opaque-black', 'scarfleg', '스타킹', '검정 불투명 스타킹', { color: '블랙', pattern: '무지', material: '나일론', sheerness: '없음', season: '가을·겨울' }, '80데니어쯤의 무광 불투명', '두 다리를 나란히 곧게'),
  item('leg-tights-beige', 'scarfleg', '스타킹', '스킨 베이지 스타킹', { color: '베이지', pattern: '무지', material: '나일론', sheerness: '비침', season: '봄·가을' }, '얇고 고른 비침의 옅은 베이지', '사람 다리가 아니라 빈 스타킹', '두 다리를 나란히 곧게'),
  // 패션 소품
  item('acc-belt-black', 'belthat', '가죽 벨트', '검정 가죽 벨트', { color: '블랙', material: '가죽', belt_width: '보통', season: '사계절' }, '은색 네모 버클, 로고 없음'),
  item('acc-belt-brown', 'belthat', '가죽 벨트', '브라운 가죽 벨트', { color: '브라운', material: '가죽', belt_width: '보통', season: '사계절' }, '옅은 금색 네모 버클, 로고 없음'),
  item('acc-cap-black', 'belthat', '볼캡', '검정 볼캡', { color: '블랙', pattern: '무지', material: '코튼', season: '사계절' }, '앞면에 자수와 글씨 없음', '챙은 자연스럽게 휜 모양'),
  item('acc-muffler-gray', 'scarfleg', '머플러', '회색 울 머플러', { color: '그레이', pattern: '무지', material: '울', season: '겨울' }, '양 끝에 짧은 술'),
  // 주얼리
  item('jewel-hoop-gold', 'jewel', '귀걸이', '골드 링 귀걸이', { metal_color: '골드', drop_length: '숏 드롭', pairing: '한 쌍', season: '사계절' }, '지름 약 2cm의 매끈한 둥근 링', '장식과 각인 없음'),
  item('jewel-pearl', 'jewel', '귀걸이', '진주 스터드 귀걸이', { metal_color: '실버', motif: '진주', drop_length: '스터드', pairing: '한 쌍', season: '사계절' }, '지름 약 8mm의 둥근 흰 진주 하나씩', '살짝 비스듬히 보아 진주 뒤로 가는 은색 침이 조금 보인다'),
  item('jewel-necklace-silver', 'jewel', '목걸이', '실버 원형 펜던트 목걸이', { metal_color: '실버', season: '사계절' }, '가는 체인에 작고 매끈한 원판 펜던트 하나', '각인 없음'),
];
