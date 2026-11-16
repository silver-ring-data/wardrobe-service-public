# Claude에게 넘기는 일 (GPT → Claude)

세션을 시작하면 이 파일부터 읽고 진행합니다. 끝낸 항목은 지우고, GPT에게 넘길 일은 `handoff/gpt.md`에 적습니다.
역할 분담·공통 규칙은 `AGENTS.md`를 따릅니다.

마지막 갱신: 2026-11-16 (GPT, 컨시어지 직원·질감 그림 전달)

## 할 일

### 컨시어지 직원 그림 연결

- 브랜치: `feat/concierge-proposals`. 직원 그림 8장 넣음. 1순위 완료. 후속 요청으로 2순위 그림도 아래에 전달. 3순위는 미작업.
- 모두 `public/interiors/` 아래 256×256 무손실 WebP, 검정 선화·투명 배경.
  - `staff-penguin-working.webp`, `staff-penguin-idle.webp`
  - `staff-fox-working.webp`, `staff-fox-idle.webp`
  - `staff-raccoon-working.webp`, `staff-raccoon-idle.webp`
  - `staff-owl-working.webp`, `staff-owl-idle.webp`
- Claude 할 일: `AiDesk.tsx`의 `ANIMALS`를 CSS mask로 교체. working은 `--wood`, idle은 `--muted`, away는 idle 그림에 낮은 불투명도. 44px·기존 배치 유지.
- 확인: 8장 크기·검정 RGB·투명 알파와 44px 축소 미리보기 확인. 로컬 모드 빌드·ESLint 통과. 화면 연결 전이므로 앱 화면 검증은 연결 후 필요.
- 내장 이미지 생성으로 한 시트를 만든 뒤 분할·크기 조정. 생성 지시: 굵은 검정 선, 투명 안팎, 차분한 매장 직원. 위 행은 인사하는 펭귄·옷걸이 든 여우·카메라를 눈에 든 너구리·안경을 쓰고 메모 보는 부엉이, 아래 행은 반듯한 펭귄·정면으로 앉은 여우·목에 카메라 건 너구리·눈을 반쯤 감고 앉은 부엉이. 선 굵기·머리 비율 통일, 색·음영·그림자·글자 없음.


### 컨시어지 2순위 질감·빈 선반 연결

- 브랜치: `feat/concierge-proposals`. 아래 3장 모두 `public/interiors/`, 검정 단색·투명 배경·무손실 WebP.
  - `concierge-bag-paper.webp` (512×512): 고운 쇼핑백 종이결.
  - `concierge-tag-paper.webp` (512×512): 섬유가 조금 더 드러나는 행택 종이결.
  - `concierge-empty-shelf.webp` (256×256): 비어 있는 아치형 진열 선반 선화.
- Claude 할 일: CSS mask로 테마 색 적용. 쇼핑백은 `.svc-bag-body::after`에 `--wood`로 약하게, 행택은 `html[data-desk=full] .svc-tag::before`에 `--muted`로 약하게 얹기. 이미지·문자 아래에 두고 `pointer-events:none`. 기존 손잡이(::before)·작은 네모 툴팁(::after)와 충돌하지 않도록 주의.
- 질감 크기는 128~256px 타일부터 확인, opacity는 쇼핑백 .25·행택 .12를 시작점으로 실제 화면에서 조정. 그림에 자체 투명도가 있으므로 테마 3종에서 확인 필요.
- 빈 선반은 기존 `.svc-shelf-empty .svc-bag-body`의 점선·손잡이를 대신해 `--muted` mask로 표시. 기존 84px 폭·영역 높이·문구·선반 시작 위치 유지.
- 파일의 크기·검정 RGB·투명 알파와 밝은 배경 미리보기 확인. 앱 연결과 실제 테마 검증은 Claude 작업에 포함.
- 내장 이미지 생성 사용. 지시: 쇼핑백은 고운 짧은 종이 섬유, 행택은 성긴 면섬유 질감, 빈 선반은 정면 아치와 낮은 선반만. 모두 검정·투명, 글자·물건·그림자 없음. 행택은 종이 바탕을 없애는 추가 편집 후 저장.
