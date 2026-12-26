<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Maison Eun · 옷장 서비스 (작업 안내)

내 옷을 명품 매장처럼 층별로 진열하고, 골라 담아 코디를 만드는 개인 옷장 웹앱.
배포: https://wardrobe-service.vercel.app (계정 로그인으로 잠김). 소개와 실행 방법은 `README.md`, 데이터 스크립트는 `docs/workflow.md`.

이 파일은 매 세션 읽힌다. 규칙과 길잡이만 두고, 자세한 내용은 `docs/`에 둔다.

## 세션을 시작하면

1. 자기 앞 인수인계 파일을 읽는다: Claude는 `../wardrobe-handoff/claude.md`, GPT는 `../wardrobe-handoff/gpt.md`.
2. `gh issue list`로 할 일을 본다. 새 계획은 문서가 아니라 이슈로 만든다.
3. 고칠 화면의 `docs/screens/` 문서를 읽고, 구조나 디자인을 제안하기 전에 `docs/adr/`에서 이미 버린 안인지 본다.
4. 이슈 #504(그림 작업을 Cloudflare로 옮기는 시험)이 열려 있고 오늘 댓글이 없으면, 그날 첫 답에서 주인에게 오늘 시험할 것 하나를 먼저 알린다. 시험한 결과는 그 이슈에 댓글로 남긴다. 이슈를 닫으면 이 줄도 지운다.

## 꼭 지킬 것

| 규칙 | 이유 |
|---|---|
| `main`에 바로 push하지 않기. 브랜치에서 작업 → 로컬 모드로 확인 → PR로 합치기 | `main` push = 실제 사이트 배포 |
| Vercel 미리보기 배포는 웬만하면 열지 않기. 화면은 로컬 모드로 보고, 운영 데이터로만 볼 수 있는 것만 주인과 정해 연다 | 미리보기는 주소가 달라 브라우저에 남은 사진을 쓰지 못해, 처음 열면 옷장 사진 전체(약 20MB)를 Supabase에서 다시 받는다. 2026-12-09 하루 895MB (월 5GB 한도) |
| secret 키·비밀번호를 코드·커밋·채팅에 넣지 않기 | `SUPABASE_SERVICE_ROLE_KEY` 하나로 DB·사진 전부 읽고 지울 수 있음 |
| Supabase 키는 서버(서버 액션·route)에서만 | 브라우저로 나가면 안 됨 |
| 옷·룩북·상담·의뢰·내 정보·사진은 `ownedDb()`(`src/lib/supabase/owned.ts`)로만 읽고 쓰기 | 서버 키에는 RLS가 걸리지 않아, 바로 부르면 다른 사람의 데이터가 섞인다 (`docs/adr/0023`) |
| 쓰기 서버 액션은 `isOwner()` 확인 유지 | 시연용 계정은 보기만 (`docs/adr/0023`) |
| 지우는 동작(삭제·취소·기록 지우기·숨기기)은 버튼을 누른 뒤 `askConfirm()`(`src/components/site/ConfirmDialog.tsx`) 확인 창을 거치기. 문구에 무엇이 지워지는지, 되돌릴 수 있는지 적기 | 사진·결과는 되돌릴 수 없다. 새로 만드는 삭제도 같은 창을 쓴다 |
| 화면 작업·자동 확인은 로컬 모드(키 없음)로 | 운영 키로 띄우면 Supabase 무료 전송량(월 5GB)을 쓴다 (`docs/adr/0002`). Storage 경로는 덮어쓰지 않는다 |
| 계약을 바꾸기 전에 `docs/contracts.md`와 `grep`으로 참조처를 찾고 영향 표를 보여 주기 | DB·PC 작업자·ChatGPT 연결처럼 앱 밖에서 도는 것이 같이 바뀌어야 한다 |
| 이미지 파일은 git에 넣지 않기 | 상품컷은 Supabase Storage. 레포엔 `public/interiors/`의 그림 최종본과 `docs/images/`의 README 화면 사진(예시 옷만)만. 시안은 `../wardrobe-handoff/art/`에 둔다 |
| 그림은 압축해서 넣기: 실사·사진은 손실 WebP 품질 85, 선화·마스크만 무손실. 한 장 300KB·반복 타일 100KB 이하. 넣기 전 `npm run art:optimize -- <파일>` | 그림은 파일 그대로 전송되고 CSS 배경은 Next가 줄여 주지 않는다. 무료 호스팅 전송량 한도를 아낀다 |
| 유료 API·로컬 LLM 쓰지 않기. 앱 안에서는 AI를 부르지 않기 | 무료 운영 (`docs/adr/0001`) |
| CSS는 덧붙이지 말고 그 자리를 고치기. 색은 테마 변수만 | `docs/workflow.md`의 「CSS 규칙」 |
| PR은 성격별로 나누기 (구조 변경 / 정리 / 삭제 / 계약 변경) | 문제가 생기면 그것만 되돌린다 |
| 주석·문서는 짧게, 한국어, 격식체. 화면 문구는 명품 매장 직원이 응대하듯 해요체 (「보관해 드렸어요」 「준비되는 대로 전해 드릴게요」). 컨시어지 답장은 담당 스타일리스트의 말투를 따른다: 기본 담당은 해요체, 반말 담당은 반말 (작업자 프롬프트의 `toneOf`, `docs/adr/0017`) | 주인 선호. 사용자가 응대받는 느낌이 나야 한다 |

