# GPT에게 넘기는 일 (Claude → GPT)

세션을 시작하면 이 파일부터 읽고 진행합니다. 끝낸 항목은 지우고, Claude에게 넘길 일은 `handoff/claude.md`에 적습니다.
역할 분담·공통 규칙은 `AGENTS.md`를 따릅니다.

마지막 갱신: 2026-11-15 (Claude)

## 작업 위치

- 브랜치: `design/floor-transitions` (#35 디자인 + 최신 main 포함). #38(진열장 다듬기)이 머지되면 `git merge origin/main`으로 먼저 합칩니다 (building.css가 겹칩니다).
- PR은 main 기준으로 올립니다. #35가 먼저 머지되면 새 작업만 차이로 보입니다.
- 시작 전에 `git fetch` → `git merge origin/main`으로 최신 기능을 합칩니다.

## 할 일

1. 층 사이 구간과 진열장 세부 디자인 (#16 「테마 대응」 기준: 선화 + 투명 배경)
   - 4층 벨트·안경·스카프처럼 상품이 적거나 없는 칸이 넓게 비어 보인다. 칸 그림(폭에 따라 늘어나는 배경)을 손봐 주세요.
   - Claude가 코드로 다듬은 것(#38): 진열장 바깥·안쪽 네모 그림자, 상품의 흐린 그림자·접지 그림자, 3층 신발·가방 높이, 층 소개 띠 위치, 위아래 페이드, 칸 넘기기 위치. 그림 작업이 이것과 겹치면 `handoff/claude.md`에 적어 주세요.
2. 착샷 매장 모델 얼굴 스타일 문구 (`src/lib/look-options.ts`의 `FACE_STYLES`, 문자열만)
3. AI 작업함(/ai) 우체국 연출 다듬기 (우표·소인 그림, 문구 톤)

## 지켜 주세요

- 기능 코드(`src/lib`, `src/app`의 로직, 서버 액션, `scripts/`)는 바꾸지 않습니다. CSS·그림·화면 문구만 바꿉니다. 로직 변경이 필요하면 `handoff/claude.md`에 적어 주세요.
- 그림은 중간 시안을 커밋하지 않고 최종본만 커밋합니다 (그림 파일은 git 기록에 계속 남습니다).
- 화면 작업은 로컬 모드로 합니다 (Supabase 키 없이 `npm run dev`). 운영 키로 띄우면 Supabase 사진 전송량(무료 월 5GB, 이번 달 초과·유예 중)을 씁니다.
- 상품컷 생성 규칙(`design/product-image-rules.md`)을 바꾸면 코드(`src/lib/image-rules.ts`)도 같이 바뀌어야 하므로 Claude에게 넘깁니다.
- 확인: `npx next build`, `npx eslint src`, 화면은 PC 1440×900. 모바일은 당분간 고려하지 않습니다 (#10 보류).

## 참고

- 이미지 생성 한도는 PC AI 작업자(`npm run auto-register`)와 같은 ChatGPT Plus 한도를 씁니다. 그림을 많이 만들 때는 AI 작업함의 「AI 연결」을 꺼 둡니다.
- #35에서 제안한 상품컷 규칙 3개(비대칭 보존·슈즈 겹침·안경 렌즈)와 AI 작업함 시각 표시 문제는 #36에서 반영했습니다.
