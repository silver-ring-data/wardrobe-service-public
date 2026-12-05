# 그림 전달서 (GPT → Claude)

GPT가 그림을 만들면 아래 양식으로 적어 넘깁니다. Claude는 화면에 연결한 뒤 그 항목을 지우고, 연결한 그림은 `docs/screens/`의 그 화면 문서에 적습니다.
화면 구조는 `docs/screens/`, 정한 방향은 `docs/adr/`에 있습니다. 이 파일에는 **넘길 그림과 지금 할 일만** 둡니다.

마지막 갱신: 2026-12-05 (Claude, 상담실 무대 · 책상 위 물건 · 메모지 · 편지지 테두리를 연결하고 전달 기록을 지움)

## 넘길 때 적는 양식

```
### <요청 이름> (handoff/gpt.md의 번호)
- 파일: public/interiors/<이름>.webp (원본 px)
- 표시 크기: 폭 × 높이 px, 조각이면 반복 방향
- 그림 안의 자리: 아이템이 놓이는 영역, 잘라 써야 하는 부분 (px 또는 %)
- 테마: 선과 면이 분리돼 있는지, 필터를 걸면 안 되는 부분
- 확인한 화면과 못 본 화면
```

## 받은 그림

(없음. 컨시어지 리본 구조 그림과 살롱 그림은 화면 연결을 마쳤습니다. 연결한 그림은 `docs/screens/concierge.md`·`docs/screens/lookbook.md`, 지난 전달 기록은 git 기록에 있습니다.)

## Claude가 이어서 할 일

- 쓰지 않는 컨시어지 그림 정리: 리본 구조(`docs/adr/0014`)로 바뀌며 코드가 부르지 않는 `concierge-wait-{atelier,studio,private}-*` 9장을 지우고 `docs/removed.md`에 적는다. 커밋하지 않은 옛 시안(건물형 `concierge-building-*`·`concierge-reception-*`, 방별 실사 소품 `concierge-{press,atelier,studio,private}-*`) 67장은 2026-11-22에 레포 밖 작업 폴더로 옮겼다(쓸지 주인이 정한다).
- 실사로 바꾼 그림(살롱·컨시어지, 이후 옷장)의 화이트 갤러리·누아르 테마 조화를 맞춘다.
- 살롱 북엔드(아이보리 하이힐)·독서대 받침은 주인 확인 대기다.
- `boutique.css`·`building.css`를 화면 구획별로 정리하기 (그 화면을 고칠 때).
- 화면 확인 도구가 아직 못 여는 상태 더하기: Styling room에 옷을 담은 모습, 「크게 보기」.

## 알아 둘 것

- 직원 그림(대기·작업 두 자세)은 핵심 자세라 프레임 전환으로만 잇습니다. 더 부드러운 동작이 필요하면 중간 자세를 요청합니다.
- 예시 사진은 `public/local-assets/demo/`(git 제외)라 다른 PC에서는 빈 칸으로 보입니다.
