# Maison Eun · 옷장 서비스

내 옷을 부티크처럼 층별로 진열하고, 골라 담아 코디를 만드는 개인 옷장 웹앱.
지금은 **비공개 개발 중**이다. 앞으로 할 일은 [GitHub 이슈](https://github.com/silver-ring-data/wardrobe-service/issues)에 둔다.

| 화면 | 경로 | 내용 |
|---|---|---|
| 쇼윈도 | `/` | 1F 마네킹 쇼윈도. 층 버튼으로 2–4F 이동 |
| 옷장 | `/wardrobe` | 2F 의류 · 3F 슈즈·백 · 4F 액세서리. Boutique / List 보기, 상세, Styling room |
| 룩북 | `/lookbook` | 저장한 코디 |
| 내 정보 | `/profile` | 사이즈·취향·테마·손글씨 메모 표시. `profile` 테이블에 저장 (기기끼리 같음) |

## 기술

| 영역 | 사용 |
|---|---|
| 앱 | Next.js 16 (App Router, Cache Components) · React 19 · TypeScript |
| 데이터 | Supabase Postgres (`clothes`, `outfits`, `profile`) |
| 이미지 | Supabase Storage 비공개 버킷 `wardrobe` (WebP, 긴 변 900px). 앱은 고정 주소 `/img/products/…`로 내보내고 브라우저가 30일 캐시 |
| 스타일 | 시안 CSS 그대로 이식 (`src/styles/boutique.css`) |

서버에서만 secret 키로 DB에 접근해. 배포본은 이메일 로그인(Supabase Auth)으로 잠근다. 관리자와 개인 사용자는 자기 것만 보고 고치며 시연용 계정은 보기만 한다 (`src/proxy.ts` + 서버 액션마다 확인, `docs/adr/0023`). 설정 화면의 `로그아웃`으로 이 기기의 로그인을 지운다.

### ChatGPT 연결 (MCP)

ChatGPT에서 옷장을 조회하고 옷·코디를 등록할 수 있도록 `/mcp`에 MCP 서버를 둔다.

- 연결: ChatGPT → 플러그인 → `+` → 사용자 지정 MCP 서버 추가. 서버 URL은 `https://<배포 주소>/mcp`, 인증은 OAuth.
- 연결할 때 사이트의 연결 허용 화면에서 관리자 계정의 이메일과 비밀번호를 확인한다. 다른 계정으로는 연결할 수 없다.
- 토큰은 DB에 저장하지 않는 서명 토큰이다. 서명 키인 `APP_PASSWORD`를 바꾸면 발급된 토큰이 모두 무효가 되어 다시 연결해야 한다.
- 도구: 읽기(`get_wardrobe_schema`, `search_items`, `get_item`, `list_looks`, `read_product_link`), 쓰기(`register_item`, `update_item`, `save_look`). 삭제 도구는 두지 않는다.

## 실행

```bash
npm install
cp .env.local.example .env.local   # 키를 넣으면 Supabase 모드
npm run dev
```

`.env.local`을 비워두면 **로컬 모드**로 돌아:
옷 목록은 `src/data/seed-items.json`, 이미지는 `public/local-assets/`(git 제외)에서 읽고, 편집·삭제는 브라우저에 저장돼.
`public/local-assets/`에는 고해상도 상품컷·원본 사진·매장 배경 원본이 있어 (PC에만, 418MB). Storage엔 압축본만 있으니 지우지 마.

## 데이터 작업

| 스크립트 | 하는 일 |
|---|---|
| `node --env-file=.env.local scripts/upload-images.mjs <assets 폴더>` | 상품컷을 WebP로 변환해 Storage에 업로드 (`--dry`로 미리 확인) |

스키마는 `supabase/migrations/`에 있어.

## 폴더

```
src/app/              페이지, 서버 액션(actions.ts), MCP(mcp/)·OAuth(oauth/, .well-known/)
src/components/wardrobe/  옷장 화면 (ListView, DetailPanel, StylingRoom …)
src/components/site/      헤더, 룩북, 내 정보
src/lib/              타입·분류(wardrobe.ts), 데이터 읽기(data.ts), Supabase 클라이언트
public/interiors/     매장 벽·선반 이미지
docs/                 목표·작업 방식·계약·화면별 구조·결정 기록 (docs/README.md)
scripts/screens/      화면 확인 도구 (스크린샷, 스타일 전후 비교, CSS 정리)
```
