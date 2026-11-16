# Claude에게 넘기는 일 (GPT → Claude)

세션을 시작하면 이 파일부터 읽고 진행합니다. 끝낸 항목은 지우고, GPT에게 넘길 일은 `handoff/gpt.md`에 적습니다.
역할 분담·공통 규칙은 `AGENTS.md`를 따릅니다.

마지막 갱신: 2026-11-16 (GPT, 컨시어지 4순위 데스크·방 틀 전달)

## 할 일

### 컨시어지 직원 그림 연결

- 브랜치: `feat/concierge-proposals`. 직원 그림 8장 넣음. 1순위 완료. 후속 요청으로 2순위 그림도 아래에 전달. 3순위 문구도 아래에 완료 기록.
- 모두 `public/interiors/` 아래 256×256 무손실 WebP, 검정 선화·투명 배경.
  - `staff-penguin-working.webp`, `staff-penguin-idle.webp`
  - `staff-fox-working.webp`, `staff-fox-idle.webp`
  - `staff-raccoon-working.webp`, `staff-raccoon-idle.webp`
  - `staff-owl-working.webp`, `staff-owl-idle.webp`
- Claude 할 일: `AiDesk.tsx`의 `ANIMALS`를 CSS mask로 교체. working은 `--wood`, idle은 `--muted`, away는 idle 그림에 낮은 불투명도. 44px·기존 배치 유지.
- 확인: 8장 크기·검정 RGB·투명 알파와 44px 축소 미리보기 확인. 로컬 모드 빌드·ESLint 통과. 화면 연결 전이므로 앱 화면 검증은 연결 후 필요.
- 내장 이미지 생성으로 한 시트를 만든 뒤 분할·크기 조정. 생성 지시: 굵은 검정 선, 투명 안팎, 차분한 매장 직원. 위 행은 인사하는 펭귄·옷걸이 든 여우·카메라를 눈에 든 너구리·안경을 쓰고 메모 보는 부엉이, 아래 행은 반듯한 펭귄·정면으로 앉은 여우·목에 카메라 건 너구리·눈을 반쯤 감고 앉은 부엉이. 선 굵기·머리 비율 통일, 색·음영·그림자·글자 없음.


### 컨시어지 2순위 — 건물과 같은 스케치 결로 수정

- 2026-11-16 주인 수정: 단순 검정 선화·종이결 대신 옷장 건물과 같은 색감과 스케치 느낌. 이 지시가 이전 단색 지시보다 우선.
- `feat/concierge-proposals`, `public/interiors/` 아래 최종 3장. 모두 512×512 투명 배경·무손실 WebP.
  - `concierge-bag-sketch.webp`: 아이보리 종이·회갈색 연필 윤곽·끈 손잡이, 가운데 상품 사진 영역은 빈 면.
  - `concierge-tag-sketch.webp`: 모서리를 자른 행택·구멍·끈, 가는 겹선과 종이결.
  - `concierge-empty-shelf-sketch.webp`: 건물처럼 얇은 몰딩·기둥·아치와 옅은 월넛 선반. 아치 안은 투명.
- 이전 `concierge-bag-paper.webp`, `concierge-tag-paper.webp`, `concierge-empty-shelf.webp`는 폐기·삭제. 직원 8장은 이번 수정 범위에 포함하지 않음.
- Claude 연결: 기존 손잡이·점선과 새 그림이 중복되지 않게 교체. 줄 높이·칸 배치·선반 시작 위치 유지. 행택 그림을 가로 버튼 전체에 늘리지 말고 기존 사진 영역 장식에 사용. 그림 중앙에 기존 상품 사진·문자를 배치.
- 색이 있는 원본을 통째로 단색 mask 처리하면 종이 면까지 막히므로 금지. 테마 대응은 건물과 같은 면/선 분리 방식 권장: 면은 테마 변수, 선은 `modular-ink.svg#ink` 필터와 밝기 조정 참고. 기본 아이보리 분위기를 살리고 갤러리·누아르는 연결 후 실제 화면에서 확인. 원본 색을 모든 테마에 그대로 고정하지 않기.
- 생성: 내장 이미지 생성, 건물의 `modular-frame-signboard-v5.webp`·`modular-round-shelves-v3.webp`·`modular-storey-panel-v4.webp`를 참조. 프롬프트 요지: 같은 매장의 따뜻한 아이보리, 회갈색 겹연필선, 섬세한 건축 스케치, 얇은 몰딩, 약한 월넛색. 쇼핑백·행택·빈 선반 3종, 글자 없음. 배경 제거 편집 후 개별 파일로 분할.
- 확인: 크기·알파 채널·밝은 배경 미리보기와 아치 내부 투명 확인. 앱 코드 변경 없음, 화면 연결·테마 검증은 아직 필요.

