<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Maison Eun · 옷장 서비스 (작업 안내)

내 옷을 명품 매장처럼 층별로 진열하고, 골라 담아 코디를 만드는 개인 옷장 웹앱.
배포: https://wardrobe-service.vercel.app (비밀번호로 잠김). 구조·스크립트는 `README.md`.

## 꼭 지킬 것

| 규칙 | 이유 |
|---|---|
| `main`에 바로 push하지 않기. 브랜치에서 작업 → push하면 Vercel 미리보기 → 확인 후 합치기 | `main` push = 실제 사이트 배포 |
| secret 키·비밀번호를 코드·커밋·채팅에 넣지 않기 | `SUPABASE_SERVICE_ROLE_KEY` 하나로 DB·사진 전부 읽고 지울 수 있음 |
| Supabase 키는 서버(서버 액션·route)에서만 | 브라우저로 나가면 안 됨 |
| 쓰기 서버 액션은 `isOwner()` 확인 유지 | 구경용(`GUEST_PASSWORD`)은 보기만 |
| 화면 작업·자동 테스트는 로컬 모드(키 없음)로 | 운영 키로 띄우면 사진을 Supabase Storage에서 받아 무료 전송량(Cached Egress, 월 5GB)을 쓴다. 2026-11 개발 중 115%로 넘었다. Storage 경로는 덮어쓰지 않는다(`/img`가 같은 주소를 오래 캐시한다) |
| 이미지 파일은 git에 넣지 않기 | 상품컷은 Supabase Storage. 레포엔 `public/interiors/` 배경만 |
| 디자인은 "명품 매장 인테리어" 톤 유지 | 현실 드레스룸 느낌 X |
| 주석·문서는 짧게, 한국어 | 주인 선호 |
| 유료 API·로컬 LLM 쓰지 않기 | 무료 운영 원칙. AI 작업은 ChatGPT(Plus 구독)로 한다: 대화는 MCP로 옷장을 읽고 쓰고, 상품컷·분석은 PC 자동 등록이 Codex CLI(구독 로그인)로 만든다. 앱 안에서는 AI를 부르지 않는다 |

## 옷 속성 기준

| 기준 | 내용 |
|---|---|
| 목적 | 옷 정보 분석이 아니라 코디. 코디에 쓰지 않는 정보(총장, 혼용률, 제조국, 안감, 신축성, 두께·보온)는 두지 않는다 |
| 선택지 | `src/lib/attr-options.ts` 목록만 쓴다. 목록 밖 내용은 비고(notes)에 적는다 |
| 아이템 탭 | 사진으로 알 수 없는 것만: 계절, 소재, 사이즈, 비침(있을 때), 굽 높이 |
| 상세 정보 창 | 전체 속성. 색·무늬·핏처럼 사진으로 보이는 것, 용도·분위기처럼 AI에 전달하려고 적는 것도 여기서 본다 |

## 테마

내 정보에서 고르는 테마(아이보리·월넛 / 화이트 갤러리 / 누아르 월넛)는 CSS 변수만 바꾼다 (`src/components/site/theme.ts`).

| 기준 | 내용 |
|---|---|
| 화면 색 | `var(--paper)` 바탕, `--surface`·`--soft` 면, `--white` 입력칸·카드, `--ink` 글자, `--muted` 보조 글자, `--line` 선, `--wood`·`--wood-light` 강조. 색을 직접 적으면 테마가 바뀌어도 따라오지 않는다 |
| 예외 | 그림자·반투명 막, 나무색 버튼 위 밝은 글자(`#f6efe4`), 색상 견본 |
| 예전 CSS | 색을 직접 적은 곳은 `src/styles/theme-bind.css`에서 변수로 덮어쓴다 |
| 이미지 | 이미지 속 색은 테마를 따라가지 않는다. 그림을 새로 만들 때는 #16의 「테마 대응」 기준을 따른다 |

## 실행

| 모드 | 방법 | 데이터 |
|---|---|---|
| 로컬 (키 없음) | `npm install` → `npm run dev` | `src/data/seed-items.json`, 편집은 브라우저 저장. 화면 작업은 이걸로 충분 |
| Supabase | `.env.local`에 키 (`.env.local.example` 참고) | DB + Storage |
| PC AI 작업자 | `.env.local`에 `INBOX_TOKEN`·`AUTO_REGISTER_URL`·`AUTO_REGISTER_DIR` → `npm run auto-register` (한 번만: `-- --once`). 로그인 때 창 없이 자동 시작: `scripts/auto-register/install-autostart.ps1` (작업자를 돌릴 폴더에서 한 번 실행, 기록은 `auto-register.log`) | Codex CLI(`codex login`, ChatGPT 계정)로 컨시어지(/ai) 요청과 상품컷 대기열을 처리. 앱의 AI 연결(on/off)이 스위치다: 꺼져 있으면 1분마다 확인만 하고 쉰다. 서버(Vercel)에도 같은 `INBOX_TOKEN` |

