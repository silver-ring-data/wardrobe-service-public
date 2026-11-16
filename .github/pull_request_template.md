## 무엇을, 왜

<!-- 한두 문장. 관련 이슈: closes #번호 -->

## 종류 (하나만. 섞였으면 PR을 나눕니다)

- [ ] 화면 구조·기능
- [ ] 모양을 바꾸지 않는 정리
- [ ] 삭제 (`docs/removed.md`에 적음)
- [ ] 계약 변경 (DB · API · 작업 형식 · 저장 키)

## 확인

- [ ] `npx tsc --noEmit` · `npx eslint src scripts` · `npx next build`
- [ ] 화면: 로컬 모드 1440×900
  - 본 것:
  - 못 본 것:
- [ ] 정리라면 `screens:styles` 전후 비교 차이 0건

## 합치기 전에 주인이 할 일

- [ ] 없음
- [ ] 운영 DB에 마이그레이션 적용 (`docs/contracts.md`의 표에 적용한 날을 적음)
- [ ] PC 작업자 폴더를 최신으로 맞추고 다시 켜기
- [ ] 환경 변수 추가·변경

## 문서

- [ ] `docs/screens/` (화면 구조가 바뀌었을 때)
- [ ] `docs/adr/` (방향을 정했거나 안을 버렸을 때)
- [ ] `docs/contracts.md` (계약을 더하거나 바꿨을 때)
