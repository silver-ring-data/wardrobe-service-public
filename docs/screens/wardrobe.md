# 옷장 (`/wardrobe`)

옷을 층별 진열장에서 보고, 골라 담아 Styling room에서 맞춰 본다.

코드: `src/components/wardrobe/` · `src/styles/boutique.css`(시안 합본) · `building.css`(건물·2단 레이아웃·크게 보기·옷 분석 창) · `room-tabs.css` · `catalog-grid.css` · `filters.css`

## 구성

| 부분 | 내용 | 코드 |
|---|---|---|
| 층 줄 | 왼쪽에 옷 검색, 가운데 층 버튼(2F 의류 · 3F 슈즈·백 · 4F 패션 소품 · 5F 주얼리), 오른쪽에 필터 · 보기 전환 · 새 옷 넣기 | `Wardrobe`, `FilterBar` |
| 진열 보기 | 2~5층 건물. 2층에서 시작한다. 층마다 중분류 칸이 있고 칸 양끝의 ‹ ›로 넘긴다 | `Building` |
| 바둑판 목록 | 카드 | `ListView`, `catalog-grid.css` |
| 표 목록 | 한 줄에 한 벌, 속성 전체. 열은 공통 속성 + 목록에 있는 중분류가 쓰는 속성(`styling-fields.ts`)의 합집합. 해당 없는 칸은 빗금, 비어 있는 칸은 「—」 | `ListTable` |
| Styling room | 오른쪽 칸. 고른 옷을 몸 위치대로 놓는다. 아래에 룩북 저장·컨시어지 요청 버튼, 그 아래 아이템 정보 | `StylingRoom`, `DetailPanel`, `room-tabs.css` |
| 크게 보기 · 넓은 창 | 코디를 크게, 상세 정보·정보 수정 | `StylingRoom`, `room-tabs.css` |
| 새 옷 넣기 | 등록만 한다. 원본을 대기열에 올리면 PC 작업자가 상품컷으로 바꾼다 | `AnalyzeDialog`, `src/lib/inbox.ts` |

- 상단 메뉴는 루트 레이아웃에서 한 번만 그린다(`SiteHeader`). 옷장 안의 로고·옷장 링크는 층 이동(`maison:floor` 이벤트)이다.
- 필터(`src/lib/item-filter.ts`): 소분류 · 계절 · 용도 · 분위기 · 색 계열. 아이콘 왼쪽으로 한 줄로 펼친다.
- 코디 배치(Styling room · 크게 보기 · 컨시어지)는 진열과 같은 크기 기준(`FitPhoto`)이다.
- Styling room 제목 줄 오른쪽: 「비우기」(담은 옷을 한 번에 모두 뺀다, 구경 모드에서는 없다) · 「크게 보기」.
- 옷 상세 창의 「수선 맡기기」(주인 · Supabase 모드 · 진열 중인 옷): 새 사진이나 상품 링크(선택)와 고칠 점을 받아 상품컷을 다시 만든다(`RepairDialog.tsx`). 결과는 컨시어지 100 프레싱 룸에서 확인한 뒤 진열에 건다.

## 옷 속성 기준

| 기준 | 내용 |
|---|---|
| 목적 | 옷 정보 분석이 아니라 코디. 코디에 쓰지 않는 정보(총장, 혼용률, 제조국, 안감, 신축성, 두께·보온)는 두지 않는다 |
| 선택지 | `src/lib/attr-options.ts` 목록만 쓴다. 목록 밖 내용은 비고(notes)에 적는다 |
| 아이템 탭 | 사진으로 알 수 없는 것만: 계절, 소재, 사이즈, 비침(있을 때), 굽 높이 |
| 상세 정보 창 | 전체 속성. 색·무늬·핏처럼 사진으로 보이는 것, 용도·분위기처럼 AI에 전달하려고 적는 것도 여기서 본다 |

## 알아 둘 것

- `boutique.css`·`building.css`는 시안에서 옮긴 뒤 덧붙여 온 파일이라 구획이 섞여 있다. 고칠 때 구획 단위로 정리한다 ([workflow.md](../workflow.md)).
- 진열장 그림은 `public/interiors/modular-*`. 그림은 테마를 따라가지 않으므로 다른 테마에서는 선만 `modular-ink.svg#ink` 필터로 그린다.
