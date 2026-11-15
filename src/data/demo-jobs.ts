// 로컬 모드(Supabase 키 없음) 개발 서버에서만 쓰는 컨시어지 예시 요청. 화면 배치를 확인하는 용도이며 저장·처리는 되지 않는다.
// 옷 id와 사진은 src/data/seed-items.json을 따른다.
import type { AiStatus, JobView } from '@/app/ai-job-actions';

const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
const local = (path: string) => '/local-assets/' + path;

type Seed = Omit<JobView, 'image' | 'error' | 'result' | 'updated_at'> & Partial<Pick<JobView, 'error' | 'result' | 'updated_at'>>;
const job = (j: Seed): JobView => ({ image: null, error: '', result: null, updated_at: j.created_at, ...j });

export const demoStatus = (): AiStatus => ({ enabled: true, worker_seen_at: ago(0), inbox: 0, owner: true });

// 흐름을 볼 수 있게 20초마다 한 건씩 진행시킨다 (한 번에 한 건만 준비한다). 다섯 단계를 돌면 처음으로 돌아간다
const STEP_MS = 20_000;
const startedAt = Date.now();

export function demoJobs(): JobView[] {
  const phase = Math.floor((Date.now() - startedAt) / STEP_MS) % 5;
  // n번째 단계에 준비를 시작하는 요청: 그 전에는 접수, 그 뒤에는 완료
  const moving = (turn: number, j: Seed, result: Record<string, unknown>): JobView => {
    const status = phase < turn ? 'pending' : phase === turn ? 'running' : 'done';
    return job({ ...j, status, updated_at: status === 'pending' ? j.created_at : ago(0), result: status === 'done' ? result : null });
  };
  return [
    moving(0, { id: 38, kind: 'outfit', status: 'pending', created_at: ago(14), input: { request: '비 오는 날 출근 코디', base_ids: [10] } }, { looks: [
      { title: '비 오는 월요일', item_ids: [10, 13, 3], reason: '젖어도 티가 덜 나는 짙은 하의에 단정한 상의를 맞췄습니다.' },
    ] }),
    moving(1, { id: 39, kind: 'compare', status: 'pending', created_at: ago(11), input: { candidates: [{ name: '블랙 로퍼', source_url: '' }, { name: '버건디 로퍼', source_url: '' }] } }, {
      pick: 1, headline: '버건디 로퍼를 추천해요', reason: '검은 구두는 이미 있어 버건디가 새 조합을 만듭니다.',
      options: [
        { name: '블랙 로퍼', seg: 'casual', subtype: '', verdict: 'think', why: '검은 구두가 이미 있습니다.', duplicates: [] },
        { name: '버건디 로퍼', seg: 'casual', subtype: '', verdict: 'buy', why: '짙은 하의에 포인트가 됩니다.', duplicates: [] },
      ],
    }),
    moving(2, { id: 41, kind: 'outfit', status: 'pending', created_at: ago(3), input: { request: '주말 전시회에 갈 코디', base_ids: [2] } }, { looks: [
      { title: '전시회의 오후', item_ids: [2, 1, 3], reason: '밝은 상의와 검은 스커트로 차분하게 맞췄습니다.' },
    ] }),
    moving(3, { id: 42, kind: 'purchase', status: 'pending', created_at: ago(2), src: local('products/dress-00000000-73-v1.png'), input: { name: '플리츠 롱 원피스', memo: '여름 결혼식 하객용' } }, {
      name: '플리츠 롱 원피스', seg: 'dress', subtype: '', verdict: 'buy', headline: '하객용 원피스가 없어 잘 쓰일 거예요',
      reason: '옷장에 격식 있는 원피스가 없습니다.', duplicates: [], pair_ids: [3, 8],
    }),
    moving(4, { id: 43, kind: 'look_image', status: 'pending', created_at: ago(1), input: { title: '아이보리 니트와 블랙 스커트', item_ids: [2, 1, 3] } }, {}),
    // 다시 요청 필요
    job({ id: 36, kind: 'look_image', status: 'failed', created_at: ago(60), updated_at: ago(45), error: '착샷 생성 시간이 초과되었습니다.', input: { title: '스트라이프 셔츠와 와이드 팬츠', item_ids: [7, 10, 3] } }),
    // 완료
    job({ id: 31, kind: 'outfit', status: 'done', created_at: ago(300), updated_at: ago(280), input: { request: '아이보리 니트로 주말 코디', base_ids: [2] }, result: { looks: [
      { title: '갤러리 오후', item_ids: [2, 1, 3, 8], reason: '아이보리 니트에 블랙 스커트로 대비를 주고 실버 링으로 마무리했습니다. 굽이 있는 펌프스가 전체 비율을 정리합니다.' },
      { title: '느슨한 산책', item_ids: [2, 10, 24], reason: '와이드 팬츠로 힘을 빼고 큰 가방으로 주말 분위기를 더했습니다.' },
    ] } }),
    job({ id: 27, kind: 'outfit', status: 'done', created_at: ago(1500), updated_at: ago(1480), input: { request: '첫 출근 코디', base_ids: [13] }, result: { looks: [
      { title: '단정한 첫인상', item_ids: [13, 14, 3], reason: '단정한 상의에 짙은 하의로 무게를 잡았습니다.' },
    ] } }),
    job({ id: 22, kind: 'outfit', status: 'done', created_at: ago(4400), updated_at: ago(4380), input: { request: '저녁 약속 코디', base_ids: [56] }, result: { looks: [
      { title: '저녁의 원피스', item_ids: [56, 3, 8], reason: '원피스 한 벌에 굽과 주얼리만 더했습니다.' },
    ] } }),
    job({ id: 19, kind: 'outfit', status: 'done', created_at: ago(7000), updated_at: ago(6990), input: { request: '가벼운 주말 코디', base_ids: [7] }, result: { looks: [
      { title: '셔츠 한 장', item_ids: [7, 10], reason: '셔츠와 와이드 팬츠로 가볍게 맞췄습니다.' },
    ] } }),
    job({ id: 33, kind: 'purchase', status: 'done', created_at: ago(500), updated_at: ago(470), src: local('products/top-00000000-8-v1.png'), input: { name: '스트라이프 오버 셔츠' }, result: {
      name: '스트라이프 오버 셔츠', seg: 'top', subtype: '', verdict: 'think', headline: '비슷한 셔츠가 이미 한 벌 있어요',
      reason: '이미 가진 셔츠와 쓰임이 겹칩니다. 색이 다르다면 한 번 더 생각해 볼 만합니다.',
      duplicates: [{ id: 7, level: 'similar', why: '같은 스트라이프 셔츠' }], pair_ids: [1, 10, 14],
    } }),
    job({ id: 29, kind: 'compare', status: 'done', created_at: ago(900), updated_at: ago(880), input: { candidates: [{ name: '아이보리 카디건', source_url: '' }, { name: '그레이 카디건', source_url: '' }] }, result: {
      pick: 0, headline: '아이보리 카디건을 추천해요', reason: '옷장에 짙은 하의가 많아 밝은 색이 더 자주 쓰입니다.',
      options: [
        { name: '아이보리 카디건', seg: 'top', subtype: '', verdict: 'buy', why: '짙은 하의와 두루 어울립니다.', duplicates: [] },
        { name: '그레이 카디건', seg: 'top', subtype: '', verdict: 'skip', why: '비슷한 톤의 니트가 이미 있습니다.', duplicates: [] },
      ],
    } }),
    // 이어서 묻기 (31번 제안에 붙는다)
    job({ id: 44, kind: 'question', status: 'pending', created_at: ago(1), input: { parent_id: 31, question: '신발을 플랫으로 바꾸면 어때요?' } }),
  ];
}
