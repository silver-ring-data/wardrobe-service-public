# 입구 (`/`)

첫 화면 = 매장 입구. 아이보리 벽지(살롱 · 컨시어지와 같은 `salon-wall-tile-v1`) 위에 매장 건물을 정면으로 세우고, 양옆에 층 안내를 단다. 건물이 곧 서비스의 안내도다.

코드: `src/app/page.tsx` · `src/components/site/Entrance.tsx` · `src/styles/building.css`의 「매장 입구」 규칙

## 층 안내

| 층 | 안내 | 가는 곳 |
|---|---|---|
| RF | THE SALON · 룩북 | `/lookbook` |
| 5F | JEWELLERY · 주얼리 | `/wardrobe#floor-5` |
| 4F | ACCESSORIES · 패션 소품 | `/wardrobe#floor-4` |
| 3F | SHOES & BAGS · 슈즈 · 백 | `/wardrobe#floor-3` |
| 2F | CLOTHES · 의류 | `/wardrobe#floor-2` |
| 1F | CONCIERGE · 상담 | `/ai` |

- 건물의 그 층(`.plan-spot`)과 양옆 명패(`.plan-note`)는 같은 곳으로 가고, 어느 쪽에 마우스를 올려도 둘이 함께 밝아진다(`:has()`).
- 옷장 층 이름은 `ITEM_FLOORS`(`src/lib/wardrobe.ts`)와 같다. `#floor-N`은 옷장 화면이 그 층으로 바로 연다.
- 명패는 한 줄(층 · 이름 · 설명)이다. 그림은 1층 명패 모양의 테두리를 오크 무광으로 바꾼 `entrance-concierge-plaque-v1-stone`(589×118)이다. 2026-12-15에 통원목 판으로 바꿨다가 2026-12-16 주인 요청으로 되돌렸다.

## 장면

