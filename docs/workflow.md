# 작업 방식

## 브랜치와 PR

1. `gh issue list`로 할 일을 확인한다. 새 계획은 이슈로 만든다.
2. `main`에서 브랜치를 만든다. `main`은 다른 작업 폴더(PC 작업자용)에 체크아웃돼 있을 수 있으므로 `git checkout -b <브랜치> origin/main`을 쓴다.
3. 화면은 로컬 모드로 확인하고 PR로 합친다. `main`에 바로 push하지 않는다 (`main` push = 실제 사이트 배포).
   브랜치에 push하면 Vercel 미리보기가 만들어지지만 **웬만하면 열지 않는다**. 미리보기는 주소가 달라 브라우저에 남은 상품컷(`/img`)을 쓰지 못하고, 처음 열 때 옷장 사진 전체(약 20MB)를 Supabase Storage에서 다시 받는다(2026-12-09 하루 895MB, 무료 한도 월 5GB). 운영 데이터로만 볼 수 있는 것은 주인과 정해 연다. 머지는 바로바로 해도 된다(운영 사이트의 사진은 브라우저에 30일 남는다).
4. PR 본문에 `closes #번호`를 적는다. 양식은 `.github/pull_request_template.md`.

### PR은 성격별로 나눈다

| 나눌 것 | 이유 |
|---|---|
| 화면 구조 변경 | 주인이 로컬 화면에서 보고 정한다 |
| 모양을 바꾸지 않는 정리 (CSS·죽은 코드) | 문제가 생기면 이것만 되돌린다 |
| 삭제 (기능·그림) | `docs/removed.md`에 적고 따로 올린다 |
| 계약 변경 (DB·API·작업 형식) | 주인이 DB를 적용하고 PC 작업자를 다시 켜야 한다 |

## 확인

| 무엇 | 명령 |
|---|---|
| 타입 | `npx tsc --noEmit` (새로 받은 폴더에서는 `npx next typegen` 먼저: 라우트 타입이 생성 파일이다) |
| 코디 규칙 · 색만 옮기기 테스트 | `npm test` (`src/lib/ai/outfit-rules.test.ts` · `scripts/auto-register/tone.test.ts`) |
| 린트 | `npx eslint src scripts` (CI는 경고도 실패로 본다. 일부러 두는 경고는 그 줄에 `eslint-disable-next-line 규칙 -- 이유`로 끈다) |
| 빌드 | `npx next build` |
| 화면 | 아래 「화면 확인 도구」 |

PR을 올리면 GitHub Actions(`.github/workflows/check.yml`)가 타입과 린트를 자동으로 돌린다. 문서만 바꾼 PR은 건너뛴다. 빌드는 Vercel 미리보기 배포가 맡는다(만들어지기만 하고 열지 않는다).

화면 작업은 **로컬 모드**(Supabase 키 없음)로 한다. `.env.local`에 키가 있는 PC에서는 키를 비워 띄운다.

```
SUPABASE_URL= SUPABASE_SERVICE_ROLE_KEY= npx next dev -p 3111
```

보고할 때는 무엇을 화면으로 봤고 무엇을 못 봤는지 나눠 적는다.



## 데이터 작업

- `node --env-file=.env.local scripts/upload-images.mjs <폴더>`: 상품컷을 WebP로 바꿔 Storage에 올린다 (`--dry`로 미리 확인).
- `public/local-assets/`(git 제외)에는 고해상도 상품컷 · 원본 사진이 있다. Storage에는 압축본만 있으므로 지우지 않는다.

## ChatGPT 연결 (`/mcp`)

- ChatGPT의 플러그인에서 사용자 지정 MCP 서버를 더한다. 주소는 `https://<배포 주소>/mcp`, 인증은 OAuth이며, 허용 화면에서 관리자 계정으로 확인한다.
- 토큰은 DB에 저장하지 않는 서명 토큰이다. 서명 키 `APP_PASSWORD`를 바꾸면 다시 연결해야 한다.
- 삭제 도구는 두지 않는다. 도구 목록은 [`contracts.md`](contracts.md)에 있다.

## README 화면 사진 (`docs/images/`)

- `README.md`에 쓰는 화면만 둔다. 로컬 모드의 「시연용으로 보기」에서 찍어 예시 옷과 가상 모델만 나오게 하고, WebP 한 장 300KB 이하로 넣는다.

## 화면 확인 도구 (`scripts/screens/`)

개발 서버가 떠 있어야 한다. 주소가 3000번이 아니면 `SCREENS_URL=http://localhost:3111`을 앞에 붙인다. 결과는 `.screens/`(git 제외)에 쌓인다.
처음 한 번: `npm install` 뒤 `npx playwright-core install chromium`.

