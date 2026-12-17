// 로컬 모드(Supabase 키 없음) 개발 서버에서만 쓰는 룩북 예시 룩. 화면 배치를 확인하는 용도이며 저장되지 않는다.
// 옷 id는 src/data/seed-items.json을 따르고, 착용컷은 public/local-assets/demo/(git 제외)에 둔다.
// 착용컷만 있고 옷이 없는 룩(item_ids가 빈 것)은 옷장에 없는 옷을 입은 참고 사진이다.
import type { Look, Volume } from '@/app/actions';
import type { LookDays } from '@/lib/look-days';

const ago = (day: number) => new Date(Date.now() - day * 86_400_000).toISOString();
const shot = (name: string) => '/local-assets/demo/' + name;

export const demoLooks = (): Look[] => [
  { id: 'demo-ivory', title: '아이보리 크롭 재킷 코디', item_ids: [], reason: '아이보리 재킷에 검은 플레어 스커트로 대비를 주고 분홍 가방과 부츠로 색을 이었습니다.', created_at: ago(0), src: shot('look-ivory.jpg') },
  { id: 'demo-duffle', title: '하늘색 더플코트 코디', item_ids: [], reason: '하늘색 코트에 아이보리 목도리와 스커트를 맞춰 밝게 입었습니다.', created_at: ago(1), src: shot('look-duffle.jpg') },
  { id: 'demo-mustang', title: '핑크 무스탕 코디', item_ids: [], reason: '분홍 무스탕에 짙은 와이드 데님으로 무게를 잡았습니다.', created_at: ago(2), src: shot('look-mustang.jpg') },
  { id: 'demo-ribbon', title: '리본 블라우스와 네이비 스커트', item_ids: [29, -1018, -1037], reason: '체크 리본 블라우스에 짙은 스커트를 맞추고 흰 가방으로 밝게 마무리했습니다.', created_at: ago(3), src: shot('shot-ribbon.jpg') },
  { id: 'demo-gallery', title: '갤러리 오후', item_ids: [2, 1, 3, 8], reason: '아이보리 니트에 블랙 스커트로 대비를 주고 실버 링으로 마무리했습니다.', created_at: ago(4) },
  { id: 'demo-first', title: '단정한 첫인상', item_ids: [13, 14, 3], reason: '단정한 상의에 짙은 하의로 무게를 잡았습니다.', created_at: ago(5) },
  { id: 'demo-dress', title: '저녁의 원피스', item_ids: [56, 3, 8], reason: '원피스 한 벌에 굽과 주얼리만 더했습니다.', created_at: ago(6) },
  { id: 'demo-shirt', title: '셔츠 한 장', item_ids: [7, 10], reason: '셔츠와 와이드 팬츠로 가볍게 맞췄습니다.', created_at: ago(7) },
];

// 책꽂이 예시 권. 룩 id는 위 예시 룩을 가리킨다
export const demoVolumes = (): Volume[] => [
  { id: 'demo-romantic', title: '로맨틱 모음', look_ids: ['demo-ribbon', 'demo-ivory', 'demo-mustang'] },
  { id: 'demo-outer', title: '겨울 아우터', look_ids: ['demo-duffle', 'demo-mustang', 'demo-ivory'] },
  { id: 'demo-pink', title: '핑크 포인트', look_ids: ['demo-mustang', 'demo-ivory'] },
  { id: 'demo-office', title: '단정한 출근', look_ids: ['demo-ribbon'] },
  { id: 'demo-weekend', title: '주말 나들이', look_ids: ['demo-duffle', 'demo-ribbon'] },
];

// 벽 달력에 걸어 둘 예시: 이번 달의 일정이 있는 날(src/lib/calendar.ts의 examplesOn)에만, 그 자리에 어울리는 룩을 건다
export const demoDays = (): LookDays => {
  const month = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' }).slice(0, 7);
  return {
    [month + '-05']: { look: 'demo-ribbon', why: '격식 있는 자리예요' }, [month + '-12']: { look: 'demo-duffle', why: '많이 걸어요 · 추워요', plan: '18:30' },
    [month + '-19']: { look: 'demo-ivory', why: '사진을 찍어요' }, [month + '-22']: { look: 'demo-ribbon' },
  };
};