- 뒤에서 앞 순서: 구름 → 돌바닥 → 나무 → 작업자 집 → 울타리 → 수풀 화단 → 공원 시계 · 가로등 → 건물 → 화분 · 벤치 · 날씨 안내판 → 작업자 → 명패.
- 공원 시계와 날씨 안내판 (이슈 #212, 2026-12-11, `EntranceWeather.tsx`):
  - 공원 기둥 시계(`entrance-parkclock-v1`, 2026-12-11 시계탑을 바꿈)는 가로등과 같은 무광 오크로, 왼쪽 나무 줄기 오른쪽 · 날씨 안내판 옆 돌바닥에 가로등과 같은 거리로 선다(높이 34cqh). 바늘(`entrance-parkclock-hand-{hour,minute}-v1`)은 브라우저 시각으로 20초마다 돌리고, 문자판 위에 작은 그림자를 둔다. 밤 불빛(`-lit`)은 안내판 종이와 같은 아이보리로 노란 기를 덜어 냈다.
  - 날씨 안내판(`entrance-weather-board-v1`)은 시계 쪽, 왼쪽 벤치 바깥 옆 돌바닥에 서고, 종이 면에 지역 · 날씨 그림(`entrance-weather-icon-{clear,cloudy,rain,snow}-v1`)과 날씨 · 기온을 적는다.
  - 지금 날씨는 Open-Meteo에서 15분마다 받는다(`src/lib/weather.ts`의 `nowWeather`, 서버 액션 `src/app/entrance-actions.ts`). 주인은 내 정보의 사는 곳(비어 있으면 서울), 구경하는 사람은 서울 날씨를 본다. 받지 못하면 안내판 글자를 비운다.
  - 하늘빛(`entrance-light.ts`): 날씨 서비스에서 받은 그날 해 뜨고 지는 시각(받지 못하면 6:40 · 17:40)을 기준으로 새벽 · 아침 · 낮 · 노을 · 저녁 · 밤의 빛을 정해 두고, 그 사이는 시각에 따라 이어 섞는다. 벽에는 위(하늘) · 아래(지평선) 두 색의 면을 겹치고, 그림은 어둡게 · 노을빛으로, 건물 · 층 명패는 그 3할만 어둡게 한다.
  - 해 지기 10분 전부터 해 뜬 뒤 10분까지는 시계 문자판(`-lit`) · 가로등에 불을 켠다. 눈이 오면 시계 · 안내판에 눈을 얹는다(`-snow`).
  - 장면 전체(`WeatherScene`): 입구에 `data-sky`(clear · cloudy · rain · snow) · `data-night`를 달아 CSS로 바꾼다. 흐림 · 비 · 눈은 벽에 회청색 면을 얇게 겹치고 그림의 채도를 낮추며 해 그림자를 옅게 한다. 비는 빗줄기 타일(`entrance-rain-tile-v1`)을 내리고 돌바닥을 젖은 타일(`entrance-paving-wet-tile-v1`)로 바꾸며 건물에 `entrance-boutique-v2-wet`을 겹친다. 비 오는 날에는 돌바닥 앞쪽에 웅덩이(`entrance-puddle-{a,b,c}-v1`)를 두고 물결(`entrance-puddle-ripple-v1`)을 퍼뜨린다. 눈은 캔버스에 크기 · 빠르기 · 가장자리 번짐이 다른 눈송이를 좌우로 살랑이며 내리고(`SnowFall`), 돌바닥을 눈 덮인 타일(`entrance-paving-snow-tile-v1`)로 바꾸며 건물 · 화단 · 울타리 · 가로등 · 벤치 · 화분에 쌓인 눈(`-snow`)을 겹친다. 나무는 잎을 빼고 겨울 줄기(`entrance-tree-trunk-winter-v2-oak`, Claude가 여름 줄기와 같은 오크로 색만 바꿈)와 그 눈으로 바꾼다. 덧그림은 `loading="lazy"`라 그 날씨가 아니면 받지 않는다. 불 켜는 때에는 가로등 머리에 따뜻한 빛을 번지게 하고, 어두울 때는 빗줄기를 밝게 칠한다. 테마(누아르 · 화이트)는 아직 날씨를 따르지 않는다.
  - 시계와 날씨는 화면이 열린 뒤에 그린다(서버에서 그린 화면과 어긋나지 않게).
  - 주인에게만 오른쪽 아래에 「컨시어지 리허설」(`/ai/rehearsal`로 간다) · 「날씨 미리보기」 버튼이 있다. 날씨 미리보기는 누르면 지금 날씨 · 맑음 · 구름 · 비 · 눈과 때(새벽 · 낮 · 노을 · 저녁 · 밤)를 골라(처음 고를 때 실제 하늘과 가장 가까운 때를 이어받는다) 시계 · 안내판을 바꿔 본다(예시 기온, 저장하지 않음, 다른 화면으로 가면 풀림). 쿠키를 읽으므로 장면과 따로 Suspense 안에서 그린다.
- 불빛 (2026-12-16): 건물 창(`entrance-boutique-v2-lit`)은 낮에도 켜 두고, 불 켜는 때(`data-lamps`, 해 지기 10분 전 ~ 해 뜬 뒤 10분)에만 가로등처럼 따뜻한 빛으로 둘레에 번지게 한다. 밤에 작업실이 닫혀 있으면(`data-closed`) 1층만 끈다. 가로등(`entrance-lamp-v1-lit`) · 시계 문자판(`-lit`)은 불 켜는 때에 켠다. 날씨 안내판은 시계 문자판처럼 아이보리 종이 면이 밝게 빛나는 것으로 보고, 종이 면과 글자를 장면의 어둡기 밖에 두어 불 켜는 때에 면이 빛나게 한다(`.plan-board-face`). 작업자 집 창(`entrance-house-*-v2-lit`)은 작업실이 닫혀 있을 때만 켠다. 불빛 그림은 장면의 어둡기를 받지 않도록 원래 그림 밖에 같은 자리로 겹친다(`.plan-lit`). 시계 바늘은 문자판 불빛 위에 둔다.
- 비 오는 날에는 차양 윗면 · 창 꽃 상자 · 처마 · 가로등 머리 · 벤치 등받이 · 안내판 · 시계 머리의 윗가장자리에서 빗방울이 조금 거꾸로 튀어 올랐다 떨어진다(`RainSplash`, 그림 없이 캔버스에 짧은 선으로, `EDGES`). 구름은 날씨와 상관없이 흰 구름만 쓴다.
- 계절 (`data-season`, 브라우저 날짜의 달: 3~5월 봄, 6~8월 여름, 9~11월 가을, 12~2월 겨울): 봄 · 가을은 나무 잎을 그 계절 잎(`entrance-tree-leaves-{a,b,c}-{spring,autumn}-v1`)으로, 가을에는 돌바닥에 낙엽(`entrance-paving-leaves-tile-v1`)을 겹친다. 겨울과 눈 오는 날은 잎 없는 겨울 줄기다. 계절은 화면이 열린 뒤에 정해져 그 전에는 줄기만 보인다.
- 작업자 넷의 집 (`entrance-house-{squirrel,fox,raccoon,owl}-v2`, 매장 건물을 줄인 결): 장면 양쪽 끝 뒷줄(나무 앞, 울타리 뒤)에 왼쪽 다람쥐 · 여우, 오른쪽 너구리 · 부엉이. 높이 13cqh, 아래쪽은 울타리 · 화단에 가린다.
- 작업실이 닫혀 있으면(설정 「작업실 OPEN · CLOSED」, `getAiStatus`의 `enabled`) 작업자가 돌바닥에 나와 자기 길을 오가며 걷다가 잠깐씩 정면으로 서서 쉰다. 다람쥐는 낮에, 여우 · 너구리 · 부엉이는 밤(불 켜는 때)에 나오고, 나오지 않은 작업자는 집에 있다(`EntranceStaff.tsx`, `entrance-staff-<동물>-{walk-a,walk-b,stand}-v2`, 높이 7cqh, 왼쪽으로 갈 때는 뒤집는다). 상태를 읽지 못하면(로컬 모드 · 로그인 전) 나오지 않는다. 움직임 줄이기 설정이면 서 있기만 한다.
- 날씨 미리보기에는 계절(봄 · 여름 · 가을 · 겨울)과 「작업실 CLOSED」도 있어, 실제 날짜 · 작업실 상태와 상관없이 바꿔 볼 수 있다.
- 모든 소품은 건물 밑변(`--base`)에 맞춰 세운다. 위치 · 크기는 장면 높이 단위(`cqh`)다.
- 움직임: 구름 다섯 개가 크기 · 높이 · 빠르기를 달리해 한쪽으로 흐르고, 차양 아래 물결 띠와 나뭇잎 세 덩어리가 바람에 살랑인다. 겨울 줄기는 잎이 없어 가지째 조금 더 흔든다. 움직임 줄이기 설정에서는 멈춘다.
- 다른 테마(누아르 · 갤러리)는 `--scene` 필터와 `--wall-tint`로 장면 전체를 덮는다.

## 그림

그림은 GPT가 그렸고, 몇 장은 룩북 · 컨시어지 색에 맞춰 Claude가 색만 바꿨다(이름 끝 `-oak` · `-pump` · `-hedge`). 모양 · 캔버스는 원래 그림과 같아, 날씨 덧그림은 원래 그림 기준으로 그린다.

| 파일 | 원래 그림 | 바꾼 색 |
|---|---|---|
| `entrance-boutique-v2-pump` | `entrance-boutique-v2` | 나무(문 · 창틀 · 온실 틀)는 룩북 독서대의 오크, 돌벽은 룩북 하이힐 북엔드의 크림색 |
| `entrance-lamp-v1-oak` · `entrance-bench-v1-oak` · `entrance-fence-v1-oak` | 각 `-v1` | 청동 · 황동 금속을 짙은 오크 무광으로(벤치 나무 판은 독서대 오크) |
| `entrance-concierge-plaque-v1-stone` | `entrance-concierge-plaque-v1` | 금색 테두리를 가로등과 같은 무광 오크(색조 .071, 채도 약 .31), 안쪽 판을 건물 돌벽 크림색(색조 .089, 밝기 ×.94)으로. 투명 여백을 잘라 589×118 |
| `entrance-tree-leaves-{a,b,c}-v4-hedge` | 각 `-v4` | 잎 초록을 화단(`entrance-hedge-v2`)의 올리브 초록과 명암으로 |
| `entrance-tree-trunk-summer-v2-oak` | `entrance-tree-trunk-summer-v2` | 회색 베이지 줄기를 오크 계열로 |

그대로 쓰는 그림: `entrance-awning-valance-v1`(차양 띠, 건물 원본 (94, 806)), `entrance-planter-v1`, `entrance-hedge-v2`, `entrance-paving-tile-v1`, 구름 `consult-window-cloud-tile-v2`.

- 그림은 무광으로 쓴다. 반짝이는 금속 · 에나멜 광택은 룩북 · 컨시어지에서도 뺐다.
- 날씨 · 시간에 따라 장면을 바꾸는 일은 이슈 #212.

## 예전과 달라진 것

- 2026-12-07: 쇼윈도(살롱에서 고른 룩 두 벌을 1층 창에 거는 것)와 「옷장 · 컨시어지 고르기」를 없애고 건물 안내도로 바꿨다. 룩북의 「쇼윈도에 걸기」(`app_state`의 `showcase`)는 아직 남아 있지만 입구에 보이지 않는다. 정리는 따로 정한다.