## 디자인에서 지킬 것

「명품 매장에 온 느낌」이 목표다. 현실 드레스룸 느낌이 아니다. 전체 원칙은 `docs/project.md`.

- 심플하게. 화면이 그림 한 장처럼 보이면 서비스 흐름이 묻힌다. 소품 수는 정해 두지 않고 화면에 놓아 보며 조율한다.
- 주인이 보고 누르는 곳은 흰 면, 지켜보기만 하는 곳은 한 톤 어둡게.
- 화면은 PC 1920×1080 이상 기준(2026-12-10부터, 예전엔 1440×900). **핸드폰에는 따로 만든 간단한 화면을 보인다** (`docs/adr/0003`). PC 화면을 고치면 핸드폰(390×844, 기기 모드)도 함께 본다.
- 테마(아이보리·월넛 / 화이트 / 누아르 월넛)는 CSS 변수만 바꾼다(`src/components/site/theme.ts`). 그림 속 색은 테마를 따라가지 않으므로 선화 + 투명 배경으로 만든다.

## 실행과 확인

| 무엇 | 방법 |
|---|---|
| 로컬 모드 (화면 작업은 이걸로) | `npm install` → `npm run dev`. `.env.local`에 키가 있는 PC에서는 `SUPABASE_URL= SUPABASE_SERVICE_ROLE_KEY= npx next dev -p 3111` |
| Supabase 모드 | `.env.local`에 키 (`.env.local.example` 참고) |
| PC AI 작업자 | `npm run auto-register` (`docs/workflow.md`의 「PC AI 작업자」). 설정의 「작업실 OPEN · CLOSED」(예전 이름 「AI 연결」)가 스위치다 |
| 확인 | `npx tsc --noEmit` · `npx eslint src scripts` · `npm test`(코디 규칙 · 색만 옮기기) · `npx next build`. PR마다 타입·린트·테스트는 CI(`.github/workflows/check.yml`)가 다시 돈다 |
| 화면 확인 | `npm run screens:shoot` · `screens:styles` · `screens:css-clean` (`docs/workflow.md`) |

보고할 때는 화면으로 본 것과 못 본 것을 나눠 적는다. 화면이나 흐름을 바꾼 묶음이 끝나면 `../wardrobe-handoff/gpt.md`에 QA를 요청하고, 이번에 정한 판단도 함께 적는다(`docs/qa.md`).

## 어디에 뭐가

| 화면·기능 | 코드 | 문서 |
|---|---|---|
| 입구 `/` | `src/app/page.tsx`, `src/components/site/Entrance.tsx` | `docs/screens/entrance.md` |
| 옷장 `/wardrobe` (진열·목록·Styling room·새 옷 넣기) | `src/components/wardrobe/`, `src/styles/boutique.css`·`building.css`·`room-tabs.css`·`catalog-grid.css`·`filters.css` | `docs/screens/wardrobe.md` |
| 컨시어지 `/ai` (상담) | `src/components/site/Consult.tsx`·`ConsultParts.tsx`·`consult-jobs.ts`·`ClientCard.tsx`(고객 카드, 값 모양 `src/lib/card-profile.ts`), `src/styles/letters.css` · 서버 `src/app/ai-job-actions.ts`, `src/lib/ai-jobs.ts`, 달력 일정 `src/lib/calendar.ts` | `docs/screens/concierge.md` |
| 룩북 `/lookbook` | `src/components/site/Lookbook.tsx`·`LookBoard.tsx`·`LookCalendar.tsx`(벽 달력) | `docs/screens/lookbook.md` |
| 옷장 기록 `/insights` (메뉴에 없음, 옷장 서랍 위 칸의 「옷장 기록」 버튼으로 옷장 진열 자리에 띄운다) | `src/components/site/Insights.tsx`·`StyleRadar.tsx`, `src/lib/insights.ts`, 스타일 분류 `src/lib/styles.ts`, `src/styles/insights.css` | `docs/screens/insights.md` |
| 상단 메뉴·화면 설정 | `src/components/site/SiteHeader.tsx`(루트 레이아웃에서 한 번만 그린다), `src/app/settings-actions.ts`, `theme.ts` | `docs/contracts.md` |
| 옷·룩북 서버 액션, 링크 읽기 | `src/app/actions.ts`, `src/app/ai-actions.ts`, `src/lib/ai/` | |
| 옷 속성 선택지·필터 | `src/lib/attr-options.ts`, `src/lib/item-filter.ts`, `src/lib/styling-fields.ts` | `docs/screens/wardrobe.md` |
| 상품컷 대기열 | `src/lib/inbox.ts`, `src/app/api/inbox/` | `docs/contracts.md` |
| PC 작업자와 그 API | `scripts/auto-register/`, `src/app/api/worker/`, `src/lib/image-rules.ts`(↔ `design/product-image-rules.md`) | `docs/contracts.md` |
| 상품컷 고정 주소 | `src/app/img/[...path]/route.ts` (자기 사진만, 브라우저 30일 캐시) | |
| 로그인 · 계정 권한 | `src/proxy.ts`, `src/lib/auth*.ts`, `src/lib/supabase/session.ts`·`owned.ts`(데이터의 주인), `src/app/login/`. `/mcp`·`/oauth`·`/.well-known`은 토큰으로 확인 | |
| 시연용 계정이 보는 예시 이야기 (상담 하나에 기능 하나, 제목은 「[기능] 무엇」. 설정의 「시연용으로 보기」로 확인, 로컬 모드에서도 된다) | `src/data/demo-story.ts`(옷 · 상담 · 룩 · 달력 · 고객 카드), 맡기는 과정의 말풍선 `src/data/demo-talk.ts`, 내보내는 곳 `src/lib/demo.ts`, `src/components/site/PreviewBar.tsx`·`preview.ts` | `docs/contracts.md` |
| 매장 안내 `/tour` (처음 온 사람의 튜토리얼, 입구에서 시작) | `src/app/tour/`, `src/components/site/TourGuide.tsx`·`TourInvite.tsx`, `src/lib/tour.ts`·`tour-items.ts`, `src/styles/tour.css` | `docs/screens/tour.md` |
| ChatGPT 연결 (MCP·OAuth) | `src/app/mcp/`, `src/lib/mcp/`, `src/app/oauth/`, `src/app/.well-known/` | `docs/contracts.md` |
| 핸드폰 화면 (창 너비가 아니라 기기로 가른다) | `src/lib/phone.ts`·`phone-server.ts`, `src/components/site/PhoneNav.tsx`·`PhoneIcon.tsx`, `src/components/wardrobe/PhoneWardrobe.tsx`, `src/styles/phone.css`(핸드폰 스타일은 여기에만), 홈 화면 아이콘 `src/app/manifest.ts`·`app-icon/` | `docs/screens/phone.md` |
| 예전 CSS의 색을 테마 변수로 덮기 | `src/styles/theme-bind.css` (가장 나중에 불러온다) | |
| 화면 확인 도구 | `scripts/screens/` | `docs/workflow.md` |

