# 입구 (`/`)

첫 화면 = 매장 입구(1층 외관).

코드: `src/app/page.tsx` · `src/components/site/Entrance.tsx` · `src/styles/building.css`의 「매장 입구」 규칙

- 좌우 쇼윈도에 살롱(룩북)에서 고른 룩을 건다 (`app_state`의 `showcase`, 최대 2개). 모자라면 최근 착샷으로 채운다.
- 가운데 문은 부티크(옷장), 그 아래에서 옷장과 컨시어지 중에 고른다.
- 옷장 화면에서는 1층을 빼고 2층 아래에 외관 그림만 둔다.
