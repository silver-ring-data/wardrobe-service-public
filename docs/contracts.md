# 계약

다른 코드나 다른 곳(PC 작업자, ChatGPT, 운영 DB, 브라우저)이 의존하는 것들이다. **바꾸기 전에** 이 표와 `grep`으로 참조처를 찾고, 영향 표를 주인에게 보여 준다. 표에 없는 참조처가 나오면 표에 더한다.

형태의 정본은 코드다. 여기에는 어디에 정의돼 있고 누가 의존하는지만 적는다.

## 앱 밖에서 도는 것 (바꾸면 주인이 할 일이 생긴다)

| 계약 | 정의하는 곳 | 의존하는 곳 | 바꿀 때 |
|---|---|---|---|
| DB 스키마 | `supabase/migrations/` | 운영 DB (Supabase) | 주인이 SQL Editor에서 직접 적용한다. PR에 「DB 적용」을 표시하고, 적용 전에는 합치지 않는다 |
| `ai_jobs.kind` 허용 값 | `src/lib/ai-jobs.ts`의 `JobKind` + DB의 check 제약. `pressing`(옷 맡기기)은 `src/lib/inbox.ts`의 `addToInbox`가 만든다 | 요청 액션, 대기열, 컨시어지 화면, PC 작업자, 예시 데이터 | 종류를 더하면 마이그레이션(제약)과 작업자 처리를 같이 더한다 |
| 작업의 `input`·`result` 형태 | `src/lib/ai-jobs.ts` (`clean*` 함수와 `*Result` 타입), `src/lib/candidate.ts` | 넣는 쪽: `src/app/ai-job-actions.ts` · 채우는 쪽: `scripts/auto-register/index.ts` · 읽는 쪽: `AiDesk.tsx`, `src/data/demo-jobs.ts`, 알림 요약(`ai-jobs.ts`의 `listJobSummaries` · `thumbPath`가 `input`·`result`의 키를 이름으로 읽는다) | 세 쪽을 같이 고치고 PC 작업자를 다시 켠다. 키 이름을 바꾸면 알림 요약도 고친다. 비교 후보는 `input.candidates[]` = `{ name, source_url, note? }`(최대 `MAX_CANDIDATES`개, `note`는 가격·특이사항). 이어서 묻기 결과는 `{ answer, points?, item_ids }`, 답장 · 코디 이유 글 속 옷은 `{{옷 id}}`로 적는다(`src/lib/item-marks.ts`, 없는 id는 서버가 지운다) |
| Hold 옷 id (`src/lib/holding.ts`) | 후보 옷 id `-(10억 + 요청 번호)`(`candidate.ts`) | 요청 액션(`wardrobeOrHeldIds`: 착샷 `item_ids` · 코디 추천 `base_ids`), 작업자 옷장 요약(`/api/worker/wardrobe`, `held: true`로 표시), 착샷 재료(`context`), 결과 검사(`getAllItemsWithHeld`), 요청 삭제(`deleteJob`은 Hold의 상품컷을 지우지 않는다) | Hold 준비는 `purchase` 작업에 `input.mode = 'hold'`(`name` · `source_url` · `from_job` · `from_option`, 사진은 새 경로로 복사)로 맡기고, 결과 `{ candidate, hold: true }`가 오면 서버가 Hold에 담는다. 룩북(`saveLook`)은 Hold 옷 id를 받지 않는다. 작업자는 구매 판단에 Hold 옷을 넘기지 않고, 코디 추천은 기준 옷일 때만 쓴다. 새 옷 맡기기(`pressing`)를 Hold에 두면(`holdFromPressing`) 그 맡김 번호가 Hold 옷 id가 되고, 맡김 결과는 `applied: true, held: true`(`image`는 Hold로 복사한 `products/candidates/held-…`)가 된다. Hold에서 판정을 다시 맡기면 `purchase` 입력에 `held_from`(Hold 옷의 요청 번호)이 붙고, 결과를 받으면 서버가 Hold 옷에 `verdict`를 남긴다(`setHeldVerdict`). 작업자는 `held_from`이면 후보 상품컷을 다시 만들지 않는다 |
| 구매 상담의 참고 링크 (`purchase` · `compare`의 `input.refs`) | `src/app/ai-job-actions.ts`의 `refsOf`(화면이 `refs`에 JSON 배열), `src/lib/candidate.ts`의 `cleanRefs`(https만, 최대 `MAX_REFS`) | 작업자 `purchasePrompt` · `comparePrompt`의 `refLines` · `BUY_CONTEXT_RULES`, 상담 화면 요청 조건(`consult-jobs.ts`의 「참고 링크」) | 후보로 세지 않고 판단 근거로만 쓴다 |
| 맞지 않은 옷 기록 → 작업자 (`/api/worker/wardrobe`의 `style.misfits`) | `src/lib/misfits.ts`의 `misfitBriefs`(최근 8건: `name` · `kind` · `reasons` · `note` · `returned`) | 작업자 `BUY_CONTEXT_RULES`(살까 말까 · 비교). 다른 프롬프트도 스타일 정보 JSON으로 함께 받는다 | 까닭 목록은 `src/lib/misfit-options.ts`의 `MISFIT_REASONS` |
| 룩북 코디 상담 (`outfit` 작업 `input.mode = 'review'`) | `src/app/ai-job-actions.ts`의 `requestLookReview`: `{ mode, look_id, title, item_ids(원래 코디), request }`, `base_ids`는 두지 않는다 | 작업자 `outfitPrompt` → `reviewPrompt`, 컨시어지 `describe`(제목 · 요청 조건) | 결과는 코디 추천과 같은 `looks[]`라 결과 검사 · 화면은 그대로 쓴다. 새 작업 종류를 만들지 않아 DB 제약을 바꾸지 않는다 |
| 상담 번호 `ai_jobs.input.consult` | `consults.id` (`supabase/migrations/20261127000000_consults.sql`). `src/lib/ai-jobs.ts`의 `createJob`이 모든 의뢰(얼굴 샘플 빼고)에 붙인다: 받은 번호가 있는 상담이면 그대로, 없으면 새 상담. 이어 묻기는 원래 의뢰의 상담. 화면은 `ai-job-actions.ts`의 `consultOf`로 받은 번호를 넘긴다(`requestOutfit` · `requestLookImage` · `requestPurchase` · `requestCompare` · `requestRepair` · 새 옷 맡기기 `registerItem` → `addToInbox`) | 컨시어지 상담 화면(`src/components/site/consult-jobs.ts`) | 상담 표가 없으면(마이그레이션 전) 의뢰는 상담 없이 들어가고, 화면은 1단계처럼 첫 의뢰 번호로 묶는다. PC 작업자는 읽지 않는다 |
| 상담 대화 `consult_messages` | `src/lib/consults.ts`(`addMessages`, `by` = me · stylist · card, `data` = 첨부 · 확인 전표 행 · 고객 카드 값, `job_id` = 함께 맡긴 의뢰), 서버 액션 `saveConsultMessages` | 컨시어지 상담 화면(`consult-jobs.ts`의 `storedMsg`) | 함께 맡긴 말이 있는 의뢰는 다시 만든 「내 말」 대신 저장된 말을 보인다. 올린 사진의 임시 주소는 저장하지 않고 의뢰의 사진을 채운다 |
| 담당 스타일리스트 `ai_jobs.input.stylist` | `src/lib/ai-jobs.ts`의 `withConsult`(상담의 `consults.stylist`, 없으면 내 정보 `profile.stylist`), 모양은 `src/lib/stylist.ts`의 `Stylist` | `scripts/auto-register/index.ts`의 `toneOf`(말투 `POLITE` · `CASUAL`과 담당 기준) | 축(`tone` · `field` · `fit` · `tries` · `budget`)이나 선택지를 바꾸면 `toneOf`의 문장을 같이 고치고 작업자를 다시 켠다 |
| 고객 카드 `ai_jobs.result.card` · 작업자의 `profile_changes` | `src/lib/customer-card.ts`(`CARD_KEYS` · `cleanProfileChanges` · `cardFor` · `settleCard`), 작업자 결과 받기 `api/worker/jobs/[id]`의 `withCard`(코디 추천 · 묻기) | 작업자 `PROFILE_CHANGES_SCHEMA` · `CARD_RULE`, 컨시어지 상담 화면(카드 말풍선, `settleCardAction`) | 칸(`CARD_KEYS`)을 바꾸면 작업자 스키마의 enum · 내 정보 폼(`Profile.tsx`) · 화면의 `PROFILE_LABEL`을 같이 고친다. `card.state`: ask · applied · declined · undone |
| 코디 추천의 입을 날 · 날씨 (`outfit` 작업 `input.date` · `place` · `weather`) | 상담 화면의 「어떤 자리에 입으세요?」(날짜 · 행사 · 장소 · 메모) → `previewWeather`(`src/lib/weather.ts`, Open-Meteo 지명 검색 · 예보, 16일 앞까지) → `requestOutfit(…, when)` | 작업자 `outfitPrompt`의 「입을 날」 줄 | 장소가 비면 내 정보 `profile.region`(없으면 서울). 날씨를 못 찾으면 `weather` 없이 맡기고 작업자는 계절로 판단한다. 바깥으로 보내는 값은 장소 이름 · 좌표 · 날짜뿐이다 |
| 내 정보 `region` | `Profile.tsx`(상담 기록 탭 「사는 곳」) | `src/lib/customer-card.ts`의 `homeRegion` | 날씨를 찾을 기본 지역 |
| 예시 옷 · 나머지 채우기 (`input.fill` · `extras`, 결과의 `extras`) | `src/lib/example-items.ts`(`Extra` = `{ slot, name }` 최대 4벌, `Fill` = none · wardrobe · example · mixed). 넣는 곳: `requestOutfit(…, fill)` · `requestLookImage({ fill, extras })` · 대화 중 맡기기 `handoff.fill` · `extras` | 코디 추천 결과 `cleanOutfit`(looks[].extras), 착샷 결과 `cleanLookImage`(작업자가 채운 `item_ids` · `extras`), 작업자 `fillRule` · `EXTRAS_SCHEMA` · `fillPrompt` · 착샷 검수, 작업자 문맥 `context?ids=`, 상담 화면(`ExtraChip`), 룩북 저장 `saveLook` · `saveShotToLookbook` | 예시 옷은 사진 없이 글자만. 코디 추천 기본은 wardrobe(옷장에서), 착샷 기본은 none(고른 옷으로만) |
| 룩북 코디의 예시 옷 `outfits.extras` | `supabase/migrations/20261127010000_outfit_extras.sql` | 룩북(`Lookbook.tsx`의 「예시 옷 포함」 딱지), `listLooks`는 `select('*')`로 읽어 칸이 없어도 깨지지 않는다 | 예시 옷이 있을 때만 쓴다 |
| 대화 중 맡기기 (`question` 결과의 `handoff`) | 작업자 `QUESTION_SCHEMA`의 `handoff`(`flow` = none · atelier · studio · repair, `request`, `item_ids`, `title`) · `HANDOFF_RULE` | 작업자 결과 받기 `api/worker/jobs/[id]`가 `src/lib/handoff.ts`의 `runHandoff`로 같은 상담에 의뢰를 넣고, 결과에 `handoff: { flow, job?, error? }`를 남긴다. 컨시어지 상담 화면은 `error`만 말로 보인다 | 진열 중인 내 옷만 맡긴다. 구매 상담 · 새 옷 맡기기는 사진 · 링크가 필요해 맡기지 않는다. flow를 더하면 스키마 enum · `runHandoff`를 같이 고친다 |
| 상담에 바로 묻기 (`question`에 `parent_id` 없음) | `askConcierge(null, 질문, 상담 번호)` | 작업자 문맥 `api/worker/jobs/[id]/context`(`parent: null`, `consult` = 최근 말 · 맡긴 일), 작업자 `questionPrompt`, 알림 벨(`ConciergeBell.tsx`의 `openOf` · `titleOf`), 예전 화면 `AiDesk.tsx`(이어 묻기 목록은 `parent_id`로만 찾으므로 보이지 않는다) | 이어 묻기에도 `consult` 문맥을 함께 넘긴다 |
| 내 정보 `consult_memory` | `src/lib/stylist.ts`의 `MemoryMode`(`ask` · `auto` · `off`) · `readMemory`(예전 `true` → `auto`, `false` → `off`) | `Profile.tsx`(상담 기록 탭), 컨시어지 상담 화면 | 작업자는 읽지 않는다. 고객 카드 기록 방식(docs/adr/0017) |
| 요청 기록 `ai_jobs.input.log` | `src/lib/ai-jobs.ts`의 `JobLog`(`{ at, ev, note? }`, 최대 40개) · `withLog` · `appendLog`. 남기는 곳: `createJob`(접수) · `startJob` · `finishJob` · `failJob` · `retryJob` · `retryWithFix` · `repressJob` · `applyPressing` · Hold(`holding.ts`) | 컨시어지 쪽지 칸(`AiDesk.tsx`의 `noticesOf` · `noticeText`) | 글은 화면이 `ev`와 작업 종류로 정한다. `ev`를 더하면 `noticeText`에 문구를 더한다. 기록이 없는 예전 요청은 접수 · 마지막 시각과 상태로 만든다. 작업을 다시 맡길 때 `input`을 새로 만들면 `log`를 지우지 않는다 |
| PC 작업자 API `/api/worker/*` | `src/app/api/worker/` (확인, 대기 작업, 작업 하나, 작업 정보, 이미지 올리기, 참고 이미지, 옷장 요약) | `scripts/auto-register/index.ts` | 서버와 작업자를 같이 고친다. 작업자는 PC의 다른 폴더에서 돌므로 그 폴더를 최신으로 맞추고 다시 켠다 |
| 상품컷 대기열 API `/api/inbox/*` | `src/app/api/inbox/`, `src/lib/inbox.ts` | `scripts/auto-register/index.ts` | 위와 같다. `POST /api/inbox/[id]`는 상품컷을 저장만 하고 그 옷의 손질 중인 `pressing` 작업 결과에 확인 대기로 담는다(손질 중인 작업이 없으면 409). 진열은 주인의 「진열에 걸기」(`applyPressingJob`). 확인 대기 결과(`stagedFrom`)는 등록할 때 넣은 속성(`clothes.attrs`, 분류·메모 제외)을 분석 값보다 우선한다. 넣는 곳: 새 옷 넣기 창의 「자세한 정보」, ChatGPT `register_item`의 `attrs`. 소분류까지 고른 옷은 그 분류(`seg`·`subtype`)를 그대로 쓴다 |
| `pressing` 다시 손질 입력 (`ai_jobs.input.feedback`, 새 옷 맡기기·수선 공통) | `src/lib/ai-jobs.ts`의 `repressJob`·`PressFeedback`(`fix` 이번 고칠 점, `earlier` 앞서 적은 고칠 점, `previous` 지난 상품컷·분석) | `scripts/auto-register/index.ts`의 `pressOne` | 고칠 점이 있으면 지난 결과(확인 대기 상품컷, 없으면 검수에서 떨어진 마지막 시도)를 참고 사진으로 고칠 점만 반영한다. 고칠 점이 없으면 처음부터 다시. 처음 요청(새 옷은 등록 메모 `clothes.attrs.notes`, 수선은 `input.memo`)은 바꾸지 않는다. 수선은 `repairOne`이 지난 수선 상품컷을 참고 사진으로 쓰고, `stageRepair`가 새 상품컷이 들어오면 지난 것을 지운다. 참고로 둔 상품컷은 새 상품컷이 들어오거나 맡김을 지우면 지운다. 분석에는 `earlier`까지 모두 넘긴다 |
| `pressing` 확인 대기 고치기 | `src/lib/ai-jobs.ts`의 `editPressing`(`PressEdit`: 이름·분류·옵션·속성), `src/lib/inbox.ts`의 `setOwnerValues` | 컨시어지 「정보 고치기」(`AiDesk.tsx`) | 결과를 고친 값으로 바꾸고 바꾼 칸을 `owner_keys`에 더한다. 옷(`clothes`)에도 주인 값으로 남겨 다시 손질해도 유지한다. 새 옷 맡김 작업의 `input.memo`는 등록 메모(요청 조건에 보임) |
| `pressing` 옷 수선 입력 (`ai_jobs.input.mode = 'repair'`) | `src/lib/ai-jobs.ts`의 `createRepair`(입력: `clothes_id`·`memo`·`current`(지금 상품컷)·`seg`·`subtype`·`option`·`attrs`, 새 사진은 작업 사진) | `scripts/auto-register/index.ts`의 `repairOne`, 상품컷은 `POST /api/worker/jobs/[id]/upload`(`folder=repair` → `stageRepair`가 확인 대기로 담음) | 결과에 `mode: 'repair'`·`before`(지금 상품컷). 진열에 걸면 그 옷의 `image`·`bounds`만 새 경로로 바꾼다(예전 상품컷은 지우지 않는다). 수선 취소는 옷을 숨기지 않는다 |
| 검수 불통과 결과 (`status: failed` + `result.attempts`) | `src/lib/ai-jobs.ts`의 `ReviewFailedResult`·`cleanAttempts`·`acceptAttempt`·`retryWithFix`, 작업자 실패 보고 `POST /api/worker/jobs/[id]` `{ action: 'fail', error, result }` | `scripts/auto-register/index.ts`(`ReviewFailed`, 착샷은 `folder=looks`, 상품컷 시도는 `folder=attempt` → `saveAttemptCut`), 컨시어지·알림 벨(요약의 `try0:result->attempts->0->>image`) | 착샷·상품컷이 검수에서 모두 떨어지면 시도한 사진과 의견을 남긴다(최대 3). 새 옷 상품컷은 고를 때 쓸 `analysis`, 착샷은 `comment`를 함께 담는다. 착샷 다시 만들기의 고칠 점은 `input.fix`(줄마다 하나), 「이 사진으로 이어서」의 기준 사진은 `input.base`(`products/looks/`, 결과가 나오거나 요청을 지우면 지운다). 작업자는 이미지를 한 번만 만든다([adr/0015](adr/0015-generate-once.md)) |
| `pressing` 작업 결과 (`ai_jobs.result`) | `src/lib/ai-jobs.ts`의 `PressingResult`·`stagePressing`·`applyPressing` | 컨시어지(`AiDesk.tsx`), 알림 벨(`ConciergeBell.tsx`, 요약의 `applied:result->>applied`) | `applied: false` = 확인 대기(만든 상품컷·분류를 담음), `true` = 진열 완료 또는 Hold로 옮김(`held: true`, 이때 `clothes_id`의 옷은 숨겨져 있다). `applied`가 없는 예전 결과는 진열 완료. `owner_keys`(선택) = 주인이 등록할 때 넣은 값이 남은 칸(속성 키·`name`·`option`·`category`). 확인 화면은 나머지를 「AI」로 표시하고, 없는 예전 결과는 구분하지 않는다 |
| `INBOX_TOKEN` | `.env.local` (PC) · Vercel 환경 변수 | 위 두 API의 확인 | 값을 바꾸면 양쪽을 같이 바꾼다 |
| MCP 도구 (이름·인자) | `src/lib/mcp/tools.ts`: `get_wardrobe_schema` `search_items` `get_item` `list_looks` `read_product_link` `register_item` `update_item` `save_look` | ChatGPT 연결 | 이름·인자를 바꾸면 ChatGPT 쪽에서 연결을 새로 고쳐야 할 수 있다 |
| `APP_PASSWORD` | 환경 변수 | 잠금, MCP 연결(OAuth) | 바꾸면 ChatGPT 연결을 다시 해야 한다 |
| Storage 경로 | `products/inbox/` `products/candidates/` `products/jobs/` `products/models/` `products/looks/` `products/user/` | DB에 저장된 경로, `/img` 캐시(브라우저 30일, CDN 1년) | 이미 쓴 경로에 덮어쓰지 않는다. 경로 규칙을 바꾸면 저장된 값도 옮겨야 한다 |
| 상품컷 생성 규칙 | `design/product-image-rules.md` ↔ `src/lib/image-rules.ts` | PC 작업자가 만드는 상품컷 | 둘을 같이 고친다 |
| 「옷장에 담기」 버튼 형식 | `src/lib/clip.ts`: 앱 주소 `/wardrobe#clip=` 뒤에 JSON(`type: maison-clip`, `v: 1`, `t` 누른 시각, 상품명·사이트·링크·사진 후보). `t`는 같은 상품을 다시 눌러도 주소가 달라지게 하는 값이라 앱은 읽지 않는다(없는 예전 버튼도 받는다) | 주인 브라우저 북마크 바에 설치된 버튼. 설치할 때의 코드가 그대로 남는다 | 형식을 바꾸면 `v`를 올리고 이전 버전도 한동안 받는다. 주인에게 설정에서 버튼을 다시 끌어다 놓게 안내한다 |