| 명령 | 하는 일 |
|---|---|
| `npm run screens:shoot -- [테마\|all] [상태 이름 일부…]` | 주요 화면 상태를 스크린샷으로 남긴다. 예: `-- noir concierge` |
| `npm run screens:styles -- snapshot` → `measure before` → (CSS 수정) → `measure after` → `compare before after` | 모든 요소의 계산된 스타일을 전후로 비교한다. 「모양을 안 바꾸는 정리」의 증명 |
| `npm run screens:css-clean [-- --write]` | 안 쓰는 클래스의 규칙과 뒤에서 덮인 선언을 찾아 지운다 (값은 안 바꾼다). 루트 레이아웃 CSS와 페이지가 따로 불러오는 CSS(`letters.css` 등)를 모두 본다 |

- 화면 상태 목록은 `scripts/screens/lib.mjs`의 `STATES`다. 화면을 새로 만들거나 구조를 바꾸면 상태를 더한다.
- 컨시어지 예시는 주소로 장면을 고른다: `/ai`(상담)에 `?demo=busy`(준비·대기가 쌓임) · `?demo=away`(작업실 CLOSED · 예전 AI 연결 꺼짐) · `?demo=guest`(구경 모드) · `?demo=empty`를 붙인다. 없으면 20초마다 진행. 정의는 `src/data/demo-jobs.ts`.
- 아직 자동으로 못 여는 상태: Styling room에 옷을 담은 모습, 「크게 보기」, 마우스를 올린 모습. 이 부분은 눈으로 본다.

## CSS 규칙

| 규칙 | 이유 |
|---|---|
| 고칠 때는 덧붙이지 말고 **그 규칙이 있는 자리**를 고친다 | 「뒤쪽 규칙이 최신」으로 쌓다 보니 2026-11-17에 적용되지 않는 선언 301개가 나왔다 ([adr/0008](adr/0008-css-edit-in-place.md)) |
| 화면 하나의 규칙은 한 구획에 모은다 (구획 머리 주석에 구조를 적는다) | 컨시어지처럼 구획을 통째로 읽고 고칠 수 있다 |
| 색은 테마 변수만 (`--paper --surface --soft --white --ink --muted --line --wood --wood-light`) | 색을 직접 적으면 테마가 바뀌어도 따라오지 않는다. 예외: 그림자·반투명 막, 나무색 버튼 위 밝은 글자(`#f6efe4`), 색상 견본 |
| 마크업에서 클래스를 지우면 그 CSS도 같이 지운다 | 정리 뒤 `npm run screens:css-clean`으로 남은 것이 없는지 본다 |

`boutique.css`·`building.css`에는 옛 방식으로 쌓인 규칙이 남아 있다. 그 화면을 고칠 때 구획 단위로 정리한다.

## 문구와 주석

- 주석·문서·커밋·PR은 격식체(「~한다」), 화면 문구는 존댓말. 짧게, 한국어로.
- 커밋·push 전에 실명·개인 이메일·로컬 절대 경로·키·토큰이 섞이지 않았는지 본다. 스크린샷도 같다.
- 그림 파일은 최종본만 커밋한다 (레포에는 `public/interiors/`만, 상품컷은 Supabase Storage).
- 그림은 넣기 전에 압축한다: `npm run art:optimize -- <파일>`(실사는 손실 품질 85, 선화·마스크는 `--lossless`). 한 장 300KB·타일 100KB 이하, `--check`로 전체 점검. 그림은 배포 서버에서 파일 그대로 전송되고 CSS 배경은 Next가 줄여 주지 않는다.
- 캐릭터 그림(컨시어지 스타일리스트 등)은 넣기 전에 색을 팔레트에 맞춘다: `npm run art:palette -- <이름> <파일>`. 팔레트는 기본 자세에서 뽑아 `design/palette/<이름>.json`에 둔다(`npm run art:palette -- --measure <이름> <기준 그림>`). 같은 캐릭터라도 그림을 따로 생성하면 털 · 옷 그늘 · 조끼 색이 조금씩 달라져, 자세를 바꿔 끼울 때 색이 깜빡여 보이기 때문이다. 스크립트는 받은 파일을 덮어쓰므로 새 판 번호 파일에 돌린다.

## 화면 전환

페이지 이동 링크에는 `transitionTypes={NAV}`(`src/components/site/PageFade.tsx`)를 붙이고, 각 `page.tsx`의 본문은 `PageFade`로 감싼다. 전환 종류가 `nav`일 때만 페이지가 흐려졌다 떠오르므로 `router.refresh()`·뒤로 가기에는 움직이지 않는다. 층끼리 오가는 상단 메뉴 링크는 `FLOOR_UP` · `FLOOR_DOWN`을 쓰고, 데이터를 기다리는 본문은 `Suspense` 안쪽을 `PageArrive`로 감싼다. 움직임 CSS는 `boutique.css`의 「화면 전환」 구획이다.

## PC AI 작업자

컨시어지 요청과 상품컷 대기열을 처리하는 스크립트다. Codex CLI(`codex login`, ChatGPT 계정)로 돈다.

