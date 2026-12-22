# 지운 것 기록

쓰지 않아 지운 코드·그림을 적어 둔다. 파일은 git 기록에 남아 있으므로 필요하면 되살린다.

```
git show <지우기 직전 커밋>:<경로> > <경로>
```

## 2026-12-22 매장 안내의 임시 착용컷

지우기 직전 커밋: `65eff29`.

| 지운 것 | 있던 곳 | 하던 일 | 지운 이유 |
|---|---|---|---|
| `tour-shot-weekend-v1.webp` | `public/interiors/` | 매장 안내에서 만드는 주말 착용컷 | 예전 사진을 임시로 써서 입은 옷이 코디와 달랐다. 같은 다섯 벌을 입은 `tour-shot-weekend-v3`로 바꿈 |
| `tour-shot-weekend-v3.webp` · `tour-look-{weekend,office,dinner,walk}-v1.webp` | `public/interiors/` | 매장 안내의 예시 룩 사진 | 코디를 바꾸며 새 옷의 사진(`tour-shot-weekend-*-v6` · `tour-look-*-v2`)으로 바꿈 (2026-12-22, #449) |

## 2026-12-18 입구 구름 조각

지우기 직전 커밋: `e1584ff`.

| 지운 것 | 있던 곳 | 하던 일 | 지운 이유 |
|---|---|---|---|
| `consult-window-cloud-tile-v2.webp` | `public/interiors/` | 입구 구름(예전 컨시어지 날씨 창 조각) | 구름 하나가 170×91px이라 크게 띄우면 흐릿해, 같은 그림을 크게 그린 `entrance-cloud-{a,b}-v2`로 바꿈 |
| `entrance-cloud-{a,b,c}-v1.webp` (직전 커밋 `e7a0d4c`) | `public/interiors/` | 하루 쓴 입구 구름 | 사진처럼 잔결이 많고 새하얘 첫 화면과 따로 놀아 v2로 바꿈 |

## 2026-12-18 앞머리 「있음」 그림

지우기 직전 커밋: `b1390d0`.

| 지운 것 | 있던 곳 | 하던 일 | 지운 이유 |
|---|---|---|---|
| `shot-bangs-yes-v1.webp` | `public/interiors/` | 착용컷 촬영 조건의 앞머리 「있음」 카드 그림 | 앞머리를 풀뱅 · 시스루로 나누며 가닥이 갈라져 보이던 그림을 풀뱅 `shot-bangs-yes-v2`로 바꿈 |

## 2026-12-17 상담 준비 중 카드의 직원 그림 (브랜치 `chore/remove-working-art`)

지우기 직전 커밋: `e6b1090`. 준비 중 카드의 그림을 진행 막대 위 선 아이콘(`TRACK_ICON`)으로 바꾼 뒤(#350) 쓰지 않게 된 것이다.

| 지운 것 | 있던 곳 | 하던 일 | 지운 이유 |
|---|---|---|---|
| `public/interiors/consult-working-{pressing,atelier,studio,private}-v1.webp` · `-b-v2.webp` (8장) | 상담 준비 중 카드 | 작업실 직원이 일하는 두 자세를 번갈아 보였다 | 대화창 안에서 시선을 빼앗아 단계마다 작은 선 아이콘으로 바꿨다 |

## 2026-12-16 예전 컨시어지 화면 `/ai/classic` (브랜치 `chore/remove-classic`)

지우기 직전 커밋: `01e5999`. 옷장 · 룩북의 요청 창을 상담으로 옮긴 뒤(#340) 아무 데서도 쓰지 않게 된 것이다.

| 지운 것 | 있던 곳 | 하던 일 | 지운 이유 |
|---|---|---|---|
| `src/app/ai/classic/page.tsx`, `src/components/site/AiDesk.tsx`, `fly.ts`, `mounts.ts` | 컨시어지 예전 화면 | 방 네 칸 · 리본 · 펼친 창 · 맡김표가 날아가는 움직임 | 상담 화면(`Consult.tsx`)이 모든 흐름을 맡는다. 상품컷 「정보 고치기」도 상담에 있다(`PressEditForm`) |
| `src/components/site/ConciergeRequest.tsx` | 예전 화면 · 옷장 · 룩북 | 「새 요청」 창 | 상담의 새 상담으로 옮겼다. 종류 아이콘(`KIND_ICON` · `KindIcon`)만 `KindIcon.tsx`로 옮겨 남겼다 |
| `src/components/site/LookShot.tsx` | 룩북 「착샷 다시 만들기」 | 착샷 요청 창 | 상담의 「착샷」으로 시작한다 |
| `src/components/wardrobe/AnalyzeDialog.tsx` | 옷장 「옷 추가」 · 예전 화면 | 「새 옷 넣기」 창 | 상담의 「옷 추가」로 시작한다 |
| `src/components/wardrobe/RepairDialog.tsx` | 옷 상세 「수선 맡기기」 | 수선 창 | 상담의 「수선」으로 시작한다 |
| `src/app/ai-job-actions.ts`의 `requestLookReview` · `renameShotJob` | 룩북 질문 칸 · 예전 착샷 결과 | 룩북 코디 상담 맡기기, 착샷 이름 고치기 | 룩북 「코디 평가받기」는 상담의 코디 평가로 간다. 예전 `mode: 'review'` 작업은 작업자가 그대로 읽는다 |
| `src/styles/ai.css`의 컨시어지 화면 구획, `building.css`의 `.analyze-*`, `room-tabs.css`의 `.repair-*` 등 | 위 화면들 | 스타일 | 쓰는 화면이 없다 |
| `public/interiors/concierge-*` 35장 (작업실 장면 `concierge-room-*`, 리본에 거는 물건 `concierge-mount-*`, 대기 자리 `concierge-wait-*`, 판정 도장 · 우편 소인 마스크, 예전 연필 그림 등) | 예전 화면 | 그림 | 예전 화면에서만 썼거나 이미 쓰지 않던 그림이다. `concierge-bag-sketch.webp`는 아직 써서 남겼다 |
| `scripts/screens/lib.mjs`의 `concierge-busy` · `concierge-open-*` · `concierge-request` · `concierge-pressing-*` 상태 | 화면 확인 도구 | 예전 화면 장면 | `concierge-away` · `guest` · `empty`는 `/ai?demo=`로 옮겼다 |

## 2026-12-16 날씨 안내판 등 (브랜치 `feat/entrance-glow`)

지우기 직전 커밋: `1415e93`.

| 지운 것 | 있던 곳 | 하던 일 | 지운 이유 |
|---|---|---|---|
| `public/interiors/entrance-weather-board-v1-lit.webp` | 입구 날씨 안내판 | 안내판 위 등과 빛줄기 | 아이보리 종이 면이 빛나는 것으로 바꿨다(`.plan-board-light`) |

## 2026-12-16 입구 그림 정리 (브랜치 `feat/entrance-night`)

지우기 직전 커밋: `bb919ed`.

| 지운 것 | 있던 곳 | 하던 일 | 지운 이유 |
|---|---|---|---|
| `public/interiors/entrance-floor-plaque-oak-v1.webp` | 입구 층 명패 | 통원목 명패 판 | 주인 요청으로 예전 명패(`entrance-concierge-plaque-v1-stone`)로 되돌렸다 |
| `public/interiors/entrance-cloud-grey-v1.webp` | 입구 비 · 눈 오는 날 | 큰 구름을 회색 구름으로 바꿈 | 장면과 어울리지 않아 흰 구름만 쓴다 |
| `public/interiors/entrance-rain-splash-{a,b,c}-v1.webp` | 입구 비 오는 날 | 튀는 빗방울 세 장 | 보이지 않아 캔버스로 직접 그린다(`RainSplash`) |

## 2026-12-10 코디 보드와 지난 상담 시안 (브랜치 `chore/remove-old-prototypes`)

지우기 직전 커밋: `dcbbea3`.

| 지운 것 | 있던 곳 | 하던 일 | 지운 이유 |
|---|---|---|---|
| `src/components/site/CoordBoard.tsx` | 컨시어지 | 상담 말풍선 안에서 가진 옷 · 찜한 옷 · 없는 옷을 골라 담던 코디 보드 | 2026-12-09 옷 고르는 곳을 옷장으로 옮긴 뒤 불러오는 곳이 없다 ([ADR 0018](adr/0018-concierge-coord-board.md)) |
| `src/components/site/Letters.tsx`, `/ai/letters`의 `?layout=free·bottom·column·bench` | 컨시어지 시안 | 확정 전 상담 화면 시안 네 가지 | 2026-11-27 시안 확정 뒤 쓰지 않는다. `/ai/letters`는 예시 상담(최종 화면)만 남긴다 |

## 2026-12-09 지난 결정 기록 (ADR 여섯 장, 브랜치 `docs/remove-old-adrs`)

지우기 직전 커밋: `dbe283b`. 주인 결정으로 이미 다른 결정에 바뀌었거나 근거가 약해진 ADR을 지웠다. 아직 쓰는 기준은 다른 문서로 옮겼다.

| 지운 것 | 내용 | 옮긴 곳 · 지운 이유 |
|---|---|---|
| `docs/adr/0005-picture-rules.md` | 그림은 아이템이 놓이는 자리에만. 버린 안: 컨시어지 데스크 기둥, 방 테두리 몰딩, 방 전체를 그린 배경 | 그림 기준은 `AGENTS.md`의 「디자인에서 지킬 것」 |
| `docs/adr/0006-concierge-rooms.md` | 컨시어지는 1층의 방 세 개(101~103호) | 0013 → 0014 → 0017로 바뀐 옛 구조 |
| `docs/adr/0009-salon-exhibition.md` | 살롱은 착샷만 전시하는 빛 패널 전시실 | 「착샷이 있는 룩만 싣는다」는 `docs/adr/0012`로 옮겼다 |
| `docs/adr/0013-concierge-line-art.md` | 접수 데스크 + 방 네 칸 건물, 선화 그림 | 0014로 바뀐 옛 구조 |
| `docs/adr/0014-concierge-ribbon.md` | 방마다 리본 하나로 접수 → 작업실 → 결과를 잇는다 | 0017이 대체했다. 화면은 `/ai/classic`, 설명은 `docs/screens/concierge.md` |
| `docs/adr/0020-wardrobe-display-wall.md` | 옷장은 진열 벽 하나로. 버린 안: 2층 행거 매장 | 주인 허락 없이 만든 ADR이라 지웠다. 화면과 참고 진열 표는 `docs/screens/wardrobe.md` |

## 2026-12-09 옷장 행거 진열 (브랜치 `feat/wardrobe-frame-wall`)

지우기 직전 커밋: `a160e9d`. 바둑판을 행거 대신 액자를 거는 진열 벽으로 바꿨다(`docs/screens/wardrobe.md`).

| 지운 것 | 있던 곳 | 하던 일 | 지운 이유 |
|---|---|---|---|
| `HangerStore`와 행거 CSS(`.hanger-*`) | `ListView.tsx`, `catalog-grid.css` | 줄마다 행거 하나에 옷을 걸던 바둑판 | 주인 결정: 사실적이지만 고르기에 애매하다. `FrameWall`(`.wall-*`)로 바꿨다 |
| `public/interiors/wardrobe-rail-{cap-l,tile,cap-r}-v2.webp` | `public/interiors/` | 행거 봉 | 쓰는 화면이 없다 |
| `public/interiors/wardrobe-topbar-{cap-l,tile,cap-r}-v1.webp`와 오크 상단바 CSS | `public/interiors/`, `catalog-grid.css` | 옷장 툴바 뒤의 오크 판 | 주인 의견: 진열 벽 위에서는 빼고 다른 화면과 같은 툴바로 둔다 |
| 벽의 창빛(빗살 · 둥근 빛 그라데이션) | `catalog-grid.css` | 앞 왼쪽 창에서 드는 햇빛 | 주인 의견: 지운다 |
| 진열 벽 바닥(`.wall-floor`)과 `public/interiors/wardrobe-{plinth-tile,plinth-cap-l,plinth-cap-r,floor-tile,vase-pampas,hatbox}-v1.webp` | `ListView.tsx`, `catalog-grid.css`, `public/interiors/` | 면 맨 아래의 아래 턱 · 헤링본 바닥, 그 위의 팜파스 화병 · 모자 상자 | 주인 결정: 바닥이 없는 편이 낫다. 소품은 벽에 거는 오브제로 바꾼다 |

## 2026-12-09 옷장 건물 진열 보기 (브랜치 `chore/remove-building-view`)

지우기 직전 커밋: `80e7be8`. 옷장은 바둑판 · 표 두 보기만 남기고, 바둑판을 진열 벽으로 만든다(`docs/screens/wardrobe.md`).

| 지운 것 | 있던 곳 | 하던 일 | 지운 이유 |
|---|---|---|---|
| `Building.tsx` | `src/components/wardrobe/` | 2~5층 건물 단면에 중분류 칸을 두고 ‹ ›로 넘기던 진열 보기 | 주인 결정: 진열 보기와 바둑판을 하나로 합친다 |
| 진열 모드 상태 · 진열 필터(`boutiqueFields`, `BoutiqueFilter`) · 층 스크롤 맞추기 · 휠로 층 넘기기 | `Wardrobe.tsx`, `FilterBar.tsx`, `src/lib/item-filter.ts`, `types.ts` | 진열 보기 전용 동작 | 같은 이유. 진열 필터의 색상 칸은 목록 필터로 옮겼다 |
| 브라우저 저장 키 `maison-mode-v1` | `storage.ts`의 `KEYS.mode` | 마지막 보기(진열 · 목록) | 보기가 바둑판 · 표만 남아 `maison-list-view-v1` 하나로 충분하다. 남은 값은 읽지 않는다 |
| 건물 · 진열장 CSS | `building.css`, `boutique.css` | 층 · 칸 · 옷봉 · 이름표 · 칸 넘기기 | 쓰는 화면이 없다 |
| `public/interiors/modular-*.webp` 15장 · `modular-ink.svg` | `public/interiors/` | 진열장 연필선 그림과 다른 테마용 선 필터 | 쓰는 화면이 없다 |

## 2026-12-07 무대 날씨 창과 오늘 코너 (브랜치 `chore/remove-stage-window`)

지우기 직전 커밋: `48e9053`.

| 지운 것 | 있던 곳 | 하던 일 | 지운 이유 |
|---|---|---|---|
| `src/components/site/StageWindow.tsx`, `letters.css`의 `.stage-window*` · `.stage-today*` · `sky-*` 애니메이션 | 컨시어지 무대 | 무대 왼쪽 벽의 날씨 창(오늘 예보에 따라 하늘 · 구름 · 비 · 눈)과 이젤의 폴라로이드 · 장소 · 기온 메모 | 날씨는 컨시어지에서 큰 정보가 아니고, 창을 토끼 뒤로 옮겨 봤지만 결국 원래처럼 벽에 「Concierge」 글자만 두기로 했다(주인 결정) |
| `todayWeather`, `SkyNow`(`src/lib/weather.ts`), `/ai` 페이지의 오늘 예보 받기 | 서버 | 무대 창에 넘길 오늘 예보 | 창을 지워 쓰는 곳이 없다. 코디 추천의 그날 날씨(`dayWeather`)는 그대로 |
| 오늘 코너에서 시작하는 코디 추천(`Draft.askEvent`, 입을 자리 칩 물음, `todayAsk` · `afterOpen`) | `Consult.tsx` | 폴라로이드를 누르면 오늘 날짜 · 장소 · 날씨를 채우고 입을 자리만 묻는 코디 추천 | 들어갈 곳(폴라로이드)이 없어졌다. 오늘 코디는 다음에 다시 만든다 |
| `consult-window-frame-v3` · `consult-window-sky-{day,grey}-v2` · `consult-window-{cloud,rain,snow}-tile-v2` · `consult-window-polaroid-v1` · `consult-window-memo-v1` · `consult-today-easel-v1` (`.webp`) | `public/interiors/` | 창틀 · 하늘 · 날씨 조각, 폴라로이드 · 메모 · 이젤 | 위와 같다 |

## 2026-12-11 작업실 문 팻말 v1 (브랜치 `feat/consult-signs-memo`)

지우기 직전 커밋: `bf3235d`.

| 지운 것 | 있던 곳 | 하던 일 | 지운 이유 |
|---|---|---|---|
| `consult-door-sign-v1.webp` | `public/interiors/` | 작업실 문 유리에 붙은 「작업 중」 팻말 | 끈으로 거는 팻말(`consult-door-sign-hang-{work,closed}-v2`)로 바꾸고 「CLOSED」 팻말을 같은 모양으로 더함 |

## 2026-12-07 무대 책상 명패 · 만년필 v1 · 책 더미 (브랜치 `feat/dock-art`)

지우기 직전 커밋: `f78c806`.

| 지운 것 | 있던 곳 | 하던 일 | 지운 이유 |
|---|---|---|---|
| `consult-desk-books-v2.webp` (지우기 직전 커밋 `ffd387f`) | `public/interiors/` | 스타일리스트 오른쪽 책상 위의 책 더미 | 화면에 놓고 보니 책상이 붐벼 빼기로 함. 만년필만 남긴다 |
| `consult-desk-nameplate-v1.webp` · `consult-desk-pen-v1.webp` | `public/interiors/` | 스타일리스트 왼쪽의 황동판 명패, 오른쪽에 가로로 눕힌 만년필 | 금색 황동이 무대와 어울리지 않아 「작업 중」 팻말 결의 오크 명패(`-v2`)로, 만년필은 토끼 쪽에 앞뒤로 눕힌 모습(`-v2`)으로 바꿈 |

## 2026-12-06 날씨 창 v1 그림 (브랜치 `feat/today-corner`)

지우기 직전 커밋: `b6355d6`.

| 지운 것 | 있던 곳 | 하던 일 | 지운 이유 |
|---|---|---|---|
| `consult-window-frame-v1.webp` · `consult-window-sky-{clear,cloud,rain,snow}-v1.webp` | `public/interiors/` | 무대 왼쪽 벽의 네 칸 나무 창과 날씨별 하늘 한 장 | 창을 양 끝의 크림색 창(`frame-v3`)으로 바꾸고, 하늘은 바탕과 움직이는 조각(`-v2`)으로 나눔 |

## 2026-12-06 컨시어지 결과 보관 (브랜치 `feat/no-result-keep`)

지우기 직전 커밋: `a91bf3f`.

| 지운 것 | 있던 곳 | 하던 일 | 지운 이유 |
|---|---|---|---|
| 결과 말풍선의 「보관」 버튼 · `toggleKeep` | `src/components/site/Consult.tsx` | 결과 하나에 보관 표시를 했다 | 쓰지 않았고, 모아 보던 첫 화면도 지웠다. 받은 결과는 무대 선반에 모이고, 남길 것은 상담째 보관한다 |
| `keepResult` · `keepResultAction` | `src/lib/consult-shelf.ts`, `src/app/ai-job-actions.ts` | `app_state`의 `concierge_shelf.kept`에 의뢰 번호를 저장했다 | 위와 같다. 저장된 `kept` 값은 읽지 않고, 다음 저장 때 빠진다 |

## 2026-12-06 컨시어지 첫 화면 (브랜치 `feat/no-home`)

지우기 직전 커밋: `17d0117`.

| 지운 것 | 있던 곳 | 하던 일 | 지운 이유 |
|---|---|---|---|
| 첫 화면 (`openId === HOME`일 때의 `consult-home`) | `src/components/site/Consult.tsx` | `/ai`에 들어오면 인사 · 맡길 일 버튼 · 「확인할 것」 · 「보관한 자료」 · 리허설 링크를 보였다 | 들어오면 빈 새 상담을 여는 것으로 바꿈. 확인할 일은 상담 목록 표시가 이미 보인다 |
| `keptPapers` · `goPaper` · `startFlow` | `src/components/site/Consult.tsx` | 보관한 결과 목록, 그 결과로 가기, 첫 화면 일 버튼으로 새 상담 시작 | 첫 화면에서만 썼다 |
| `.consult-home*` · `.home-*` · `.consult-home-link` | `src/styles/letters.css` | 첫 화면 꾸밈 | 첫 화면과 함께 |

## 2026-12-06 책상 만년필 그림 (브랜치 `docs/gpt-quill`)

지우기 직전 커밋: `7f40502`.

| 지운 것 | 있던 곳 | 하던 일 | 지운 이유 |
|---|---|---|---|
| `consult-pen-v2.webp` | `public/interiors/` | 컨시어지 대화 편지지 오른쪽에 놓인 만년필 | 작업실 부엉이의 깃털펜(`consult-quill-v1.webp`)으로 바꿈 |

## 2026-12-06 흐름 지도 (브랜치 `chore/remove-flow-map`)

지우기 직전 커밋: `a68ba17` (#178 브랜치).

| 지운 것 | 있던 곳 | 하던 일 | 지운 이유 |
|---|---|---|---|
| `ConsultMap` · `MapNode` | `src/components/site/ConsultMap.tsx` | 상담에서 맡긴 일과 결과를 위에서 아래로 잇는 깃 모양 그래프(이슈 #166). 마디를 누르면 대화의 그 자리로 간다 | 상담실 무대의 결과 선반(받은 결과를 상자 · 대표 사진 액자로 놓고 누르면 그 결과로 간다)이 대신한다 |
| 흐름 지도 마디 계산 · 서랍 열림 상태 · 「흐름 지도」 손잡이 | `src/components/site/Consult.tsx` | 위 그래프의 마디를 만들고 서랍을 여닫는다 | 같이 쓰이지 않게 됨 |
| `.consult-map` · `.map-*` · `.drawer-map` | `src/styles/letters.css` | 흐름 지도 서랍 · 그래프 · 손잡이 모양 | 같이 쓰이지 않게 됨 |

## 2026-11-17 정리 (브랜치 `feat/concierge-columns`)

지우기 직전 커밋: 컨시어지 데스크 그림은 `026b676`, 나머지는 `19a2c0b` (CSS·상수·그림 19장은 `268e488`).

### 서버 액션과 규칙

| 지운 것 | 있던 곳 | 하던 일 | 지운 이유 |
|---|---|---|---|
| `recommendLooks` | `src/app/ai-actions.ts` | 고른 옷을 기준으로 계절·무드·용도 태그가 맞는 옷을 규칙으로 조합 | 컨시어지의 코디 추천(`outfit` 작업)으로 바뀌어 화면에서 부르지 않음 |
| `judgePurchase` | `src/app/ai-actions.ts` | 겹치는 옷과 같이 입을 옷 수를 규칙으로 세어 살까 말까 판정 | 컨시어지의 살까 말까(`purchase`·`compare` 작업)로 바뀌어 화면에서 부르지 않음 |
| `findDuplicates` · `pairing` · `candidatePool` · `missingRoles` · `colorFamily` · `seasonsOverlap` · `lengthOf` · `sleeveOf` | `src/lib/ai/rules.ts` | 위 두 액션이 쓰던 겹침·궁합·후보 규칙 | 위 두 액션에서만 씀. 계절 궁합(`compatible`)과 옷 설명(`brief`)은 남김 |
| `Analysis` · `Thumb` · `LookSuggestion` · `Verdict` · `PurchaseJudgement` | `src/lib/ai/types.ts` | 위 두 액션의 결과 형태 | 같이 쓰이지 않게 됨 |
| `requestFaceEdit` | `src/app/ai-job-actions.ts` | 보관함의 모델 얼굴 하나를 「바꿀 점」만 고쳐 새 샘플로 추가 (`model_samples` 작업의 `input.edits`) | 설정의 얼굴 보관함에 고치기 버튼이 없어 부르는 곳이 없음 |
| 얼굴 고치기 처리 | `scripts/auto-register/index.ts` (`processModelSamples`) | `input.edits`가 있으면 그 얼굴을 참고 이미지로 넘겨 적은 부분만 바꿈 | 위 액션이 없어져 들어올 일이 없음. PC 작업자를 다시 켤 때 이 브랜치가 합쳐진 코드로 돌리면 된다 |
| `ICON_SETS` · `COLOR_FAMILIES` · `ANALYSIS_ATTR_KEYS` · `DEFAULT_FACE_STYLE` | `src/lib/` | 미리보기용 아이콘 목록, 색 계열 이름, 분석 속성 키, 기본 얼굴 스타일 | 어디에서도 읽지 않음 |

얼굴 고치기를 다시 만들 때 참고할 프롬프트 요지: 첨부 사진과 같은 사람으로 두고 옷·머리·조명·배경·구도·표정·피부 톤·얼굴형은 그대로, 「바꿀 점」만 자연스럽게 조금 바꾼다. 가상의 성인 인물이라는 안전 문구를 함께 넣는다.

### CSS

- 어떤 화면에도 없는 클래스만 가리키는 규칙 76개: `ai-thumbs`·`folder-stack`·`list-row`(옛 목록)·`product-list`·`purchase-pick`·`room-tablist`·`styling-actions`·`styling-chat*`·`tool-search`·`pane-thread` 등.
- 같은 선택자가 뒤에서 같은 속성을 다시 정해 적용되지 않던 선언 301개.
- 값은 바꾸지 않았다. 화면 상태 71개의 계산된 스타일을 전후로 비교해 차이가 없음을 확인했다.

### 그림 (`public/interiors/`)

| 그림 | 쓰던 곳 |
|---|---|
| `concierge-desk-cap-l.webp`, `staff-penguin-*-v3.webp` 4장 | 컨시어지 데스크와 펭귄. 호실 구조로 바꾸며 뺌 (펭귄은 입구 화면의 컨시어지 데스크에 다시 쓸 수 있다) |
| `maison-building-*` 4장, `maison-facade-v3.png`, `maison-column-section.png`, `maison-ink.svg`, `modular-arch-v2.webp`, `limestone-*` 3장, `jewelry-cabinet-v1.webp`, `fitting-room-*` 2장, `bay-separates-lowered-*` 3장, `bay-bags-wall.webp`, `bay-shoes-wall.webp` | 어디에서도 참조하지 않음 (옛 건물·진열장 그림) |

### 남긴 것

- `showwindow-christmas-v1.webp`: 코드는 쓰지 않지만 `design/modular-interiors.md`에 쇼윈도 그림으로 적혀 있어 남겼다.

## 2026-11-19 GPT 그림 연결 (브랜치 `design/gpt-art-1119`)

지우기 직전 커밋: `af0066a`

| 지운 것 | 있던 곳 | 하던 일 | 지운 이유 |
|---|---|---|---|
| `staff-squirrel.ts` (`squirrelArt`) | `src/components/site/` | 100 프레싱 룸 다람쥐의 벡터 임시 그림 | GPT 그림 `staff-squirrel-*-v3.webp`로 바꿈 |
| 대기 자리 봉·집게·서류함 CSS 선, 인화지·상담 카드 CSS 테두리, 도장 CSS 테두리 | `src/styles/ai.css` | 그림이 오기 전 임시 모양 | GPT 그림으로 바꿈 (`docs/screens/concierge.md`의 「그림」) |

## 2026-11-19 쓰지 않는 그림 (브랜치 `chore/remove-unused-art`)

지우기 직전 커밋: `24a91cb`

| 지운 것 | 하던 일 | 지운 이유 |
|---|---|---|
| `public/interiors/salon-objet-vase-v1.webp` · `salon-objet-cup-v1.webp` | 살롱 독서대 옆 연필 선화 화병·커피 잔 | 실사 화병 v2·디퓨저로 바꿈 (`docs/adr/0012`) |
| `public/interiors/concierge-desk-tile.webp` | 컨시어지 층 안내 줄 아래 연필 선 | 층 띠 그림 `concierge-floor-band-tile-v1`로 바꿈 |

## 2026-12-09 쓰지 않는 옷장 액자 테두리 (브랜치 `chore/remove-unused-borders`)

지우기 직전 커밋: `b2f57e3`

| 지운 것 | 하던 일 | 지운 이유 |
|---|---|---|
| `public/interiors/wardrobe-border-bottoms-v1.webp` · `wardrobe-border-dresses-v1.webp` | 옷장 2층 하의 · 원피스 면 액자 테두리 | 2층 네 면을 `wardrobe-border-outerwear-v1` 하나로 통일함 (`docs/screens/wardrobe.md`) |

## 2026-12-10 컨시어지 무대 정리 (브랜치 `feat/stage-layout`)

지우기 직전 커밋: `28b2ea1` (그림 일부는 더 앞 커밋 `0f3d3fa^`)

| 지운 것 | 하던 일 | 지운 이유 |
|---|---|---|
| 결과 선반 (`ConsultStage.tsx`의 선반 칸 · 「전체」 펼침 · 꼬리표, `letters.css`의 `.stage-shelf` · `.shelf-*`), `public/interiors/consult-shelf-{cap-l,cap-r,tile,frame}-v1.webp` · `consult-door-box-open-v2.webp` | 오른쪽 벽 선반에 받은 결과를 상자 · 액자로 진열 | 무대를 대칭으로 두려고 문 아래 책상 위 작업실별 결과 함과 참고자료 서랍의 「받은 결과」 칸으로 옮김 |
| `consult-door-box-v2.webp` | 정면에서 본 리본 상자 (선반 · 문 앞 결과 상자) | 주인이 처음 판인 비스듬히 본 상자를 골라 `consult-gift-box-v1`(예전 `consult-door-box-v1`과 같은 그림)로 바꿈 |
| `consult-stage-crown-tile-v1.webp` | 무대 위 몰딩 | 주인이 뺌 |
| `consult-stage-floor-tile-v4.webp` | 무대 바닥 | 문 색 헤링본 `consult-stage-floor-herringbone-v2`로 바꿈 |
| `consult-dock-tab-v1.webp` | Styling room 서랍 손잡이 탭 | 칸마다 손잡이를 두는 참고자료 서랍으로 바꿈 |
| `consult-desk-tile-v1` · `-v2`, `consult-desk-edge-tile-v1` · `-v2` | 컨시어지 책상 | 색만 아이보리 쪽으로 옮긴 `-v3`으로 바꿈 |
| `consult-notebook-{top,tile,bottom}-v2.webp` | 상담 목록 수첩 | 가죽 채도를 낮춘 `-v3`으로 바꿈 |
| `consult-pigeonhole-v1` · `consult-sconce-v1` · `consult-desk-bell-v1` | GPT 원본 | 나무 색을 문에 맞춘 `-v2`로 바꿈 (원본은 `../wardrobe-handoff/art/`) |
| `consult-pigeonhole-v2.webp`, 양 끝 벽등 한 쌍 중 하나 | 양 끝 벽의 편지 분류함과 그 양옆 벽등 | 주인이 분류함과 벽등 하나를 뺌. 벽등은 양 끝에 하나씩 남김 |
| `public/interiors/wardrobe-lamp-lily-v1.webp` | 옷장 진열 벽 왼쪽 위의 은방울꽃 벽등 | 주인이 뺌 (2026-12-21) |
| `consult-staff-{squirrel,owl,raccoon}-*-v1` · `consult-staff-fox-*-v2` (각 7장) | 결과 상자를 내려놓는 작업실 직원 | 선반 기준으로 그린 그림이라 토끼와 같은 결로 다시 그린 `-v4`(각 9장)로 바꿈 |
| 참고자료 서랍의 칸 셋(`REF_TABS`, 손잡이 묶음 `.ref-handle-stack`, 세로 글씨 「참고자료」 `.ref-hint`) | Styling room · 받은 결과 · 고객 카드를 한 서랍에 묶음 | 결이 달라 나눔: 서랍은 Styling room만, 받은 결과는 수첩 칸, 고객 카드는 책상 위 종이 |
| 무대 왼쪽 끝 새 상담 편지지 스탠드 (GPT 그림 `consult-letter-stand-v1`, 레포에 넣지 않음) | 새 상담 쓰기를 무대로 옮기려던 시안 | 무대 배율에서는 편지지가 너무 작아, 책상 위 메모지 묶음을 그대로 씀 |
| 진열 벽 꼬리표 `.wall-mark` (「찜」 · 「맞지 않음」, `ListView.tsx`의 `MARK`) | 찜한 옷 · 수거함 옷을 액자 위 글자로 구분 | 주인이 글자 대신 액자 색(찜 황금빛 · 수거함 붉은빛)으로 가르기로 함 |
| 고객 카드의 통계 칸(손님 치수 · 스타일 레이더 · 계절별 수, `insights.ts`의 `clientBook`, `.client-book*`)과 예시 담당 카드 안의 고객 카드(`.stylist-client`) | 고객 카드에서 치수와 옷장 숫자를 함께 봄 | 예전에 많이 산 것이 지금 원하는 것과 다를 수 있어 카드는 대화에서 나온 취향(요즘 관심 · 선호 · 비선호 · 상담 메모)만 싣고, 통계는 옷장 기록(`/insights`), 치수는 내 정보에 둠 |

## 2026-12-11 입구 시계탑 (브랜치 `feat/entrance-parkclock`)

지우기 직전 커밋: `70db378`.

| 지운 것 | 하던 일 | 지운 이유 |
|---|---|---|
| `entrance-clocktower-v1` · `-lit` · `-snow` · `entrance-clocktower-hand-{hour,minute}-v1` | 왼쪽 나무 뒤 먼 곳의 건물형 시계탑 | 멀리 있어 문자판이 잘 보이지 않아, 가로등과 같은 결의 공원 기둥 시계 `entrance-parkclock-v1`로 바꿈 |

## 2026-12-15 그림 교체 (브랜치 `art/dec15-swap`)

| 지운 것 | 하던 일 | 지운 이유 |
|---|---|---|
| `entrance-concierge-plaque-v1-stone` | 입구 층 명패(오크 테두리 + 크림 돌 판) | 주인이 컨시어지 명패처럼 통원목으로 바꾸기로 해 `entrance-floor-plaque-oak-v1`로 바꿈 |
| `consult-working-{pressing,atelier,studio,private}-b-v1` | 준비 중 그림의 두 번째 자세 | 첫 자세를 국소 변형한 판이라 왜곡이 보여 다시 그린 `-b-v2`로 바꿈 |
| `salon-lectern-{cap-l,tile,cap-r}-v1` | 살롱 독서대 앞턱 | 원본 높이가 28px이라 표시 24px에서 얇아 보여, 높이 48px로 다시 그린 `-v2`로 바꿈 |

## 2026-12-22 시연용 공개 고르기 (브랜치 `drop-showing`)

지우기 직전 커밋: `1f91437`.

| 지운 것 | 하던 일 | 지운 이유 |
|---|---|---|
| `/settings/showing`(`Showing.tsx` · `showing.css`), 서버 액션 `demo-actions.ts`의 `setShown` | 관리자가 시연용 계정에 보일 옷 · 룩 · 상담을 고르던 화면 | 시연용이 코드의 예시 이야기(`src/data/demo-story.ts`)를 보게 되어 고를 것이 없다. DB의 `in_demo` 칸은 남아 있다 |
