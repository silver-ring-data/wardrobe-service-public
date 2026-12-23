# 핸드폰 화면

핸드폰에서 열면 같은 주소에서 따로 만든 세로 화면을 보인다. 왜 따로 만드는지는 `docs/adr/0003`.

코드: `src/lib/phone.ts` · `phone-server.ts`(기기 판별) · `src/components/site/PhoneNav.tsx`(아래 메뉴) · `PhoneIcon.tsx`(선 그림) · `src/components/wardrobe/PhoneWardrobe.tsx`(옷장) · `src/styles/phone.css`(스타일 전부)

## 짜임

| 아래 메뉴 | 보이는 것 |
|---|---|
| 컨시어지 `/ai` | 첫 화면. 스타일리스트의 첫 말풍선에 맡길 일이 버튼으로 있고, 고르면 PC와 같은 흐름과 문구로 이어진다. 옷과 사진은 화면 전체를 덮는 창에서 고른다 |
| 옷장 `/wardrobe` | 위 탭 「옷장 · Styling room」. 옷장은 검색 · 찜 · 수거함 · 필터 줄 아래에 층 · 진열면 · 중분류로 좁히는 두 줄 바둑판이고, 옷을 누르면 상세가 한 장으로 열린다 |
| 갤러리 `/lookbook` | 위 탭 「룩북 · 달력」. 룩은 한 장씩 넘겨 보고, 「Styling room에 담기」는 옷장의 Styling room 탭을 바로 연다(`/wardrobe#room`) |
| 내 정보 `/profile` | 사이즈 · 취향 · 담당 스타일리스트와 옷장 기록 · 설정으로 가는 목록 |

## 규칙

- 기기는 접속 정보(User-Agent)의 `Mobi`로 가른다. 서버는 `getPhone()`으로, 브라우저는 그려지기 전에 `html[data-phone]`을 붙여 안다. 태블릿은 PC 화면을 본다.
- 스타일은 `phone.css`의 `html[data-phone] { … }` 안에만 적는다. PC용 CSS 파일에 핸드폰 규칙을 섞지 않는다. 색은 테마 변수만 쓴다.
- 누르는 곳은 44px 안팎으로 두고, 손가락으로는 되지 않는 끌기 · 마우스 올리기에 기대지 않는다.
- 입구(`/`)와 매장 안내(`/tour`)는 PC 화면이라 `src/proxy.ts`가 컨시어지로 보낸다.
- 홈 화면에 추가하면 주소창 없이 열린다(`src/app/manifest.ts`). 아이콘은 `src/app/app-icon/`이 그려서 보내므로 그림 파일이 없다.

## 핸드폰에 없는 것

장면 그림(진열장 · 응대실 · 벽 달력) · 크게 보기 · 표로 보기 · 옷장에 담기 버튼(북마크) · 매장 안내.

## 확인

`npm run dev`를 띄우고 브라우저 개발자 도구의 기기 모드(iPhone, 390×844)로 새로고침해서 본다. 창만 줄이면 PC 화면이 그대로 보인다. 기기 모드가 없는 브라우저에서는 창을 390×844로 줄이고 주소에 `?phone=1`을 붙여 연다(개발 서버에서만, 끌 때는 `?phone=0`). 같은 와이파이의 실제 핸드폰으로는 `npm run dev:phone`으로 연다.