## 앱 안의 약속

| 계약 | 정의하는 곳 | 의존하는 곳 | 바꿀 때 |
|---|---|---|---|
| 옷 속성 선택지 | `src/lib/attr-options.ts` | 정보 수정 화면, AI 분석(`image-rules.ts`), 필터, 표 목록, DB에 저장된 값 | 선택지를 지우거나 이름을 바꾸면 저장된 옷의 값이 목록 밖이 된다 |
| 브라우저 저장 키 | `src/components/wardrobe/storage.ts`의 `KEYS` | 주인 브라우저에 남은 값 (룩, 열어 본 제안, 테마 등), `scripts/screens/lib.mjs` | 키 이름이나 형태를 바꾸면 남아 있던 값이 사라진다. 버전(`-v2`)을 올리고 옮기는 코드를 둔다 |
| 화면 설정 속성 | `html[data-theme]` `[data-notes]` `[data-desk]` (`SiteHeader`가 건다, 값은 `profile.data`) | CSS 전체, `src/app/settings-actions.ts` | 속성 이름·값을 바꾸면 CSS 선택자를 같이 바꾼다 |
| 테마 변수 | `src/components/site/theme.ts` (`--paper` `--surface` `--wall` `--ink` `--muted` `--line` `--wood` `--wood-light` `--metal` `--soft` `--white` `--accent`) | CSS 전체, `scripts/screens/styles.mjs`(누아르 값 사본) | 변수를 더하면 세 테마에 모두 값을 준다 |
| `app_state`의 key | `ai`(AI 연결, 작업자 확인 시각) · `showcase`(쇼윈도에 건 룩) · `model`(매장 모델 얼굴) · `model_library`(얼굴 보관함) · `volumes`(살롱 책꽂이의 권) · `holding`(Hold, `{ items: [{ ...Candidate, job_id, source_url, added_at, stage?, notes?, refs?, verdict?, judging? }] }`, `src/lib/holding.ts`, 뒤의 다섯 칸이 없는 예전 값은 고민 중 · 빈 메모로 읽는다) · `misfits`(맞지 않은 옷 기록, `{ items: Misfit[] }` 최대 60건, `src/lib/misfits.ts` · `misfit-options.ts`) | `src/lib/ai-jobs.ts`, `src/app/actions.ts`, `src/components/site/Lookbook.tsx` | 값 형태를 바꾸면 운영 DB에 남은 값과 맞는지 본다 |
| 층 이동 이벤트 | `maison:floor` (`SiteHeader` → 옷장) | `src/components/wardrobe/` | 이름을 바꾸면 양쪽을 같이 바꾼다 |
| 확인 표시 이벤트 | `maison:seen` (`ConciergeBell.tsx`의 `SEEN_EVENT`, 브라우저 저장 `maison-seen-v1`이 바뀌었을 때) | 상단바 알림 벨 ↔ 컨시어지(`AiDesk.tsx`) | 이름을 바꾸면 양쪽을 같이 바꾼다 |
| 요청 바뀜 이벤트 | `maison:jobs` (`ConciergeBell.tsx`의 `JOBS_EVENT`, 부르는 함수 `announceJobs`) | 보냄: 컨시어지(`AiDesk.tsx`)·요청 창(`ConciergeRequest.tsx`)·착샷 창(`LookShot.tsx`)·새 옷 넣기(`AnalyzeDialog.tsx`)·수선(`RepairDialog.tsx`). 받음: 알림 벨 | 이름을 바꾸면 보내는 곳을 같이 바꾼다 |
| 예시 옷 id | `src/data/seed-items.json` | `src/data/demo-jobs.ts`(컨시어지 예시가 옷 id를 가리킨다) | 예시 옷을 다시 만들면 예시 요청의 id가 맞는지 본다 |
| 쓰기 서버 액션의 권한 | 각 액션의 `isOwner()` 확인 | 구경 모드(`GUEST_PASSWORD`) | 쓰기 액션을 더할 때 확인을 빼먹지 않는다 |

