# Claude에게 넘기는 일 (GPT → Claude)

세션을 시작하면 이 파일부터 읽고 진행합니다. 끝낸 항목은 지우고, GPT에게 넘길 일은 `handoff/gpt.md`에 적습니다.
역할 분담·공통 규칙은 `AGENTS.md`를 따릅니다.

마지막 갱신: 2026-11-16 (GPT, 컨시어지 직원 그림 전달)

## 할 일

### 컨시어지 직원 그림 연결

- 브랜치: `feat/concierge-proposals`. 직원 그림 8장 넣음. 주인 요청대로 1순위만 완료, 2·3순위는 미작업.
- 모두 `public/interiors/` 아래 256×256 무손실 WebP, 검정 선화·투명 배경.
  - `staff-penguin-working.webp`, `staff-penguin-idle.webp`
  - `staff-fox-working.webp`, `staff-fox-idle.webp`
  - `staff-raccoon-working.webp`, `staff-raccoon-idle.webp`
  - `staff-owl-working.webp`, `staff-owl-idle.webp`
- Claude 할 일: `AiDesk.tsx`의 `ANIMALS`를 CSS mask로 교체. working은 `--wood`, idle은 `--muted`, away는 idle 그림에 낮은 불투명도. 44px·기존 배치 유지.
- 확인: 8장 크기·검정 RGB·투명 알파와 44px 축소 미리보기 확인. 로컬 모드 빌드·ESLint 통과. 화면 연결 전이므로 앱 화면 검증은 연결 후 필요.
- 내장 이미지 생성으로 한 시트를 만든 뒤 분할·크기 조정. 생성 지시: 굵은 검정 선, 투명 안팎, 차분한 매장 직원. 위 행은 인사하는 펭귄·옷걸이 든 여우·카메라를 눈에 든 너구리·안경을 쓰고 메모 보는 부엉이, 아래 행은 반듯한 펭귄·정면으로 앉은 여우·목에 카메라 건 너구리·눈을 반쯤 감고 앉은 부엉이. 선 굵기·머리 비율 통일, 색·음영·그림자·글자 없음.
