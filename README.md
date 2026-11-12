# Maison Eun · 옷장 서비스

내 옷을 부티크처럼 층별로 진열하고, 골라 담아 코디를 만드는 개인 옷장 웹앱.
지금은 **비공개 개발 중**이고, 포트폴리오로 낼 만해지면 공개로 돌릴 예정.

| 화면 | 경로 | 내용 |
|---|---|---|
| 쇼윈도 | `/` | 1F 마네킹 쇼윈도. 층 버튼으로 2–4F 이동 |
| 옷장 | `/wardrobe` | 2F 의류 · 3F 슈즈·백 · 4F 액세서리. Boutique / List 보기, 상세, Styling room |
| 룩북 | `/lookbook` | 저장한 코디 |
| 내 정보 | `/profile` | 사이즈·취향·테마. 칸 너비와 함께 `profile` 테이블에 저장 (기기끼리 같음) |

## 기술

| 영역 | 사용 |
|---|---|
| 앱 | Next.js 16 (App Router, Cache Components) · React 19 · TypeScript |
| 데이터 | Supabase Postgres (`clothes`, `outfits`, `profile`) |
| 이미지 | Supabase Storage 비공개 버킷 `wardrobe` (WebP, 긴 변 900px). 앱은 고정 주소 `/img/products/…`로 내보내고 브라우저가 하루 캐시 |
| 스타일 | 시안 CSS 그대로 이식 (`src/styles/boutique.css`) |

서버에서만 secret 키로 DB에 접근해. 배포본은 비밀번호로 잠가: `APP_PASSWORD`는 주인(수정 가능), `GUEST_PASSWORD`는 구경만 (`src/proxy.ts` + 서버 액션마다 확인). 메뉴 끝 `로그아웃`으로 쿠키를 지워. 계정 로그인은 나중에 `owner` 컬럼과 RLS로 붙일 예정.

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
src/app/              페이지, 서버 액션(actions.ts)
src/components/wardrobe/  옷장 화면 (Boutique, ListView, DetailPanel, StylingRoom …)
src/components/site/      헤더, 룩북, 내 정보
src/lib/              타입·분류(wardrobe.ts), 데이터 읽기(data.ts), Supabase 클라이언트
design/               원본 HTML 시안(screens/)·시안 스크립트(scripts/)·옛 논의 정리 (참고용)
public/interiors/     매장 벽·선반 이미지
```