문서 전체 안내는 `docs/README.md`. 지운 코드·그림은 `docs/removed.md`.

## 역할과 인수인계

| 담당 | 맡는 일 |
|---|---|
| 주인 | 방향 결정, 운영 DB 적용, 설정 |
| Claude | 화면 구조·기능·문구, 서버·데이터, 정리·배포, 문서 |
| GPT | 그림 생성, **QA**: 기능 버그 · 화면 깨짐 · 한국어 문구 · 흐름, 주인과 정한 판단이 지켜지고 지금도 맞는지를 써 보고 알린다. 코드는 고치지 않는다 (`docs/qa.md`, `docs/adr/0004`) |

| 파일 | 쓰는 쪽 → 읽는 쪽 | 내용 |
|---|---|---|
| `../wardrobe-handoff/gpt.md` | Claude → GPT | 그림 요청서: 놓일 자리, 표시 크기, 결, 파일 이름. QA 요청: 볼 범위, 주소, 바뀐 것 |
| `../wardrobe-handoff/claude.md` | GPT → Claude | 그림 전달서: 만든 파일, 조각 나눔, 표시 px. QA 결과 (`docs/qa.md`의 표) |

- 두 파일은 앱 코드와 분리한 `handoff` 브랜치에 있고, 작업 폴더 옆 `../wardrobe-handoff/` 폴더에 늘 꺼내 둔다. 지금 어느 브랜치에서 작업하든 이 한 곳만 읽고 쓴다. 참고 사진은 그 폴더의 `refs/`(git 제외).
- 넘길 일은 채팅이 아니라 이 파일에 적고 `handoff` 브랜치에 바로 커밋한다(PR 없음). 끝낸 항목은 지우고 「마지막 갱신」 날짜를 고친다.
- 폴더가 없는 PC에서는 `git worktree add ../wardrobe-handoff handoff`로 꺼낸다.
- GPT의 작업 공간은 이 폴더 하나다. 그림은 그 폴더의 `art/`(git 제외)에 두고, 코드 작업 폴더에는 파일을 만들거나 덮어쓰지 않는다. 쓰기로 한 그림만 Claude가 작업 브랜치의 `public/interiors/`로 옮겨 커밋한다.
- 이 파일들에는 **지금 할 일만** 둔다. 화면 구조는 `docs/screens/`, 정한 방향은 `docs/adr/`에 적는다.

## 계획과 라벨

앞으로 할 일은 [GitHub 이슈](https://github.com/silver-ring-data/wardrobe-service/issues)에 둔다. 작업 PR 본문에 `closes #번호`를 적어 머지와 함께 닫는다.

| 라벨 | 뜻 |
|---|---|
| `다음 할 일` · `후속 기능` · `그림 작업` · `정리` | 작업 종류 |
| `담당: GPT` · `담당: Claude` | 누가 맡는지 |