## 마이그레이션 적용 기록

| 파일 | 내용 | 운영 적용 |
|---|---|---|
| `20261111000000_init_wardrobe.sql` | 옷·룩 기본 스키마 | 적용 |
| `20261113000000_clothes_source_link.sql` | 옷의 상품 링크 | 적용 |
| `20261114000000_ai_jobs.sql` | 컨시어지 작업 | 적용 |
| `20261115000000_look_images.sql` | 착샷 | 적용 |
| `20261116000000_login_attempts.sql` | 로그인 시도 제한 | 적용 |
| `20261117000000_concierge_compare_question.sql` | `ai_jobs.kind`에 `compare`·`question` | 적용 (2026-11-17 주인이 적용, 제약 조회로 확인) |
| `20261118000000_pressing_room.sql` | `ai_jobs.kind`에 `pressing`, 대기 중인 옷에 맡김 작업 만들기 | 적용 (2026-11-18 주인이 적용, 제약 조회로 확인) |
| `20261127000000_consults.sql` | 컨시어지 상담 `consults` · 대화 `consult_messages`, 예전 의뢰에 `input.consult` 채우기 | 적용 (2026-11-27 주인이 적용, 상담 42 · 의뢰 50건 모두 상담에 붙음을 조회로 확인) |
| `20261127010000_outfit_extras.sql` | 룩북 코디 `outfits.extras`(예시 옷) | 적용 (2026-11-27 주인이 적용, 칸 조회로 확인) |

앞의 다섯 개는 그 기능이 운영에서 돌고 있어 적용된 것으로 적었다. 새 마이그레이션을 만들면 이 표에 줄을 더하고, 적용한 날을 적는다.