| 무엇 | 방법 |
|---|---|
| 준비 | `.env.local`에 `INBOX_TOKEN`·`AUTO_REGISTER_URL`·`AUTO_REGISTER_DIR`. 서버(Vercel)에도 같은 `INBOX_TOKEN` |
| 실행 | `npm run auto-register` (한 번만 돌리려면 `-- --once`) |
| 로그인 때 창 없이 자동 시작 | 작업자를 돌릴 폴더에서 `scripts/auto-register/install-autostart.ps1`을 한 번 실행. 기록은 `auto-register.log`. 예약 작업은 `conhost --headless`로 띄워 터미널 창이 뜨지 않는다. 등록 방식을 바꾼 PR을 합친 뒤에는 이 스크립트를 다시 실행하고 `restart.ps1`로 다시 켠다 |
| 켜고 끄기 | 상단바 알림 벨 왼쪽의 전원 버튼(점: 초록 응대 중 · 주황 자리 비움 · 회색 꺼짐), 또는 설정의 「작업실 OPEN · CLOSED」(예전 이름 「AI 연결」). 꺼져 있으면 1분마다 확인만 하고 쉰다 |
| 기록 | 전체 기록은 작업자 폴더의 `auto-register.log`(5MB마다 한 번 돌림). 한 줄 형식은 「11-20 17:01:56 #40 메시지」이고, 작업 하나의 줄은 감시 폴더의 `기록/작업-<번호>.log`에도 남는다. Codex 호출마다 단계 이름(분석 · 상품컷 생성 · 검수 · 판단 등)과 걸린 시간을 적고 4분을 넘으면 「느림」을 붙인다. 작업이 끝나면 전체 걸린 시간과 단계별 시간을 한 줄로 적는다 |
| 동시 처리 | `.env.local`의 `WORKER_CONCURRENCY`(1~3, 기본 1)만큼 요청을 함께 처리한다. `room`이면 작업실마다 하나씩 함께 처리한다(100 프레싱 룸 · 101 아틀리에 · 102 포토 스튜디오 · 103 상담실 · 상담 답장, 2026-12-15 주인). 작업실 안에서는 접수 순으로 하나씩이다. 같은 옷의 맡김 · 수선은 앞의 것이 끝난 뒤에 시작하고, 같은 요청을 두 번 처리하지 않는 것은 서버의 `startJob`이 보장한다. 늘리면 ChatGPT Plus 이미지 한도와 PC 부하가 같이 는다 |
| 색만 바꾸기 | 다시 손질 · 수선에서 고칠 점이 상품 전체의 색감 · 밝기 · 진하기뿐이면 이미지를 다시 만들지 않고 지난 상품컷의 색만 옮긴다(`scripts/auto-register/tone.ts`, 20초 안팎, 이미지 사용량 없음). Codex가 「색만 · 원본에 맞추기 · 다시 그리기」 가운데 하나와 방향을 정하고, 코드가 세기별 후보 셋을 만들면 Codex가 요청이 보이는 가장 약한 것을 고른다. 원본에 맞추기는 Codex가 짚은 자리의 색을 코드가 재서 맞춘다. 모양 · 일부분 · 정보 고치기가 섞인 요청, 무늬나 배색이 있는 옷, 맞는 후보가 없거나 도중에 실패한 경우는 지금까지처럼 다시 만든다. 색만 바꾼 새 옷은 다시 분석하지 않고 지난 결과의 이름 · 분류를 그대로 쓴다. 판단과 옮긴 양은 기록에 남는다 |
| 실패 기록 | 실패한 작업은 감시 폴더의 `실패/`에 남는다(옷 맡기기·수선은 옷 번호, 그 밖은 `작업-<번호>`). 안에 `사유.txt`와 Codex 호출마다의 `codex-<번호>.log`(시각·걸린 시간·프롬프트 앞부분·출력)가 있다. Codex가 한 단계에서 8분을 넘기면 마지막 출력을 기록에 남기고 한 번 더 시도한다. `실패/`·`기록/`은 30일이 지나면 작업자가 켜질 때 지운다 |
| 다시 켜기 | 작업자 폴더에서 `powershell -ExecutionPolicy Bypass -File scripts/auto-register/restart.ps1`. 처리 중인 작업이 있으면 멈추고(`-Force`로 무시), 이 폴더의 실행기·작업자 프로세스를 트리째 끈 뒤 다시 켜고 시작 기록을 확인한다. `Stop-ScheduledTask`만으로는 node 작업자가 남아 새 작업자가 뜨지 못할 수 있다 |

작업자는 PC의 다른 작업 폴더(`main`을 체크아웃한 곳)에서 돈다. 작업자 코드나 그 API를 바꾼 PR을 합친 뒤에는 그 폴더를 최신으로 맞추고(`git pull`) `restart.ps1`로 작업자를 다시 켠다.