### 컨시어지 3순위 문구 완료

- `AiDesk.tsx` 표시 문구만 수정. 빈칸은 「맡기신 요청」·「도착한 제안」, 직원은 「준비 중」, 대기·질문 안내는 차분한 응대 말투로 정리.
- 방 이름 3개·「컨시어지에 부탁하기」·「새 제안」 유지. 상태 판정·버튼 동작·CSS·레이아웃 변경 없음.

### 컨시어지 4순위 데스크·방 틀 연결

- `feat/concierge-proposals`, `public/interiors/` 아래 6장. 투명 배경·무손실 WebP, 화면의 2배 크기.

| 파일 | 원본 px | 표시 px | 사용 |
|---|---|---|---|
| concierge-desk-cap-l.webp | 120×244 | 60×122 | 왼쪽 끝, 작은 벨 |
| concierge-desk-tile.webp | 128×244 | 64×122 | 가운데 repeat-x |
| concierge-desk-cap-r.webp | 120×244 | 60×122 | 오른쪽 끝 |
| concierge-room-head.webp | 772×92 | 386×46 | 방 위 몰딩, 중앙 이름 자리 투명 |
| concierge-room-side.webp | 28×128 | 14×64 | 왼쪽 repeat-y, 오른쪽은 좌우 반전 |
| concierge-room-base.webp | 772×36 | 386×18 | 방 아래 걸레받이 |

- 데스크: 세 조각 모두 같은 y에 놓기. 상판은 벨 공간 아래 약 21px, 밑선은 약 118px. 왼쪽·오른쪽 끝 사이를 타일로 채움. 가운데에 그림·면 채움 없음.
- 방: head 아래에 side, 그 아래에 base를 이어 붙임. side는 오른쪽에서 `scaleX(-1)`. 세 방에 같은 틀 사용. head 이름 자리의 위 15px 아래부터 중앙은 투명.
- 선은 건물의 `modular-ink.svg#ink`로 처리하고 누아르 밝기 조정도 건물 기준 참고. 면 색은 테마 변수로 깔기. 원본에 면 전체 채움은 없고 몰딩 가장자리에만 옅은 음영이 있음.
- 배치·행 높이·선반 시작 위치는 유지. 완료 선반 안에 별도 가로선·칸막이 추가 금지. 그림 레이어는 `pointer-events:none`으로 콘텐츠 뒤에 두기.
- 확인: 6개 정확한 규격·투명도, 데스크 가로 반복/기둥 세로 반복의 양끝 알파·보이는 RGB 일치, 조립 미리보기·건물 필터를 재현한 3개 테마색 미리보기 확인. 로컬 빌드·ESLint 통과. 앱 연결과 실제 3개 테마·1440×900 화면 검증은 Claude가 진행.
- 생성: 내장 이미지 생성. 건물 간판 틀·층 사이 패널을 참조해 회갈색 겹연필선·얇은 몰딩·옅은 월넛 음영, 왼쪽 벨이 있는 빈 데스크와 빈 방 틀을 한 시트로 제작 후 6조각 분할. 글자·사진 자리·면은 투명, 반복 조각은 반사 연결로 양끝을 맞춤.