확인: `npx next build` · `npx eslint src`. 화면은 PC 1440×900 기준으로 본다. **모바일은 당분간 고려하지 않는다** (2026-11-15 결정, #10 보류). 모바일 때문에 PC 화면을 바꾸지 않는다.

## 어디에 뭐가

| 경로 | 내용 |
|---|---|
| `src/app/actions.ts` | 옷·룩북 서버 액션 |
| `src/app/settings-actions.ts` | 내 정보·테마·손글씨 메모 표시·컨시어지 접수·준비 표시 (`profile.data`). 화면 설정은 `SiteHeader`가 `html[data-theme]`·`[data-notes]`·`[data-desk]`로 걸고 CSS가 따른다 |
| `src/app/ai-actions.ts` | 링크 읽기 서버 액션 (주인만, AI 호출 없음). 규칙 조합 추천·살까 말까는 컨시어지로 바뀌어 지웠다 |
| `src/lib/ai/` | 계절 궁합·AI에 넘기는 옷 설명(`rules.ts`), 링크 읽기(`product-link.ts`) |
| `src/lib/inbox.ts` · `src/app/api/inbox/` | 상품컷 대기열. 새 옷은 앱·ChatGPT·감시 폴더 어디서 들어오든 원본만 올려 대기(`prepared=false`, `products/inbox/`)로 두고, 자동 등록이 상품컷으로 바꾼다. API는 `INBOX_TOKEN`으로 확인 |
| `src/lib/ai-jobs.ts` · `src/app/ai-job-actions.ts` · `/ai` (`AiDesk`) | 컨시어지(이전 이름 AI 작업함): 매장 1층 복도에 방 세 개(101 스타일링 살롱=코디 추천, 102 포토 스튜디오=착샷, 103 프라이빗 상담실=살까 말까·비교)가 나란히 있다. 맨 위는 층 안내 줄(「1F · Concierge」, 자리를 비웠을 때의 안내), 방마다 위에서 아래로 명패(호실 번호 · 방 이름 · 응대 표시등) → 요청 버튼(색을 채운 버튼, 그 방에 맡긴다) → 진행 줄(왼쪽 작업 자리: 직원 · 준비 중인 요청 / 오른쪽 대기 자리: 차례를 기다리는 요청, 방마다 거치대 모양이 다르다) → 완료 선반 순이다. 줄 높이가 고정이라 완료 선반 시작 위치가 움직이지 않는다. 끝난 요청(완료·다시 요청 필요)은 모두 완료 선반에 놓이고, 요청을 누르면 방 위에 창으로 펼친다(제목 바로 아래에 스타일리스트 한마디, 스크롤 없이 사진 옆에 Styling room처럼 옷을 놓는다, 같은 방의 이전·다음). 방마다 직원(여우·너구리·부엉이)이 일하는 중/대기 중/자리 비움을 보여 주고, 상태가 바뀐 요청은 예전 자리에서 새 자리로 옮겨 간다. 진행 줄 표시(요약=작은 네모 / 자세히=행택)는 설정에서 고른다. 열어 본 제안은 브라우저에 기억해 안 본 것에 「새 제안」 띠를 단다. 로컬 모드 개발 서버에서는 예시 요청(`src/data/demo-jobs.ts`, 20초마다 한 건씩 진행)으로 화면을 확인한다. 방의 요청 버튼을 누르면 「새 요청」 창이 그 종류로 열린다(Styling room에서는 창 안에서 고른다). 살까 말까는 후보 1~3개를 받아 하나면 `purchase`, 둘 이상이면 `compare` 작업으로 남긴다(화면에서는 둘 다 「살까 말까」). 살까 말까·비교는 후보 옷 상품컷(`products/candidates/`, `src/lib/candidate.ts`)을 만들어 내 옷과 함께 코디 보드에 놓는다. 받은 제안에는 이어서 물을 수 있다(`question` 작업, `input.parent_id`로 원래 요청에 붙는다). 매장 모델 얼굴 보관함은 설정(`ModelDesk`), 착샷마다 쓸 얼굴은 착샷 요청에서 고른다(`ShotForm`). 요청은 행택, 제안은 쇼핑백으로 보인다. AI 요청을 `ai_jobs`에 넣고 PC 작업자가 결과를 채운다. AI 연결 on/off(`AiConnection`, 켜고 끄기는 설정에서만, 컨시어지·새 옷 넣기는 상태만)·PC 마지막 확인 시각은 `app_state`(key `ai`). PC 작업자 API는 `/api/worker` (`INBOX_TOKEN`) |
| `scripts/auto-register/` · `src/lib/image-rules.ts` | PC 자동 등록 스크립트와 상품컷 생성 규칙(`design/product-image-rules.md`를 코드로 옮긴 것, 둘을 같이 고친다) |
| `src/lib/attr-options.ts` | 옷 속성 선택지 (색·소재·기장 등). 정보 수정 화면·AI 분석이 이 목록만 쓴다. 목록 밖 내용은 비고로 |
| `src/lib/item-filter.ts` | Boutique 필터 (소분류·계절·용도·분위기·색 계열) |
| `src/app/img/[...path]/route.ts` | 상품컷 고정 주소 (브라우저 30일, 상품컷은 Vercel CDN 1년 캐시) |
| `src/components/site/SiteHeader.tsx` | 상단 메뉴. 루트 레이아웃(`src/app/layout.tsx`)에서 한 번만 그려 페이지를 옮겨도 그대로다. 옷장 안의 로고·옷장 링크는 층 이동(`maison:floor` 이벤트) |
| `src/components/site/ConciergeRequest.tsx` | 컨시어지 새 요청 창(코디 추천·착샷·살까 말까). 컨시어지와 Styling room이 같이 쓴다 |
| `src/proxy.ts` · `src/lib/auth*.ts` | 비밀번호 잠금 (주인/구경). `/mcp`·`/oauth`·`/.well-known`은 잠금에서 빼고 토큰으로 확인 |
| `src/app/mcp/` · `src/lib/mcp/` | ChatGPT 연결용 MCP 서버. 도구 정의(`tools.ts`), 서명 토큰(`token.ts`), OAuth 공통(`oauth.ts`) |
| `src/app/oauth/` · `src/app/.well-known/` | MCP 연결용 OAuth: 클라이언트 등록, 연결 허용 화면(주인 비밀번호), 토큰 발급, 메타데이터 |
| `src/app/page.tsx` · `src/components/site/Entrance.tsx` | 첫 화면 = 매장 입구(1층 외관). 쇼윈도에 살롱(룩북)에서 고른 룩(`app_state` key `showcase`, 최대 2개)을 걸고 모자라면 최근 착샷으로 채우며, 문(부티크=옷장)과 컨시어지 데스크 중에 고른다 |
| `src/components/wardrobe/` | 옷장 화면: 2~5층 건물 진열(`Building`, 2층에서 시작. 1층은 입구로 옮기고 2층 아래에 외관 그림만 둔다), 목록(`ListView`), 상세(`DetailPanel`, PC는 Styling room 아래), Styling room·크게 보기(`StylingRoom`, 피팅 영역 아래 룩북 저장·컨시어지 요청), 새 옷 넣기(`AnalyzeDialog`, 등록만) |
| `src/styles/boutique.css` | 시안 CSS 합본. 뒤쪽 규칙이 최신 |
| `src/styles/building.css` | 건물 화면·2단 레이아웃·크게 보기·옷 분석 창. 뒤쪽 규칙이 최신 |
| `src/styles/room-tabs.css` | PC Styling room 아래 아이템 정보·룩북 저장/컨시어지 요청 버튼과 넓은 창(상세 정보·정보 수정) |
| `src/styles/catalog-grid.css` · `ListTable` | 목록 보기: 바둑판 카드, 표(한 줄에 한 벌, 속성 전체). 표의 열은 공통 속성 + 목록에 있는 중분류가 쓰는 속성(`styling-fields.ts`)의 합집합이고, 해당 없는 칸은 빗금, 비어 있는 칸은 「—」 |
| `src/styles/filters.css` · `FilterBar` | 툴바 필터: 아이콘 왼쪽으로 한 줄로 펼친다 (진열·목록·컨시어지 공통). 옷 검색은 층 줄 왼쪽 |
| `src/styles/theme-bind.css` | 예전 CSS의 직접 적은 색을 테마 변수로 덮어쓰기 (가장 나중에 불러온다) |
| `docs/removed.md` | 쓰지 않아 지운 코드·그림 기록 (되살릴 때 참고) |

## 계획

앞으로 할 일은 [GitHub 이슈](https://github.com/silver-ring-data/wardrobe-service/issues)에 둔다. 작업을 시작하기 전에 `gh issue list`로 확인하고, 새 계획은 문서가 아니라 이슈로 만든다.

| 라벨 | 뜻 |
|---|---|
| `다음 할 일` · `후속 기능` · `그림 작업` · `정리` | 작업 종류 |
| `담당: GPT` · `담당: Claude` | 누가 맡는지 (아래 역할 분담) |

작업 PR 본문에 `closes #번호`를 적어 머지와 함께 이슈를 닫는다.

## 역할 분담

| 담당 | 맡는 일 |
|---|---|
| GPT | 디자인·감성: 그림·이미지 생성(진열장, 쇼윈도, 착샷), 색감·분위기, 화면 문구의 톤 |
| Claude | 레이아웃·기능: 화면 구조와 배치, 상호작용, 서버 액션·데이터, AI 연결, 정리·배포 |

둘에 걸친 작업(예: 사용법 안내)은 Claude가 구조를 만들고 GPT가 문구·연출을 다듬는다.

### 인수인계

`AGENTS.md`는 세션을 시작할 때만 읽히므로, 서로 넘기는 일은 별도 파일에 적는다.

| 파일 | 쓰는 쪽 → 읽는 쪽 |
|---|---|
| `handoff/gpt.md` | Claude → GPT |
| `handoff/claude.md` | GPT → Claude |

- 세션을 시작하면 자기 앞 인수인계 파일부터 읽고 진행한다. 끝낸 항목은 지우고 「마지막 갱신」 날짜를 고친다.
- 상대에게 넘길 일(브랜치, 할 일, 지킬 점)이 생기면 채팅이 아니라 이 파일에 적고 커밋한다.
